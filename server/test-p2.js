/* Phase 2 tests: search, search routes, pagination, email sending */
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
  const alice = await api('POST', '/auth/dev-login', { body: { email: 'p2-alice@test.local', name: 'Alice' } });
  if (alice.status !== 200) { console.error('alice p2 login failed:', alice.status, alice.text); return process.exit(1); }
  const bob = await api('POST', '/auth/dev-login', { body: { email: 'p2-bob@test.local', name: 'Bob' } });
  if (bob.status !== 200) { console.error('bob p2 login failed:', bob.status, bob.text); return process.exit(1); }
  check('dev-login p2', alice.status === 200 && bob.status === 200);
  const A = alice.data.token;

  // Create project and tasks
  const proj = await api('POST', '/projects', { token: A, body: { title: 'Phase2', description: 'Search tests' } });
  const pid = proj.data._id;
  check('create p2 project', proj.status === 201);

  const t1 = await api('POST', `/projects/${pid}/tasks`, {
    token: A,
    body: { title: 'Fix login bug', description: '401 on Google login', status: 'To Do' }
  });
  const t2 = await api('POST', `/projects/${pid}/tasks`, {
    token: A,
    body: { title: 'Update README', description: 'Add search docs', status: 'In Progress' }
  });
  const t3 = await api('POST', `/projects/${pid}/tasks`, {
    token: A,
    body: { title: 'Deploy to prod', description: 'Run migrations', status: 'Done', priority: 'high' }
  });
  check('create p2 tasks', t1.status === 201 && t2.status === 201 && t3.status === 201);

  // --- Search ---
  const s1 = await api('GET', '/search?q=bug', { token: A });
  if (s1.status !== 200) return console.log('Search status:', s1.status, JSON.stringify(s1.data));
  check('search by keyword', s1.data && s1.data.projects && s1.data.projects.length > 0 && s1.data.tasks && s1.data.tasks.length >= 1, `count ${s1.data.tasks.length}`);

  const s2 = await api('GET', '/search?q=login', { token: A });
  check('search across description', s2.status === 200 && s2.data && s2.data.tasks && s2.data.tasks.length > 0, JSON.stringify(s2.data.tasks.map((t) => t.title)));

  const s3 = await api('GET', '/search?q=Deploy', { token: A });
  check('search uppercase insensitive', s3.status === 200 && s3.data && s3.data.tasks && s3.data.tasks.length >= 1);

  // Pagination on /tasks (all tasks for user)
  const p1 = await api('GET', '/tasks?limit=2', { token: A });
  if (p1.status !== 200) return console.log('Pagination status:', p1.status, JSON.stringify(p1.data));
  check('pagination limit', p1.data.tasks && p1.data.tasks.length <= 2 && p1.data.total >= 3);

  const p2 = await api('GET', '/tasks?limit=2&skip=2', { token: A });
  check('pagination skip', p2.status === 200 && p2.data.tasks && p2.data.tasks.length <= 2);

  const p3 = await api('GET', '/tasks?status=Done&limit=10', { token: A });
  check('filter by status', p3.status === 200 && p3.data.tasks && p3.data.tasks.every((t) => t.status === 'Done'));

  const p4 = await api('GET', '/tasks?priority=high&limit=10', { token: A });
  check('filter by priority', p4.status === 200 && p4.data.tasks && p4.data.tasks.every((t) => t.priority === 'high'));

  // Email sending (dev mode logs to console)
  const res = await api('POST', '/auth/dev-login', { body: { email: 'p2-invitee@test.local', name: 'Invitee' } });
  const I = res.data.token;
  const proj2 = await api('POST', '/projects', { token: I, body: { title: 'Invite Test' } });
  const pid2 = proj2.data._id;
  const inv = await api('POST', '/invitations/project/' + pid2 + '/invite', {
    token: I,
    body: { email: 'p2-alice@test.local' }
  });
  check('send invitation (email)', inv.status === 200, JSON.stringify(inv.data));

  const invites = await api('GET', '/invitations', { token: A });
  check('bob sees invite', invites.status === 200 && invites.data.length > 0);
  const accept = await api('POST', '/invitations/' + invites.data[0]._id + '/accept', { token: A });
  check('accept invitation', accept.status === 200, JSON.stringify(accept.data));

  const notifs = await api('GET', '/notifications', { token: A });
  console.log('alice notifications:', JSON.stringify(notifs.data || [], null, 2));
  if (notifs.status !== 200) { console.log('notifications status:', notifs.status, notifs.data); }
  check('notification created', notifs.status === 200 && notifs.data && notifs.data.length > 0 && notifs.data.some((n) => n.message && (n.message.includes('joined') || n.message.includes('invited'))));

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => { console.error('Test runner error:', e); process.exit(1); });
