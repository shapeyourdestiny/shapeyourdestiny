import { Resend } from "resend";
import { buildEmailHTML, buildEmailText, emailButton, emailInfoBox } from "./template";
import { programShort } from "@/lib/programs";

// Lazy-initialize Resend client to avoid build-time errors
let resendClient = null;
function getResend() {
  if (!resendClient) {
    resendClient = new Resend(process.env.RESEND_API_KEY);
  }
  return resendClient;
}

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://shapeyourdestiny.co";
const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || "Shape Your Destiny <destiny@shapeyourdestiny.co>";

/**
 * Send an invite email to a pre-added person (profile already exists)
 * Different from sendInviteEmail - this is for the "add before sign-up" flow
 */
export async function sendProfileInviteEmail({ to, code, fullName, role = "instructor" }) {
  const registerUrl = `${BASE_URL}/instructor-login/register?code=${encodeURIComponent(code)}`;
  const firstName = fullName.split(" ")[0];

  // Show role badge for admins
  const roleBadgeHtml = role === "admin" ? `
    <p style="margin: 0 0 16px 0;">
      You've been added as an
      <span style="display: inline-block; padding: 4px 12px; background: rgba(216, 174, 75, 0.15); color: #D8AE4B; font-weight: 700; font-size: 12px; border-radius: 999px; text-transform: capitalize;">
        Admin
      </span>
    </p>
  ` : "";

  const bodyHtml = `
    <p style="margin: 0 0 16px 0;">
      Hi ${firstName},
    </p>
    ${roleBadgeHtml}
    <p style="margin: 0 0 16px 0;">
      You've been added to the Shape Your Destiny team! Your staff profile is already live on our website.
    </p>
    <p style="margin: 0 0 8px 0;">
      Click the button below to create your account and access the ${role === "admin" ? "admin" : "instructor"} portal.
    </p>
    ${emailButton("Create Your Account", registerUrl)}
    <p style="margin: 24px 0 8px 0; font-size: 14px; color: #4A5170;">
      Or enter this code manually at registration:
    </p>
    ${emailInfoBox("Your Invite Code", code)}
    <p style="margin: 24px 0 0 0; font-size: 13px; color: #8B93A8;">
      This invite expires in 30 days. If you have any questions, reply to this email.
    </p>
  `;

  const html = buildEmailHTML({
    eyebrow: "Welcome to the Team",
    heading: "Your profile is ready",
    bodyHtml,
  });

  const text = buildEmailText({
    heading: "Your profile is ready",
    bodyText: `Hi ${firstName},

${role === "admin" ? "You've been added as an Admin.\n\n" : ""}You've been added to the Shape Your Destiny team! Your staff profile is already live on our website.

Create your account here:
${registerUrl}

Or enter this code manually at registration:
${code}

This invite expires in 30 days. If you have any questions, reply to this email.`,
  });

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    replyTo: "destiny@shapeyourdestiny.co",
    subject: `${firstName}, your Shape Your Destiny profile is ready`,
    html,
    text,
  });

  if (error) {
    console.error("Failed to send profile invite email:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Send an invite email to a new instructor/admin
 */
export async function sendInviteEmail({ to, code, role }) {
  const registerUrl = `${BASE_URL}/instructor-login/register?code=${encodeURIComponent(code)}`;

  const roleBadgeColor = role === "admin" ? "#D8AE4B" : "#3E8FA0";
  const roleBadgeBg = role === "admin" ? "rgba(216, 174, 75, 0.15)" : "rgba(62, 143, 160, 0.15)";

  const bodyHtml = `
    <p style="margin: 0 0 16px 0;">
      You've been invited to join Shape Your Destiny as an
      <span style="display: inline-block; padding: 4px 12px; background: ${roleBadgeBg}; color: ${roleBadgeColor}; font-weight: 700; font-size: 12px; border-radius: 999px; text-transform: capitalize;">
        ${role}
      </span>
    </p>
    <p style="margin: 0 0 8px 0;">
      Click the button below to create your account and get started.
    </p>
    ${emailButton("Create Your Account", registerUrl)}
    <p style="margin: 24px 0 8px 0; font-size: 14px; color: #4A5170;">
      Or enter this code manually at registration:
    </p>
    ${emailInfoBox("Your Invite Code", code)}
  `;

  const html = buildEmailHTML({
    eyebrow: "Instructor Portal",
    heading: "You're invited to join the team",
    bodyHtml,
  });

  const text = buildEmailText({
    heading: "You're invited to join the team",
    bodyText: `You've been invited to join Shape Your Destiny as an ${role}.

Create your account here:
${registerUrl}

Or enter this code manually at registration:
${code}`,
  });

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    replyTo: "destiny@shapeyourdestiny.co",
    subject: `You're invited to join Shape Your Destiny as an ${role}`,
    html,
    text,
  });

  if (error) {
    console.error("Failed to send invite email:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Send internal notification for contact form submission
 */
export async function sendContactNotification({ name, email, phone, org, message, reason, reasonLabel }) {
  const bodyHtml = `
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #EAF1FC;">
          <strong style="color: #4A5170; font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em;">Name</strong><br>
          <span style="color: #16193B;">${name}</span>
        </td>
      </tr>
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #EAF1FC;">
          <strong style="color: #4A5170; font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em;">Email</strong><br>
          <a href="mailto:${email}" style="color: #1F3F91;">${email}</a>
        </td>
      </tr>
      ${phone ? `
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #EAF1FC;">
          <strong style="color: #4A5170; font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em;">Phone</strong><br>
          <a href="tel:${phone}" style="color: #1F3F91;">${phone}</a>
        </td>
      </tr>
      ` : ''}
      ${org ? `
      <tr>
        <td style="padding: 8px 0; border-bottom: 1px solid #EAF1FC;">
          <strong style="color: #4A5170; font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em;">Organization</strong><br>
          <span style="color: #16193B;">${org}</span>
        </td>
      </tr>
      ` : ''}
      <tr>
        <td style="padding: 16px 0 0 0;">
          <strong style="color: #4A5170; font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em;">Message</strong><br>
          <p style="margin: 8px 0 0 0; color: #16193B; white-space: pre-wrap;">${message}</p>
        </td>
      </tr>
    </table>
  `;

  const html = buildEmailHTML({
    eyebrow: "New Inquiry",
    heading: reasonLabel || "New contact form submission",
    bodyHtml,
  });

  const textParts = [
    `Name: ${name}`,
    `Email: ${email}`,
  ];
  if (phone) textParts.push(`Phone: ${phone}`);
  if (org) textParts.push(`Organization: ${org}`);
  textParts.push("", `Message:`, message);

  const text = buildEmailText({
    heading: reasonLabel || "New contact form submission",
    bodyText: textParts.join("\n"),
  });

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to: ["destiny@shapeyourdestiny.co", "heather@shapeyourdestiny.co"],
    replyTo: email,
    subject: `New inquiry from ${name}: ${reasonLabel || reason}`,
    html,
    text,
  });

  if (error) {
    console.error("Failed to send contact notification:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Send welcome email when an account is created manually by admin
 */
export async function sendWelcomeEmail({ to, fullName, role }) {
  const loginUrl = `${BASE_URL}/instructor-login`;
  const firstName = fullName.split(' ')[0];

  const roleBadgeColor = role === "admin" ? "#D8AE4B" : "#3E8FA0";
  const roleBadgeBg = role === "admin" ? "rgba(216, 174, 75, 0.15)" : "rgba(62, 143, 160, 0.15)";

  const bodyHtml = `
    <p style="margin: 0 0 16px 0;">
      Hi ${firstName},
    </p>
    <p style="margin: 0 0 16px 0;">
      Your account has been created for the Shape Your Destiny instructor portal as an
      <span style="display: inline-block; padding: 4px 12px; background: ${roleBadgeBg}; color: ${roleBadgeColor}; font-weight: 700; font-size: 12px; border-radius: 999px; text-transform: capitalize;">
        ${role}
      </span>
    </p>
    <p style="margin: 0 0 8px 0;">
      You can now log in using your email address and the password provided to you by your administrator.
    </p>
    ${emailButton("Log In to Your Account", loginUrl)}
    <p style="margin: 24px 0 0 0; font-size: 14px; color: #4A5170;">
      If you didn't expect this email or have questions, please contact your administrator.
    </p>
  `;

  const html = buildEmailHTML({
    eyebrow: "Welcome to the Team",
    heading: "Your account is ready",
    bodyHtml,
  });

  const text = buildEmailText({
    heading: "Your account is ready",
    bodyText: `Hi ${firstName},

Your account has been created for the Shape Your Destiny instructor portal as an ${role}.

You can now log in using your email address and the password provided to you by your administrator.

Log in here: ${loginUrl}

If you didn't expect this email or have questions, please contact your administrator.`,
  });

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    replyTo: "destiny@shapeyourdestiny.co",
    subject: "Your Shape Your Destiny account is ready",
    html,
    text,
  });

  if (error) {
    console.error("Failed to send welcome email:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Send notification to admins when an incident report is submitted
 */
export async function sendIncidentReportNotification({
  severity,
  type,
  occurredAt,
  schoolName,
  submitterName,
  firstAidAdministered,
  staffNotified,
  staffNotifiedName,
  parentNotified,
  whatHappened,
  actionsTaken,
  adminEmails,
}) {
  const incidentUrl = `${BASE_URL}/admin/incident-reports`;

  // Format the date/time
  const dateObj = new Date(occurredAt);
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const formattedDate = `${days[dateObj.getDay()]}, ${months[dateObj.getMonth()]} ${dateObj.getDate()}, ${dateObj.getFullYear()}`;
  const formattedTime = dateObj.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

  // Build severity badge
  const severityColors = {
    minor: { bg: "rgba(62, 143, 160, 0.15)", text: "#2C6E7D" },
    moderate: { bg: "rgba(242, 166, 94, 0.15)", text: "#E08A3C" },
    serious: { bg: "rgba(224, 89, 76, 0.15)", text: "#E0594C" },
  };
  const sevColor = severityColors[severity] || severityColors.minor;

  // Format staff notified with name if provided
  let staffNotifiedDisplay = staffNotified ? "Yes" : "No";
  if (staffNotified && staffNotifiedName) {
    staffNotifiedDisplay = `Yes, ${staffNotifiedName}`;
  }

  // Format parent notified
  const parentNotifiedDisplay = parentNotified === "yes" ? "Yes" : parentNotified === "no" ? "No" : "N/A";

  // Build info table
  const infoTableHtml = `
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 20px 0; background: #EAF1FC; border-radius: 12px;">
      <tr>
        <td style="padding: 16px 20px;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
            <tr>
              <td style="padding: 4px 0; width: 50%; vertical-align: top;">
                <span style="font-size: 11px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">Severity</span><br>
                <span style="display: inline-block; margin-top: 4px; padding: 3px 10px; background: ${sevColor.bg}; color: ${sevColor.text}; font-weight: 700; font-size: 12px; border-radius: 999px; text-transform: capitalize;">
                  ${severity}
                </span>
              </td>
              <td style="padding: 4px 0; width: 50%; vertical-align: top;">
                <span style="font-size: 11px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">Type</span><br>
                <span style="color: #16193B; font-weight: 600;">${type}</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 12px 0 4px 0; vertical-align: top;">
                <span style="font-size: 11px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">Date & Time</span><br>
                <span style="color: #16193B;">${formattedDate} at ${formattedTime}</span>
              </td>
              <td style="padding: 12px 0 4px 0; vertical-align: top;">
                <span style="font-size: 11px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">School</span><br>
                <span style="color: #16193B;">${schoolName}</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 12px 0 4px 0; vertical-align: top;">
                <span style="font-size: 11px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">Filed By</span><br>
                <span style="color: #16193B;">${submitterName}</span>
              </td>
              <td style="padding: 12px 0 4px 0; vertical-align: top;">
                <span style="font-size: 11px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">First Aid Administered</span><br>
                <span style="color: #16193B;">${firstAidAdministered ? "Yes" : "No"}</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 12px 0 4px 0; vertical-align: top;">
                <span style="font-size: 11px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">Staff Notified</span><br>
                <span style="color: #16193B;">${staffNotifiedDisplay}</span>
              </td>
              <td style="padding: 12px 0 4px 0; vertical-align: top;">
                <span style="font-size: 11px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">Parent/Guardian Notified</span><br>
                <span style="color: #16193B;">${parentNotifiedDisplay}</span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  `;

  const bodyHtml = `
    ${infoTableHtml}
    <div style="margin: 24px 0;">
      <p style="margin: 0 0 8px 0; font-size: 11px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">
        What Happened
      </p>
      <p style="margin: 0; color: #16193B; white-space: pre-wrap; line-height: 1.6;">
        ${whatHappened}
      </p>
    </div>
    <div style="margin: 24px 0;">
      <p style="margin: 0 0 8px 0; font-size: 11px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">
        Actions Taken
      </p>
      <p style="margin: 0; color: #16193B; white-space: pre-wrap; line-height: 1.6;">
        ${actionsTaken}
      </p>
    </div>
    ${emailButton("Review Incident Report", incidentUrl)}
  `;

  // Subject line differs based on severity
  const isSerious = severity === "serious";
  const subject = isSerious
    ? `Urgent: Serious incident reported at ${schoolName}`
    : `Incident reported at ${schoolName}`;
  const heading = isSerious
    ? "Serious Incident Reported"
    : "Incident Reported";

  const html = buildEmailHTML({
    eyebrow: "Incident Report",
    heading,
    bodyHtml,
  });

  const text = buildEmailText({
    heading,
    bodyText: `Severity: ${severity}
Type: ${type}
Date & Time: ${formattedDate} at ${formattedTime}
School: ${schoolName}
Filed By: ${submitterName}
First Aid Administered: ${firstAidAdministered ? "Yes" : "No"}
Staff Notified: ${staffNotifiedDisplay}
Parent/Guardian Notified: ${parentNotifiedDisplay}

WHAT HAPPENED
${whatHappened}

ACTIONS TAKEN
${actionsTaken}

Review this report: ${incidentUrl}`,
  });

  const recipients = adminEmails.filter(Boolean);
  if (recipients.length === 0) {
    console.warn("No admin emails provided for incident report notification");
    return { success: true, id: null };
  }

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to: recipients,
    replyTo: "destiny@shapeyourdestiny.co",
    subject,
    html,
    text,
  });

  if (error) {
    console.error("Failed to send incident report notification:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Send password reset email
 */
export async function sendPasswordResetEmail({ to, resetLink }) {
  const bodyHtml = `
    <p style="margin: 0 0 16px 0;">
      We received a request to reset your password for your Shape Your Destiny instructor account.
    </p>
    <p style="margin: 0 0 8px 0;">
      Click the button below to create a new password:
    </p>
    ${emailButton("Reset Password", resetLink)}
    <p style="margin: 24px 0 0 0; font-size: 14px; color: #4A5170;">
      This link expires in 1 hour. If you didn't request this, you can safely ignore this email.
    </p>
  `;

  const html = buildEmailHTML({
    eyebrow: "Password Recovery",
    heading: "Reset your password",
    bodyHtml,
  });

  const text = buildEmailText({
    heading: "Reset your password",
    bodyText: `We received a request to reset your password for your Shape Your Destiny instructor account.

Click the link below to create a new password:
${resetLink}

This link expires in 1 hour. If you didn't request this, you can safely ignore this email.`,
  });

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    replyTo: "destiny@shapeyourdestiny.co",
    subject: "Reset your password - Shape Your Destiny",
    html,
    text,
  });

  if (error) {
    console.error("Failed to send password reset email:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Send email when a note is shared with an instructor
 */
export async function sendSharedNoteEmail({ to, firstName, noteType }) {
  const inboxUrl = `${BASE_URL}/instructor/inbox`;

  const typeLabel = noteType === "review" ? "review" : "note";

  const bodyHtml = `
    <p style="margin: 0 0 16px 0;">
      Hi ${firstName},
    </p>
    <p style="margin: 0 0 16px 0;">
      You have a new ${typeLabel} waiting for you in the Shape Your Destiny app.
    </p>
    ${emailButton("View in Inbox", inboxUrl)}
    <p style="margin: 24px 0 0 0; font-size: 14px; color: #4A5170;">
      If you have any questions, reach out to the office.
    </p>
  `;

  const html = buildEmailHTML({
    eyebrow: "New Message",
    heading: `You have a new ${typeLabel} from Shape Your Destiny`,
    bodyHtml,
  });

  const text = buildEmailText({
    heading: `You have a new ${typeLabel} from Shape Your Destiny`,
    bodyText: `Hi ${firstName},

You have a new ${typeLabel} waiting for you in the Shape Your Destiny app.

View it here: ${inboxUrl}

If you have any questions, reach out to the office.`,
  });

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    replyTo: "destiny@shapeyourdestiny.co",
    subject: `You have a new ${typeLabel} from Shape Your Destiny`,
    html,
    text,
  });

  if (error) {
    console.error("Failed to send shared note email:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Send an announcement email to instructors
 */
export async function sendAnnouncementEmail({ to, title, body: messageBody, senderName }) {
  const inboxUrl = `${BASE_URL}/instructor/inbox`;

  const bodyHtml = `
    <p style="margin: 0 0 16px 0;">
      ${messageBody.replace(/\n/g, "<br>")}
    </p>
    ${emailButton("View in Inbox", inboxUrl)}
  `;

  const html = buildEmailHTML({
    eyebrow: `From ${senderName}`,
    heading: title,
    bodyHtml,
  });

  const text = buildEmailText({
    heading: title,
    bodyText: `${messageBody}

View in inbox: ${inboxUrl}`,
  });

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    replyTo: "destiny@shapeyourdestiny.co",
    subject: title,
    html,
    text,
  });

  if (error) {
    console.error("Failed to send announcement email:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

export async function sendContactConfirmation({ name, email, message, reasonLabel }) {
  const bodyHtml = `
    <p style="margin: 0 0 16px 0;">
      Hi ${name.split(' ')[0]},
    </p>
    <p style="margin: 0 0 16px 0;">
      Thanks for reaching out! We've received your message and wanted to confirm it came through.
    </p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 20px 0; background: #F8FAFD; border-radius: 12px; padding: 16px 20px;">
      <tr>
        <td style="padding: 16px 20px;">
          <p style="margin: 0 0 8px 0; font-size: 12px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">
            Your inquiry about
          </p>
          <p style="margin: 0 0 12px 0; font-weight: 600; color: #16193B;">
            ${reasonLabel}
          </p>
          <p style="margin: 0; font-size: 14px; color: #4A5170; font-style: italic;">
            "${message.length > 150 ? message.substring(0, 150) + '...' : message}"
          </p>
        </td>
      </tr>
    </table>
    <p style="margin: 0 0 16px 0;">
      We'll get back to you within 24-48 hours on business days.
    </p>
    <p style="margin: 0; color: #4A5170; font-size: 14px;">
      In the meantime, if you have any urgent questions, feel free to reach us directly at <a href="mailto:destiny@shapeyourdestiny.co" style="color: #1F3F91;">destiny@shapeyourdestiny.co</a>.
    </p>
  `;

  const html = buildEmailHTML({
    eyebrow: "Thanks For Reaching Out",
    heading: "We got your message",
    bodyHtml,
  });

  const messagePreview = message.length > 150 ? message.substring(0, 150) + "..." : message;

  const text = buildEmailText({
    heading: "We got your message",
    bodyText: `Hi ${name.split(" ")[0]},

Thanks for reaching out! We've received your message and wanted to confirm it came through.

Your inquiry about: ${reasonLabel}
"${messagePreview}"

We'll get back to you within 24-48 hours on business days.

In the meantime, if you have any urgent questions, feel free to reach us directly at destiny@shapeyourdestiny.co.`,
  });

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to: email,
    replyTo: "destiny@shapeyourdestiny.co",
    subject: "We received your message - Shape Your Destiny",
    html,
    text,
  });

  if (error) {
    console.error("Failed to send contact confirmation:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Send payroll reminder email to configured recipients
 */
export async function sendPayrollReminderEmail({ to, periodRange, dueDate, payday, periodsCount, payrollUrl }) {
  const formatDate = (dateStr) => {
    const d = new Date(dateStr + "T12:00:00");
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  };

  const daysUntilDue = Math.ceil((new Date(dueDate) - new Date()) / (1000 * 60 * 60 * 24));
  const urgencyLabel = daysUntilDue <= 1 ? "due tomorrow" : daysUntilDue <= 3 ? "due soon" : `due in ${daysUntilDue} days`;

  const bodyHtml = `
    <p style="margin: 0 0 16px 0;">
      ${periodsCount > 1 ? `There are <strong>${periodsCount} pay periods</strong> waiting for approval.` : `A pay period is waiting for approval.`}
    </p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 20px 0; background: #EAF1FC; border-radius: 12px;">
      <tr>
        <td style="padding: 20px;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
            <tr>
              <td style="padding: 4px 0;">
                <span style="font-size: 12px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">Period</span><br>
                <span style="color: #16193B; font-weight: 600;">${periodRange}</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 12px 0 4px 0;">
                <span style="font-size: 12px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">Approval Deadline</span><br>
                <span style="color: #16193B; font-weight: 600;">${formatDate(dueDate)}</span>
                <span style="display: inline-block; margin-left: 8px; padding: 2px 8px; background: ${daysUntilDue <= 1 ? "#FDE8E6" : "#FEF3E2"}; color: ${daysUntilDue <= 1 ? "#E0594C" : "#E08A3C"}; font-size: 12px; font-weight: 600; border-radius: 4px;">
                  ${urgencyLabel}
                </span>
              </td>
            </tr>
            <tr>
              <td style="padding: 12px 0 4px 0;">
                <span style="font-size: 12px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">Payday</span><br>
                <span style="color: #16193B; font-weight: 600;">${formatDate(payday)}</span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
    ${emailButton("Review Payroll", payrollUrl)}
    <p style="margin: 24px 0 0 0; font-size: 13px; color: #8B93A8;">
      Approve payroll before the deadline to ensure instructors are paid on time.
    </p>
  `;

  const html = buildEmailHTML({
    eyebrow: "Payroll Reminder",
    heading: periodsCount > 1 ? `${periodsCount} periods need approval` : "Payroll needs approval",
    bodyHtml,
  });

  const text = buildEmailText({
    heading: periodsCount > 1 ? `${periodsCount} periods need approval` : "Payroll needs approval",
    bodyText: `${periodsCount > 1 ? `There are ${periodsCount} pay periods waiting for approval.` : "A pay period is waiting for approval."}

Period: ${periodRange}
Approval Deadline: ${formatDate(dueDate)} (${urgencyLabel})
Payday: ${formatDate(payday)}

Review payroll: ${payrollUrl}

Approve payroll before the deadline to ensure instructors are paid on time.`,
  });

  const recipients = Array.isArray(to) ? to.filter(Boolean) : [to].filter(Boolean);
  if (recipients.length === 0) {
    console.warn("No recipients for payroll reminder email");
    return { success: true, id: null };
  }

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to: recipients,
    replyTo: "destiny@shapeyourdestiny.co",
    subject: periodsCount > 1 ? `Payroll: ${periodsCount} periods need approval` : `Payroll needs approval - ${periodRange}`,
    html,
    text,
  });

  if (error) {
    console.error("Failed to send payroll reminder email:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Send email to admins when a new application is submitted
 */
export async function sendNewApplicationEmail({ application, adminEmails }) {
  const { first_name, last_name, email, phone, resume_name } = application;
  const applicationUrl = `${BASE_URL}/admin/applications?id=${application.id}`;

  const resumeType = resume_name?.toLowerCase().endsWith(".pdf") ? "PDF" : "Word";

  const bodyHtml = `
    <p style="margin: 0 0 16px 0;">
      ${first_name} applied on the Join Our Team page. Open it to see their resume and add notes.
    </p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 20px 0; background: #EAF1FC; border-radius: 12px;">
      <tr>
        <td style="padding: 20px;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
            <tr>
              <td style="padding: 4px 0;">
                <span style="font-size: 12px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">Email</span><br>
                <a href="mailto:${email}" style="color: #1F3F91; text-decoration: none;">${email}</a>
              </td>
            </tr>
            <tr>
              <td style="padding: 12px 0 4px 0;">
                <span style="font-size: 12px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">Phone</span><br>
                <a href="tel:${phone}" style="color: #1F3F91; text-decoration: none;">${phone}</a>
              </td>
            </tr>
            <tr>
              <td style="padding: 12px 0 4px 0;">
                <span style="font-size: 12px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">Resume</span><br>
                <span style="color: #16193B; font-weight: 600;">Yes (${resumeType})</span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
    ${emailButton("Open application", applicationUrl)}
    <p style="margin: 24px 0 0 0; font-size: 13px; color: #8B93A8;">
      You can reply to this email to write to ${first_name} directly.
    </p>
  `;

  const html = buildEmailHTML({
    eyebrow: "New Application",
    heading: `New application from ${first_name} ${last_name}`,
    bodyHtml,
  });

  const text = buildEmailText({
    heading: `New application from ${first_name} ${last_name}`,
    bodyText: `${first_name} applied on the Join Our Team page. Open it to see their resume and add notes.

Email: ${email}
Phone: ${phone}
Resume: Yes (${resumeType})

Open application: ${applicationUrl}

You can reply to this email to write to ${first_name} directly.`,
  });

  const recipients = Array.isArray(adminEmails) ? adminEmails.filter(Boolean) : [adminEmails].filter(Boolean);
  if (recipients.length === 0) {
    console.warn("No recipients for new application email");
    return { success: true, id: null };
  }

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to: recipients,
    replyTo: email,
    subject: `New instructor application: ${first_name} ${last_name}`,
    html,
    text,
  });

  if (error) {
    console.error("Failed to send new application email:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Send confirmation email to applicant
 */
export async function sendApplicationReceivedEmail({ application }) {
  const { first_name, email } = application;

  const bodyHtml = `
    <p style="margin: 0 0 16px 0;">
      Hi ${first_name},
    </p>
    <p style="margin: 0 0 16px 0;">
      We got your application to teach with Shape Your Destiny. We'll be in touch.
    </p>
    <p style="margin: 24px 0 0 0; font-size: 13px; color: #8B93A8;">
      Questions? Just reply to this email.
    </p>
  `;

  const html = buildEmailHTML({
    eyebrow: "Application Received",
    heading: `Thanks for applying, ${first_name}!`,
    bodyHtml,
  });

  const text = buildEmailText({
    heading: `Thanks for applying, ${first_name}!`,
    bodyText: `Hi ${first_name},

We got your application to teach with Shape Your Destiny. We'll be in touch.

Questions? Just reply to this email.`,
  });

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to: email,
    replyTo: "destiny@shapeyourdestiny.co",
    subject: "We got your application",
    html,
    text,
  });

  if (error) {
    console.error("Failed to send application received email:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Send email to substitute instructor when assigned to cover a class.
 * Groups multiple sessions into a single email.
 *
 * @param {Object} options
 * @param {Object} options.sub - The substitute instructor profile
 * @param {string} options.sub.email - Sub's email address
 * @param {string} options.sub.full_name - Sub's full name
 * @param {Object} options.absentInstructor - The instructor being covered
 * @param {string} options.absentInstructor.full_name - Absent instructor's full name
 * @param {Array} options.sessions - Array of session details
 * @param {string} options.sessions[].date - Session date (YYYY-MM-DD)
 * @param {string} options.sessions[].time - Session time
 * @param {string} options.sessions[].schoolName - School name
 * @param {string} options.sessions[].schoolAddress - School address (optional)
 * @param {string} options.sessions[].program - Program type (e.g., "Wellness", "Soccer")
 */
export async function sendSubAssignedEmail({ sub, absentInstructor, sessions }) {
  const firstName = sub.full_name?.split(" ")[0] || "there";
  const absentFirstName = absentInstructor.full_name?.split(" ")[0] || "an instructor";

  // Format dates for display
  const formatDate = (dateStr) => {
    const d = new Date(dateStr + "T00:00:00");
    return d.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
  };

  // Build session list HTML
  const sessionListHtml = sessions
    .map((s) => {
      const dateStr = formatDate(s.date);
      const addressLine = s.schoolAddress
        ? `<br /><span style="color: #8B93A8; font-size: 14px;">${s.schoolAddress}</span>`
        : "";
      return `
        <tr>
          <td style="padding: 12px 16px; border-bottom: 1px solid #DCE8FB;">
            <p style="margin: 0 0 4px 0; font-weight: 600; color: #16193B;">
              ${dateStr} at ${s.time}
            </p>
            <p style="margin: 0; color: #4A5170;">
              ${s.schoolName} &middot; ${s.program || "Wellness"}${addressLine}
            </p>
          </td>
        </tr>
      `;
    })
    .join("");

  // Build session list for plain text
  const sessionListText = sessions
    .map((s) => {
      const dateStr = formatDate(s.date);
      const addressLine = s.schoolAddress ? `\n   ${s.schoolAddress}` : "";
      return `- ${dateStr} at ${s.time}\n   ${s.schoolName} · ${s.program || "Wellness"}${addressLine}`;
    })
    .join("\n\n");

  const sessionsWord = sessions.length === 1 ? "class" : "classes";
  const dashboardUrl = `${process.env.NEXT_PUBLIC_SITE_URL || "https://shapeyourdestiny.co"}/instructor/dashboard`;

  const bodyHtml = `
    <p style="margin: 0 0 16px 0;">
      Hi ${firstName},
    </p>
    <p style="margin: 0 0 16px 0;">
      You've been assigned to cover ${sessions.length} ${sessionsWord} for ${absentFirstName}:
    </p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 20px 0; background: #F8FAFD; border-radius: 12px; overflow: hidden;">
      ${sessionListHtml}
    </table>
    <p style="margin: 16px 0 0 0;">
      Check your dashboard for the full schedule.
    </p>
    ${emailButton("View Your Schedule", dashboardUrl)}
    <p style="margin: 24px 0 0 0; font-size: 13px; color: #8B93A8;">
      Questions about this assignment? Reply to this email.
    </p>
  `;

  const html = buildEmailHTML({
    eyebrow: "Sub Assignment",
    heading: `You're covering for ${absentFirstName}`,
    bodyHtml,
  });

  const text = buildEmailText({
    heading: `You're covering for ${absentFirstName}`,
    bodyText: `Hi ${firstName},

You've been assigned to cover ${sessions.length} ${sessionsWord} for ${absentFirstName}:

${sessionListText}

Check your dashboard for the full schedule:
${dashboardUrl}

Questions about this assignment? Reply to this email.`,
  });

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to: sub.email,
    replyTo: "destiny@shapeyourdestiny.co",
    subject: `You're covering ${sessions.length} ${sessionsWord} for ${absentFirstName}`,
    html,
    text,
  });

  if (error) {
    console.error("Failed to send sub assigned email:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Send session review initial email (after last class)
 */
export async function sendSessionReviewEmail({ to, firstName, reviews }) {
  const reviewUrl = (id) => `${BASE_URL}/instructor/review/${id}`;

  // Format date for display
  const formatDateShort = (dateStr) => {
    const d = new Date(dateStr + "T12:00:00");
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}`;
  };

  const formatDateRange = (start, end) => {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const startD = new Date(start + "T12:00:00");
    const endD = new Date(end + "T12:00:00");
    return `${months[startD.getMonth()]} ${startD.getDate()} - ${months[endD.getMonth()]} ${endD.getDate()}`;
  };

  // Single review case
  if (reviews.length === 1) {
    const review = reviews[0];
    const programName = programShort(review.program);
    const infoRows = [
      `<strong>Program</strong>: ${programName}`,
      `<strong>Classes taught</strong>: ${review.classesTaught}`,
      `<strong>Dates</strong>: ${formatDateRange(review.sessionStart, review.sessionEnd)}`,
      `<strong>Review due</strong>: ${formatDateShort(review.dueDate)}`,
    ];
    if (review.shoutOutsCount > 0) {
      infoRows.push(`<strong>Shout-outs received</strong>: ${review.shoutOutsCount}`);
    }

    const bodyHtml = `
      <p style="margin: 0 0 16px 0;">
        Congrats on completing ${review.classesTaught} classes at ${review.schoolName}! Now it's time to wrap up your session with a quick review.
      </p>
      <p style="margin: 0 0 20px 0;">
        Your feedback helps us improve the program and gives you a chance to reflect on how the session went. It only takes a few minutes.
      </p>
      ${emailInfoBox("Your Session", infoRows.join("<br>"))}
      ${emailButton("Complete your review", reviewUrl(review.id))}
      <p style="margin: 24px 0 0 0; font-size: 13px; color: #8B93A8;">
        You can also find this in your Inbox in the app.
      </p>
    `;

    const html = buildEmailHTML({
      eyebrow: review.schoolName,
      heading: `Time for your session review, ${firstName}`,
      bodyHtml,
    });

    const text = buildEmailText({
      heading: `Time for your session review, ${firstName}`,
      bodyText: `Congrats on completing ${review.classesTaught} classes at ${review.schoolName}! Now it's time to wrap up your session with a quick review.

Your feedback helps us improve the program and gives you a chance to reflect on how the session went. It only takes a few minutes.

Your Session:
- Program: ${programName}
- Classes taught: ${review.classesTaught}
- Dates: ${formatDateRange(review.sessionStart, review.sessionEnd)}
- Review due: ${formatDateShort(review.dueDate)}${review.shoutOutsCount > 0 ? `\n- Shout-outs received: ${review.shoutOutsCount}` : ""}

Complete your review: ${reviewUrl(review.id)}

You can also find this in your Inbox in the app.`,
    });

    const { data, error } = await getResend().emails.send({
      from: FROM_EMAIL,
      to,
      replyTo: "destiny@shapeyourdestiny.co",
      subject: `${review.schoolName} complete - time for your review`,
      html,
      text,
    });

    if (error) {
      console.error("Failed to send session review email:", error);
      throw new Error(error.message || "Failed to send email");
    }

    return { success: true, id: data?.id };
  }

  // Multiple reviews case
  const totalClasses = reviews.reduce((sum, r) => sum + r.classesTaught, 0);

  const reviewListHtml = reviews.map((r) => `
    <tr>
      <td style="padding: 16px; border-bottom: 1px solid #DCE8FB;">
        <p style="margin: 0 0 4px 0; font-weight: 600; color: #16193B;">
          ${r.schoolName}
        </p>
        <p style="margin: 0 0 8px 0; font-size: 14px; color: #4A5170;">
          ${r.classesTaught} classes &middot; Due ${formatDateShort(r.dueDate)}
        </p>
        <a href="${reviewUrl(r.id)}" style="display: inline-block; padding: 8px 16px; background: #3E8FA0; color: white; text-decoration: none; border-radius: 6px; font-size: 14px; font-weight: 600;">
          Complete review
        </a>
      </td>
    </tr>
  `).join("");

  const bodyHtml = `
    <p style="margin: 0 0 16px 0;">
      Congrats on completing ${totalClasses} classes across ${reviews.length} schools! Now it's time to wrap up each session with a quick review.
    </p>
    <p style="margin: 0 0 20px 0;">
      Your feedback helps us improve the program and gives you a chance to reflect on how each session went. Each review only takes a few minutes.
    </p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 20px 0; background: #F8FAFD; border-radius: 12px; overflow: hidden;">
      ${reviewListHtml}
    </table>
    <p style="margin: 24px 0 0 0; font-size: 13px; color: #8B93A8;">
      You can also find these in your Inbox in the app.
    </p>
  `;

  const html = buildEmailHTML({
    eyebrow: `${reviews.length} Sessions`,
    heading: `Time for your session reviews, ${firstName}`,
    bodyHtml,
  });

  const reviewListText = reviews.map((r) =>
    `- ${r.schoolName} (${r.classesTaught} classes, due ${formatDateShort(r.dueDate)})\n  ${reviewUrl(r.id)}`
  ).join("\n\n");

  const text = buildEmailText({
    heading: `Time for your session reviews, ${firstName}`,
    bodyText: `Congrats on completing ${totalClasses} classes across ${reviews.length} schools! Now it's time to wrap up each session with a quick review.

Your feedback helps us improve the program and gives you a chance to reflect on how each session went. Each review only takes a few minutes.

${reviewListText}

You can also find these in your Inbox in the app.`,
  });

  const subject = `${reviews.length} sessions complete - time for your reviews`;

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    replyTo: "destiny@shapeyourdestiny.co",
    subject,
    html,
    text,
  });

  if (error) {
    console.error("Failed to send session review email:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Send session review reminder email
 */
/**
 * Send team event notification email
 */
export async function sendTeamEventEmail({ to, firstName, event }) {
  const inboxUrl = `${BASE_URL}/instructor/inbox`;

  // Format date
  const formatDate = (dateStr) => {
    const d = new Date(dateStr + "T12:00:00");
    const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    return `${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}`;
  };

  // Format time
  const formatTime = (timeStr) => {
    const [hours, minutes] = timeStr.split(":");
    const h = parseInt(hours);
    const ampm = h >= 12 ? "PM" : "AM";
    const displayHour = h > 12 ? h - 12 : h === 0 ? 12 : h;
    return `${displayHour}:${minutes} ${ampm}`;
  };

  const dateStr = formatDate(event.eventDate);
  const timeStr = `${formatTime(event.startTime)} - ${formatTime(event.endTime)}`;

  // Type badge colors
  const typeColors = {
    meeting: { bg: "rgba(31, 63, 145, 0.15)", text: "#1F3F91" },
    training: { bg: "rgba(62, 143, 160, 0.15)", text: "#3E8FA0" },
    social: { bg: "rgba(242, 166, 94, 0.15)", text: "#E08A3C" },
  };
  const typeColor = typeColors[event.type] || typeColors.meeting;
  const typeLabel = event.type.charAt(0).toUpperCase() + event.type.slice(1);

  // Build info table
  const infoRows = [];
  infoRows.push(`<strong>When</strong>: ${dateStr} at ${timeStr}`);
  if (event.location) {
    infoRows.push(`<strong>Where</strong>: ${event.location}`);
  }
  if (event.paid && event.payClasses) {
    infoRows.push(`<strong>Pay</strong>: ${event.payClasses} class${event.payClasses !== 1 ? "es" : ""}`);
  }
  if (!event.required) {
    infoRows.push(`<strong>Attendance</strong>: Optional`);
  }

  const bodyHtml = `
    <p style="margin: 0 0 16px 0;">
      Hi ${firstName},
    </p>
    <p style="margin: 0 0 16px 0;">
      You're invited to a team
      <span style="display: inline-block; padding: 4px 12px; background: ${typeColor.bg}; color: ${typeColor.text}; font-weight: 700; font-size: 12px; border-radius: 999px;">
        ${typeLabel}
      </span>
    </p>
    ${emailInfoBox("Event Details", infoRows.join("<br>"))}
    ${event.details ? `
    <p style="margin: 16px 0; color: #4A5170;">
      ${event.details.replace(/\n/g, "<br>")}
    </p>
    ` : ""}
    <p style="margin: 16px 0 0 0;">
      Please RSVP in the app so we know who's coming.
    </p>
    ${emailButton("Open in the app", inboxUrl)}
    <p style="margin: 24px 0 0 0; font-size: 13px; color: #8B93A8;">
      ${event.required ? "This event is required. If you can't make it, let us know why." : "This event is optional but we'd love to see you there!"}
    </p>
  `;

  const html = buildEmailHTML({
    eyebrow: `Team ${typeLabel}`,
    heading: event.title,
    bodyHtml,
  });

  const text = buildEmailText({
    heading: event.title,
    bodyText: `Hi ${firstName},

You're invited to a team ${typeLabel.toLowerCase()}.

When: ${dateStr} at ${timeStr}
${event.location ? `Where: ${event.location}\n` : ""}${event.paid && event.payClasses ? `Pay: ${event.payClasses} class${event.payClasses !== 1 ? "es" : ""}\n` : ""}${!event.required ? "Attendance: Optional\n" : ""}
${event.details || ""}

Please RSVP in the app so we know who's coming.

Open in the app: ${inboxUrl}

${event.required ? "This event is required. If you can't make it, let us know why." : "This event is optional but we'd love to see you there!"}`,
  });

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    replyTo: "destiny@shapeyourdestiny.co",
    subject: `${event.title} on ${dateStr.split(",")[0]}, ${dateStr.split(" ").slice(-2).join(" ")}`,
    html,
    text,
  });

  if (error) {
    console.error("Failed to send team event email:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Send session review reminder email
 */
export async function sendSessionReviewReminderEmail({ to, review, isOverdue = false }) {
  const reviewUrl = `${BASE_URL}/instructor/review/${review.id}`;

  const formatDateShort = (dateStr) => {
    const d = new Date(dateStr + "T12:00:00");
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}`;
  };

  const dueDateFormatted = formatDateShort(review.dueDate);

  let subject, heading, message, buttonText, footer;

  if (isOverdue) {
    subject = `Your ${review.schoolName} review is overdue`;
    heading = "Your session review is overdue";
    message = `Your ${review.schoolName} review was due ${dueDateFormatted}. Please take 2 minutes to finish it today.`;
    buttonText = "Finish review";
    footer = "This is the last email about it. You'll also see it when you open the app.";
  } else {
    subject = `Reminder: your ${review.schoolName} review is due ${dueDateFormatted}`;
    heading = `Your session review is due ${dueDateFormatted}`;
    message = `Please take 2 minutes to tell us how your ${review.schoolName} session went. Your feedback helps us plan the next one.`;
    buttonText = "Start review";
    footer = "You can also find it at the top of your Inbox in the app.";
  }

  const bodyHtml = `
    <p style="margin: 0 0 16px 0;">
      ${message}
    </p>
    ${emailButton(buttonText, reviewUrl)}
    <p style="margin: 24px 0 0 0; font-size: 13px; color: #8B93A8;">
      ${footer}
    </p>
  `;

  const html = buildEmailHTML({
    eyebrow: isOverdue ? "Overdue" : "Reminder",
    heading,
    bodyHtml,
  });

  const text = buildEmailText({
    heading,
    bodyText: `${message}

${buttonText}: ${reviewUrl}

${footer}`,
  });

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    replyTo: "destiny@shapeyourdestiny.co",
    subject,
    html,
    text,
  });

  if (error) {
    console.error("Failed to send session review reminder email:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Send notification to admins when a survey feedback is submitted (deprecated)
 * @deprecated Use sendSurveyResponseNotification instead
 */
export async function sendSurveyFeedbackNotification({
  surveySlug,
  school,
  district,
  overall,
  recommend,
  attendance,
  adminEmails,
}) {
  const adminUrl = `${BASE_URL}/admin/surveys/${surveySlug}`;

  // Format the survey name for display
  const surveyName = surveySlug === "soccer-feedback" ? "Intramural Soccer" : surveySlug;

  // Build stars display
  const starsHtml = overall
    ? Array.from({ length: 5 }, (_, i) =>
        `<span style="color: ${i < overall ? "#F2A93B" : "#DCE3F1"}; font-size: 18px;">★</span>`
      ).join("")
    : "Not rated";

  const bodyHtml = `
    <p style="margin: 0 0 16px 0;">
      New feedback from <strong>${school}</strong>.
    </p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 20px 0; background: #EAF1FC; border-radius: 12px;">
      <tr>
        <td style="padding: 20px;">
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
            <tr>
              <td style="padding: 4px 0;">
                <span style="font-size: 12px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">Overall Satisfaction</span><br>
                <span style="margin-top: 4px;">${starsHtml}</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 12px 0 4px 0;">
                <span style="font-size: 12px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">Would Recommend</span><br>
                <span style="color: #16193B; font-weight: 600; font-size: 20px;">${recommend !== undefined ? `${recommend}/10` : "Not rated"}</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 12px 0 4px 0;">
                <span style="font-size: 12px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">Attendance Change</span><br>
                <span style="color: #16193B; font-weight: 600;">${attendance || "Not specified"}</span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
    ${emailButton("View all responses", adminUrl)}
  `;

  const html = buildEmailHTML({
    eyebrow: `${surveyName} Feedback`,
    heading: `New feedback: ${school}`,
    bodyHtml,
  });

  const text = buildEmailText({
    heading: `New feedback: ${school}`,
    bodyText: `New feedback from ${school}.

Overall Satisfaction: ${overall ? `${overall}/5 stars` : "Not rated"}
Would Recommend: ${recommend !== undefined ? `${recommend}/10` : "Not rated"}
Attendance Change: ${attendance || "Not specified"}

View all responses: ${adminUrl}`,
  });

  const recipients = Array.isArray(adminEmails) ? adminEmails.filter(Boolean) : [adminEmails].filter(Boolean);
  if (recipients.length === 0) {
    console.warn("No admin emails provided for survey notification");
    return { success: true, id: null };
  }

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to: recipients,
    replyTo: "destiny@shapeyourdestiny.co",
    subject: `New soccer feedback: ${school}${district ? ` (${district})` : ""}`,
    html,
    text,
  });

  if (error) {
    console.error("Failed to send survey feedback notification:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Escape HTML special characters for safe display
 */
function escapeHtml(str) {
  if (typeof str !== "string") return str;
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

/**
 * Check if any rating in answers is low (1 or 2)
 */
function hasLowRating(answers) {
  if (typeof answers?.overall === "number" && answers.overall <= 2) {
    return true;
  }
  if (answers?.ratings && typeof answers.ratings === "object") {
    for (const value of Object.values(answers.ratings)) {
      if (typeof value === "number" && value <= 2) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Send comprehensive notification to admins when a survey response is submitted
 */
export async function sendSurveyResponseNotification({
  responseId,
  surveySlug,
  survey,
  answers,
  school,
  district,
  role,
  name,
  submittedAt,
  districtSlug,
  adminEmails,
}) {
  const adminUrl = `${BASE_URL}/admin/surveys/${surveySlug}/${districtSlug}?r=${responseId}`;
  const surveyName = surveySlug === "soccer-feedback" ? "Intramural Soccer" : surveySlug;

  // Check if any rating is low
  const isLowRating = hasLowRating(answers);

  // Format date/time in Pacific
  const dateObj = new Date(submittedAt);
  const pacificDate = dateObj.toLocaleDateString("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const pacificTime = dateObj.toLocaleTimeString("en-US", {
    timeZone: "America/Los_Angeles",
    hour: "numeric",
    minute: "2-digit",
  });

  // Build header info
  const headerParts = [];
  if (school) headerParts.push(`<strong>${escapeHtml(school)}</strong>`);
  if (district) headerParts.push(escapeHtml(district));
  if (role) headerParts.push(escapeHtml(role));

  const headerHtml = `
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 0 0 24px 0; background: #EAF1FC; border-radius: 12px;">
      <tr>
        <td style="padding: 16px 20px;">
          <p style="margin: 0 0 4px 0; font-size: 16px; color: #16193B;">
            ${headerParts.length > 0 ? headerParts.join(" · ") : "Anonymous response"}
          </p>
          <p style="margin: 0; font-size: 14px; color: #4A5170;">
            ${name ? escapeHtml(name) : "Anonymous"} · ${pacificDate} at ${pacificTime} PT
          </p>
        </td>
      </tr>
    </table>
  `;

  // Build sections with questions
  let sectionsHtml = "";
  let sectionsText = "";

  for (const section of survey.sections || []) {
    sectionsHtml += `
      <p style="margin: 24px 0 12px 0; font-size: 14px; font-weight: 700; color: #1F3F91; text-transform: uppercase; letter-spacing: 0.05em;">
        ${escapeHtml(section.title)}
      </p>
    `;
    sectionsText += `\n--- ${section.title} ---\n`;

    for (const q of section.questions) {
      const value = answers[q.id];
      let displayHtml = "";
      let displayText = "";

      // Format answer based on question type
      if (value === undefined || value === null || value === "") {
        displayHtml = `<span style="color: #8B93A8;">No answer</span>`;
        displayText = "No answer";
      } else if (q.type === "stars") {
        const starsHtml = Array.from({ length: 5 }, (_, i) =>
          `<span style="color: ${i < value ? "#F2A93B" : "#DCE3F1"}; font-size: 16px;">★</span>`
        ).join("");
        displayHtml = `${starsHtml} <span style="color: #16193B; font-weight: 600;">${value} of 5 stars</span>`;
        displayText = `${value} of 5 stars`;
      } else if (q.type === "grid") {
        const gridLines = [];
        const gridLinesText = [];
        for (const row of q.rows) {
          const rowVal = value?.[row];
          if (rowVal !== undefined && rowVal !== null) {
            gridLines.push(`<span style="color: #16193B;">${escapeHtml(row)}: <strong>${rowVal} of 5</strong></span>`);
            gridLinesText.push(`${row}: ${rowVal} of 5`);
          }
        }
        displayHtml = gridLines.length > 0 ? gridLines.join("<br>") : `<span style="color: #8B93A8;">No answer</span>`;
        displayText = gridLinesText.length > 0 ? gridLinesText.join("\n") : "No answer";
      } else if (q.type === "scale") {
        displayHtml = `<span style="color: #16193B; font-weight: 600;">${value} out of ${q.max}</span>`;
        displayText = `${value} out of ${q.max}`;
      } else if (q.type === "checkboxes" && Array.isArray(value)) {
        displayHtml = `<span style="color: #16193B;">${value.map(v => escapeHtml(v)).join(", ")}</span>`;
        displayText = value.join(", ");
      } else if (q.type === "long" || q.type === "short") {
        // Preserve line breaks in long text
        const escapedValue = escapeHtml(value);
        displayHtml = `<span style="color: #16193B; white-space: pre-wrap;">${escapedValue.replace(/\n/g, "<br>")}</span>`;
        displayText = value;
      } else if (q.type === "consent") {
        displayHtml = `<span style="color: #16193B;">${value ? "Yes" : "No"}</span>`;
        displayText = value ? "Yes" : "No";
      } else {
        displayHtml = `<span style="color: #16193B;">${escapeHtml(String(value))}</span>`;
        displayText = String(value);
      }

      // Check if this is a low-rating follow-up question
      const isFollowUp = q.followUpFor && hasLowRating(answers);

      sectionsHtml += `
        <div style="margin: 12px 0; padding: 12px 16px; background: ${isFollowUp ? "#FFF8F0" : "#F8FAFD"}; border-radius: 8px; border-left: 3px solid ${isFollowUp ? "#E08A3C" : "#DCE8FB"};">
          <p style="margin: 0 0 6px 0; font-size: 12px; color: #4A5170;">
            ${escapeHtml(q.label)}${isFollowUp ? " <em>(follow-up)</em>" : ""}
          </p>
          <div style="margin: 0; font-size: 14px; line-height: 1.5;">
            ${displayHtml}
          </div>
        </div>
      `;

      sectionsText += `\n${q.label}\n${displayText}\n`;
    }
  }

  const bodyHtml = `
    ${headerHtml}
    ${sectionsHtml}
    ${emailButton("Open this response", adminUrl)}
  `;

  const html = buildEmailHTML({
    eyebrow: `${surveyName} Feedback`,
    heading: `New response: ${school || "School not given"}`,
    bodyHtml,
  });

  const headerText = [
    school || "School not given",
    district,
    role,
    name || "Anonymous",
  ].filter(Boolean).join(" · ");

  const text = buildEmailText({
    heading: `New response: ${school || "School not given"}`,
    bodyText: `${headerText}
${pacificDate} at ${pacificTime} PT
${sectionsText}

Open this response: ${adminUrl}`,
  });

  // Build subject line
  let subject = `New soccer feedback: ${school || "School not given"} (${district})`;
  if (isLowRating) {
    subject += " - Low rating";
  }

  const recipients = Array.isArray(adminEmails) ? adminEmails.filter(Boolean) : [adminEmails].filter(Boolean);
  if (recipients.length === 0) {
    console.warn("No admin emails provided for survey notification");
    return { success: true, id: null };
  }

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to: recipients,
    replyTo: "destiny@shapeyourdestiny.co",
    subject,
    html,
    text,
  });

  if (error) {
    console.error("Failed to send survey response notification:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Send email notification when an instructor updates their availability.
 * Sent to AVAILABILITY_NOTIFY_EMAIL env var (default: heather@shapeyourdestiny.co)
 *
 * Uses the "hours you CAN teach" model:
 * - Shows available time ranges per day
 * - Format: "Mon: 6:45 AM to 5:30 PM", "Tue: 1:00 PM to 5:30 PM", "Thu: Not available"
 *
 * @param {Object} options
 * @param {string} options.instructorName - Instructor's full name
 * @param {boolean} options.isNew - True if this is first time setting availability
 * @param {Object|null} options.before - Previous availability state
 * @param {Object} options.after - New availability state
 */
export async function sendAvailabilityChangedEmail({
  instructorName,
  isNew,
  before,
  after,
}) {
  const to = process.env.AVAILABILITY_NOTIFY_EMAIL || "heather@shapeyourdestiny.co";

  const firstName = instructorName?.split(" ")[0] || "An instructor";
  const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"];

  // Helper to convert 24-hour time to display format
  const formatTime = (timeStr) => {
    if (!timeStr) return "";
    const [h, m] = timeStr.split(":").map(Number);
    const ampm = h >= 12 ? "PM" : "AM";
    const hour = h > 12 ? h - 12 : h === 0 ? 12 : h;
    return `${hour}:${m.toString().padStart(2, "0")} ${ampm}`;
  };

  // Format hours for display (new "hours you CAN teach" model)
  const formatHoursForEmail = (hours) => {
    const lines = [];

    for (const day of WEEKDAYS) {
      const dayHours = hours?.[day];
      if (!dayHours || dayHours.length === 0) {
        lines.push(`${day}: Not available`);
      } else {
        const ranges = dayHours.map((r) => `${formatTime(r.start)} to ${formatTime(r.end)}`).join(", ");
        lines.push(`${day}: ${ranges}`);
      }
    }

    return lines;
  };

  // Determine changed days
  const findChangedDays = () => {
    const beforeHours = before?.hours || {};
    const afterHours = after?.hours || {};

    const changed = [];

    for (const day of WEEKDAYS) {
      if (JSON.stringify(beforeHours[day]) !== JSON.stringify(afterHours[day])) {
        changed.push(day);
      }
    }

    return changed;
  };

  const changedDays = findChangedDays();

  const subject = isNew
    ? `${instructorName} set their availability`
    : `${instructorName} updated their availability`;

  // Build comparison table HTML
  let tableHtml = "";

  if (!isNew && before) {
    tableHtml = `
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 20px 0; border-collapse: collapse;">
        <tr>
          <th style="padding: 10px 12px; background: #EAF1FC; text-align: left; font-size: 12px; color: #4A5170; border-bottom: 1px solid #DCE8FB;">Day</th>
          <th style="padding: 10px 12px; background: #EAF1FC; text-align: left; font-size: 12px; color: #4A5170; border-bottom: 1px solid #DCE8FB;">Before</th>
          <th style="padding: 10px 12px; background: #EAF1FC; text-align: left; font-size: 12px; color: #4A5170; border-bottom: 1px solid #DCE8FB;">Now</th>
        </tr>
    `;

    for (const day of WEEKDAYS) {
      const beforeHours = before?.hours?.[day];
      const afterHours = after?.hours?.[day];
      const isChanged = changedDays.includes(day);

      const formatDayData = (dayHours) => {
        if (!dayHours || dayHours.length === 0) return "Not available";
        return dayHours.map((r) => `${formatTime(r.start)}-${formatTime(r.end)}`).join(", ");
      };

      const beforeText = formatDayData(beforeHours);
      const afterText = formatDayData(afterHours);

      const rowStyle = isChanged ? "background: #FFF8F0;" : "";
      const fontWeight = isChanged ? "font-weight: 700;" : "";

      tableHtml += `
        <tr style="${rowStyle}">
          <td style="padding: 10px 12px; border-bottom: 1px solid #EAF1FC; font-size: 13px; ${fontWeight}">${day}</td>
          <td style="padding: 10px 12px; border-bottom: 1px solid #EAF1FC; font-size: 13px; color: #8B93A8;">${beforeText}</td>
          <td style="padding: 10px 12px; border-bottom: 1px solid #EAF1FC; font-size: 13px; ${fontWeight}">${afterText}</td>
        </tr>
      `;
    }

    tableHtml += "</table>";
  } else {
    // New availability - just show current state
    const hoursLines = formatHoursForEmail(after?.hours);
    tableHtml = `
      <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 20px 0; background: #F8FAFD; border-radius: 12px;">
        <tr>
          <td style="padding: 16px 20px;">
            <p style="margin: 0 0 8px 0; font-size: 12px; color: #4A5170; text-transform: uppercase; letter-spacing: 0.05em;">
              When They Can Teach
            </p>
            <p style="margin: 0; font-size: 14px; color: #16193B; line-height: 1.6;">
              ${hoursLines.join("<br>")}
            </p>
          </td>
        </tr>
      </table>
    `;
  }

  // Max classes and note
  let extraInfo = "";
  let extraInfoText = "";

  if (after.max_classes_per_week != null) {
    extraInfo += `<p style="margin: 12px 0 0 0; font-size: 14px; color: #4A5170;">
      <strong>Max classes per week:</strong> ${after.max_classes_per_week}
    </p>`;
    extraInfoText += `\nMax classes per week: ${after.max_classes_per_week}`;
  }

  if (after.note) {
    extraInfo += `<p style="margin: 12px 0 0 0; font-size: 14px; color: #4A5170;">
      <strong>Note:</strong> ${after.note}
    </p>`;
    extraInfoText += `\nNote: ${after.note}`;
  }

  const bodyHtml = `
    <p style="margin: 0 0 16px 0;">
      ${firstName} ${isNew ? "set" : "updated"} when they can teach.
    </p>
    ${tableHtml}
    ${extraInfo}
  `;

  const html = buildEmailHTML({
    eyebrow: "Availability Update",
    heading: subject,
    bodyHtml,
  });

  const hoursTextLines = formatHoursForEmail(after?.hours);
  const bodyText = isNew
    ? `${firstName} set when they can teach.\n\n${hoursTextLines.join("\n")}${extraInfoText}`
    : `${firstName} updated when they can teach.\n\nChanged days: ${changedDays.join(", ") || "None"}\n\nAvailable hours:\n${hoursTextLines.join("\n")}${extraInfoText}`;

  const text = buildEmailText({
    heading: subject,
    bodyText,
  });

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    replyTo: "destiny@shapeyourdestiny.co",
    subject,
    html,
    text,
  });

  if (error) {
    console.error("Failed to send availability changed email:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Send email to instructor when assigned to new classes
 * Groups multiple classes into a single email
 *
 * @param {Object} options
 * @param {string} options.to - Instructor's email
 * @param {string} options.firstName - Instructor's first name
 * @param {Array} options.classes - Array of class details
 *   Each: { school, program, days, time, startDate }
 */
export async function sendNewClassesEmail({ to, firstName, classes }) {
  const dashboardUrl = `${BASE_URL}/instructor/schedule`;

  const formatDate = (dateStr) => {
    if (!dateStr) return "";
    const d = new Date(dateStr + "T12:00:00");
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${months[d.getMonth()]} ${d.getDate()}`;
  };

  const classCount = classes.length;
  const classWord = classCount === 1 ? "class" : "classes";

  // Build class list HTML
  const classListHtml = classes
    .map((c) => {
      const startLabel = c.startDate ? ` starting ${formatDate(c.startDate)}` : "";
      return `
        <tr>
          <td style="padding: 12px 16px; border-bottom: 1px solid #DCE8FB;">
            <p style="margin: 0 0 4px 0; font-weight: 600; color: #16193B;">
              ${c.school} &middot; ${c.program || "Wellness"}
            </p>
            <p style="margin: 0; font-size: 14px; color: #4A5170;">
              ${c.days} at ${c.time}${startLabel}
            </p>
          </td>
        </tr>
      `;
    })
    .join("");

  // Build class list for plain text
  const classListText = classes
    .map((c) => {
      const startLabel = c.startDate ? ` starting ${formatDate(c.startDate)}` : "";
      return `- ${c.school} · ${c.program || "Wellness"}\n  ${c.days} at ${c.time}${startLabel}`;
    })
    .join("\n\n");

  const bodyHtml = `
    <p style="margin: 0 0 16px 0;">
      Hi ${firstName},
    </p>
    <p style="margin: 0 0 16px 0;">
      You've been assigned to ${classCount} new ${classWord}:
    </p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 20px 0; background: #F8FAFD; border-radius: 12px; overflow: hidden;">
      ${classListHtml}
    </table>
    <p style="margin: 16px 0 0 0;">
      Check your schedule for the full details.
    </p>
    ${emailButton("View Your Schedule", dashboardUrl)}
    <p style="margin: 24px 0 0 0; font-size: 13px; color: #8B93A8;">
      Questions? Reply to this email.
    </p>
  `;

  const html = buildEmailHTML({
    eyebrow: "New Assignment",
    heading: `You've been assigned ${classCount} new ${classWord}`,
    bodyHtml,
  });

  const text = buildEmailText({
    heading: `You've been assigned ${classCount} new ${classWord}`,
    bodyText: `Hi ${firstName},

You've been assigned to ${classCount} new ${classWord}:

${classListText}

Check your schedule for the full details:
${dashboardUrl}

Questions? Reply to this email.`,
  });

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    replyTo: "destiny@shapeyourdestiny.co",
    subject: `You've been assigned ${classCount} new ${classWord}`,
    html,
    text,
  });

  if (error) {
    console.error("Failed to send new classes email:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Send email to instructor with their assignment updates
 * Includes both added and removed classes in one email
 *
 * @param {Object} options
 * @param {string} options.to - Instructor's email
 * @param {string} options.firstName - Instructor's first name
 * @param {Array} options.added - Array of added class details
 *   Each: { school, address, district, program, days, time, endTime, startDate, endDate }
 * @param {Array} options.removed - Array of removed class details
 *   Each: { school, program, days, time, movedTo }
 */
export async function sendAssignmentUpdateEmail({ to, firstName, added = [], removed = [] }) {
  const dashboardUrl = `${BASE_URL}/instructor/schedule`;

  const formatDate = (dateStr) => {
    if (!dateStr) return "";
    const d = new Date(dateStr + "T12:00:00");
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${months[d.getMonth()]} ${d.getDate()}`;
  };

  const formatTime = (timeStr) => {
    if (!timeStr) return "";
    const match = timeStr.match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
    if (!match) return timeStr;
    const hours = parseInt(match[1], 10);
    const mins = match[2];
    const ampm = match[3]?.toLowerCase() || "";
    if (!ampm) {
      const h = hours;
      if (h >= 12) return `${h === 12 ? 12 : h - 12}:${mins} PM`;
      return `${h === 0 ? 12 : h}:${mins} AM`;
    }
    return `${hours}:${mins} ${ampm.toUpperCase()}`;
  };

  // Group classes into blocks if they share a blockId
  const groupClassesIntoBlocks = (classes) => {
    const groups = [];
    const blockMap = new Map(); // blockId -> { classes, ... }
    const standalone = [];

    for (const c of classes) {
      if (c.blockId) {
        if (!blockMap.has(c.blockId)) {
          blockMap.set(c.blockId, {
            blockId: c.blockId,
            school: c.school,
            address: c.address,
            days: c.days,
            startDate: c.startDate,
            endDate: c.endDate,
            classes: [],
          });
        }
        blockMap.get(c.blockId).classes.push(c);
      } else {
        standalone.push(c);
      }
    }

    // Convert blocks to group entries
    for (const [, block] of blockMap) {
      // Sort classes by time
      block.classes.sort((a, b) => (a.time || "").localeCompare(b.time || ""));
      groups.push({ type: "block", ...block });
    }

    // Add standalone classes
    for (const c of standalone) {
      groups.push({ type: "single", ...c });
    }

    return groups;
  };

  // Render a single class row
  const renderClassRow = (c) => {
    // Check if times vary by day
    let timeDisplay;
    if (c.dayTimes && Object.keys(c.dayTimes).length > 0) {
      // Check if times actually differ
      const dayTimeValues = Object.entries(c.dayTimes);
      const firstTime = dayTimeValues[0]?.[1]?.time;
      const timesVary = dayTimeValues.some(([, dt]) => dt.time !== firstTime);

      if (timesVary) {
        // Show each day with its time range: "Mon 2:00 PM - 4:00 PM, Wed 3:00 PM - 5:00 PM"
        const days = c.days?.split(", ") || Object.keys(c.dayTimes);
        timeDisplay = days.map(day => {
          const dayData = c.dayTimes[day] || {};
          const startTime = dayData.time || c.time;
          const endTime = dayData.end_time || c.endTime;
          if (endTime) {
            return `${day} ${formatTime(startTime)} - ${formatTime(endTime)}`;
          }
          return `${day} ${formatTime(startTime)}`;
        }).join(", ");
      } else {
        // All same time, show normally
        const timeRange = c.endTime ? `${formatTime(c.time)} to ${formatTime(c.endTime)}` : formatTime(c.time);
        timeDisplay = `${c.days} at ${timeRange}`;
      }
    } else {
      const timeRange = c.endTime ? `${formatTime(c.time)} to ${formatTime(c.endTime)}` : formatTime(c.time);
      timeDisplay = `${c.days} at ${timeRange}`;
    }

    const dateRange = c.startDate ? (c.endDate ? `${formatDate(c.startDate)} - ${formatDate(c.endDate)}` : `Starting ${formatDate(c.startDate)}`) : "";
    return `
      <tr>
        <td style="padding: 14px 16px; border-bottom: 1px solid rgba(61, 139, 54, 0.15);">
          <p style="margin: 0 0 4px 0; font-weight: 700; color: #16193B;">
            ${c.school}
          </p>
          <p style="margin: 0; font-size: 14px; color: #4A5170;">
            ${c.program || "Wellness"} &middot; ${timeDisplay}${dateRange ? ` &middot; ${dateRange}` : ""}
          </p>
          ${c.address ? `<p style="margin: 4px 0 0 0; font-size: 13px; color: #8B93A8;">${c.address}</p>` : ""}
        </td>
      </tr>
    `;
  };

  // Render a block of back-to-back classes
  const renderBlockRow = (block) => {
    const times = block.classes.map(c => formatTime(c.time)).join(" to ");
    const dateRange = block.startDate ? (block.endDate ? `${formatDate(block.startDate)} - ${formatDate(block.endDate)}` : `Starting ${formatDate(block.startDate)}`) : "";
    return `
      <tr>
        <td style="padding: 14px 16px; border-bottom: 1px solid rgba(61, 139, 54, 0.15);">
          <p style="margin: 0 0 4px 0;">
            <span style="display: inline-block; padding: 2px 8px; background: #EEF8FA; color: #1F6F7E; font-size: 11px; font-weight: 700; border-radius: 4px; margin-right: 8px;">
              Back to back · ${block.classes.length} classes
            </span>
          </p>
          <p style="margin: 0 0 4px 0; font-weight: 700; color: #16193B;">
            ${block.school}
          </p>
          <p style="margin: 0; font-size: 14px; color: #4A5170;">
            ${block.days} ${times}${dateRange ? ` &middot; ${dateRange}` : ""}
          </p>
          <p style="margin: 4px 0 0 0; font-size: 13px; color: #8B93A8;">
            ${block.classes.map(c => `${c.program || "Wellness"} at ${formatTime(c.time)}`).join(" · ")}
          </p>
          ${block.address ? `<p style="margin: 4px 0 0 0; font-size: 13px; color: #8B93A8;">${block.address}</p>` : ""}
        </td>
      </tr>
    `;
  };

  // Group and render added classes
  const groupedAdded = groupClassesIntoBlocks(added);

  // Build added classes HTML
  const addedHtml = added.length > 0 ? `
    <p style="margin: 24px 0 12px 0; font-size: 14px; font-weight: 700; color: #3D8B36; text-transform: uppercase; letter-spacing: 0.03em;">
      Added
    </p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 0 0 20px 0; background: #F0F8EF; border-radius: 12px; overflow: hidden;">
      ${groupedAdded.map((item) => item.type === "block" ? renderBlockRow(item) : renderClassRow(item)).join("")}
    </table>
  ` : "";

  // Build removed classes HTML
  const removedHtml = removed.length > 0 ? `
    <p style="margin: 24px 0 12px 0; font-size: 14px; font-weight: 700; color: #C44536; text-transform: uppercase; letter-spacing: 0.03em;">
      Removed
    </p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 0 0 20px 0; background: #FDF5F4; border-radius: 12px; overflow: hidden;">
      ${removed.map((c) => `
        <tr>
          <td style="padding: 14px 16px; border-bottom: 1px solid rgba(196, 69, 54, 0.15);">
            <p style="margin: 0 0 4px 0; font-weight: 700; color: #16193B;">
              ${c.school}
            </p>
            <p style="margin: 0; font-size: 14px; color: #4A5170;">
              ${c.program || "Wellness"} &middot; ${c.days} at ${formatTime(c.time)}
            </p>
            ${c.movedTo ? `<p style="margin: 4px 0 0 0; font-size: 13px; color: #8B93A8;">Now taught by ${c.movedTo}</p>` : ""}
          </td>
        </tr>
      `).join("")}
    </table>
  ` : "";

  // Determine subject and heading
  const hasAdded = added.length > 0;
  const hasRemoved = removed.length > 0;
  let subject, heading, intro;

  if (hasAdded && hasRemoved) {
    subject = `Your schedule has been updated`;
    heading = "Your schedule has been updated";
    intro = `Hi ${firstName}, your teaching schedule has changed. Here's what's new:`;
  } else if (hasAdded) {
    const classWord = added.length === 1 ? "class" : "classes";
    subject = `You've been assigned ${added.length} new ${classWord}`;
    heading = `You've been assigned ${added.length} new ${classWord}`;
    intro = `Hi ${firstName}, you've been assigned to teach:`;
  } else if (hasRemoved) {
    const classWord = removed.length === 1 ? "class" : "classes";
    subject = `${removed.length} ${classWord} removed from your schedule`;
    heading = `${removed.length} ${classWord} removed from your schedule`;
    intro = `Hi ${firstName}, the following classes have been removed from your schedule:`;
  } else {
    return { success: true, id: null }; // Nothing to send
  }

  const bodyHtml = `
    <p style="margin: 0 0 20px 0;">
      ${intro}
    </p>
    ${addedHtml}
    ${removedHtml}
    <p style="margin: 20px 0 0 0;">
      Check your schedule for the full details.
    </p>
    ${emailButton("View Your Schedule", dashboardUrl)}
    <p style="margin: 24px 0 0 0; font-size: 13px; color: #8B93A8;">
      Questions? Reply to this email.
    </p>
  `;

  const html = buildEmailHTML({
    eyebrow: "Schedule Update",
    heading,
    bodyHtml,
  });

  // Helper to format class time display for plain text
  const formatClassTimeText = (c) => {
    if (c.dayTimes && Object.keys(c.dayTimes).length > 0) {
      const dayTimeValues = Object.entries(c.dayTimes);
      const firstTime = dayTimeValues[0]?.[1]?.time;
      const timesVary = dayTimeValues.some(([, dt]) => dt.time !== firstTime);

      if (timesVary) {
        const days = c.days?.split(", ") || Object.keys(c.dayTimes);
        return days.map(day => {
          const dayData = c.dayTimes[day] || {};
          const startTime = dayData.time || c.time;
          const endTime = dayData.end_time || c.endTime;
          if (endTime) {
            return `${day} ${formatTime(startTime)} - ${formatTime(endTime)}`;
          }
          return `${day} ${formatTime(startTime)}`;
        }).join(", ");
      }
    }
    const timeRange = c.endTime ? `${formatTime(c.time)} to ${formatTime(c.endTime)}` : formatTime(c.time);
    return `${c.days} at ${timeRange}`;
  };

  // Plain text version - use grouped format
  const addedText = added.length > 0
    ? `ADDED:\n${groupedAdded.map((item) => {
        if (item.type === "block") {
          const times = item.classes.map(c => formatTime(c.time)).join(" to ");
          return `- ${item.school} · Back to back · ${item.days} ${times}\n  (${item.classes.map(c => c.program || "Wellness").join(" + ")})`;
        }
        return `- ${item.school} · ${item.program || "Wellness"} · ${formatClassTimeText(item)}`;
      }).join("\n")}\n`
    : "";

  const removedText = removed.length > 0
    ? `REMOVED:\n${removed.map((c) => `- ${c.school} · ${c.program || "Wellness"} · ${c.days} at ${formatTime(c.time)}${c.movedTo ? ` (now taught by ${c.movedTo})` : ""}`).join("\n")}\n`
    : "";

  const text = buildEmailText({
    heading,
    bodyText: `${intro}

${addedText}${removedText}
Check your schedule for the full details:
${dashboardUrl}

Questions? Reply to this email.`,
  });

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    replyTo: "destiny@shapeyourdestiny.co",
    subject,
    html,
    text,
  });

  if (error) {
    console.error("Failed to send assignment update email:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Send email to instructor when their class is canceled.
 * Used when a class is deleted or ended early.
 *
 * @param {Object} options
 * @param {string} options.to - Instructor's email
 * @param {string} options.firstName - Instructor's first name
 * @param {string} options.schoolName - School name
 * @param {string} options.program - Program name (e.g., "Youth Wellness", "Soccer")
 * @param {string} options.days - Days string (e.g., "Mon & Wed")
 * @param {string} options.time - Class time (e.g., "2:00 PM")
 */
export async function sendClassCanceledEmail({
  to,
  firstName,
  schoolName,
  program: _program, // Currently unused, but kept for future use
  days,
  time,
}) {
  const dashboardUrl = `${BASE_URL}/instructor/schedule`;

  const bodyHtml = `
    <p style="margin: 0 0 16px 0;">
      Hi ${firstName},
    </p>
    <p style="margin: 0 0 16px 0;">
      Your class at <strong>${schoolName}</strong> (${days} at ${time}) has been canceled.
    </p>
    <p style="margin: 0 0 16px 0;">
      This class has been removed from your schedule. Check your dashboard for your updated schedule.
    </p>
    ${emailButton("View Your Schedule", dashboardUrl)}
    <p style="margin: 24px 0 0 0; font-size: 13px; color: #8B93A8;">
      Questions? Reply to this email.
    </p>
  `;

  const html = buildEmailHTML({
    eyebrow: "Schedule Update",
    heading: "Your class has been canceled",
    bodyHtml,
  });

  const text = buildEmailText({
    heading: "Your class has been canceled",
    bodyText: `Hi ${firstName},

Your class at ${schoolName} (${days} at ${time}) has been canceled.

This class has been removed from your schedule. Check your dashboard for your updated schedule:
${dashboardUrl}

Questions? Reply to this email.`,
  });

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to,
    replyTo: "destiny@shapeyourdestiny.co",
    subject: `Your class at ${schoolName} has been canceled`,
    html,
    text,
  });

  if (error) {
    console.error("Failed to send class canceled email:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}

/**
 * Send notification to admins when a party RSVP is submitted
 */
export async function sendPartyRsvpNotification({
  eventTitle,
  name,
  attending,
  guestAdults,
  guestKids,
  isUpdate,
  adminEmails,
}) {
  const statusText = attending
    ? guestAdults > 0 || guestKids > 0
      ? `coming with ${[guestAdults > 0 ? `${guestAdults} adult${guestAdults > 1 ? "s" : ""}` : "", guestKids > 0 ? `${guestKids} kid${guestKids > 1 ? "s" : ""}` : ""].filter(Boolean).join(" and ")}`
      : "coming"
    : "can't make it";

  const subject = `${isUpdate ? "Updated RSVP" : "RSVP"} for ${eventTitle}: ${name}, ${statusText}`;

  const bodyText = `${name} ${isUpdate ? "updated their RSVP" : "responded"}: ${statusText}`;

  const recipients = Array.isArray(adminEmails) ? adminEmails.filter(Boolean) : [adminEmails].filter(Boolean);
  if (recipients.length === 0) {
    return { success: true, id: null };
  }

  const { data, error } = await getResend().emails.send({
    from: FROM_EMAIL,
    to: recipients,
    replyTo: "destiny@shapeyourdestiny.co",
    subject,
    text: bodyText,
  });

  if (error) {
    console.error("Failed to send party RSVP notification:", error);
    throw new Error(error.message || "Failed to send email");
  }

  return { success: true, id: data?.id };
}