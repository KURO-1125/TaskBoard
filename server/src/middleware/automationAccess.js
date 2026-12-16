const Automation = require('../models/Automation');
const Project = require('../models/Project');
const { isOwner, isMember } = require('./projectAccess');

/**
 * Loads the automation from :id, then its project, verifies the user
 * is the project owner (for write operations) or a member (read).
 * Attaches req.automation and req.project.
 */
const requireAutomationAccess = ({ ownerOnly = false } = {}) => async (req, res, next) => {
  try {
    const automation = await Automation.findById(req.params.id);
    if (!automation) {
      return res.status(404).json({ message: 'Automation not found' });
    }
    const project = await Project.findById(automation.project);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }
    const check = ownerOnly ? isOwner : isMember;
    if (!check(project, req.user.userId)) {
      return res.status(403).json({ message: ownerOnly ? 'Only the project owner can do this' : 'Not authorized' });
    }
    req.automation = automation;
    req.project = project;
    next();
  } catch (error) {
    next(error);
  }
};

module.exports = { requireAutomationAccess };
