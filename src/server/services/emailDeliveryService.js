import net from 'node:net';
import tls from 'node:tls';

export function isEmailDeliveryConfigured() {
  const webhookUrl = process.env.EMAIL_WEBHOOK_URL?.trim();
  const smtpHost = process.env.SMTP_HOST?.trim();
  return Boolean(webhookUrl || smtpHost);
}

export function getEmailDeliveryMode() {
  return isEmailDeliveryConfigured() ? 'EMAIL' : 'DEMO';
}

function sendViaSmtp({ host, port, secure, user, pass, from, to, subject, text }) {
  return new Promise((resolve, reject) => {
    const connectOpts = { host, port };
    const socket = secure ? tls.connect(connectOpts) : net.connect(connectOpts);
    socket.setTimeout(6000);

    let buffer = '';
    const steps = [];
    let currentStep = null;

    const cleanup = (err) => {
      socket.destroy();
      if (err) reject(err);
      else resolve({ delivered: true, mode: 'EMAIL', provider: 'smtp' });
    };

    const enqueueSteps = () => {
      steps.push({ expect: 220, send: `EHLO localhost\r\n` });
      if (user && pass) {
        const authPayload = Buffer.from(`\u0000${user}\u0000${pass}`, 'utf8').toString('base64');
        steps.push({ expect: 250, send: `AUTH PLAIN ${authPayload}\r\n` });
        steps.push({ expect: 235, send: `MAIL FROM:<${from}>\r\n` });
      } else {
        steps.push({ expect: 250, send: `MAIL FROM:<${from}>\r\n` });
      }
      steps.push({ expect: 250, send: `RCPT TO:<${to}>\r\n` });
      steps.push({ expect: 250, send: `DATA\r\n` });
      steps.push({
        expect: 354,
        send:
          `From: DBU ProjectFlow <${from}>\r\n` +
          `To: <${to}>\r\n` +
          `Subject: ${subject}\r\n` +
          `Content-Type: text/plain; charset=utf-8\r\n` +
          `\r\n${text.replace(/\r?\n/g, '\r\n')}\r\n.\r\n`,
      });
      steps.push({ expect: 250, send: `QUIT\r\n` });
      steps.push({ expect: 221, send: null });
    };

    enqueueSteps();
    currentStep = steps.shift();

    socket.on('timeout', () => cleanup(new Error('SMTP connection timed out')));
    socket.on('error', (err) => cleanup(err));

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\r\n');
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        if (!line) continue;
        // Multi-line SMTP reply ends when char at index 3 is space
        if (/^\d{3}-/.test(line)) continue;
        const code = Number(line.slice(0, 3));
        if (!currentStep) {
          cleanup();
          return;
        }
        if (code !== currentStep.expect) {
          cleanup(new Error(`Unexpected SMTP status ${code}: ${line}`));
          return;
        }
        if (currentStep.send) {
          socket.write(currentStep.send);
          currentStep = steps.shift();
        } else {
          cleanup();
          return;
        }
      }
    });
  });
}

async function sendTransactionalEmail({ to, subject, text, html }) {
  const webhookUrl = process.env.EMAIL_WEBHOOK_URL?.trim();
  const smtpHost = process.env.SMTP_HOST?.trim();

  if (webhookUrl) {
    const token = process.env.EMAIL_WEBHOOK_TOKEN?.trim() || process.env.RESEND_API_KEY?.trim();
    const from = process.env.EMAIL_FROM?.trim() || 'no-reply@dbu.edu.et';
    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ from, to, subject, text, html }),
    });
    if (!response.ok) {
      throw new Error(`Email webhook returned status ${response.status}`);
    }
    return { delivered: true, mode: 'EMAIL', provider: 'webhook' };
  }

  if (smtpHost) {
    const port = Number(process.env.SMTP_PORT || 587);
    const secure = process.env.SMTP_SECURE === 'true' || port === 465;
    const user = process.env.SMTP_USER?.trim() || '';
    const pass = process.env.SMTP_PASS?.trim() || '';
    const from = process.env.SMTP_FROM?.trim() || process.env.EMAIL_FROM?.trim() || 'no-reply@dbu.edu.et';
    return sendViaSmtp({ host: smtpHost, port, secure, user, pass, from, to, subject, text });
  }

  return { delivered: false, mode: 'DEMO', provider: 'demonstration-mode' };
}

export async function dispatchVerificationEmail({
  to,
  fullName,
  verificationUrl,
  expiresAt,
}) {
  if (!isEmailDeliveryConfigured()) {
    return { delivered: false, mode: 'DEMO' };
  }

  const subject = 'Verify your DBU ProjectFlow institutional email';
  const text = [
    `Hello ${fullName},`,
    '',
    'Thank you for registering for DBU ProjectFlow (Debre Berhan University · School of Computing).',
    'Verify your institutional email address by opening the link below:',
    verificationUrl,
    '',
    `This verification link expires at ${new Date(expiresAt).toISOString()}.`,
  ].join('\n');

  const html = `
    <p>Hello ${fullName},</p>
    <p>Verify your DBU ProjectFlow account by clicking the link below:</p>
    <p><a href="${verificationUrl}">${verificationUrl}</a></p>
    <p>This link expires at ${new Date(expiresAt).toISOString()}.</p>
  `;

  return sendTransactionalEmail({ to, subject, text, html });
}

export async function dispatchPasswordResetEmail({
  to,
  fullName,
  resetUrl,
  expiresAt,
}) {
  if (!isEmailDeliveryConfigured()) {
    return { delivered: false, mode: 'DEMO' };
  }

  const subject = 'Reset your DBU ProjectFlow password';
  const text = [
    `Hello ${fullName},`,
    '',
    'A password reset was requested for your DBU ProjectFlow account.',
    'Open the one-time link below to choose a new password:',
    resetUrl,
    '',
    `This link expires at ${new Date(expiresAt).toISOString()}. If you did not request this, you can safely ignore this message.`,
  ].join('\n');

  const html = `
    <p>Hello ${fullName},</p>
    <p>A password reset was requested for your DBU ProjectFlow account:</p>
    <p><a href="${resetUrl}">${resetUrl}</a></p>
    <p>This link expires at ${new Date(expiresAt).toISOString()}.</p>
  `;

  return sendTransactionalEmail({ to, subject, text, html });
}
