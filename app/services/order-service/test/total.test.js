import test from 'node:test';
import assert from 'node:assert/strict';
import { totalCents } from '../src/total.js';

test('adds up line totals', () => {
  assert.equal(totalCents([{ priceCents: 500, quantity: 2 }, { priceCents: 99, quantity: 1 }]), 1099);
});
