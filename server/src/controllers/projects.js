const Project = require('../models/Project');
const User = require('../models/User');
const Invitation = require('../models/Invitation');
const Activity = require('../models/Activity');
const Task = require('../models/Task');
const Automation = require('../models/Automation');
const { emitToProject, emitToUser } = require('../realtime');

const asId = (v) => (v ? v.toString() : null);

// Create new project
exports.createProject = async (req, res) => {
  try {
    const { title, description, statuses } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ message: 'Project title is required' });
    }

    // The authenticated user is always the owner and first member;
    // client-supplied owner/members values are ignored for security.
    const ownerId = req.user.userId;

    const project = await Project.create({
      title: title.trim(),
      description,
      owner: ownerId,
      members: [{ user: ownerId, role: 'owner' }],
      statuses: statuses && statuses.length
        ? statuses
        : [
            { name: 'To Do', order: 0 },
            { name: 'In Progress', order: 1 },
            { name: 'Done', order: 2 }
          ]
    });

    await Activity.create({
      user: ownerId,
      project: project._id,
      type: 'project_created',
      description: `Created project "${project.title}"`
    });

    res.status(201).json(project);
  } catch (error) {
    console.error('Create project error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// List projects the user owns or is a member of
exports.getProjects = async (req, res) => {
  try {
    const projects = await Project.find({
      $or: [
        { owner: req.user.userId },
        { 'members.user': req.user.userId }
      ]
    })
      .populate('owner', 'name email profilePicture')
      .populate('members.user', 'name email profilePicture')
      .sort({ updatedAt: -1 });

    res.json(projects);
  } catch (error) {
    console.error('Get projects error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// Get one project (loaded + authorized by projectAccess middleware)
exports.getProject = async (req, res) => {
  try {
    const project = await req.project.populate([
      { path: 'owner', select: 'name email profilePicture' },
      { path: 'members.user', select: 'name email profilePicture' }
    ]);
    res.json(project);
  } catch (error) {
    console.error('Get project error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// Update project (owner only, authorized by middleware)
exports.updateProject = async (req, res) => {
  try {
    const { title, description, statuses } = req.body;
    const project = req.project;

    if (title !== undefined && (!title || !title.trim())) {
      return res.status(400).json({ message: 'Project title cannot be empty' });
    }

    if (title) project.title = title.trim();
    if (description !== undefined) project.description = description;
    if (statuses && statuses.length) {
      // Don't remove statuses that still have tasks
      const tasks = await Task.find({ project: project._id }).select('status');
      const usedStatuses = new Set(tasks.map((t) => t.status));
      const kept = statuses.filter((s) => !usedStatuses.has(s.name));
      const missing = [...usedStatuses].filter(
        (name) => !statuses.some((s) => s.name === name)
      );
      if (missing.length) {
        return res.status(400).json({
          message: `Cannot remove statuses still in use: ${missing.join(', ')}`
        });
      }
      project.statuses = statuses;
    }
    await project.save();

    await Activity.create({
      user: req.user.userId,
      project: project._id,
      type: 'project_updated',
      description: `Updated project "${project.title}"`
    });

    emitToProject(project._id, 'project:updated', { project, actorId: req.user.userId });

    res.json(project);
  } catch (error) {
    console.error('Update project error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// Delete project (owner only)
exports.deleteProject = async (req, res) => {
  try {
    const project = req.project;

    await Task.deleteMany({ project: project._id });
    await Activity.deleteMany({ project: project._id });
    await Automation.deleteMany({ project: project._id });
    await Invitation.deleteMany({ project: project._id });
    await Project.findByIdAndDelete(project._id);

    emitToProject(project._id, 'project:deleted', { projectId: project._id, actorId: req.user.userId });

    res.json({ message: 'Project deleted successfully' });
  } catch (error) {
    console.error('Delete project error:', error.message);
    res.status(500).json({ message: 'Error deleting project' });
  }
};

// Invite user to project (owner only)
exports.inviteUser = async (req, res) => {
  try {
    const { email } = req.body;
    const project = req.project;

    if (!email || !/\S+@\S+\.\S+/.test(email)) {
      return res.status(400).json({ message: 'A valid email is required' });
    }

    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) {
      return res.status(404).json({
        message: 'No account found with that email. The user must sign up first.'
      });
    }

    if (asId(project.owner) === asId(user._id) || project.members.some((m) => asId(m.user) === asId(user._id))) {
      return res.status(400).json({ message: 'User is already a member' });
    }

    const existingInvite = await Invitation.findOne({
      project: project._id,
      user: user._id,
      status: 'pending'
    });
    if (existingInvite) {
      return res.status(400).json({ message: 'User already has a pending invitation' });
    }

    await Invitation.create({
      project: project._id,
      user: user._id,
      role: 'member',
      status: 'pending'
    });

    await Activity.create({
      user: req.user.userId,
      project: project._id,
      type: 'member_invited',
      description: `Invited ${user.email} to "${project.title}"`
    });

    // Notify the invitee in realtime
    emitToUser(user._id, 'notification:new', {
      type: 'mention',
      message: `You have been invited to project "${project.title}"`,
      createdAt: new Date()
    });

    res.json({ message: 'Invitation sent successfully' });
  } catch (error) {
    console.error('Invite user error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};
