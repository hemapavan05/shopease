import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCredentials } from '../src/validate.js';

test('normalises the email', () => {
  assert.equal(parseCredentials({ email: ' A@B.com ', password: 'longenough' }).email, 'a@b.com');
});

test('rejects weak or malformed credentials', () => {
  assert.equal(parseCredentials({ email: 'a@b.com', password: 'short' }), null);
  assert.equal(parseCredentials({ email: 'nope', password: 'longenough' }), null);
  assert.equal(parseCredentials(undefined), null);
});
