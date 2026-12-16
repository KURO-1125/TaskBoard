/**
 * Email HTML templates.
 * Uses table-based inline-styled HTML for maximum email client compatibility.
 */

const BASE_URL = process.env.CLIENT_URL || 'http://localhost:3000';

const layout = (content) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>TaskBoard Pro</title>
</head>
<body style="margin:0;padding:0;background:#f4f7fb;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f7fb;padding:40px 0;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;">
          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#2563eb,#7c3aed);border-radius:12px 12px 0 0;padding:32px 40px;text-align:center;">
              <h1 style="margin:0;color:#fff;font-size:24px;font-weight:700;letter-spacing:-0.5px;">TaskBoard Pro</h1>
              <p style="margin:4px 0 0;color:rgba(255,255,255,0.8);font-size:14px;">Your project collaboration platform</p>
            </td>
          </tr>
          <!-- Body -->
          <tr>
            <td style="background:#fff;padding:40px;border-radius:0 0 12px 12px;box-shadow:0 4px 16px rgba(0,0,0,0.08);">
              ${content}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding:24px 40px;text-align:center;">
              <p style="margin:0;color:#9ca3af;font-size:12px;">
                © ${new Date().getFullYear()} TaskBoard Pro · 
                <a href="${BASE_URL}" style="color:#6b7280;text-decoration:none;">Visit App</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

const btn = (text, href) => `
  <table cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;">
    <tr>
      <td style="background:linear-gradient(135deg,#2563eb,#7c3aed);border-radius:8px;">
        <a href="${href}" style="display:inline-block;padding:14px 32px;color:#fff;text-decoration:none;font-weight:600;font-size:15px;">${text}</a>
      </td>
    </tr>
  </table>`;

const divider = () => `<hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;">`;

const h2 = (text) => `<h2 style="margin:0 0 16px;color:#111827;font-size:20px;font-weight:700;">${text}</h2>`;

const p = (text) => `<p style="margin:0 0 16px;color:#374151;font-size:15px;line-height:1.6;">${text}</p>`;

const pill = (text, color = '#2563eb') => `
  <span style="display:inline-block;padding:4px 12px;border-radius:999px;background:${color}1a;color:${color};font-size:13px;font-weight:600;">${text}</span>`;

// ─── Templates ────────────────────────────────────────────────────────────────

function invitationTemplate({ inviterName, projectName, token }) {
  const acceptUrl = `${BASE_URL}/invitations/${token}`;
  return {
    subject: `${inviterName} invited you to "${projectName}"`,
    html: layout(`
      ${h2(`You've been invited! 🎉`)}
      ${p(`<strong>${inviterName}</strong> has invited you to collaborate on the project <strong>"${projectName}"</strong> in TaskBoard Pro.`)}
      ${p('Click the button below to accept the invitation and join the team:')}
      ${btn('Accept Invitation', acceptUrl)}
      ${divider()}
      ${p(`Or paste this link into your browser:`)}
      <p style="margin:0;padding:12px 16px;background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;font-size:13px;color:#6b7280;word-break:break-all;">${acceptUrl}</p>
      ${divider()}
      <p style="margin:0;color:#9ca3af;font-size:13px;">This invitation was sent to you by ${inviterName}. If you weren't expecting this, you can safely ignore this email.</p>
    `)
  };
}

function taskAssignedTemplate({ assigneeName, assignerName, taskTitle, projectName, taskUrl }) {
  return {
    subject: `You've been assigned to "${taskTitle}"`,
    html: layout(`
      ${h2(`New task assigned to you`)}
      ${p(`Hi <strong>${assigneeName}</strong>,`)}
      ${p(`<strong>${assignerName}</strong> assigned you to a task in <strong>${projectName}</strong>:`)}
      <div style="margin:16px 0;padding:16px 20px;background:#f9fafb;border-left:4px solid #2563eb;border-radius:0 8px 8px 0;">
        <p style="margin:0;font-size:17px;font-weight:600;color:#111827;">${taskTitle}</p>
        <p style="margin:4px 0 0;font-size:13px;color:#6b7280;">${projectName}</p>
      </div>
      ${btn('View Task', taskUrl)}
    `)
  };
}

function taskDueTemplate({ userName, taskTitle, projectName, dueDate, taskUrl, overdue }) {
  const color = overdue ? '#dc2626' : '#d97706';
  const label = overdue ? 'OVERDUE' : 'DUE SOON';
  return {
    subject: overdue ? `⚠️ Overdue: "${taskTitle}"` : `⏰ Due soon: "${taskTitle}"`,
    html: layout(`
      ${h2(overdue ? `Task is overdue ⚠️` : `Task due soon ⏰`)}
      ${p(`Hi <strong>${userName}</strong>,`)}
      ${p(`A task assigned to you is ${overdue ? 'overdue' : 'coming due soon'}:`)}
      <div style="margin:16px 0;padding:16px 20px;background:${color}0d;border-left:4px solid ${color};border-radius:0 8px 8px 0;">
        <p style="margin:0;font-size:17px;font-weight:600;color:#111827;">${taskTitle}</p>
        <p style="margin:4px 0 0;font-size:13px;color:#6b7280;">${projectName} · Due ${new Date(dueDate).toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
      </div>
      ${pill(label, color)}
      ${btn('Open Task', taskUrl)}
    `)
  };
}

function commentMentionTemplate({ mentionedName, commenterName, taskTitle, projectName, commentText, taskUrl }) {
  return {
    subject: `${commenterName} mentioned you in "${taskTitle}"`,
    html: layout(`
      ${h2(`You were mentioned 💬`)}
      ${p(`Hi <strong>${mentionedName}</strong>,`)}
      ${p(`<strong>${commenterName}</strong> mentioned you in a comment on <strong>"${taskTitle}"</strong> (${projectName}):`)}
      <blockquote style="margin:16px 0;padding:16px 20px;background:#f9fafb;border-left:4px solid #7c3aed;border-radius:0 8px 8px 0;color:#374151;font-style:italic;">${commentText}</blockquote>
      ${btn('Reply in TaskBoard', taskUrl)}
    `)
  };
}

function notificationTemplate({ subject, message, projectName, ctaText, ctaUrl }) {
  return {
    subject,
    html: layout(`
      ${h2(subject)}
      ${p(message)}
      ${projectName ? `${pill(projectName)}` : ''}
      ${ctaUrl ? btn(ctaText || 'View in TaskBoard', ctaUrl) : ''}
    `)
  };
}

module.exports = {
  invitationTemplate,
  taskAssignedTemplate,
  taskDueTemplate,
  commentMentionTemplate,
  notificationTemplate
};
