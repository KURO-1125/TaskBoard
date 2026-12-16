const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { getActivities, getProjectActivities } = require('../controllers/activityController');
const { requireProjectAccess } = require('../middleware/projectAccess');

// All routes are protected
router.use(auth);

// Recent activity for the current user (dashboard feed)
router.get('/user', getActivities);

// Full activity timeline for one project (member access)
router.get('/project/:projectId', requireProjectAccess('projectId'), getProjectActivities);

module.exports = router;
