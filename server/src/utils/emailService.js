import nodemailer from 'nodemailer';

/**
 * AgriCycle Email Service
 * Handles transactional email notifications (Welcome on Sign-Up, Exchange alerts, etc.)
 */

const PLACEHOLDER_VALUES = [
  'your_email@gmail.com',
  'your_gmail_app_password',
  'your_password',
  'your_brevo_api_key',
  'your_resend_api_key',
  '',
];

function isRealEnvValue(val) {
  const cleaned = String(val || '').trim();
  const lower = cleaned.toLowerCase();
  return Boolean(cleaned && !PLACEHOLDER_VALUES.includes(lower) && !lower.startsWith('your_'));
}

function normalizeSmtpPass(host, rawPass) {
  const cleaned = String(rawPass || '').trim();
  if (String(host || '').toLowerCase().includes('gmail')) {
    return cleaned.replace(/\s+/g, '');
  }
  return cleaned;
}

export const isSmtpConfigured = () => {
  const user = (process.env.EMAIL_USER || '').trim();
  const pass = (process.env.EMAIL_PASS || '').trim();
  return isRealEnvValue(user) && isRealEnvValue(pass);
};

export const getHttpsEmailProvider = () => {
  if (isRealEnvValue(process.env.BREVO_API_KEY)) return 'brevo';
  if (isRealEnvValue(process.env.RESEND_API_KEY)) return 'resend';
  if (isRealEnvValue(process.env.EMAIL_WEBHOOK_URL)) return 'webhook';
  return null;
};

/**
 * Check if real SMTP credentials or HTTPS email provider credentials are configured
 */
export const isEmailConfigured = () => {
  return isSmtpConfigured() || Boolean(getHttpsEmailProvider());
};

/**
 * Create reusable Nodemailer transporter
 */
const createTransporter = () => {
  const host = process.env.EMAIL_HOST || 'smtp.gmail.com';
  const port = parseInt(process.env.EMAIL_PORT || '587', 10);
  const secure = port === 465;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
    auth: {
      user: (process.env.EMAIL_USER || '').trim(),
      pass: normalizeSmtpPass(host, process.env.EMAIL_PASS),
    },
    tls: {
      rejectUnauthorized: false, // Prevents self-signed cert blocks in local/dev
    },
  });
};

/**
 * Generate responsive HTML template for AgriCycle Welcome Email
 */
