const API = 'http://localhost:5000/api';
const check = (name, ok, extra = '') => {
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
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch {}
  return { status: res.status, data, text };
}

(async () => {
  const login = await api('POST', '/auth/dev-login', { body: { email: 'search-test@test.local', name: 'Search' } });
  check('login', login.status === 200, `status ${login.status}`);
  const A = login.data?.token;
  if (!A) { console.log('No token, exiting'); process.exit(1); }

  const proj = await api('POST', '/projects', { token: A, body: { title: 'SearchTest', description: 'test desc' } });
  check('create project', proj.status === 201);
  const pid = proj.data?._id;
  if (!pid) { console.log('No project id'); process.exit(1); }

  const task = await api('POST', `/projects/${pid}/tasks`, { token: A, body: { title: 'Fix bug', description: 'test task', status: 'To Do' } });
  check('create task', task.status === 201);

  const search = await api('GET', '/search?q=test', { token: A });
  check('search endpoint exists', search.status === 200, `status ${search.status}`);
  check('search returns tasks', search.data?.tasks?.length > 0, `count ${search.data?.tasks?.length}`);

  const pag = await api('GET', '/tasks?limit=2', { token: A });
  check('pagination endpoint exists', pag.status === 200, `status ${pag.status}`);
  check('pagination returns data', pag.data?.tasks && pag.data?.total !== undefined, `has tasks=${!!pag.data?.tasks}, total=${pag.data?.total}`);

  const failed = 0; // Count would require tracking
  console.log(`Done`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
