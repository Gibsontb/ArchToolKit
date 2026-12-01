import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mibToGib, gibToTib, formatDecimalCapacity, formatCapacityGib } from './units.ts';

test('RVTools MiB converts once and decimal labels preserve the same byte capacity', () => {
  // One TiB is 1,048,576 MiB, 1,024 GiB, and 1.099511627776 decimal TB.
  const gib = mibToGib(1048576);
  assert.equal(gib, 1024);
  assert.equal(gibToTib(gib), 1);
  assert.equal(formatCapacityGib(gib), '1 TiB');
  assert.equal(formatDecimalCapacity(gib), '1.1 TB');
  // One decimal PB is not one PiB; storage pricing still receives unrounded GiB.
  const decimalPbGib = 1e15 / 1073741824;
  assert.equal(formatDecimalCapacity(decimalPbGib), '1 PB');
  assert.equal(formatDecimalCapacity(1e12 / 1073741824), '1 TB');
  assert.equal(formatDecimalCapacity(1e9 / 1073741824), '1 GB');
  assert.equal(formatDecimalCapacity(1e6 / 1073741824), '1 MB');
});
