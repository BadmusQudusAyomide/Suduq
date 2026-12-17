import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeNextBalance, InsufficientCreditsError } from '../billing/ledger.js';

test('computeNextBalance deducts credits normally', () => {
  assert.equal(computeNextBalance(100, -30), 70);
});

test('computeNextBalance adds credits (refund/grant) normally', () => {
  assert.equal(computeNextBalance(70, 30), 100);
});

test('computeNextBalance throws InsufficientCreditsError instead of going negative', () => {
  assert.throws(() => computeNextBalance(10, -30), InsufficientCreditsError);
});

test('computeNextBalance allows spending exactly down to zero', () => {
  assert.equal(computeNextBalance(30, -30), 0);
});
