const Task = require('../models/Task');
const Project = require('../models/Project');
const Notification = require('../models/Notification');
const { executeAutomations } = require('./automationEngine');
const { emitToUser } = require('../realtime');

// How often to look for due tasks (default: every 10 minutes)
const CHECK_INTERVAL_MS = parseInt(process.env.DUE_DATE_CHECK_INTERVAL, 10) || 10 * 60 * 1000;
// Remind when a task is due within this window (default: 24 hours)
const REMIND_WITHIN_HOURS = parseFloat(process.env.DUE_REMIND_WITHIN_HOURS) || 24;

let timer = null;
let running = false;

/**
 * Find open tasks that are due soon (or overdue) and have not been
 * reminded yet, then:
 *  - notify the assignee (or creator) with a reminder
 *  - fire due_date automations on the task's project
 * Each task is reminded at most once per due date.
 */
async function runDueDateChecks() {
  if (running) return { skipped: true };
  running = true;
  const now = new Date();
  const horizon = new Date(now.getTime() + REMIND_WITHIN_HOURS * 60 * 60 * 1000);
  const results = { reminded: [], automations: [] };

  try {
    const projects = await Project.find({}).select('_id title statuses owner members');
    const openTasks = await Task.find({
      dueDate: { $ne: null, $lte: horizon },
      $or: [
        { dueReminderSentAt: null },
        { dueReminderSentAt: { $lt: now } }
      ]
    }).populate('assignedTo', 'name email');

    // "Not done" depends on each project's custom statuses, so filter in memory.
    const byId = new Map(projects.map((p) => [String(p._id), p]));

    for (const task of openTasks) {
      const project = byId.get(String(task.project));
      if (!project) continue;
      const doneList = (project.statuses || []).map((s) => s.name).filter((n) => /done|complete/i.test(n));
      const doneSet = doneList.length ? doneList : ['Done'];
      if (doneSet.includes(task.status)) continue; // already done

      // Only once per due date: skip if we already reminded for this exact dueDate
      if (
        task.dueReminderForDate &&
        task.dueDate &&
        task.dueReminderForDate.getTime() === new Date(task.dueDate).getTime()
      ) continue;

      const recipient = (task.assignedTo && task.assignedTo._id) || task.createdBy;
      const overdue = task.dueDate < now;
      if (recipient) {
        const message = overdue
          ? `Task "${task.title}" in "${project.title}" is OVERDUE (was due ${task.dueDate.toLocaleDateString()})`
          : `Task "${task.title}" in "${project.title}" is due within ${REMIND_WITHIN_HOURS}h`;
        const notification = await Notification.create({
          recipient,
          project: project._id,
          task: task._id,
          type: 'task_assigned',
          message
        });
        emitToUser(recipient, 'notification:new', notification);
        results.reminded.push({ taskId: String(task._id), title: task.title, overdue });
      }

      // Fire due_date automations for this project
      const automationResult = await executeAutomations({
        project,
        event: 'due_date_reached',
        task,
        actorId: (task.assignedTo && task.assignedTo._id) ? task.assignedTo._id.toString() : null,
        withinHours: REMIND_WITHIN_HOURS
      });
      if (automationResult.triggered.length) {
        results.automations.push(...automationResult.triggered);
      }

      task.dueReminderSentAt = now;
      task.dueReminderForDate = task.dueDate;
      await task.save().catch((e) => console.error('Reminder mark error:', e.message));
    }
  } catch (error) {
    console.error('Due-date scheduler error:', error.message);
  } finally {
    running = false;
  }
  return results;
}

function startScheduler() {
  if (timer) return;
  const interval = Math.max(CHECK_INTERVAL_MS, 5000);
  timer = setInterval(() => {
    runDueDateChecks().catch((e) => console.error('Scheduler run error:', e.message));
  }, interval);
  console.log(`Due-date scheduler started (every ${Math.round(interval / 1000)}s, window ${REMIND_WITHIN_HOURS}h)`);
}

function stopScheduler() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

module.exports = { runDueDateChecks, startScheduler, stopScheduler };
