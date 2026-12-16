const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const taskController = require('../controllers/taskController');
const Project = require('../models/Project');
const Task = require('../models/Task');

// Get all tasks for the current user across projects (paginated)
router.get('/', auth, async (req, res) => {
  try {
    const { limit = 20, skip = 0, status, priority, dueBefore, dueAfter, search } = req.query;
    const match = {
      $or: [
        { owner: req.user.userId },
        { 'members.user': req.user.userId }
      ]
    };

    const projectIds = await Project.find(match).distinct('_id');

    const taskFilter = { project: { $in: projectIds } };
    if (status) taskFilter.status = status;
    if (priority) taskFilter.priority = priority;
    if (search) {
      taskFilter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } }
      ];
    }

    const tasks = await Task.find(taskFilter)
      .limit(parseInt(limit, 10))
      .skip(parseInt(skip, 10))
      .populate('assignedTo', 'name email profilePicture')
      .populate('createdBy', 'name email profilePicture')
      .sort({ createdAt: -1 });

    const total = await Task.countDocuments(taskFilter);

    res.json({ tasks, total, limit: parseInt(limit, 10), skip: parseInt(skip, 10) });
  } catch (error) {
    console.error('Get all tasks error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
