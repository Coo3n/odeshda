import { test } from 'node:test';
import assert from 'node:assert/strict';
import { editLooks } from '../src/studio/outfitHistory.ts';

const current = { tops: 'g-hoodie', bottoms: 'g-denim', outerwear: null };
const previous = { tops: 'g-fitted', bottoms: 'g-trouser', outerwear: 'g-blazer' };
const looks = { current, previous };

test('undo swaps both looks and repeating an edit preserves history', () => {
  const other = editLooks(looks, { type: 'undo' });
  assert.equal(other.current, previous);
  assert.deepEqual(editLooks(other, { type: 'undo' }), looks);
  assert.equal(editLooks(looks, { type: 'wear', changes: { tops: 'g-hoodie' }, fromPrevious: false }), looks);
});

test('applying a stylist suggestion while viewing Before keeps the visible trousers', () => {
  const changes = { tops: 'g-tank', outerwear: null };
  const next = editLooks(looks, { type: 'wear', changes, fromPrevious: true });
  assert.deepEqual(next.current, { ...previous, ...changes });
  assert.equal(next.previous, current);
});

test('deleting a piece removes it from both looks and removes redundant comparisons', () => {
  const without = { ...current, tops: null };
  const removed = editLooks({ current, previous: without }, { type: 'forget', id: 'g-hoodie' });
  assert.deepEqual(removed, { current: without, previous: null });
  assert.equal(editLooks(removed, { type: 'undo' }), removed);
  const both = editLooks({ current, previous: { ...current, outerwear: 'g-blazer' } }, { type: 'forget', id: 'g-denim' });
  assert.equal(both.previous?.bottoms, null);
  assert.equal(both.current.bottoms, null);
});
