import React from 'react';
import { Link } from 'react-router-dom';

const icons = {
  project_created: '🗂️',
  project_updated: '✏️',
  task_created: '✅',
  task_updated: '🔄',
  task_deleted: '🗑️',
  task_status_updated: '🔀',
  comment_added: '💬',
  automation_triggered: '⚡',
  joined_project: '👤',
  member_invited: '📨'
};

const ActivityFeed = ({ activities = [], loading = false }) => {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500" />
      </div>
    );
  }

  if (!activities.length) {
    return <p className="text-center text-gray-500 py-8">No activity yet.</p>;
  }

  return (
    <ul className="space-y-3">
      {activities.map((item) => (
        <li key={item._id} className="flex items-start gap-3">
          <span className="text-lg flex-shrink-0 mt-0.5">
            {icons[item.type] || '📝'}
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-sm">
              <span className="font-medium">{item.user?.name || 'System'}</span>{' '}
              <span className="text-gray-600">{item.description}</span>
              {item.project?.title && (
                <Link
                  to={`/projects/${typeof item.project === 'object' ? item.project._id : item.project}`}
                  className="ml-1 text-blue-600 hover:underline"
                >
                  · {item.project.title}
                </Link>
              )}
            </p>
            <p className="text-xs text-gray-400 mt-0.5">
              {new Date(item.createdAt).toLocaleString()}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
};

export default ActivityFeed;
