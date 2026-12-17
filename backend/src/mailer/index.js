// Pluggable mailer: logs the link in dev, sends via Resend's HTTP API in prod
// (no SDK dependency needed — same fetch-based pattern as the Groq/Paystack clients).

export async function sendMail({ to, subject, html, text }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM || 'Suduq <no-reply@suduq.app>';

  if (!apiKey) {
    console.log(`[dev mailer] To: ${to} | Subject: ${subject}\n${text || html}`);
    return { delivered: false, devLogged: true };
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ from, to, subject, html, text })
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Mailer failed with status ${response.status}: ${body}`);
  }

  return { delivered: true, devLogged: false };
}

export function buildVerifyEmailLink(token) {
  const base = process.env.APP_URL || 'http://localhost:5173';
  return `${base}/suduq-project/verify-email?token=${encodeURIComponent(token)}`;
}

export function buildResetPasswordLink(token) {
  const base = process.env.APP_URL || 'http://localhost:5173';
  return `${base}/suduq-project/reset-password?token=${encodeURIComponent(token)}`;
}
