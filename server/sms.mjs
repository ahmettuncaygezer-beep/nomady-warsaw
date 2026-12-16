export function isSmsConfigured() {
  const hasTwilio = Boolean(
    process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER
  );
  const hasWebhook = Boolean(process.env.SMS_WEBHOOK_URL);
  return hasTwilio || hasWebhook;
}

export async function sendVerificationSms({ to, body }) {
  if (!isSmsConfigured()) {
    return { sent: false, reason: 'unconfigured' };
  }

  if (process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER) {
    try {
      const sid = process.env.TWILIO_ACCOUNT_SID;
      const auth = Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');
      const params = new URLSearchParams({
        To: to,
        From: process.env.TWILIO_FROM_NUMBER,
        Body: body,
      });
      const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) {
        const errText = await resp.text();
        console.error('[SMS TWILIO ERROR]', resp.status, errText);
        return { sent: false, reason: 'error' };
      }
      return { sent: true };
    } catch (err) {
      console.error('[SMS TWILIO ERROR]', err);
      return { sent: false, reason: 'error' };
    }
  }

  if (process.env.SMS_WEBHOOK_URL) {
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (process.env.SMS_WEBHOOK_KEY) {
        headers.Authorization = `Bearer ${process.env.SMS_WEBHOOK_KEY}`;
      }
      const resp = await fetch(process.env.SMS_WEBHOOK_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify({ to, body }),
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) {
        console.error('[SMS WEBHOOK ERROR]', resp.status);
        return { sent: false, reason: 'error' };
      }
      return { sent: true };
    } catch (err) {
      console.error('[SMS WEBHOOK ERROR]', err);
      return { sent: false, reason: 'error' };
    }
  }

  return { sent: false, reason: 'unconfigured' };
}
