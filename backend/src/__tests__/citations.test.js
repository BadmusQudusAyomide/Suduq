import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatInText, formatBibliographyEntry, formatBibliography } from '../citations/formatters.js';

const reference = {
  authors: ['Jane Smith'],
  year: 2020,
  title: 'A study of citation formatting',
  containerTitle: 'Journal of Testing',
  doi: '10.1234/example'
};

test('APA7 in-text citation with one author', () => {
  assert.equal(formatInText(reference, 'apa7'), '(Smith, 2020)');
});

test('APA7 in-text citation with two authors uses an ampersand', () => {
  const ref = { ...reference, authors: ['Jane Smith', 'John Doe'] };
  assert.equal(formatInText(ref, 'apa7'), '(Smith & Doe, 2020)');
});

test('APA7 in-text citation with three or more authors uses et al.', () => {
  const ref = { ...reference, authors: ['Jane Smith', 'John Doe', 'Amy Lee'] };
  assert.equal(formatInText(ref, 'apa7'), '(Smith et al., 2020)');
});

test('APA7 bibliography entry includes author initials, year, title, container, and DOI link', () => {
  const entry = formatBibliographyEntry(reference, 'apa7');
  assert.match(entry, /Smith, J\./);
  assert.match(entry, /\(2020\)\./);
  assert.match(entry, /A study of citation formatting\./);
  assert.match(entry, /Journal of Testing\./);
  assert.match(entry, /https:\/\/doi\.org\/10\.1234\/example/);
});

test('formatBibliography sorts entries alphabetically by first author', () => {
  const refs = [
    { authors: ['Zed Last'], year: 2021, title: 'Z paper' },
    { authors: ['Amy First'], year: 2019, title: 'A paper' }
  ];
  const entries = formatBibliography(refs, 'apa7');
  assert.match(entries[0], /^First/);
  assert.match(entries[1], /^Last/);
});

test('an unimplemented style throws a clear error instead of silently formatting wrong', () => {
  assert.throws(() => formatInText(reference, 'harvard'), /not implemented yet/);
});
