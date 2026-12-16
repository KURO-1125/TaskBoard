const Project = require('../models/Project');

const asId = (v) => (v ? v.toString() : null);

const isMember = (project, userId) =>
  asId(project.owner) === userId ||
  project.members.some((m) => asId(m.user) === userId);

const isOwner = (project, userId) => asId(project.owner) === userId;

/**
 * Loads the project from the given route param (falls back to :id),
 * verifies the authenticated user is owner or member, and attaches
 * req.project. Responds 404 (missing) or 403 (not a member).
 */
const requireProjectAccess = (paramName = 'projectId') => async (req, res, next) => {
  try {
    const id = req.params[paramName] || req.params.id;
    const project = await Project.findById(id);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }
    if (!isMember(project, req.user.userId)) {
      return res.status(403).json({ message: 'Not authorized' });
    }
    req.project = project;
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Same as requireProjectAccess but only the project owner passes.
 */
const requireProjectOwner = (paramName = 'projectId') => async (req, res, next) => {
  try {
    const id = req.params[paramName] || req.params.id;
    const project = await Project.findById(id);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }
    if (!isOwner(project, req.user.userId)) {
      return res.status(403).json({ message: 'Only the project owner can do this' });
    }
    req.project = project;
    next();
  } catch (error) {
    next(error);
  }
};

module.exports = { requireProjectAccess, requireProjectOwner, isMember, isOwner };
