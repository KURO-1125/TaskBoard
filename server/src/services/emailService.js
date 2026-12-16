const fallbackTransport = {
  sendMail: async (opts) => {
    console.log('[EMAIL SERVICE] Would send to', opts.to, ':', opts.subject);
    console.log('[EMAIL SERVICE] Body:', opts.html || opts.text);
    return { messageId: 'dev-mode' };
  }
};

let transport = fallbackTransport;
let configured = false;

function getTransport() {
  if (configured) return transport;

  const apiKey = process.env.RESEND_API_KEY;
  if (apiKey) {
    try {
      const Resend = require('resend');
      transport = new Resend(apiKey);
      configured = true;
      return transport;
    } catch {
      console.warn('[EMAIL] Resend SDK not available, using fallback');
      configured = true;
      return fallbackTransport;
    }
  }

  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = parseInt(process.env.SMTP_PORT, 10) || 587;
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const nodemailer = require('nodemailer');
      transport = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: { user: smtpUser, pass: smtpPass }
      });
      configured = true;
      return transport;
    } catch {
      console.warn('[EMAIL] SMTP transport not available, using fallback');
    }
  }

  configured = true;
  return fallbackTransport;
}

const { invitationTemplate } = require('./emailTemplates');

/**
 * Send an invitation email
 */
async function sendInvitation({ to, inviterName, projectName, token }) {
  const { subject, html } = invitationTemplate({ inviterName, projectName, token });
  await getTransport().sendMail({
    from: `"TaskBoard Pro" <${process.env.FROM_EMAIL || 'noreply@taskboard.local'}>`,
    to,
    subject,
    html
  });
}

/**
 * Send a notification email (generic)
 */
async function sendNotification({ to, subject, message, projectName, ctaText, ctaUrl }) {
  const { notificationTemplate } = require('./emailTemplates');
  const { html } = notificationTemplate({ subject, message, projectName, ctaText, ctaUrl });
  await getTransport().sendMail({
    from: `"TaskBoard Pro" <${process.env.FROM_EMAIL || 'noreply@taskboard.local'}>`,
    to,
    subject,
    html
  });
}

/**
 * Send a task-assigned notification email
 */
async function sendTaskAssigned({ to, assigneeName, assignerName, taskTitle, projectName, taskUrl }) {
  const { taskAssignedTemplate } = require('./emailTemplates');
  const { subject, html } = taskAssignedTemplate({ assigneeName, assignerName, taskTitle, projectName, taskUrl });
  await getTransport().sendMail({
    from: `"TaskBoard Pro" <${process.env.FROM_EMAIL || 'noreply@taskboard.local'}>`,
    to,
    subject,
    html
  });
}

/**
 * Send a due-date reminder email
 */
async function sendDueReminder({ to, userName, taskTitle, projectName, dueDate, taskUrl, overdue }) {
  const { taskDueTemplate } = require('./emailTemplates');
  const { subject, html } = taskDueTemplate({ userName, taskTitle, projectName, dueDate, taskUrl, overdue });
  await getTransport().sendMail({
    from: `"TaskBoard Pro" <${process.env.FROM_EMAIL || 'noreply@taskboard.local'}>`,
    to,
    subject,
    html
  });
}

/**
 * Send a @mention email
 */
async function sendMentionEmail({ to, mentionedName, commenterName, taskTitle, projectName, commentText, taskUrl }) {
  const { commentMentionTemplate } = require('./emailTemplates');
  const { subject, html } = commentMentionTemplate({ mentionedName, commenterName, taskTitle, projectName, commentText, taskUrl });
  await getTransport().sendMail({
    from: `"TaskBoard Pro" <${process.env.FROM_EMAIL || 'noreply@taskboard.local'}>`,
    to,
    subject,
    html
  });
}

module.exports = { sendInvitation, sendNotification, sendTaskAssigned, sendDueReminder, sendMentionEmail };
