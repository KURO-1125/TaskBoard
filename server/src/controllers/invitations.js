const Invitation = require('../models/Invitation');
const Project = require('../models/Project');
const User = require('../models/User');
const Activity = require('../models/Activity');
const Notification = require('../models/Notification');
const { sendInvitation } = require('../services/emailService');
const { emitToUser } = require('../realtime');

// Get all pending invitations for the current user
exports.getInvitations = async (req, res) => {
  try {
    const invitations = await Invitation.find({ user: req.user.userId, status: 'pending' })
      .populate('project', 'title description')
      .sort({ createdAt: -1 });
    res.json(invitations);
  } catch (error) {
    console.error('Get invitations error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// Accept an invitation
exports.acceptInvitation = async (req, res) => {
  try {
    const invitation = await Invitation.findOne({ _id: req.params.id, user: req.user.userId, status: 'pending' });
    if (!invitation) {
      return res.status(404).json({ message: 'Invitation not found' });
    }
    // Add user to project members
    const project = await Project.findById(invitation.project);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }
    if (!project.members.some(member => member.user.toString() === req.user.userId)) {
      project.members.push({ user: req.user.userId, role: invitation.role || 'member' });
      await project.save();
    }
    invitation.status = 'accepted';
    await invitation.save();
    await Activity.create({
      user: req.user.userId,
      project: project._id,
      type: 'joined_project',
      description: `Joined project "${project.title}"`
    });
    // Resolve the joiner's name for readable messages
    const joiner = await User.findById(req.user.userId).select('name email');
    const joinerName = (joiner && (joiner.name || joiner.email)) || 'A new member';
    // Notify the project owner that someone joined
    await Notification.create({
      recipient: project.owner,
      project: project._id,
      type: 'member_joined',
      message: `${joinerName} joined your project "${project.title}"`
    });
    emitToUser(project.owner, 'notification:new', {
      type: 'member_joined',
      message: `${joinerName} joined your project "${project.title}"`
    });
    // Confirm to the joiner
    await Notification.create({
      recipient: req.user.userId,
      project: project._id,
      type: 'joined_project',
      message: `You joined project "${project.title}"`
    });
    emitToUser(req.user.userId, 'notification:new', {
      type: 'joined_project',
      message: `You joined project "${project.title}"`
    });
    res.json({ message: 'Invitation accepted' });
  } catch (error) {
    console.error('Accept invitation error:', error.message, error.stack);
    res.status(500).json({ message: 'Server error' });
  }
};

// Decline an invitation
exports.declineInvitation = async (req, res) => {
  try {
    const invitation = await Invitation.findOne({ _id: req.params.id, user: req.user.userId, status: 'pending' });
    if (!invitation) {
      return res.status(404).json({ message: 'Invitation not found' });
    }
    invitation.status = 'declined';
    await invitation.save();
    await Activity.create({
      user: req.user.userId,
      project: invitation.project,
      type: 'joined_project',
      description: `Declined an invitation`
    });
    res.json({ message: 'Invitation declined' });
  } catch (error) {
    console.error('Decline invitation error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// Invite user with email (now sends actual email if configured)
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

    if (project.owner.toString() === user._id.toString() || project.members.some((m) => m.user.toString() === user._id.toString())) {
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

    // Create invitation with a unique token
    const inviteToken = require('crypto').randomBytes(32).toString('hex');
    await Invitation.create({
      project: project._id,
      user: user._id,
      role: 'member',
      status: 'pending',
      token: inviteToken
    });

    // Send email if configured
    const inviter = req.user;
    const inviterName = inviter.name || inviter.email;
    try {
      await sendInvitation({
        to: user.email,
        inviterName,
        projectName: project.title,
        token: inviteToken
      });
    } catch (emailError) {
      console.error('Email send error (non-fatal):', emailError.message);
    }

    await Activity.create({
      user: req.user.userId,
      project: project._id,
      type: 'member_invited',
      description: `Invited ${user.email} to "${project.title}"`
    });

    emitToUser(user._id, 'notification:new', {
      type: 'invitation',
      message: `You have been invited to project "${project.title}"`
    });
    await Notification.create({
      recipient: user._id,
      project: project._id,
      type: 'invitation',
      message: `You have been invited to project "${project.title}"`
    });

    res.json({ message: 'Invitation sent successfully' });
  } catch (error) {
    console.error('Invite user error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};

// Resend invitation (owner only)
exports.resendInvitation = async (req, res) => {
  try {
    const invitation = await Invitation.findOne({ _id: req.params.id, status: 'pending' });
    if (!invitation) {
      return res.status(404).json({ message: 'Invitation not found' });
    }

    const project = await Project.findById(invitation.project);
    if (!project) {
      return res.status(404).json({ message: 'Project not found' });
    }

    const user = await User.findById(invitation.user);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Regenerate token
    const inviteToken = require('crypto').randomBytes(32).toString('hex');
    invitation.token = inviteToken;
    await invitation.save();

    const inviter = req.user;
    await sendInvitation({
      to: user.email,
      inviterName: inviter.name || inviter.email,
      projectName: project.title,
      token: inviteToken
    });

    res.json({ message: 'Invitation resent' });
  } catch (error) {
    console.error('Resend invitation error:', error.message);
    res.status(500).json({ message: 'Server error' });
  }
};
