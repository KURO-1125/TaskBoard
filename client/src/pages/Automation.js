import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  fetchAutomations,
  createAutomation,
  deleteAutomation,
  updateAutomationInPlace
} from '../store/slices/automationSlice';
import { fetchProjects } from '../store/slices/projectSlice';
import { toast } from 'react-toastify';
import { Add, Delete, PowerSettingsNew } from '@mui/icons-material';
import axiosInstance from '../utils/axios';

const TRIGGER_TYPES = [
  { value: 'status_change', label: 'Status Change' },
  { value: 'assignment', label: 'Task Assigned' },
  { value: 'comment_added', label: 'Comment Added' },
  { value: 'due_date', label: 'Due Date Approaching' }
];

const ACTION_TYPES = [
  { value: 'change_status', label: 'Change Status' },
  { value: 'assign_user', label: 'Assign User' },
  { value: 'add_comment', label: 'Add Comment' },
  { value: 'send_notification', label: 'Send Notification' },
  { value: 'assign_badge', label: 'Assign Badge' }
];

const EMPTY_RULE = {
  name: '',
  description: '',
  trigger: { type: 'status_change', conditions: {} },
  actions: [{ type: 'change_status', params: {} }]
};

const Automation = () => {
  const { id: projectId } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { automations, loading } = useSelector((s) => s.automations);
  const { projects } = useSelector((s) => s.projects);
  const project = projects.find((p) => p._id === projectId);

  const [showModal, setShowModal] = useState(false);
  const [rule, setRule] = useState(EMPTY_RULE);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!projects.length) dispatch(fetchProjects());
    if (projectId) dispatch(fetchAutomations(projectId));
  }, [dispatch, projectId, projects.length]);

  const statusNames = project?.statuses?.map((s) => s.name) || ['To Do', 'In Progress', 'Done'];
  const members = project?.members || [];

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await dispatch(createAutomation({ projectId, automationData: rule })).unwrap();
      toast.success('Automation created');
      setShowModal(false);
      setRule(EMPTY_RULE);
    } catch (err) {
      toast.error(err?.message || 'Failed to create automation');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this automation?')) return;
    try {
      await dispatch(deleteAutomation(id)).unwrap();
      toast.success('Automation deleted');
    } catch {
      toast.error('Failed to delete automation');
    }
  };

  const handleToggle = async (automation) => {
    try {
      const res = await axiosInstance.patch(`/automations/${automation._id}/toggle`);
      dispatch(updateAutomationInPlace(res.data));
      toast.info(`Automation ${res.data.isActive ? 'enabled' : 'disabled'}`);
    } catch {
      toast.error('Failed to toggle automation');
    }
  };

  const setCondition = (key, value) => {
    setRule((r) => ({ ...r, trigger: { ...r.trigger, conditions: { ...r.trigger.conditions, [key]: value } } }));
  };

  const setActionParam = (idx, key, value) => {
    setRule((r) => {
      const actions = [...r.actions];
      actions[idx] = { ...actions[idx], params: { ...actions[idx].params, [key]: value } };
      return { ...r, actions };
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-purple-600 rounded-xl p-6 text-white shadow-lg">
        <button onClick={() => navigate(`/projects/${projectId}`)} className="text-blue-200 text-sm hover:text-white mb-2">← Back to board</button>
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold">Automations</h1>
            <p className="text-blue-100 mt-1">{project?.title}</p>
          </div>
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center px-4 py-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-colors"
          >
            <Add className="h-5 w-5 mr-2" />
            New Rule
          </button>
        </div>
      </div>

      {/* Rules list */}
      {automations.length === 0 ? (
        <div className="text-center py-16 text-gray-500">
          <p className="text-lg font-medium">No automation rules yet</p>
          <p className="text-sm mt-1">Create a rule to automate repetitive actions</p>
        </div>
      ) : (
        <div className="space-y-4">
          {automations.map((auto) => (
            <div key={auto._id} className="bg-white dark:bg-gray-900 rounded-xl p-5 shadow border border-gray-100 dark:border-gray-800">
              <div className="flex items-start justify-between">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className={`inline-block w-2 h-2 rounded-full ${auto.isActive ? 'bg-green-500' : 'bg-gray-400'}`} />
                    <h3 className="font-semibold text-gray-900 dark:text-white">{auto.name}</h3>
                  </div>
                  {auto.description && <p className="text-sm text-gray-500 mt-0.5">{auto.description}</p>}
                  <div className="flex flex-wrap gap-2 mt-2">
                    <span className="text-xs bg-blue-50 text-blue-700 px-2 py-1 rounded">
                      ⚡ {TRIGGER_TYPES.find((t) => t.value === auto.trigger?.type)?.label || auto.trigger?.type}
                    </span>
                    {(auto.actions || []).map((a, i) => (
                      <span key={i} className="text-xs bg-purple-50 text-purple-700 px-2 py-1 rounded">
                        → {ACTION_TYPES.find((t) => t.value === a.type)?.label || a.type}
                      </span>
                    ))}
                    {auto.triggerCount > 0 && (
                      <span className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">
                        Fired {auto.triggerCount}×
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 ml-4">
                  <button onClick={() => handleToggle(auto)} title={auto.isActive ? 'Disable' : 'Enable'}
                    className={`p-1.5 rounded-lg ${auto.isActive ? 'text-green-600 hover:bg-green-50' : 'text-gray-400 hover:bg-gray-50'}`}>
                    <PowerSettingsNew className="h-5 w-5" />
                  </button>
                  <button onClick={() => handleDelete(auto._id)} className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg">
                    <Delete className="h-5 w-5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-gray-900 rounded-xl p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">New Automation Rule</h2>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Rule Name *</label>
                <input required value={rule.name}
                  onChange={(e) => setRule({ ...rule, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                  placeholder="e.g. Notify on completion" />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Description</label>
                <input value={rule.description || ''}
                  onChange={(e) => setRule({ ...rule, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                  placeholder="Optional description" />
              </div>

              {/* Trigger */}
              <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-3">
                <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">⚡ Trigger</p>
                <select value={rule.trigger.type}
                  onChange={(e) => setRule({ ...rule, trigger: { type: e.target.value, conditions: {} } })}
                  className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white">
                  {TRIGGER_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>

                {rule.trigger.type === 'status_change' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs text-gray-500">From (blank = any)</label>
                      <select value={rule.trigger.conditions.from || ''}
                        onChange={(e) => setCondition('from', e.target.value)}
                        className="w-full px-2 py-1.5 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm">
                        <option value="">Any</option>
                        {statusNames.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-gray-500">To (blank = any)</label>
                      <select value={rule.trigger.conditions.to || ''}
                        onChange={(e) => setCondition('to', e.target.value)}
                        className="w-full px-2 py-1.5 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm">
                        <option value="">Any</option>
                        {statusNames.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </div>
                  </div>
                )}

                {rule.trigger.type === 'assignment' && (
                  <div>
                    <label className="text-xs text-gray-500">Assignee (blank = any)</label>
                    <select value={rule.trigger.conditions.assignee || ''}
                      onChange={(e) => setCondition('assignee', e.target.value)}
                      className="w-full px-2 py-1.5 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm">
                      <option value="">Any member</option>
                      {members.map((m) => (
                        <option key={m.user._id || m.user} value={m.user._id || m.user}>
                          {m.user.name || m.user.email || m.user}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {rule.trigger.type === 'comment_added' && (
                  <div>
                    <label className="text-xs text-gray-500">Comment contains (blank = any)</label>
                    <input value={rule.trigger.conditions.contains || ''}
                      onChange={(e) => setCondition('contains', e.target.value)}
                      placeholder="e.g. urgent"
                      className="w-full px-2 py-1.5 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm" />
                  </div>
                )}

                {rule.trigger.type === 'due_date' && (
                  <div>
                    <label className="text-xs text-gray-500">Within hours</label>
                    <input type="number" min="1"
                      value={rule.trigger.conditions.withinHours || 24}
                      onChange={(e) => setCondition('withinHours', Number(e.target.value))}
                      className="w-full px-2 py-1.5 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm" />
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">→ Actions</p>
                  <button type="button"
                    onClick={() => setRule((r) => ({ ...r, actions: [...r.actions, { type: 'send_notification', params: {} }] }))}
                    className="text-xs text-blue-600 hover:underline">+ Add action</button>
                </div>

                {rule.actions.map((action, idx) => (
                  <div key={idx} className="space-y-2 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                    <div className="flex items-center gap-2">
                      <select value={action.type}
                        onChange={(e) => {
                          const actions = [...rule.actions];
                          actions[idx] = { type: e.target.value, params: {} };
                          setRule({ ...rule, actions });
                        }}
                        className="flex-1 px-2 py-1.5 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm">
                        {ACTION_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                      </select>
                      {rule.actions.length > 1 && (
                        <button type="button"
                          onClick={() => setRule((r) => ({ ...r, actions: r.actions.filter((_, i) => i !== idx) }))}
                          className="text-red-500 text-xs hover:underline">Remove</button>
                      )}
                    </div>

                    {action.type === 'change_status' && (
                      <select value={action.params.status || ''}
                        onChange={(e) => setActionParam(idx, 'status', e.target.value)}
                        className="w-full px-2 py-1.5 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm">
                        <option value="">Select status</option>
                        {statusNames.map((s) => <option key={s} value={s}>{s}</option>)}
                      </select>
                    )}

                    {action.type === 'assign_user' && (
                      <select value={action.params.userId || ''}
                        onChange={(e) => setActionParam(idx, 'userId', e.target.value)}
                        className="w-full px-2 py-1.5 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm">
                        <option value="">Select member</option>
                        {members.map((m) => (
                          <option key={m.user._id || m.user} value={m.user._id || m.user}>
                            {m.user.name || m.user.email || m.user}
                          </option>
                        ))}
                      </select>
                    )}

                    {(action.type === 'add_comment' || action.type === 'send_notification') && (
                      <input
                        value={action.type === 'add_comment' ? (action.params.text || '') : (action.params.message || '')}
                        onChange={(e) => setActionParam(idx, action.type === 'add_comment' ? 'text' : 'message', e.target.value)}
                        placeholder={action.type === 'add_comment' ? 'Comment text…' : 'Notification message…'}
                        className="w-full px-2 py-1.5 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm" />
                    )}

                    {action.type === 'assign_badge' && (
                      <input value={action.params.badge || ''}
                        onChange={(e) => setActionParam(idx, 'badge', e.target.value)}
                        placeholder="Badge name e.g. 🏆 Top Performer"
                        className="w-full px-2 py-1.5 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm" />
                    )}
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => { setShowModal(false); setRule(EMPTY_RULE); }}
                  className="px-4 py-2 text-sm text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white">
                  Cancel
                </button>
                <button type="submit" disabled={saving}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-60">
                  {saving ? 'Saving…' : 'Create Rule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Automation;
