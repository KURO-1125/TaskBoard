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
  const alice = await api('POST', '/auth/dev-login', { body: { email: 'acc-alice@test.local', name: 'Alice' } });
  const bob = await api('POST', '/auth/dev-login', { body: { email: 'acc-bob@test.local', name: 'Bob' } });
  if (alice.status !== 200 || bob.status !== 200) {
    console.log('Login failed:', alice.status, bob.status);
    process.exit(1);
  }

  const proj = await api('POST', '/projects', { token: alice.data.token, body: { title: 'Accept Test' } });
  if (proj.status !== 201) { console.log('Project creation failed:', proj.status); process.exit(1); }

  const invite = await api('POST', '/invitations/project/' + proj.data._id + '/invite', {
    token: alice.data.token,
    body: { email: 'acc-bob@test.local' }
  });
  console.log('Invite status:', invite.status, JSON.stringify(invite.data));

  const invites = await api('GET', '/invitations', { token: bob.data.token });
  console.log('Invites status:', invites.status, JSON.stringify(invites.data));

  if (invites.data && invites.data.length > 0) {
    const accept = await api('POST', '/invitations/' + invites.data[0]._id + '/accept', {
      token: bob.data.token
    });
    console.log('Accept status:', accept.status, accept.text.substring(0, 300));
  }

  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
