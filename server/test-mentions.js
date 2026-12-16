/* @mention test: Alice invites Bob, then @mentions Bob in a comment. */
const API = 'http://localhost:5000/api';

async function api(method, path, { token, body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch {}
  return { status: res.status, data, text };
}

(async () => {
  const run = Date.now();
  const alice = await api('POST', '/auth/dev-login', { body: { email: `m-alice-${run}@test.local`, name: 'Alice' } });
  const bob = await api('POST', '/auth/dev-login', { body: { email: `m-bob-${run}@test.local`, name: 'Bob' } });
  const A = alice.data.token, B = bob.data.token;

  const proj = await api('POST', '/projects', { token: A, body: { title: 'Mention Test ' + run } });
  const pid = proj.data._id;

  await api('POST', '/invitations/project/' + pid + '/invite', { token: A, body: { email: `m-bob-${run}@test.local` } });
  const invites = await api('GET', '/invitations', { token: B });
  await api('POST', '/invitations/' + invites.data[0]._id + '/accept', { token: B });

  const task = await api('POST', `/projects/${pid}/tasks`, {
    token: A, body: { title: 'Mention task ' + run, status: 'To Do' }
  });
  const taskId = task.data._id;

  // Bob's notifications before
  const before = await api('GET', '/notifications', { token: B });
  const beforeCount = (before.data || []).length;

  // Alice mentions Bob
  const comment = await api('POST', `/projects/${pid}/tasks/${taskId}/comments`, {
    token: A, body: { text: 'hey @Bob can you review this?' }
  });
  if (comment.status !== 200) { console.log('FAIL comment failed', comment.status, comment.text); process.exit(1); }

  const after = await api('GET', '/notifications', { token: B });
  const mention = (after.data || []).find((n) => n.type === 'mention' && /mentioned/.test(n.message));
  console.log(mention ? 'PASS mention notification created: ' + mention.message
                      : 'FAIL no mention notification. Bob has: ' + JSON.stringify((after.data || []).map(n => n.message)));

  // Non-mention comment should NOT create a mention notification
  await api('POST', `/projects/${pid}/tasks/${taskId}/comments`, {
    token: A, body: { text: 'just a normal comment' }
  });
  const after2 = await api('GET', '/notifications', { token: B });
  const mentionCount = (after2.data || []).filter((n) => n.type === 'mention').length;
  console.log('bob notifications:', JSON.stringify((after2.data || []).map((n) => n.type + ': ' + n.message), null, 2));
  console.log(mentionCount === 1 ? 'PASS no false mention' : 'FAIL mention count is ' + mentionCount);

  process.exit(mention && mentionCount === 1 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
