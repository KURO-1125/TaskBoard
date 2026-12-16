/* Standalone scheduler test: connects to Mongo directly, creates a due task
   plus a due_date automation, runs one scheduler pass, and verifies the
   reminder notification and the automation both fired. */
require('dotenv').config();
const mongoose = require('mongoose');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/taskboard-pro';

(async () => {
  await mongoose.connect(MONGODB_URI);
  const User = require('./src/models/User');
  const Project = require('./src/models/Project');
  const Task = require('./src/models/Task');
  const Automation = require('./src/models/Automation');
  const Notification = require('./src/models/Notification');
  const { runDueDateChecks } = require('./src/services/scheduler');

  const run = Date.now();
  const user = await User.create({
    email: `sched-${run}@test.local`,
    name: 'Scheduler Test',
    firebaseUid: 'dev-sched-' + run
  });
  const project = await Project.create({
    title: 'Sched Project ' + run,
    owner: user._id,
    members: [{ user: user._id, role: 'owner' }]
  });

  // Task due in 1 hour, unassigned (reminder goes to creator)
  const task = await Task.create({
    title: 'Sched due task',
    status: 'To Do',
    project: project._id,
    createdBy: user._id,
    dueDate: new Date(Date.now() + 3600000)
  });

  // due_date automation: escalate to In Progress
  await Automation.create({
    project: project._id,
    name: 'Escalate due tasks',
    trigger: { type: 'due_date', conditions: {} },
    actions: [{ type: 'change_status', params: { status: 'In Progress' } }],
    createdBy: user._id
  });

  const result = await runDueDateChecks();
  const reminded = result.reminded.find((r) => r.taskId === String(task._id));
  const after = await Task.findById(task._id);
  const notifs = await Notification.find({ recipient: user._id, task: task._id });

  let ok = true;
  if (!reminded) { console.log('FAIL no reminder for task:', JSON.stringify(result.reminded)); ok = false; }
  else console.log('PASS reminder recorded (overdue=' + reminded.overdue + ')');
  if (after.status !== 'In Progress') { console.log('FAIL automation did not change status, status=' + after.status); ok = false; }
  else console.log('PASS due_date automation moved task to In Progress');
  if (!notifs.length) { console.log('FAIL no notification rows'); ok = false; }
  else console.log('PASS notification created: ' + notifs[0].message);
  if (after.dueReminderSentAt == null) { console.log('FAIL dueReminderSentAt not set'); ok = false; }
  else console.log('PASS dueReminderSentAt set');

  // Second pass should not re-remind
  const result2 = await runDueDateChecks();
  const remindedAgain = result2.reminded.find((r) => r.taskId === String(task._id));
  if (remindedAgain) { console.log('FAIL re-reminded on second pass'); ok = false; }
  else console.log('PASS no duplicate reminder on second pass');

  // cleanup
  await Task.deleteOne({ _id: task._id });
  await Automation.deleteMany({ project: project._id });
  await Notification.deleteMany({ task: task._id });
  await Project.deleteOne({ _id: project._id });
  await User.deleteOne({ _id: user._id });

  await mongoose.disconnect();
  process.exit(ok ? 0 : 1);
})().catch(async (e) => {
  console.error('Scheduler test error:', e);
  try { await mongoose.disconnect(); } catch {}
  process.exit(1);
});