const getWelcomeEmailHtml = ({ name, email, role, organization }) => {
  const roleName = role === 'utilizer' ? 'Agro-Industry / Utilizer' : 'Farmer / Waste Generator';
  const roleTip =
    role === 'utilizer'
      ? 'Browse regional agricultural waste listings, request proximity-matched bulk orders, and calculate your circular environmental savings.'
      : 'Create listings for your crop residue (paddy straw, coconut husk, bagasse), get instant AI quality grading, and connect with nearby verified buyers.';

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Welcome to AgriCycle</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      line-height: 1.6;
      color: #24331e;
      background-color: #f7f9f4;
      margin: 0;
      padding: 0;
    }
    .wrapper {
      max-width: 600px;
      margin: 24px auto;
      background: #ffffff;
      border: 1px solid #dbe6d1;
      border-radius: 12px;
      overflow: hidden;
      box-shadow: 0 4px 14px rgba(46, 74, 30, 0.08);
    }
    .header {
      background: linear-gradient(135deg, #1b3d17 0%, #2f6a27 100%);
      color: #ffffff;
      padding: 32px 28px;
      text-align: center;
    }
    .header h1 {
      margin: 0 0 6px 0;
      font-size: 26px;
      font-weight: 700;
      letter-spacing: -0.5px;
    }
    .header p {
      margin: 0;
      font-size: 14px;
      color: #c9e8be;
    }
    .content {
      padding: 32px 28px;
    }
    .greeting {
      font-size: 18px;
      font-weight: 600;
      color: #1b3d17;
      margin-bottom: 16px;
    }
    .badge-box {
      background: #f1f7eb;
      border: 1px solid #c9e1bd;
      border-radius: 8px;
      padding: 16px 20px;
      margin: 20px 0;
    }
    .badge-box h4 {
      margin: 0 0 8px 0;
      color: #24581e;
      font-size: 15px;
    }
    .badge-box p {
      margin: 0;
      font-size: 13.5px;
      color: #3b5033;
    }
    .action-btn {
      display: inline-block;
      background: #2e6b26;
      color: #ffffff !important;
      text-decoration: none;
      font-weight: 600;
      font-size: 15px;
      padding: 12px 24px;
      border-radius: 8px;
      margin: 20px 0;
      box-shadow: 0 2px 6px rgba(46, 107, 38, 0.25);
    }
    .feature-list {
      margin: 20px 0;
      padding: 0 0 0 20px;
    }
    .feature-list li {
      margin-bottom: 10px;
      font-size: 14px;
    }
    .footer {
      background: #f9fbf7;
      border-top: 1px solid #e5ecd9;
      padding: 20px 28px;
      text-align: center;
      font-size: 12px;
      color: #7a8d72;
    }
    .footer a {
      color: #2e6b26;
      text-decoration: none;
    }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <h1>🌾 AgriCycle Exchange</h1>
      <p>Turning Agricultural Waste into Valuable Resources</p>
    </div>
    <div class="content">
      <div class="greeting">Welcome, ${name || 'Farmer Partner'}! 🎉</div>
      <p>Thank you for creating an account on <strong>AgriCycle</strong>. Your registration was successful, and your profile is now ready to use.</p>
      
      <div class="badge-box">
        <h4>👤 Account Profile:</h4>
        <p><strong>Registered Email:</strong> ${email}</p>
        <p><strong>Platform Role:</strong> ${roleName}</p>
        ${organization ? `<p><strong>Organization / Farm:</strong> ${organization}</p>` : ''}
        <p style="margin-top: 8px; font-style: italic;">${roleTip}</p>
      </div>

      <p><strong>What you can do next:</strong></p>
      <ul class="feature-list">
        <li><strong>🌾 List Agricultural Residues:</strong> Add paddy straw, sugarcane bagasse, or coconut husks for exchange.</li>
        <li><strong>🔍 Instant AI Quality Grading:</strong> Upload photos to receive automated Grade A/B/C ratings.</li>
        <li><strong>📍 Proximity Matching:</strong> Find nearby partners within 10–50 km to minimize transportation costs.</li>
        <li><strong>🤖 AgriBot AI Assistant:</strong> Ask questions about valorization, market prices, or zero-burning methods anytime.</li>
      </ul>

      <center>
        <a href="http://localhost:5000/home.html" class="action-btn">Launch AgriCycle Dashboard →</a>
      </center>
    </div>
    <div class="footer">
      <p>© 2026 AgriCycle Circular Bio-Economy Platform. All rights reserved.</p>
      <p>Canara Engineering College (CEC/CSE/2026-27/ P-44)</p>
      <p>This welcome email was sent to <a href="mailto:${email}">${email}</a> upon initial sign-up.</p>
    </div>
  </div>
</body>
</html>
  `;
};

function parseSenderIdentity(fromHeader) {
  const raw = String(fromHeader || '').trim();
  const angleMatch = raw.match(/^(.*?)\s*<([^>]+)>$/);
  if (angleMatch) {
    return {
      name: angleMatch[1].replace(/^["']|["']$/g, '').trim() || 'AgriCycle Exchange',
      email: angleMatch[2].trim(),
    };
  }
  const fallbackEmail = (process.env.EMAIL_USER || 'no-reply@agricycle.in').trim();
  return {
    name: 'AgriCycle Exchange',
    email: raw.includes('@') ? raw : fallbackEmail,
  };
}

async function deliverViaHttps({ provider, from, to, subject, text, html, label }) {
  if (provider === 'brevo') {
    const sender = parseSenderIdentity(from);
    const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': process.env.BREVO_API_KEY.trim(),
      },
      body: JSON.stringify({
        sender,
        to: [{ email: to }],
        subject,
        htmlContent: html || text,
        textContent: text,
      }),
      signal: AbortSignal.timeout(12000),
    });
    const body = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(body.message || `Brevo API error (${resp.status})`);
    }
    console.log(`[Email Service] ✅ ${label} delivered via Brevo HTTPS to ${to} (MessageId: ${body.messageId || 'ok'})`);
    return { success: true, delivered: true, provider: 'brevo', messageId: body.messageId || 'brevo' };
  }

  if (provider === 'resend') {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        html: html || text,
        text,
      }),
      signal: AbortSignal.timeout(12000),
    });
    const body = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      throw new Error(body.message || body.name || `Resend API error (${resp.status})`);
    }
    console.log(`[Email Service] ✅ ${label} delivered via Resend HTTPS to ${to} (MessageId: ${body.id || 'ok'})`);
    return { success: true, delivered: true, provider: 'resend', messageId: body.id || 'resend' };
  }

  if (provider === 'webhook') {
    const webhookUrl = process.env.EMAIL_WEBHOOK_URL.trim();
    const webhookSecret = (process.env.EMAIL_WEBHOOK_SECRET || '').trim();
    const resp = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      redirect: 'follow',
      body: JSON.stringify({
        to,
        subject,
        text,
        html,
        from,
        ...(webhookSecret ? { secret: webhookSecret } : {}),
      }),
      signal: AbortSignal.timeout(12000),
    });
    const rawText = await resp.text();
    let parsed = null;
    try {
      parsed = JSON.parse(rawText);
    } catch (_) {}
    if (!resp.ok || parsed?.ok === false || parsed?.success === false) {
      throw new Error(parsed?.error || parsed?.message || `Email webhook error (${resp.status})`);
    }
    console.log(`[Email Service] ✅ ${label} delivered via Email Webhook to ${to}`);
    return { success: true, delivered: true, provider: 'webhook', messageId: parsed?.messageId || 'webhook' };
  }

  throw new Error(`Unsupported HTTPS email provider: ${provider}`);
}

/**
 * Shared email delivery helper:
 * - Prefers HTTPS providers (BREVO_API_KEY, RESEND_API_KEY, EMAIL_WEBHOOK_URL) because port 443 works on Render free tier.
 * - Falls back to Nodemailer SMTP when EMAIL_USER & EMAIL_PASS are configured.
 * - Otherwise uses Ethereal test SMTP (when online) so a preview link is returned without failing.
 */
export async function deliverEmail({ to, subject, text, html, label = 'Email' }) {
  const from = process.env.EMAIL_FROM || `"AgriCycle Exchange" <${process.env.EMAIL_USER || 'no-reply@agricycle.in'}>`;
  const httpsProvider = getHttpsEmailProvider();

  if (httpsProvider) {
    try {
      return await deliverViaHttps({ provider: httpsProvider, from, to, subject, text, html, label });
    } catch (error) {
      console.error(`[Email Service] ⚠️ HTTPS (${httpsProvider}) failed for ${label} to ${to}:`, error.message);
      if (!isSmtpConfigured()) {
        return { success: false, delivered: false, configured: true, provider: httpsProvider, error: error.message };
      }
    }
  }

  if (isSmtpConfigured()) {
    try {
      const transporter = createTransporter();
      const info = await transporter.sendMail({ from, to, subject, text, html });
      console.log(`[Email Service] ✅ ${label} delivered to ${to} (MessageId: ${info.messageId})`);
      return { success: true, delivered: true, provider: 'smtp', messageId: info.messageId };
    } catch (error) {
      console.error(`[Email Service] ⚠️ Failed to deliver ${label} to ${to}:`, error.message);
      return { success: false, delivered: false, configured: true, provider: 'smtp', error: error.message };
    }
  }

  if (process.env.NODE_ENV === 'test') {
    return {
      success: true,
      delivered: false,
      simulated: true,
      message: 'Test mode simulated email delivery.',
    };
  }

  // Fallback to Ethereal test inbox when real SMTP credentials are not configured
  try {
    const testAccount = await Promise.race([
      nodemailer.createTestAccount(),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Ethereal timeout')), 3500)),
    ]);
    const etherealTransporter = nodemailer.createTransport({
      host: testAccount.smtp.host,
      port: testAccount.smtp.port,
      secure: testAccount.smtp.secure,
      auth: { user: testAccount.user, pass: testAccount.pass },
    });
    const info = await Promise.race([
      etherealTransporter.sendMail({ from, to, subject, text, html }),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Ethereal send timeout')), 3500)),
    ]);
    const previewUrl = nodemailer.getTestMessageUrl(info);
    console.log(`[Email Service] 📧 ${label} sent to Ethereal test inbox for ${to}: ${previewUrl}`);
    return {
      success: true,
      delivered: false,
      simulated: true,
      previewUrl,
      message: 'SMTP not configured in server/.env; sent to Ethereal test preview.',
    };
  } catch (err) {
    console.log(`[Email Service] 📧 ${label} prepared for ${to} (SMTP not configured in server/.env: ${err.message})`);
    return {
      success: true,
      delivered: false,
      simulated: true,
      message: 'Email prepared (configure EMAIL_USER and EMAIL_PASS in server/.env for real inbox delivery).',
    };
  }
}

/**
 * Send Welcome Email to a newly registered user
 * @param {Object} user User data containing name, email, role, organization
 * @returns {Promise<Object>} Status of the email dispatch
 */
export const sendWelcomeEmail = async (user) => {
  if (!user || !user.email) {
    console.warn('[Email Service] Cannot send welcome email: user or email missing');
    return { success: false, reason: 'missing_email' };
  }

  return deliverEmail({
    to: user.email,
    subject: '🌾 Welcome to AgriCycle – Your Account is Active!',
    text: `Hello ${user.name},\n\nWelcome to AgriCycle! Turning Agricultural Waste into Worth.\n\nYour account has been registered as ${user.role}.\nYou can now log in anytime with your email (${user.email}) and password.\n\nBest regards,\nThe AgriCycle Team`,
    html: getWelcomeEmailHtml(user),
    label: 'Welcome email',
  });
};

/**
 * Send 6-digit verification code for password reset
 */
export const sendPasswordResetCodeEmail = async (user, code) => {
  if (!user || !user.email) {
    return { success: false, reason: 'missing_email' };
  }
  const html = `
    <div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:20px auto;border:1px solid #dbe6d1;border-radius:12px;overflow:hidden;background:#fff">
      <div style="background:#1b3d17;color:#fff;padding:22px;text-align:center">
        <h2 style="margin:0">🔐 AgriCycle Password Reset</h2>
      </div>
      <div style="padding:24px;color:#24331e">
        <p>Hello <strong>${user.name || 'User'}</strong>,</p>
        <p>Use the 6-digit verification code below to reset your AgriCycle password. This code expires in <strong>15 minutes</strong>.</p>
        <div style="margin:20px 0;padding:16px;background:#f1f7eb;border:1px dashed #2e6b26;border-radius:10px;text-align:center;font-size:28px;font-weight:800;letter-spacing:6px;color:#1b3d17">
          ${code}
        </div>
        <p style="font-size:12.5px;color:#6b7b66">If you did not request a password reset, you can safely ignore this email.</p>
      </div>
    </div>
  `;
  return deliverEmail({
    to: user.email,
    subject: `🔐 Your AgriCycle Verification Code: ${code}`,
    text: `Hello ${user.name || 'User'},\n\nYour AgriCycle password reset verification code is: ${code}\nThis code expires in 15 minutes.\n`,
    html,
    label: 'Password reset code email',
  });
};
