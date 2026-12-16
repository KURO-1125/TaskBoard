/**
 * Extra task routes: checklist items and file attachments.
 * Mounted with mergeParams under /projects/:projectId/tasks/:taskId
 */
const express = require('express');
const router = express.Router({ mergeParams: true });
const multer = require('multer');
const auth = require('../middleware/auth');
const { requireProjectAccess } = require('../middleware/projectAccess');
const Task = require('../models/Task');
const { uploadFile, deleteFile } = require('../services/uploadService');
const { emitToProject } = require('../realtime');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: (req, file, cb) => {
    // Allow images, PDFs, common docs
    const allowed = /image\/|pdf|msword|officedocument|text\/|application\/json/;
    if (allowed.test(file.mimetype)) return cb(null, true);
    cb(new Error('File type not allowed'));
  }
});

router.use(auth, requireProjectAccess('projectId'));

const getTask = async (req, res) => {
  const task = await Task.findOne({ _id: req.params.taskId, project: req.project._id });
  if (!task) { res.status(404).json({ message: 'Task not found' }); return null; }
  return task;
};

// ─── Checklist ───────────────────────────────────────────────────────────────

// Add checklist item
router.post('/checklist', async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) return res.status(400).json({ message: 'Text is required' });
    const task = await getTask(req, res);
    if (!task) return;
    task.checklist.push({ text: text.trim() });
    await task.save();
    emitToProject(req.project._id, 'task:updated', { taskId: task._id, actorId: req.user.userId });
    res.json(task.checklist);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// Toggle checklist item
router.patch('/checklist/:itemId', async (req, res) => {
  try {
    const task = await getTask(req, res);
    if (!task) return;
    const item = task.checklist.id(req.params.itemId);
    if (!item) return res.status(404).json({ message: 'Checklist item not found' });
    item.completed = !item.completed;
    item.completedBy = item.completed ? req.user.userId : null;
    item.completedAt = item.completed ? new Date() : null;
    await task.save();
    emitToProject(req.project._id, 'task:updated', { taskId: task._id, actorId: req.user.userId });
    res.json(item);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// Update checklist item text
router.put('/checklist/:itemId', async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) return res.status(400).json({ message: 'Text is required' });
    const task = await getTask(req, res);
    if (!task) return;
    const item = task.checklist.id(req.params.itemId);
    if (!item) return res.status(404).json({ message: 'Checklist item not found' });
    item.text = text.trim();
    await task.save();
    res.json(item);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// Delete checklist item
router.delete('/checklist/:itemId', async (req, res) => {
  try {
    const task = await getTask(req, res);
    if (!task) return;
    task.checklist.pull({ _id: req.params.itemId });
    await task.save();
    emitToProject(req.project._id, 'task:updated', { taskId: task._id, actorId: req.user.userId });
    res.json({ message: 'Deleted' });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// Reorder checklist
router.put('/checklist', async (req, res) => {
  try {
    const { order } = req.body; // array of item IDs in new order
    if (!Array.isArray(order)) return res.status(400).json({ message: 'Order array required' });
    const task = await getTask(req, res);
    if (!task) return;
    const itemMap = new Map(task.checklist.map((i) => [String(i._id), i.toObject()]));
    task.checklist = order.map((id) => itemMap.get(String(id))).filter(Boolean);
    await task.save();
    res.json(task.checklist);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// ─── Attachments ─────────────────────────────────────────────────────────────

// Upload attachment(s)
router.post('/attachments', upload.array('files', 5), async (req, res) => {
  try {
    if (!req.files || !req.files.length) {
      return res.status(400).json({ message: 'No files provided' });
    }
    const task = await getTask(req, res);
    if (!task) return;

    const uploaded = await Promise.all(
      req.files.map((f) => uploadFile(f.buffer, f.originalname, f.mimetype))
    );

    uploaded.forEach((u) => {
      task.attachments.push({ ...u, uploadedBy: req.user.userId });
    });
    await task.save();
    emitToProject(req.project._id, 'task:updated', { taskId: task._id, actorId: req.user.userId });
    res.json(task.attachments);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// Delete attachment
router.delete('/attachments/:attachmentId', async (req, res) => {
  try {
    const task = await getTask(req, res);
    if (!task) return;
    const attachment = task.attachments.id(req.params.attachmentId);
    if (!attachment) return res.status(404).json({ message: 'Attachment not found' });
    await deleteFile(attachment.publicId);
    task.attachments.pull({ _id: req.params.attachmentId });
    await task.save();
    emitToProject(req.project._id, 'task:updated', { taskId: task._id, actorId: req.user.userId });
    res.json({ message: 'Deleted' });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

// ─── Labels ──────────────────────────────────────────────────────────────────

// Update labels
router.put('/labels', async (req, res) => {
  try {
    const { labels } = req.body;
    if (!Array.isArray(labels)) return res.status(400).json({ message: 'Labels must be an array' });
    const task = await getTask(req, res);
    if (!task) return;
    task.labels = [...new Set(labels.map((l) => String(l).trim()).filter(Boolean))].slice(0, 10);
    await task.save();
    emitToProject(req.project._id, 'task:updated', { taskId: task._id, actorId: req.user.userId });
    res.json(task.labels);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
});

module.exports = router;
