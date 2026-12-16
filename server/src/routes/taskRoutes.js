const express = require('express');
const router = express.Router({ mergeParams: true });
const auth = require('../middleware/auth');
const { requireProjectAccess } = require('../middleware/projectAccess');
const taskController = require('../controllers/taskController');

// All routes are protected and nested under /projects/:projectId/tasks
router.use(auth, requireProjectAccess('projectId'));

router.get('/', taskController.getTasks);
router.post('/', taskController.createTask);
router.get('/:taskId', taskController.getTask);
router.put('/:taskId', taskController.updateTask);
router.delete('/:taskId', taskController.deleteTask);
router.post('/:taskId/comments', taskController.addComment);

module.exports = router;
