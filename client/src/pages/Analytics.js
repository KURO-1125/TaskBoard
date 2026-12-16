import React, { useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, Tooltip,
  XAxis, YAxis, CartesianGrid, Legend, ResponsiveContainer
} from 'recharts';
import {
  CircularProgress, Chip, Avatar, Card, CardContent, Typography, Box, LinearProgress
} from '@mui/material';
import { Warning, CheckCircle, AccessTime, Person } from '@mui/icons-material';
import { fetchProjectAnalytics, fetchProjectActivity } from '../store/slices/analyticsSlice';
import { fetchProjects } from '../store/slices/projectSlice';

const PIE_COLORS = ['#2563eb', '#7c3aed', '#059669', '#d97706', '#dc2626', '#0891b2', '#65a30d'];

const priorityColor = (p) => ({
  high: '#dc2626',
  medium: '#d97706',
  low: '#059669'
}[p] || '#6b7280');

const activityIcon = (type) => {
  if (type.includes('delete')) return '🗑️';
  if (type.includes('create')) return '✅';
  if (type.includes('comment')) return '💬';
  if (type.includes('automation')) return '⚡';
  if (type.includes('status')) return '🔄';
  if (type.includes('join') || type.includes('invite')) return '👤';
  return '📝';
};

const timeAgo = (date) => {
  const diff = Math.floor((Date.now() - new Date(date)) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
};

const StatCard = ({ label, value, sub, icon, color = 'blue' }) => {
  const colorMap = {
    blue: 'bg-blue-50 text-blue-600',
    green: 'bg-green-50 text-green-600',
    amber: 'bg-amber-50 text-amber-600',
    red: 'bg-red-50 text-red-600',
    purple: 'bg-purple-50 text-purple-600'
  };
  return (
    <Card sx={{ borderRadius: 2, boxShadow: '0 1px 3px rgba(0,0,0,0.08)' }}>
      <CardContent sx={{ p: 3 }}>
        <Box display="flex" alignItems="center" justifyContent="space-between" mb={1}>
          <Typography variant="caption" color="text.secondary" fontWeight={500} textTransform="uppercase" letterSpacing={0.8}>
            {label}
          </Typography>
          <span className={`text-xl p-2 rounded-lg ${colorMap[color] || colorMap.blue}`}>{icon}</span>
        </Box>
        <Typography variant="h4" fontWeight={700}>{value}</Typography>
        {sub && <Typography variant="caption" color="text.secondary">{sub}</Typography>}
      </CardContent>
    </Card>
  );
};

const Analytics = () => {
  const { id: projectId } = useParams();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { projects } = useSelector((s) => s.projects);
  const { byProject, activityByProject, loading, activityLoading } = useSelector((s) => s.analytics);

  const data = byProject[projectId];
  const activityData = activityByProject[projectId];
  const project = projects.find((p) => p._id === projectId);

  useEffect(() => {
    if (!projects.length) dispatch(fetchProjects());
    dispatch(fetchProjectAnalytics(projectId));
    dispatch(fetchProjectActivity({ projectId }));
  }, [dispatch, projectId, projects.length]);

  if (loading || !data) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight={300}>
        <CircularProgress />
      </Box>
    );
  }

  const { totals, statusDistribution, priorityDistribution, workload, overdue, weekly } = data;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-purple-600 rounded-xl p-6 text-white shadow-lg">
        <button
          onClick={() => navigate(`/projects/${projectId}`)}
          className="text-blue-200 text-sm hover:text-white mb-2 inline-flex items-center gap-1"
        >
          ← Back to board
        </button>
        <h1 className="text-2xl font-bold">{project?.title || 'Project'} — Analytics</h1>
        <p className="text-blue-100 mt-1">Task throughput, workload and health</p>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <StatCard label="Total Tasks" value={totals.total} icon="📋" color="blue" />
        <StatCard label="Open" value={totals.open} icon="🔵" color="purple" />
        <StatCard label="Done" value={totals.done} icon="✅" color="green"
          sub={`${totals.completionRate}% completion`} />
        <StatCard label="Due Soon" value={totals.dueSoon} icon="⏰" color="amber"
          sub="next 48 h" />
        <StatCard label="Overdue" value={totals.overdue} icon="🔴" color="red" />
      </div>

      {/* Completion bar */}
      <Card sx={{ borderRadius: 2 }}>
        <CardContent sx={{ p: 3 }}>
          <Box display="flex" justifyContent="space-between" mb={1}>
            <Typography fontWeight={600}>Overall Completion</Typography>
            <Typography fontWeight={700} color="primary">{totals.completionRate}%</Typography>
          </Box>
          <LinearProgress
            variant="determinate"
            value={totals.completionRate}
            sx={{ height: 10, borderRadius: 5, bgcolor: '#e5e7eb',
              '& .MuiLinearProgress-bar': { borderRadius: 5, bgcolor: '#2563eb' } }}
          />
        </CardContent>
      </Card>

      {/* Weekly throughput chart */}
      <Card sx={{ borderRadius: 2 }}>
        <CardContent sx={{ p: 3 }}>
          <Typography variant="h6" fontWeight={600} mb={2}>Weekly Throughput (last 8 weeks)</Typography>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={weekly} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} tickFormatter={(v) => v.slice(5)} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip labelFormatter={(l) => `Week of ${l}`} />
              <Legend />
              <Bar dataKey="created" name="Created" fill="#7c3aed" radius={[3, 3, 0, 0]} />
              <Bar dataKey="completed" name="Completed" fill="#059669" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Status + Priority pie charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card sx={{ borderRadius: 2 }}>
          <CardContent sx={{ p: 3 }}>
            <Typography variant="h6" fontWeight={600} mb={2}>Tasks by Status</Typography>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={statusDistribution} dataKey="count" nameKey="status"
                  cx="50%" cy="50%" outerRadius={80} label={({ status, percent }) =>
                    `${status} ${(percent * 100).toFixed(0)}%`}
                  labelLine={false}>
                  {statusDistribution.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card sx={{ borderRadius: 2 }}>
          <CardContent sx={{ p: 3 }}>
            <Typography variant="h6" fontWeight={600} mb={2}>Tasks by Priority</Typography>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={priorityDistribution} dataKey="count" nameKey="priority"
                  cx="50%" cy="50%" outerRadius={80}
                  label={({ priority, percent }) => `${priority} ${(percent * 100).toFixed(0)}%`}
                  labelLine={false}>
                  {priorityDistribution.map((entry) => (
                    <Cell key={entry.priority} fill={priorityColor(entry.priority)} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Workload table */}
      {workload && workload.length > 0 && (
        <Card sx={{ borderRadius: 2 }}>
          <CardContent sx={{ p: 3 }}>
            <Typography variant="h6" fontWeight={600} mb={2}>Member Workload</Typography>
            <div className="space-y-3">
              {workload.map((member) => (
                <div key={member._id} className="flex items-center gap-4">
                  <Avatar
                    src={member.profilePicture}
                    sx={{ width: 36, height: 36, fontSize: 14 }}
                  >
                    {(member.name || '?')[0]}
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between text-sm font-medium">
                      <span className="truncate">{member.name || member.email}</span>
                      <span className="text-gray-500 ml-4">{member.open} open</span>
                    </div>
                    <LinearProgress
                      variant="determinate"
                      value={Math.min(100, (member.open / (totals.open || 1)) * 100)}
                      sx={{ height: 6, borderRadius: 3, mt: 0.5, bgcolor: '#e5e7eb',
                        '& .MuiLinearProgress-bar': { borderRadius: 3 } }}
                    />
                  </div>
                  {member.overdue > 0 && (
                    <Chip label={`${member.overdue} overdue`} size="small"
                      sx={{ bgcolor: '#fef2f2', color: '#dc2626', fontSize: 11 }} />
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Overdue tasks */}
      {overdue && overdue.length > 0 && (
        <Card sx={{ borderRadius: 2, border: '1px solid #fca5a5' }}>
          <CardContent sx={{ p: 3 }}>
            <Typography variant="h6" fontWeight={600} color="#dc2626" mb={2}>
              ⚠️ Overdue Tasks ({overdue.length})
            </Typography>
            <div className="space-y-2">
              {overdue.map((task) => (
                <div key={task._id}
                  className="flex items-center justify-between p-3 bg-red-50 rounded-lg cursor-pointer hover:bg-red-100 transition-colors"
                  onClick={() => navigate(`/projects/${projectId}/tasks/${task._id}`)}>
                  <div>
                    <p className="font-medium text-sm text-red-900">{task.title}</p>
                    <p className="text-xs text-red-600 mt-0.5">
                      Due {new Date(task.dueDate).toLocaleDateString()}
                      {task.assignedTo ? ` · ${task.assignedTo.name}` : ''}
                    </p>
                  </div>
                  <Chip label={task.priority} size="small"
                    sx={{ bgcolor: priorityColor(task.priority), color: '#fff', fontSize: 11 }} />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Activity feed */}
      <Card sx={{ borderRadius: 2 }}>
        <CardContent sx={{ p: 3 }}>
          <Typography variant="h6" fontWeight={600} mb={2}>Project Activity</Typography>
          {activityLoading && <CircularProgress size={20} />}
          {!activityLoading && activityData && (
            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {(activityData.activities || []).length === 0 && (
                <p className="text-gray-500 text-sm text-center py-4">No activity yet</p>
              )}
              {(activityData.activities || []).map((item) => (
                <div key={item._id} className="flex items-start gap-3">
                  <Avatar
                    src={item.user?.profilePicture}
                    sx={{ width: 32, height: 32, fontSize: 12, mt: 0.25 }}
                  >
                    {(item.user?.name || '?')[0]}
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm">
                      <span className="font-medium">{item.user?.name || 'System'}</span>{' '}
                      <span className="text-gray-600">{item.description}</span>
                    </p>
                    <p className="text-xs text-gray-400 mt-0.5">{timeAgo(item.createdAt)}</p>
                  </div>
                  <span className="text-lg flex-shrink-0 mt-0.5">{activityIcon(item.type)}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Analytics;
