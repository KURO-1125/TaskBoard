const Task = require('../models/Task');
const Activity = require('../models/Activity');
const Notification = require('../models/Notification');
const { executeAutomations } = require('../services/automationEngine');
const { emitToProject, emitToUser } = require('../realtime');
const { isMember } = require('../middleware/projectAccess');

const asId = (v) => (v ? v.toString() : null);

const POPULATE = [
  { path: 'assignedTo', select: 'name email profilePicture' },
  { path: 'createdBy', select: 'name email profilePicture' },
  { path: 'comments.user', select: 'name email profilePicture' }
];

const populateTask = (task) => task.populate(POPULATE);

const describeChanges = (before, after) => {
  const changes = [];
  if (before.title !== after.title) changes.push('renamed');
  if (before.status !== after.status) changes.push(`moved from "${before.status}" to "${after.status}"`);
  if (asId(before.assignedTo) !== asId(after.assignedTo)) changes.push('reassigned');
  if (String(before.dueDate || '') !== String(after.dueDate || '')) changes.push('due date changed');
  if (before.priority !== after.priority) changes.push('priority changed');
  return changes;
};

// GET /projects/:projectId/tasks
exports.getTasks = async (req, res) => {
  try {
    const tasks = await Task.find({ project: req.project._id })
      .populate(POPULATE)
      .sort({ createdAt: -1 });
    res.json(tasks);
  } catch (error) {
    console.error('Get tasks error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// POST /projects/:projectId/tasks
exports.createTask = async (req, res) => {
  try {
    const { project } = req;
    const { title, description, status, assignedTo, dueDate, priority } = req.body;

    const errors = {};
    if (!title || !title.trim()) errors.title = 'Task title is required';
    const validStatuses = project.statuses.map((s) => s.name);
    if (!status || !validStatuses.includes(status)) {
      errors.status = `Status must be one of: ${validStatuses.join(', ')}`;
    }
    if (assignedTo && !isMember(project, asId(assignedTo))) {
      errors.assignedTo = 'Assignee must be a project member';
    }
    if (Object.keys(errors).length) {
      return res.status(400).json({ message: 'Validation failed', errors });
    }

    const task = await Task.create({
      title: title.trim(),
      description,
      project: project._id,
      status,
      assignedTo: assignedTo || undefined,
      dueDate,
      priority,
      createdBy: req.user.userId
    });

    // Automations (assignment trigger can fire on creation)
    const before = { status: null, assignedTo: null };
    const result = await executeAutomations({
      project,
      event: 'task_created',
      taskBefore: before,
      task,
      actorId: req.user.userId
    });
    if (result.taskMutated) await task.save();

    await populateTask(task);

    await Activity.create({
      user: req.user.userId,
      project: project._id,
      task: task._id,
      type: 'task_created',
      description: `Created task "${task.title}"`
    });

    emitToProject(project._id, 'task:created', { task, actorId: req.user.userId });

    res.status(201).json(task);
  } catch (error) {
    console.error('Create task error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// GET /projects/:projectId/tasks/:taskId
exports.getTask = async (req, res) => {
  try {
    const task = await Task.findOne({ _id: req.params.taskId, project: req.project._id }).populate(POPULATE);
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }
    res.json(task);
  } catch (error) {
    console.error('Get task error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// PUT /projects/:projectId/tasks/:taskId
exports.updateTask = async (req, res) => {
  try {
    const { project } = req;
    const { title, description, status, assignedTo, dueDate, priority } = req.body;

    const task = await Task.findOne({ _id: req.params.taskId, project: project._id });
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    const errors = {};
    if (title !== undefined && (!title || !title.trim())) errors.title = 'Task title cannot be empty';
    const validStatuses = project.statuses.map((s) => s.name);
    if (status !== undefined && !validStatuses.includes(status)) {
      errors.status = `Status must be one of: ${validStatuses.join(', ')}`;
    }
    if (assignedTo && !isMember(project, asId(assignedTo))) {
      errors.assignedTo = 'Assignee must be a project member';
    }
    if (Object.keys(errors).length) {
      return res.status(400).json({ message: 'Validation failed', errors });
    }

    const before = {
      title: task.title,
      status: task.status,
      assignedTo: task.assignedTo,
      dueDate: task.dueDate,
      priority: task.priority
    };

    if (title !== undefined) task.title = title.trim();
    if (description !== undefined) task.description = description;
    if (status !== undefined) task.status = status;
    if (assignedTo !== undefined) task.assignedTo = assignedTo || undefined;
    if (dueDate !== undefined) task.dueDate = dueDate || undefined;
    if (priority !== undefined) task.priority = priority;

    const result = await executeAutomations({
      project,
      event: 'task_updated',
      taskBefore: before,
      task,
      actorId: req.user.userId
    });
    await task.save();

    await populateTask(task);

    const changes = describeChanges(before, task);
    if (changes.length) {
      await Activity.create({
        user: req.user.userId,
        project: project._id,
        task: task._id,
        type: before.status !== task.status ? 'task_status_updated' : 'task_updated',
        description: `${task.title}: ${changes.join(', ')}`
      });
    }

    emitToProject(project._id, 'task:updated', {
      task,
      actorId: req.user.userId,
      changes,
      automations: result.triggered
    });

    res.json(task);
  } catch (error) {
    console.error('Update task error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// DELETE /projects/:projectId/tasks/:taskId
exports.deleteTask = async (req, res) => {
  try {
    const { project } = req;
    const task = await Task.findOneAndDelete({ _id: req.params.taskId, project: project._id });
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    await Activity.create({
      user: req.user.userId,
      project: project._id,
      type: 'task_deleted',
      description: `Deleted task "${task.title}"`
    });

    emitToProject(project._id, 'task:deleted', { taskId: task._id, actorId: req.user.userId });

    res.json({ message: 'Task deleted successfully' });
  } catch (error) {
    console.error('Delete task error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// POST /projects/:projectId/tasks/:taskId/comments
exports.addComment = async (req, res) => {
  try {
    const { project } = req;
    const { text } = req.body;

    if (!text || !text.trim()) {
      return res.status(400).json({ message: 'Comment text is required' });
    }

    const task = await Task.findOne({ _id: req.params.taskId, project: project._id });
    if (!task) {
      return res.status(404).json({ message: 'Task not found' });
    }

    task.comments.push({ user: req.user.userId, text: text.trim() });

    const result = await executeAutomations({
      project,
      event: 'comment_added',
      task,
      actorId: req.user.userId,
      commentText: text.trim()
    });
    await task.save();

    await populateTask(task);

    await Activity.create({
      user: req.user.userId,
      project: project._id,
      task: task._id,
      type: 'comment_added',
      description: `Commented on "${task.title}"`
    });

    // --- @mentions: notify members whose name appears as @Word ---
    const mentions = (text.match(/@([\w.-]+)/g) || [])
      .map((m) => m.slice(1).toLowerCase())
      .filter((m) => m.length > 1);
    if (mentions.length) {
      // project.members.user holds ObjectIds; resolve names via the project document
      const fullProject = await project.populate('members.user', 'name email');
      const seen = new Set();
      for (const member of fullProject.members) {
        const memberUser = member.user;
        if (!memberUser) continue;
        const nameKey = (memberUser.name || '').toLowerCase().replace(/\s+/g, '');
        const nameFirst = (memberUser.name || '').split(/\s+/)[0].toLowerCase();
        if (
          memberUser._id.toString() === req.user.userId ||
          seen.has(memberUser._id.toString())
        ) continue;
        const matched =
          mentions.some((m) => nameKey === m || nameFirst === m || memberUser.email.split('@')[0].toLowerCase() === m);
        if (matched) {
          seen.add(memberUser._id.toString());
          const message = `You were mentioned on "${task.title}" in "${fullProject.title}"`;
          const notification = await Notification.create({
            recipient: memberUser._id,
            project: project._id,
            task: task._id,
            type: 'mention',
            message
          });
          emitToUser(memberUser._id, 'notification:new', notification);
        }
      }
    }

    emitToProject(project._id, 'comment:added', {
      taskId: task._id,
      task,
      actorId: req.user.userId
    });

    res.json(task);
  } catch (error) {
    console.error('Add comment error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};
