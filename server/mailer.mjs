import nodemailer from 'nodemailer';

let cachedTransport = null;

export function isSmtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function getTransport() {
  if (!isSmtpConfigured()) return null;
  if (cachedTransport) return cachedTransport;
  const port = Number(process.env.SMTP_PORT) || 587;
  cachedTransport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
  return cachedTransport;
}

export async function sendTransactionalEmail({ to, replyTo, subject, text, html }) {
  const transport = getTransport();
  if (!transport) {
    return { sent: false, reason: 'unconfigured' };
  }
  const from = process.env.SMTP_FROM || 'Nomady Warsaw <no-reply@thenomady.com>';
  try {
    await transport.sendMail({
      from,
      to,
      replyTo: replyTo || undefined,
      subject,
      text,
      html: html || undefined,
    });
    return { sent: true };
  } catch (err) {
    console.error('[MAILER ERROR]', err);
    return { sent: false, reason: 'error' };
  }
}
