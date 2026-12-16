const Activity = require('../models/Activity');

// GET /api/activities/user — recent activity for the current user
exports.getActivities = async (req, res) => {
  try {
    const { limit = 20, skip = 0, type } = req.query;
    const filter = { user: req.user.userId };
    if (type) filter.type = type;
    const activities = await Activity.find(filter)
      .sort({ createdAt: -1 })
      .skip(parseInt(skip, 10) || 0)
      .limit(Math.min(parseInt(limit, 10) || 20, 100))
      .populate('project', 'title')
      .populate('user', 'name email profilePicture')
      .populate('task', 'title');
    const total = await Activity.countDocuments(filter);
    res.json({ activities, total, limit: parseInt(limit, 10) || 20, skip: parseInt(skip, 10) || 0 });
  } catch (error) {
    console.error('Get user activities error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// GET /api/activities/project/:projectId — full project activity timeline
// req.project is loaded + authorized by the projectAccess middleware.
exports.getProjectActivities = async (req, res) => {
  try {
    const { limit = 30, skip = 0, type } = req.query;
    const filter = { project: req.project._id };
    if (type) filter.type = type;

    const activities = await Activity.find(filter)
      .sort({ createdAt: -1 })
      .skip(parseInt(skip, 10) || 0)
      .limit(Math.min(parseInt(limit, 10) || 30, 100))
      .populate('user', 'name email profilePicture')
      .populate('task', 'title');
    const total = await Activity.countDocuments(filter);

    res.json({ activities, total, limit: parseInt(limit, 10) || 30, skip: parseInt(skip, 10) || 0 });
  } catch (error) {
    console.error('Get project activities error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};
