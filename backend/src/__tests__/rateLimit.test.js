import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkLimit } from '../middleware/rateLimit.js';

test('allows requests under the max', () => {
  const key = `test-${Math.random()}`;
  for (let i = 0; i < 5; i += 1) {
    assert.equal(checkLimit(key, 5, 60000).allowed, true);
  }
});

test('blocks the request that exceeds the max and returns retryAfterSeconds', () => {
  const key = `test-${Math.random()}`;
  for (let i = 0; i < 3; i += 1) {
    checkLimit(key, 3, 60000);
  }
  const result = checkLimit(key, 3, 60000);
  assert.equal(result.allowed, false);
  assert.ok(result.retryAfterSeconds > 0);
});

test('resets after the window elapses', () => {
  const key = `test-${Math.random()}`;
  checkLimit(key, 1, 10); // 10ms window
  const blocked = checkLimit(key, 1, 10);
  assert.equal(blocked.allowed, false);

  return new Promise((resolve) => {
    setTimeout(() => {
      const result = checkLimit(key, 1, 10);
      assert.equal(result.allowed, true);
      resolve();
    }, 30);
  });
});
