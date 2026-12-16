/* Gap features test: checklist, attachments, labels, email templates, cookie auth */
const API = 'http://localhost:5000/api';

const results = [];
const check = (name, ok, extra = '') => {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  -- ' + extra : ''}`);
};

async function api(method, path, { token, body, cookie } = {}) {
  const url = API + path;
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch {}
  return { status: res.status, data, headers: res.headers };
}

(async () => {
  const run = Date.now();
  const login = await api('POST', '/auth/dev-login', { body: { email: `gaps-${run}@test.local`, name: 'Gaps' } });
  check('login', login.status === 200);
  const A = login.data.token;

  // Cookie set on login
  const setCookie = login.headers.get('set-cookie');
  check('httpOnly access_token cookie set on login', setCookie && setCookie.includes('access_token'), `cookie: ${setCookie?.substring(0,60)}`);
  check('cookie is HttpOnly', setCookie && setCookie.includes('HttpOnly'));

  // /auth/me works via cookie (no Authorization header)
  const cookieStr = setCookie ? setCookie.split(',').map(c => c.split(';')[0]).join('; ') : '';
  const meViaCookie = await api('GET', '/auth/me', { cookie: cookieStr });
  check('/auth/me works via cookie', meViaCookie.status === 200, `status ${meViaCookie.status}`);

  // Create project + task for checklist/attachment tests
  const proj = await api('POST', '/projects', { token: A, body: { title: 'Gaps Test ' + run } });
  const pid = proj.data._id;
  const task = await api('POST', `/projects/${pid}/tasks`, { token: A, body: { title: 'Gap Task', status: 'To Do' } });
  const tid = task.data._id;
  check('create project and task', proj.status === 201 && task.status === 201);

  // --- Checklist ---
  const addItem = await api('POST', `/projects/${pid}/tasks/${tid}/checklist`, { token: A, body: { text: 'Write tests' } });
  check('add checklist item', addItem.status === 200 && addItem.data.length === 1, `count ${addItem.data.length}`);
  const itemId = addItem.data[0]._id;
  check('checklist item not completed', addItem.data[0].completed === false);

  const toggle = await api('PATCH', `/projects/${pid}/tasks/${tid}/checklist/${itemId}`, { token: A });
  check('toggle checklist item', toggle.status === 200 && toggle.data.completed === true);

  const addItem2 = await api('POST', `/projects/${pid}/tasks/${tid}/checklist`, { token: A, body: { text: 'Deploy' } });
  check('add second checklist item', addItem2.status === 200 && addItem2.data.length === 2);

  const delItem = await api('DELETE', `/projects/${pid}/tasks/${tid}/checklist/${itemId}`, { token: A });
  check('delete checklist item', delItem.status === 200);

  // Verify only 1 item left
  const taskAfter = await api('GET', `/projects/${pid}/tasks/${tid}`, { token: A });
  check('checklist has 1 item after delete', taskAfter.data.checklist?.length === 1);

  // --- Labels ---
  const setLabels = await api('PUT', `/projects/${pid}/tasks/${tid}/labels`, { token: A, body: { labels: ['bug', 'urgent', 'bug'] } });
  check('set labels (deduped)', setLabels.status === 200 && setLabels.data.length === 2, `labels: ${JSON.stringify(setLabels.data)}`);
  check('labels deduplication works', setLabels.data.length === 2);

  // --- Email templates ---
  const { invitationTemplate, taskAssignedTemplate, taskDueTemplate, commentMentionTemplate } = require('./src/services/emailTemplates');

  const inv = invitationTemplate({ inviterName: 'Alice', projectName: 'Test Project', token: 'abc123' });
  check('invitation template renders HTML', inv.html.includes('Accept Invitation') && inv.html.includes('abc123'));
  check('invitation template has proper subject', inv.subject.includes('Alice') && inv.subject.includes('Test Project'));

  const assigned = taskAssignedTemplate({ assigneeName: 'Bob', assignerName: 'Alice', taskTitle: 'Fix Bug', projectName: 'Test', taskUrl: 'http://localhost/task/1' });
  check('task-assigned template renders', assigned.html.includes('Fix Bug') && assigned.html.includes('Bob'));

  const due = taskDueTemplate({ userName: 'Bob', taskTitle: 'Deploy', projectName: 'Test', dueDate: new Date(), taskUrl: 'http://localhost/task/1', overdue: false });
  check('due-date template renders', due.html.includes('Deploy') && due.html.includes('DUE SOON'));

  const overdueEmail = taskDueTemplate({ userName: 'Bob', taskTitle: 'Deploy', projectName: 'Test', dueDate: new Date(Date.now() - 86400000), taskUrl: 'http://localhost/task/1', overdue: true });
  check('overdue template renders correctly', overdueEmail.html.includes('OVERDUE') && overdueEmail.subject.includes('⚠️'));

  const mention = commentMentionTemplate({ mentionedName: 'Bob', commenterName: 'Alice', taskTitle: 'Fix Bug', projectName: 'Test', commentText: 'Hey @Bob', taskUrl: 'http://localhost/task/1' });
  check('mention template renders', mention.html.includes('Hey @Bob') && mention.html.includes('Bob'));

  // --- Logout clears cookies ---
  const logout = await api('POST', '/auth/logout', { token: A });
  check('logout succeeds', logout.status === 200);
  const logoutCookies = logout.headers.get('set-cookie');
  check('cookies cleared on logout', logoutCookies && (logoutCookies.includes('Max-Age=0') || logoutCookies.includes('Expires=') || logoutCookies.includes('access_token=')));

  const failed = results.filter(r => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
