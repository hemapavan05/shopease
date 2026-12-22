import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeItems } from '../src/validate.js';

test('merges duplicates and sorts by product id', () => {
  assert.deepEqual(
    normalizeItems([{ productId: 2, quantity: 1 }, { productId: 1, quantity: 1 }, { productId: 2, quantity: 2 }]),
    [{ productId: 1, quantity: 1 }, { productId: 2, quantity: 3 }],
  );
});

test('rejects bad input', () => {
  for (const bad of [null, [], [null], [{ productId: 1, quantity: -1 }], [{ productId: 'x', quantity: 1 }]]) {
    assert.equal(normalizeItems(bad), null);
  }
});
