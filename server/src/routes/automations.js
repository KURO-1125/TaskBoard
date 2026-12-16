const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const Automation = require('../models/Automation');
const { requireAutomationAccess } = require('../middleware/automationAccess');

// All routes are protected
router.use(auth);

// Update an automation (owner only)
router.put('/:id', requireAutomationAccess({ ownerOnly: true }), async (req, res) => {
  try {
    const { automation } = req;
    const { name, description, trigger, actions, isActive } = req.body;

    if (name !== undefined && (!name || !name.trim())) {
      return res.status(400).json({ message: 'Automation name is required' });
    }
    if (name) automation.name = name.trim();
    if (description !== undefined) automation.description = description;
    if (trigger) automation.trigger = trigger;
    if (actions) automation.actions = actions;
    if (typeof isActive === 'boolean') automation.isActive = isActive;

    await automation.save();
    res.json(automation);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
});

// Delete an automation (owner only)
router.delete('/:id', requireAutomationAccess({ ownerOnly: true }), async (req, res) => {
  try {
    await req.automation.deleteOne();
    res.json({ message: 'Automation deleted successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Toggle automation status (owner only)
router.patch('/:id/toggle', requireAutomationAccess({ ownerOnly: true }), async (req, res) => {
  try {
    const { automation } = req;
    automation.isActive = !automation.isActive;
    await automation.save();
    res.json(automation);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;
