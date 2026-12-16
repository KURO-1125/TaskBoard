const Automation = require('../models/Automation');
const Activity = require('../models/Activity');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { emitToProject, emitToUser } = require('../realtime');

const asId = (v) => (v ? v.toString() : null);
const MAX_CHAIN_DEPTH = 3;

const WILDCARD = (v) => v === undefined || v === null || v === '' || v === '*' || v === 'any';

/**
 * Decide whether a single automation's trigger matches the event.
 * event: 'task_created' | 'task_updated' | 'comment_added' | 'due_date_reached'
 */
function triggerMatches(automation, ctx) {
  const { event, taskBefore, task, commentText, withinHours } = ctx;
  const { trigger } = automation;
  const conditions = trigger.conditions || {};

  switch (trigger.type) {
    case 'status_change': {
      if (event !== 'task_updated') return false;
      const from = asId(taskBefore && taskBefore.status);
      const to = task ? task.status : null;
      if (from === to) return false;
      if (!WILDCARD(conditions.from) && conditions.from !== from) return false;
      if (!WILDCARD(conditions.to) && conditions.to !== to) return false;
      return true;
    }
    case 'assignment': {
      const before = asId(taskBefore && taskBefore.assignedTo);
      const after = asId(task && task.assignedTo);
      if (!after || before === after) return false;
      if (event !== 'task_created' && event !== 'task_updated') return false;
      if (!WILDCARD(conditions.assignee) && asId(conditions.assignee) !== after) return false;
      return true;
    }
    case 'comment_added': {
      if (event !== 'comment_added' || !commentText) return false;
      if (conditions.contains && !commentText.toLowerCase().includes(String(conditions.contains).toLowerCase())) {
        return false;
      }
      return true;
    }
    case 'due_date': {
      if (event !== 'due_date_reached') return false;
      if (conditions.withinHours !== undefined && Number(conditions.withinHours) !== Number(withinHours)) {
        return false;
      }
      return true;
    }
    default:
      return false;
  }
}

async function applyAction(action, task, ctx) {
  const { project, actorId } = ctx;
  switch (action.type) {
    case 'change_status': {
      if (!action.params || !action.params.status) break;
      task.status = action.params.status;
      break;
    }
    case 'assign_user': {
      const target = asId(action.params && action.params.userId);
      if (!target) break;
      task.assignedTo = target;
      break;
    }
    case 'add_comment': {
      const text = action.params && action.params.text;
      if (!text) break;
      // Need a valid user ref; fall back to task creator when no actor
      const commentUser = actorId || (task.createdBy && task.createdBy.toString());
      if (!commentUser) break;
      task.comments.push({ user: commentUser, text });
      break;
    }
    case 'assign_badge': {
      const badge = action.params && action.params.badge;
      const target = asId((action.params && action.params.userId)) || asId(task.assignedTo);
      if (!badge || !target) break;
      await User.findByIdAndUpdate(target, { $addToSet: { badges: badge } });
      break;
    }
    case 'send_notification': {
      const recipient = asId((action.params && action.params.userId)) || asId(task.assignedTo) || asId(task.createdBy);
      const message = (action.params && action.params.message) || `Automation ran on "${task.title}"`;
      if (!recipient) break;
      const notification = await Notification.create({
        recipient,
        project: project._id,
        task: task._id,
        type: 'automation',
        message
      });
      emitToUser(recipient, 'notification:new', notification);
      break;
    }
    default:
      break;
  }
}

/**
 * Execute all matching automations for an event.
 *
 * ctx: { project, event, taskBefore, task, actorId, commentText?, withinHours? }
 * The task is mutated in place by actions; caller must save + re-read as needed.
 * Returns a summary of what ran.
 */
async function executeAutomations(ctx, depth = 0) {
  const { project, event, task, actorId } = ctx;
  const results = { triggered: [], taskMutated: false };

  let automations;
  try {
    automations = await Automation.find({ project: project._id, isActive: true });
  } catch (error) {
    console.error('Automation lookup error:', error.message);
    return results;
  }

  for (const automation of automations) {
    if (!triggerMatches(automation, ctx)) continue;

    const statusBeforeActions = task.status;
    const assigneeBeforeActions = asId(task.assignedTo);

    let failed = null;
    try {
      for (const action of automation.actions || []) {
        await applyAction(action, task, ctx);
      }
    } catch (error) {
      failed = error.message;
    }

    // Update stats even on partial failure so users can see it fired.
    // Use updateOne to skip document revalidation (conditions is a Mixed
    // schema and legacy docs may hold empty values).
    await Automation.updateOne(
      { _id: automation._id },
      {
        $set: { lastTriggered: new Date() },
        $inc: { triggerCount: 1 }
      }
    ).catch((e) => console.error('Automation stat update error:', e.message));

    // Attribute the activity to the actor, falling back to the task creator
    // or project owner (the scheduler runs without a user actor).
    const activityUser = actorId || (task.createdBy && task.createdBy.toString()) || asId(project.owner);
    if (activityUser) {
      await Activity.create({
        user: activityUser,
        project: project._id,
        task: task._id,
        type: 'automation_triggered',
        description: failed
          ? `Automation "${automation.name}" fired but an action failed: ${failed}`
          : `Automation "${automation.name}" fired (${(automation.actions || []).map((a) => a.type).join(', ')})`
      }).catch((e) => console.error('Activity create error:', e.message));
    }

    results.triggered.push({
      automationId: automation._id,
      name: automation.name,
      actions: (automation.actions || []).map((a) => a.type),
      failed
    });

    emitToProject(project._id, 'automation:triggered', {
      automationId: automation._id,
      name: automation.name,
      taskId: task._id,
      failed
    });

    const changed =
      task.status !== statusBeforeActions || asId(task.assignedTo) !== assigneeBeforeActions;

    if (changed) {
      results.taskMutated = true;
      // Chained automations: an action changed status/assignee, which may
      // match further rules. Guard with a depth limit.
      if (depth < MAX_CHAIN_DEPTH) {
        const chained = await executeAutomations(
          {
            ...ctx,
            event: 'task_updated',
            taskBefore: { status: statusBeforeActions, assignedTo: assigneeBeforeActions }
          },
          depth + 1
        );
        results.triggered.push(...chained.triggered);
        results.taskMutated = results.taskMutated || chained.taskMutated;
      }
    }
  }

  return results;
}

module.exports = { executeAutomations };
