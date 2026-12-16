const express = require('express');
const router = express.Router();
const projectController = require('../controllers/projects');
const analyticsController = require('../controllers/analyticsController');
const auth = require('../middleware/auth');
const { requireProjectAccess, requireProjectOwner } = require('../middleware/projectAccess');
const taskRoutes = require('./taskRoutes');
const projectAutomations = require('./projectAutomations');
const taskExtras = require('./taskExtras');

// All routes are protected
router.use(auth);

// Get all projects for the current user
router.get('/', projectController.getProjects);

// Create a new project
router.post('/', projectController.createProject);

// Project-scoped routes (member access)
router.get('/:id', requireProjectAccess('id'), projectController.getProject);
router.get('/:id/analytics', requireProjectAccess('id'), analyticsController.getProjectAnalytics);

// Owner-only routes
router.put('/:id', requireProjectOwner('id'), projectController.updateProject);
router.delete('/:id', requireProjectOwner('id'), projectController.deleteProject);
router.post('/:id/invite', requireProjectOwner('id'), projectController.inviteUser);

// Task routes (nested under projects)
router.use('/:projectId/tasks', taskRoutes);

// Task extras: checklist, attachments, labels
router.use('/:projectId/tasks/:taskId', taskExtras);

// Automation routes (nested under projects)
router.use('/:projectId/automations', projectAutomations);

module.exports = router;
