import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import { verifyWebhookSignature } from '../billing/paystack.js';

test('verifyWebhookSignature accepts a correctly signed body', () => {
  process.env.PAYSTACK_SECRET_KEY = 'sk_test_fake_secret';
  const body = Buffer.from(JSON.stringify({ event: 'charge.success', data: { reference: 'abc123' } }));
  const signature = crypto.createHmac('sha512', 'sk_test_fake_secret').update(body).digest('hex');

  assert.equal(verifyWebhookSignature(body, signature), true);
});

test('verifyWebhookSignature rejects a tampered body', () => {
  process.env.PAYSTACK_SECRET_KEY = 'sk_test_fake_secret';
  const body = Buffer.from(JSON.stringify({ event: 'charge.success', data: { reference: 'abc123' } }));
  const signature = crypto.createHmac('sha512', 'sk_test_fake_secret').update(body).digest('hex');
  const tamperedBody = Buffer.from(JSON.stringify({ event: 'charge.success', data: { reference: 'different' } }));

  assert.equal(verifyWebhookSignature(tamperedBody, signature), false);
});

test('verifyWebhookSignature rejects a missing signature', () => {
  process.env.PAYSTACK_SECRET_KEY = 'sk_test_fake_secret';
  const body = Buffer.from('{}');
  assert.equal(verifyWebhookSignature(body, undefined), false);
});

test('verifyWebhookSignature rejects a signature signed with the wrong secret', () => {
  process.env.PAYSTACK_SECRET_KEY = 'sk_test_fake_secret';
  const body = Buffer.from('{"event":"charge.success"}');
  const wrongSignature = crypto.createHmac('sha512', 'wrong_secret').update(body).digest('hex');

  assert.equal(verifyWebhookSignature(body, wrongSignature), false);
});
