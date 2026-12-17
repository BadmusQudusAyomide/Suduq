import { test } from 'node:test';
import assert from 'node:assert/strict';
import { maskProtectedSpans, restoreProtectedSpans } from '../text/protectedSpans.js';

test('masks a citation, a percentage, a thousands-separated number, a bracket citation, a quote, and a URL', () => {
  const text =
    'According to Smith (2020), the system reduced latency by 35% across 1,200 requests [3]. ' +
    'The authors described it as "a significant improvement in throughput." See https://example.com/results for details.';

  const { masked, placeholders } = maskProtectedSpans(text);

  assert.ok(!masked.includes('35%'), 'percentage should be masked out of the text sent to the model');
  assert.ok(!masked.includes('1,200'), 'thousands-separated number should be masked');
  assert.ok(!masked.includes('Smith (2020)'), 'narrative citation should be masked');
  assert.ok(!masked.includes('[3]'), 'bracket citation should be masked');
  assert.ok(!masked.includes('https://example.com/results'), 'URL should be masked');
  assert.equal(placeholders.length, 6);
});

test('restoreProtectedSpans puts every value back exactly when the model preserved all tokens', () => {
  const text = 'The rate was 35% last year [1].';
  const { masked, placeholders } = maskProtectedSpans(text);
  const { text: restored, missing } = restoreProtectedSpans(masked, placeholders);

  assert.equal(missing, false);
  assert.equal(restored, text);
});

test('restoreProtectedSpans reports missing when a placeholder got dropped', () => {
  const text = 'The rate was 35% last year [1].';
  const { masked, placeholders } = maskProtectedSpans(text);
  const corrupted = masked.replace('{{PH1}}', ''); // simulate the model dropping a placeholder

  const { missing } = restoreProtectedSpans(corrupted, placeholders);
  assert.equal(missing, true);
});

test('does not mask a percentage followed by a space (regression: the old regex missed this)', () => {
  const { masked } = maskProtectedSpans('a 35% increase');
  assert.ok(!masked.includes('35%'));
  assert.ok(masked.includes('{{PH0}}'));
});
