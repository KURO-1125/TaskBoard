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

/**
 * Send an invitation email
 */
async function sendInvitation({ to, inviterName, projectName, token }) {
  const baseUrl = process.env.CLIENT_URL || 'http://localhost:3000';
  const acceptUrl = `${baseUrl}/invitations/${token}`;
  const text = `
${inviterName} has invited you to join the project "${projectName}" on TaskBoard Pro.

Click the link below to accept the invitation:
${acceptUrl}

If the link doesn't work, copy and paste it into your browser.

— TaskBoard Pro
`;

  const html = `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
  <h2 style="color: #333;">You're invited to join "${projectName}"</h2>
  <p style="color: #666;">${inviterName} has invited you to collaborate on this project.</p>
  <a href="${acceptUrl}" 
     style="display: inline-block; background: #2563eb; color: white; padding: 14px 28px; 
            text-decoration: none; border-radius: 8px; font-weight: 600; margin: 16px 0;">
    Accept Invitation
  </a>
  <p style="color: #999; font-size: 14px;">
    If the button doesn't work, copy and paste this link into your browser:<br>
    <a href="${acceptUrl}">${acceptUrl}</a>
  </p>
  <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;">
  <p style="color: #999; font-size: 12px;">
    — TaskBoard Pro<br>
    Your project collaboration platform
  </p>
</div>
`;

  await getTransport().sendMail({
    from: `"TaskBoard Pro" <${process.env.FROM_EMAIL || 'noreply@taskboard.local'}>`,
    to,
    subject: `${inviterName} invited you to "${projectName}"`,
    text,
    html
  });
}

/**
 * Send a notification email (digest, optional)
 */
async function sendNotification({ to, subject, message, projectName }) {
  const html = `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
  <h3 style="color: #333;">${subject}</h3>
  <p style="color: #666;">${message}</p>
  ${projectName ? `<p style="color: #2563eb;">Project: ${projectName}</p>` : ''}
  <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;">
  <p style="color: #999; font-size: 12px;">
    — TaskBoard Pro
  </p>
</div>
`;

  await getTransport().sendMail({
    from: `"TaskBoard Pro" <${process.env.FROM_EMAIL || 'noreply@taskboard.local'}>`,
    to,
    subject,
    html
  });
}

module.exports = { sendInvitation, sendNotification };
