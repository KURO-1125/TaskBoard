const express = require('express');
const router = express.Router({ mergeParams: true });
const auth = require('../middleware/auth');
const Automation = require('../models/Automation');
const { requireProjectAccess } = require('../middleware/projectAccess');

// All routes are protected and nested under /projects/:projectId/automations
router.use(auth, requireProjectAccess('projectId'));

// List automations for the project
router.get('/', async (req, res) => {
  try {
    const automations = await Automation.find({ project: req.project._id })
      .populate('createdBy', 'name email profilePicture')
      .sort({ createdAt: -1 });
    res.json(automations);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Create an automation
router.post('/', async (req, res) => {
  try {
    const { name, description, trigger, actions } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Automation name is required' });
    }
    if (!trigger || !trigger.type) {
      return res.status(400).json({ message: 'Trigger with a type is required' });
    }
    if (!Array.isArray(actions) || !actions.length) {
      return res.status(400).json({ message: 'At least one action is required' });
    }

    const automation = await Automation.create({
      project: req.project._id,
      name: name.trim(),
      description,
      trigger,
      actions,
      createdBy: req.user.userId
    });

    await automation.populate('createdBy', 'name email profilePicture');
    res.status(201).json(automation);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

module.exports = router;
