import assert from 'node:assert/strict';
import test from 'node:test';
import { CRITICS, localReview, parseReview } from '../src/critics/critics.ts';
import { DEMO_OUTFIT, DEMO_WARDROBE } from '../src/data/demoWardrobe.ts';

const worn = DEMO_WARDROBE.filter(piece => Object.values(DEMO_OUTFIT).includes(piece.id));
const choices = DEMO_WARDROBE.filter(piece => !worn.includes(piece));
const processing = { ...choices[0], id: 'processing', status: 'processing' };

test('the opening look offers six distinct, immediately wearable edits with matching spoken notes', () => {
  const review = localReview(worn, [processing, ...DEMO_WARDROBE]);
  const picked = new Set();
  for (const { id } of CRITICS) {
    const change = review.suggestions[id];
    const piece = choices.find(item => change[item.category] === item.id);
    assert.ok(piece);
    assert.ok(review.critiques[id].toLowerCase().includes(piece.name.toLowerCase()));
    picked.add(piece.id);
  }
  assert.equal(picked.size, 6);
  assert.deepEqual(parseReview(review, choices), review);
});

test('the stylists complete an outfit first and skip pieces still being built', () => {
  const top = worn.find(piece => piece.category === 'tops');
  const review = localReview([top], DEMO_WARDROBE);
  for (const change of Object.values(review.suggestions)) assert.ok(change.bottoms);
  assert.deepEqual(localReview(worn, [...worn, processing]).suggestions, {});
  assert.deepEqual(localReview([], DEMO_WARDROBE).suggestions, {});
});

test('unavailable, wrong-category and unrequested extra changes never reach the mirror', () => {
  const review = localReview(worn, DEMO_WARDROBE);
  const piece = choices.find(item => item.category === 'tops');
  for (const invalid of [
    { tops: 'missing' }, { [processing.category]: processing.id }, { bottoms: piece.id }, { tops: piece.id, outerwear: null },
  ]) {
    const answer = { ...review, suggestions: { ...review.suggestions, anna: invalid } };
    assert.equal(parseReview(answer, [...choices, processing]), null);
  }
});
