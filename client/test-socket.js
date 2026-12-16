/* Realtime test: Bob listens on the socket while Alice triggers an automation. */
const { io } = require('socket.io-client');
const API = 'http://localhost:5000';

const api = async (method, path, { token, body } = {}) => {
  const res = await fetch(API + '/api' + path, {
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
};

(async () => {
  const alice = await api('POST', '/auth/dev-login', { body: { email: 'rt-alice@test.local', name: 'Alice' } });
  const bob = await api('POST', '/auth/dev-login', { body: { email: 'rt-bob@test.local', name: 'Bob' } });
  const A = alice.data.token, B = bob.data.token;
  const bobId = bob.data.user.id;

  // Bob joins a socket with his token
  const socket = io(API, { auth: { token: B } });
  const received = [];
  socket.on('notification:new', (n) => received.push({ kind: 'notification', msg: n.message }));
  socket.on('task:updated', (p) => received.push({ kind: 'task:updated', actor: p.actorId && 'other' }));

  // Alice creates project + task, invites Bob, Bob accepts
  const proj = await api('POST', '/projects', { token: A, body: { title: 'RT Test' } });
  const projectId = proj.data._id;
  await api('POST', `/projects/${projectId}/invite`, { token: A, body: { email: 'rt-bob@test.local' } });
  const invites = await api('GET', '/invitations', { token: B });
  await api('POST', `/invitations/${invites.data[0]._id}/accept`, { token: B });

  // assignment automation
  await api('POST', `/projects/${projectId}/automations`, {
    token: A,
    body: {
      name: 'RT assignment notify',
      trigger: { type: 'assignment', conditions: { assignee: bobId } },
      actions: [{ type: 'send_notification', params: { message: 'RT: task assigned to you' } }]
    }
  });

  // Bob's socket joins the project room
  socket.emit('join-project', projectId);
  await new Promise((r) => setTimeout(r, 300));

  const task = await api('POST', `/projects/${projectId}/tasks`, {
    token: A,
    body: { title: 'RT task', status: 'To Do', assignedTo: bobId }
  });
  console.log('task created:', task.status);

  await api('PUT', `/projects/${projectId}/tasks/${task.data._id}`, { token: A, body: { status: 'In Progress' } });

  // Wait for events
  await new Promise((r) => setTimeout(r, 1500));

  const hasNotification = received.some((e) => e.kind === 'notification' && /RT: task assigned/.test(e.msg));
  const hasTaskUpdate = received.some((e) => e.kind === 'task:updated');
  console.log('events received:', JSON.stringify(received, null, 2));
  console.log(hasNotification ? 'PASS realtime notification delivered' : 'FAIL no realtime notification');
  console.log(hasTaskUpdate ? 'PASS realtime task:updated delivered' : 'FAIL no realtime task:updated');

  socket.disconnect();
  process.exit(hasNotification && hasTaskUpdate ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
