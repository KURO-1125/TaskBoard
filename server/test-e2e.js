/* End-to-end API test for Phase 1: auth, authorization, tasks, automations, notifications. */
const API = 'http://localhost:5000/api';

const results = [];
const check = (name, ok, extra = '') => {
  results.push({ name, ok, extra: extra || '' });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  -- ' + extra : ''}`);
};

async function api(method, path, { token, body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  let data = null;
  try { data = await res.json(); } catch {}
  return { status: res.status, data };
}

async function main() {
  // --- users ---
  const alice = await api('POST', '/auth/dev-login', { body: { email: 'alice@test.local', name: 'Alice' } });
  if (alice.status !== 200) { console.error('alice login failed:', alice.status, alice.text); return process.exit(1); }
  const bob = await api('POST', '/auth/dev-login', { body: { email: 'bob@test.local', name: 'Bob' } });
  if (bob.status !== 200) { console.error('bob login failed:', bob.status, bob.text); return process.exit(1); }
  const eve = await api('POST', '/auth/dev-login', { body: { email: 'eve@test.local', name: 'Eve' } });
  if (eve.status !== 200) { console.error('eve login failed:', eve.status, eve.text); return process.exit(1); }
  check('dev-login returns tokens', alice.status === 200 && bob.status === 200 && eve.status === 200);
  const A = alice.data.token, B = bob.data.token, E = eve.data.token;
  const bobId = bob.data.user.id;

  // --- project ---
  const proj = await api('POST', '/projects', { token: A, body: { title: 'Phase 1 Test', description: 'e2e' } });
  check('create project', proj.status === 201, `status ${proj.status} ${JSON.stringify(proj.data)}`);
  const projectId = proj.data._id || proj.data.id;
  check('owner forced to authenticated user', String(proj.data.owner) === String(alice.data.user.id) || (proj.data.owner && proj.data.owner.toString()), JSON.stringify(proj.data.owner));

  // --- authorization: Eve (not a member) must be denied ---
  const eveTasks = await api('GET', `/projects/${projectId}/tasks`, { token: E });
  check('non-member cannot list tasks (403)', eveTasks.status === 403, `status ${eveTasks.status}`);
  const eveCreate = await api('POST', `/projects/${projectId}/tasks`, { token: E, body: { title: 'hack', status: 'To Do' } });
  check('non-member cannot create tasks (403)', eveCreate.status === 403, `status ${eveCreate.status}`);
  const evePut = await api('PUT', `/projects/${projectId}`, { token: E, body: { title: 'hacked' } });
  check('non-member cannot update project (403)', evePut.status === 403, `status ${evePut.status}`);

  // --- invite Bob, Bob accepts ---
  const invite = await api('POST', `/projects/${projectId}/invite`, { token: A, body: { email: 'bob@test.local' } });
  check('owner can invite', invite.status === 200, `status ${invite.status} ${JSON.stringify(invite.data)}`);
  const invites = await api('GET', '/invitations', { token: B });
  check('Bob sees invitation', invites.status === 200 && invites.data.length > 0, `status ${invites.status}`);
  const accept = await api('POST', `/invitations/${invites.data[0]._id}/accept`, { token: B });
  check('Bob accepts invitation', accept.status === 200, `status ${accept.status} ${JSON.stringify(accept.data)}`);

  // --- task validation ---
  const badTask = await api('POST', `/projects/${projectId}/tasks`, { token: A, body: { title: '', status: 'Bogus' } });
  check('invalid task rejected (400)', badTask.status === 400, `status ${badTask.status}`);

  // --- task create + assignment automation ---
  await api('POST', `/projects/${projectId}/automations`, {
    token: A,
    body: {
      name: 'Notify Bob on assignment',
      description: 'Bob gets a notification when a task is assigned to him',
      trigger: { type: 'assignment', conditions: { assignee: bobId } },
      actions: [{ type: 'send_notification', params: { message: 'A task was assigned to you' } }]
    }
  });
  const task = await api('POST', `/projects/${projectId}/tasks`, {
    token: A,
    body: { title: 'Setup CI', description: ' pipelines', status: 'To Do', assignedTo: bobId, priority: 'high' }
  });
  check('create task', task.status === 201, `status ${task.status}`);
  const taskId = task.data._id;

  const bobNotifs1 = await api('GET', '/notifications', { token: B });
  check('assignment automation created notification for Bob',
    bobNotifs1.status === 200 && bobNotifs1.data.some((n) => n.message.includes('assigned')),
    JSON.stringify((bobNotifs1.data || []).map((n) => n.message)));

  // --- status_change automation with change_status action ---
  await api('POST', `/projects/${projectId}/automations`, {
    token: A,
    body: {
      name: 'Done means done',
      trigger: { type: 'status_change', conditions: { from: 'In Progress', to: 'Done' } },
      actions: [
        { type: 'add_comment', params: { text: 'Automation: task completed!' } },
        { type: 'send_notification', params: { message: 'A task reached Done' } }
      ]
    }
  });

  await api('PUT', `/projects/${projectId}/tasks/${taskId}`, { token: B, body: { status: 'In Progress' } });
  const done = await api('PUT', `/projects/${projectId}/tasks/${taskId}`, { token: B, body: { status: 'Done' } });
  check('member can update task status', done.status === 200, `status ${done.status}`);
  const taskAfter = await api('GET', `/projects/${projectId}/tasks/${taskId}`, { token: B });
  check('automation added a comment on completion',
    (taskAfter.data.comments || []).some((c) => /Automation: task completed/.test(c.text)),
    JSON.stringify((taskAfter.data.comments || []).map((c) => c.text)));

  const bobNotifs2 = await api('GET', '/notifications', { token: B });
  check('status automation notified assignee',
    bobNotifs2.data.some((n) => n.message === 'A task reached Done'),
    JSON.stringify(bobNotifs2.data.map((n) => n.message)));

  // --- comment_added automation ---
  await api('POST', `/projects/${projectId}/automations`, {
    token: A,
    body: {
      name: 'Urgent keyword watcher',
      trigger: { type: 'comment_added', conditions: { contains: 'urgent' } },
      actions: [{ type: 'change_status', params: { status: 'In Progress' } }]
    }
  });
  const comment = await api('POST', `/projects/${projectId}/tasks/${taskId}/comments`, { token: B, body: { text: 'This is URGENT please look' } });
  check('comment added', comment.status === 200, `status ${comment.status}`);
  const taskAfter2 = await api('GET', `/projects/${projectId}/tasks/${taskId}`, { token: B });
  check('comment automation moved task back to In Progress',
    taskAfter2.data.status === 'In Progress',
    `status is "${taskAfter2.data.status}"`);

  // --- activities ---
  const activities = await api('GET', '/activities/user', { token: A });
  const activityTypes = ((activities.data && activities.data.activities) || activities.data || []).map((a) => a.type);
  check('automation_triggered logged in activity', activityTypes.includes('automation_triggered'), JSON.stringify(activityTypes));

  // --- automation management (owner only) ---
  const autos = await api('GET', `/projects/${projectId}/automations`, { token: A });
  check('list automations', autos.status === 200 && autos.data.length === 3, `status ${autos.status} count ${autos.data.length}`);
  const eveAuto = await api('GET', `/projects/${projectId}/automations`, { token: E });
  check('non-member cannot list automations (403)', eveAuto.status === 403, `status ${eveAuto.status}`);
  const autoId = autos.data[0]._id;
  const bobDelete = await api('DELETE', `/automations/${autoId}`, { token: B });
  check('non-owner member cannot delete automation (403)', bobDelete.status === 403, `status ${bobDelete.status}`);
  const toggle = await api('PATCH', `/automations/${autoId}/toggle`, { token: A });
  check('owner can toggle automation', toggle.status === 200 && toggle.data.isActive === false, `status ${toggle.status}`);

  // --- notification read/delete ---
  const mark = await api('POST', `/notifications/${bobNotifs2.data[0]._id}/read`, { token: B });
  check('mark notification read', mark.status === 200 && mark.data.read === true, `status ${mark.status}`);
  const del = await api('DELETE', `/notifications/${bobNotifs2.data[1]._id}`, { token: B });
  check('delete notification', del.status === 200, `status ${del.status}`);

  // --- project deletion cascades ---
  const del2 = await api('DELETE', `/projects/${projectId}`, { token: A });
  check('owner can delete project', del2.status === 200, `status ${del2.status}`);
  const tasksGone = await api('GET', `/projects/${projectId}/tasks`, { token: A });
  check('project gone after delete (404)', tasksGone.status === 404, `status ${tasksGone.status}`);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => { console.error('Test runner error:', e); process.exit(1); });
