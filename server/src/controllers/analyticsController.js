const Task = require('../models/Task');
const Project = require('../models/Project');

// GET /api/projects/:projectId/analytics
// Aggregated project metrics. req.project is loaded + authorized
// by the projectAccess middleware.
exports.getProjectAnalytics = async (req, res) => {
  try {
    const { project } = req;
    const WEEKS = 8;
    const now = new Date();
    const since = new Date(now.getTime() - WEEKS * 7 * 24 * 60 * 60 * 1000);

    const doneStatuses = (project.statuses || []).map((s) => s.name).filter((n) => /done|complete/i.test(n));
    const doneNames = doneStatuses.length ? doneStatuses : ['Done'];

    const [statusDistribution, priorityDistribution, workload, throughput, creation, overdue, totals] =
      await Promise.all([
        // Tasks per status
        Task.aggregate([
          { $match: { project: project._id } },
          { $group: { _id: '$status', count: { $sum: 1 } } },
          { $sort: { count: -1 } }
        ]),

        // Tasks per priority
        Task.aggregate([
          { $match: { project: project._id } },
          { $group: { _id: '$priority', count: { $sum: 1 } } }
        ]),

        // Open tasks per assignee
        Task.aggregate([
          {
            $match: {
              project: project._id,
              status: { $nin: doneNames },
              assignedTo: { $ne: null }
            }
          },
          {
            $group: {
              _id: '$assignedTo',
              open: { $sum: 1 },
              overdue: {
                $sum: {
                  $cond: [
                    { $and: [{ $lt: ['$dueDate', now] }, { $ne: ['$dueDate', null] }] },
                    1,
                    0
                  ]
                }
              }
            }
          },
          { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
          { $unwind: '$user' },
          {
            $project: {
              _id: 1,
              open: 1,
              overdue: 1,
              name: '$user.name',
              email: '$user.email',
              profilePicture: '$user.profilePicture'
            }
          },
          { $sort: { open: -1 } }
        ]),

        // Completed tasks per week (last 8 weeks), by completion (updatedAt)
        Task.aggregate([
          {
            $match: {
              project: project._id,
              status: { $in: doneNames },
              updatedAt: { $gte: since }
            }
          },
          {
            $group: {
              _id: {
                year: { $isoWeekYear: '$updatedAt' },
                week: { $isoWeek: '$updatedAt' }
              },
              count: { $sum: 1 }
            }
          }
        ]),

        // Created tasks per week (last 8 weeks)
        Task.aggregate([
          { $match: { project: project._id, createdAt: { $gte: since } } },
          {
            $group: {
              _id: { year: { $isoWeekYear: '$createdAt' }, week: { $isoWeek: '$createdAt' } },
              count: { $sum: 1 }
            }
          }
        ]),

        // Overdue open tasks
        Task.find({
          project: project._id,
          status: { $nin: doneNames },
          dueDate: { $lt: now, $ne: null }
        })
          .select('title dueDate assignedTo priority status')
          .populate('assignedTo', 'name email profilePicture')
          .sort({ dueDate: 1 })
          .limit(20),

        Task.countDocuments({ project: project._id }).then(async (total) => {
          const done = await Task.countDocuments({ project: project._id, status: { $in: doneNames } });
          const open = total - done;
          const dueSoon = await Task.countDocuments({
            project: project._id,
            status: { $nin: doneNames },
            dueDate: { $gte: now, $lte: new Date(now.getTime() + 48 * 60 * 60 * 1000) }
          });
          const overdueCount = await Task.countDocuments({
            project: project._id,
            status: { $nin: doneNames },
            dueDate: { $lt: now, $ne: null }
          });
          return { total, done, open, dueSoon, overdue: overdueCount, completionRate: total ? Math.round((done / total) * 100) : 0 };
        })
      ]);

    res.json({
      projectId: project._id,
      projectTitle: project.title,
      totals,
      statusDistribution: statusDistribution.map((s) => ({ status: s._id, count: s.count })),
      priorityDistribution: priorityDistribution.map((p) => ({ priority: p._id || 'unset', count: p.count })),
      workload,
      overdue,
      weekly: buildWeeklySeries(throughput, creation, since, WEEKS)
    });
  } catch (error) {
    console.error('Analytics error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// Merge created/completed per-week buckets into a continuous series
function buildWeeklySeries(throughput, creation, since, weeks) {
  const map = new Map();
  const key = (d) => {
    const date = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const day = date.getUTCDay() || 7;
    date.setUTCDate(date.getUTCDate() + 4 - day);
    const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
    const week = Math.ceil(((date - yearStart) / 86400000 + 1) / 7);
    return `${date.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
  };
  const start = new Date(since);
  for (let i = 0; i <= weeks; i++) {
    const d = new Date(start.getTime() + i * 7 * 24 * 60 * 60 * 1000);
    map.set(key(d), { week: key(d), label: d.toISOString().slice(0, 10), created: 0, completed: 0 });
  }
  for (const row of creation) {
    const d = new Date();
    const k = `${row._id.year}-W${String(row._id.week).padStart(2, '0')}`;
    const bucket = map.get(k);
    if (bucket) bucket.created = row.count;
  }
  for (const row of throughput) {
    const k = `${row._id.year}-W${String(row._id.week).padStart(2, '0')}`;
    const bucket = map.get(k);
    if (bucket) bucket.completed = row.count;
  }
  return Array.from(map.values());
}
