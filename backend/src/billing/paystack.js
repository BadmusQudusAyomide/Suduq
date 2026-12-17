import crypto from 'crypto';

const PAYSTACK_API = 'https://api.paystack.co';

function getSecretKey() {
  const key = process.env.PAYSTACK_SECRET_KEY;

  if (!key) {
    const error = new Error('Payments are not configured. Missing PAYSTACK_SECRET_KEY.');
    error.status = 500;
    throw error;
  }

  return key;
}

export function isConfigured() {
  return Boolean(process.env.PAYSTACK_SECRET_KEY);
}

async function paystackRequest(path, options = {}) {
  const response = await fetch(`${PAYSTACK_API}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${getSecretKey()}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });

  const body = await response.json();

  if (!response.ok || body.status === false) {
    const error = new Error(body.message || `Paystack request failed with status ${response.status}.`);
    error.status = response.status;
    throw error;
  }

  return body.data;
}

/**
 * Starts a Paystack transaction. amountKobo must be an integer (NGN kobo, 100 = 1 naira).
 */
export async function initializeTransaction({ email, amountKobo, reference, metadata, callbackUrl }) {
  return paystackRequest('/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify({
      email,
      amount: amountKobo,
      reference,
      currency: 'NGN',
      callback_url: callbackUrl,
      metadata
    })
  });
}

export async function verifyTransaction(reference) {
  return paystackRequest(`/transaction/verify/${encodeURIComponent(reference)}`, { method: 'GET' });
}

/**
 * Verifies the x-paystack-signature header against the raw request body.
 * rawBody must be the exact bytes Paystack sent (a Buffer or string) — not a re-serialized object,
 * since re-serializing can change key order/whitespace and break the HMAC comparison.
 */
export function verifyWebhookSignature(rawBody, signatureHeader) {
  if (!signatureHeader) {
    return false;
  }

  const secret = process.env.PAYSTACK_SECRET_KEY || '';
  const expected = crypto.createHmac('sha512', secret).update(rawBody).digest('hex');

  const expectedBuffer = Buffer.from(expected, 'hex');
  const providedBuffer = Buffer.from(String(signatureHeader), 'hex');

  if (expectedBuffer.length !== providedBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuffer, providedBuffer);
}
