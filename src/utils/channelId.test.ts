import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeChannelId } from './channelId';

const FIRESTORE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

test('sanitizeChannelId normalizes spaces and casing', () => {
  const id = sanitizeChannelId('  Engineering Sync  ');
  assert.equal(id, 'engineering-sync');
  assert.match(id, FIRESTORE_ID_REGEX);
});

test('sanitizeChannelId strips slashes, punctuation, and unicode characters', () => {
  const id = sanitizeChannelId('Q4 / Budget & Design! (2026) 🚀');
  assert.equal(id, 'q4-budget-design-2026');
  assert.match(id, FIRESTORE_ID_REGEX);
});

test('sanitizeChannelId preserves underscores and hyphens without leading/trailing hyphens', () => {
  const id = sanitizeChannelId('---team_ops-2026---');
  assert.equal(id, 'team_ops-2026');
  assert.match(id, FIRESTORE_ID_REGEX);
});

test('sanitizeChannelId falls back to timestamped channel ID when input has no ASCII alphanumerics', () => {
  const id = sanitizeChannelId('🎉🎉 / !!!', 1700000000000);
  assert.equal(id, 'channel-1700000000000');
  assert.match(id, FIRESTORE_ID_REGEX);
});

test('sanitizeChannelId enforces 64 character maximum length', () => {
  const longName = 'a'.repeat(120);
  const id = sanitizeChannelId(longName);
  assert.equal(id.length, 64);
  assert.match(id, FIRESTORE_ID_REGEX);
});
