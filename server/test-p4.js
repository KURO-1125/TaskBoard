/* Phase 4 tests: security headers, rate limiting, refresh tokens, health endpoint, validation. */
const API = 'http://localhost:5000';

const results = [];
const check = (name, ok, extra = '') => {
  results.push({ name, ok, extra: extra || '' });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  -- ' + extra : ''}`);
};

async function api(method, path, { token, body, headers: extraHeaders } = {}) {
  const url = path.startsWith('/health') ? API + path : API + '/api' + path;
  const res = await fetch(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(extraHeaders || {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch {}
  return { status: res.status, data, text, headers: res.headers };
}

async function main() {
  const run = Date.now();

  // --- Health endpoint ---
  const health = await api('GET', '/health');
  check('health endpoint exists', health.status === 200, `status ${health.status}`);
  check('health returns db status', health.data && health.data.db === 'connected', JSON.stringify(health.data));
  check('health returns uptime', typeof health.data?.uptime === 'number');

  // --- Security headers (Helmet) ---
  const h = health.headers;
  check('X-Content-Type-Options header', h.get('x-content-type-options') === 'nosniff', h.get('x-content-type-options'));
  check('X-Frame-Options or CSP present', !!(h.get('x-frame-options') || h.get('content-security-policy')));
  check('no X-Powered-By', !h.get('x-powered-by'), h.get('x-powered-by'));

  // --- Validation ---
  const badEmail = await api('POST', '/auth/dev-login', { body: { email: 'not-an-email', name: 'T' } });
  check('invalid email rejected (400)', badEmail.status === 400, `status ${badEmail.status} ${JSON.stringify(badEmail.data)}`);
  const noEmail = await api('POST', '/auth/dev-login', { body: { name: 'T' } });
  check('missing email rejected (400)', noEmail.status === 400, `status ${noEmail.status}`);

  // --- Refresh token flow ---
  const login = await api('POST', '/auth/dev-login', { body: { email: `p4-${run}@test.local`, name: 'P4' } });
  check('login succeeds', login.status === 200, `status ${login.status}`);
  const accessToken = login.data?.token;
  const refreshTok = login.data?.refreshToken;
  check('login returns refreshToken', !!refreshTok, `has refresh: ${!!refreshTok}`);

  // Use access token
  const me = await api('GET', '/auth/me', { token: accessToken });
  check('/auth/me works with access token', me.status === 200, `status ${me.status}`);

  // Refresh the access token
  const refreshRes = await api('POST', '/auth/refresh', { body: { refreshToken: refreshTok } });
  check('refresh endpoint returns new tokens', refreshRes.status === 200 && !!refreshRes.data?.token, `status ${refreshRes.status}`);
  const newAccess = refreshRes.data?.token;
  const newRefresh = refreshRes.data?.refreshToken;
  check('refresh returns new refreshToken', !!newRefresh, `has: ${!!newRefresh}`);
  check('new refreshToken differs from old', newRefresh !== refreshTok);

  // Old refresh token is now invalid (rotation)
  const reuse = await api('POST', '/auth/refresh', { body: { refreshToken: refreshTok } });
  check('reused refresh token is rejected (401)', reuse.status === 401, `status ${reuse.status}`);

  // New access token still works
  const me2 = await api('GET', '/auth/me', { token: newAccess });
  check('/auth/me works with refreshed access token', me2.status === 200, `status ${me2.status}`);

  // Logout revokes all tokens
  const logoutRes = await api('POST', '/auth/logout', { token: newAccess });
  check('logout succeeds', logoutRes.status === 200, `status ${logoutRes.status}`);
  const refreshAfterLogout = await api('POST', '/auth/refresh', { body: { refreshToken: newRefresh } });
  check('refresh after logout is rejected (401)', refreshAfterLogout.status === 401, `status ${refreshAfterLogout.status}`);

  // --- Mongo sanitisation ---
  // A malicious $gt operator in body should be stripped, not cause a 500
  const injected = await api('POST', '/auth/dev-login', { body: { email: { $gt: '' }, name: 'hack' } });
  check('Mongo operator in body does not 500', injected.status !== 500, `status ${injected.status}`);

  // --- CORS ---
  const badOrigin = await api('GET', '/auth/me', { headers: { Origin: 'https://evil.example.com' } });
  // The response will be 401 (no token) but importantly the server should not reflect the bad origin
  const allowedOrigin = badOrigin.headers.get('access-control-allow-origin');
  check('bad origin not reflected in CORS header', allowedOrigin !== 'https://evil.example.com',
    `allow-origin: ${allowedOrigin}`);

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((e) => { console.error('Test runner error:', e); process.exit(1); });
