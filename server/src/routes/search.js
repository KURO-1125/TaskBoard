const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const Project = require('../models/Project');
const Task = require('../models/Task');

// All routes are protected
router.use(auth);

// Search across projects, tasks, and comments
router.get('/', async (req, res) => {
  try {
    const { q, limit = 20, skip = 0 } = req.query;
    const term = (q || '').trim();

    if (!term) {
      return res.json({
        query: term,
        projects: [],
        tasks: [],
        count: { projects: 0, tasks: 0 },
        limit: parseInt(limit, 10),
        skip: parseInt(skip, 10)
      });
    }

    const projectIds = await Project.find({
      $or: [
        { owner: req.user.userId },
        { 'members.user': req.user.userId }
      ]
    }).distinct('_id');

    const tasks = await Task.find({
      $or: [
        { title: { $regex: term, $options: 'i' } },
        { description: { $regex: term, $options: 'i' } }
      ],
      project: { $in: projectIds }
    })
      .limit(parseInt(limit, 10))
      .skip(parseInt(skip, 10))
      .populate('assignedTo', 'name email profilePicture')
      .populate('createdBy', 'name email profilePicture');

    const projectIdsForTasks = [...new Set(tasks.map((t) => t.project))];
    const projectsForTasks = await Project.find({ _id: { $in: projectIdsForTasks } }).select('_id title');

    const taskCount = await Task.countDocuments({
      $or: [
        { title: { $regex: term, $options: 'i' } },
        { description: { $regex: term, $options: 'i' } }
      ],
      project: { $in: projectIds }
    });

    const projectCount = await Project.countDocuments({
      $or: [
        { title: { $regex: term, $options: 'i' } },
        { description: { $regex: term, $options: 'i' } }
      ],
      $or: [
        { owner: req.user.userId },
        { 'members.user': req.user.userId }
      ]
    });

    res.json({
      query: term,
      projects: await Project.find({
        $or: [
          { title: { $regex: term, $options: 'i' } },
          { description: { $regex: term, $options: 'i' } }
        ],
        $or: [
          { owner: req.user.userId },
          { 'members.user': req.user.userId }
        ]
      })
        .limit(parseInt(limit, 10))
        .skip(parseInt(skip, 10))
        .populate('owner', 'name email profilePicture')
        .populate('members.user', 'name email profilePicture'),
      tasks: tasks.map((t) => ({
        ...t.toObject(),
        projectTitle: (projectsForTasks.find((p) => p._id.toString() === t.project.toString()) || {}).title
      })),
      count: { projects: projectCount, tasks: taskCount },
      limit: parseInt(limit, 10),
      skip: parseInt(skip, 10)
    });
  } catch (error) {
    console.error('Search error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
