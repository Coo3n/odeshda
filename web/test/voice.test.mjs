// Run with node --test web/test/voice.test.mjs. These are local Decisions API answers, without a microphone or network.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MOODS } from '../../shared/moods.ts';
import { CRITICS } from '../src/critics/critics.ts';
import { openLiveSession } from '../src/voice/liveSession.ts';
import { buildOutfitQuestions, readOutfitAnswers } from '../src/voice/outfitQuestions.ts';
import { buildStudioCommands } from '../src/voice/studioCommands.ts';

const studio = buildStudioCommands(CRITICS, MOODS);
const answer = choice => ({ name: 'studio', choice });

test('every advertised mirror control resolves to its exact action', () => {
  const expected = new Map([
    ['ignore', null],
    ['clothes', 'clothes'],
    ['feedback', { type: 'feedback' }],
    ['suggestion', { type: 'suggestion' }],
    ...CRITICS.map(({ id }) => [`suggestion_${id}`, { type: 'suggestion', critic: id }]),
    ['undo', { type: 'undo' }],
    ['compare', { type: 'compare' }],
    ['turn', { type: 'turn' }],
    ['front', { type: 'front' }],
    ['backdrop', { type: 'backdrop' }],
    ...MOODS.map(mood => [`backdrop_${mood}`, { type: 'backdrop', mood }]),
    ['hide_wardrobe', { type: 'hideWardrobe' }],
    ['show_wardrobe', { type: 'showWardrobe' }],
  ]);
  assert.equal(studio.question.name, 'studio');
  assert.equal(studio.question.choices.length, expected.size);
  const values = new Set(studio.question.choices.map(({ value }) => value));
  assert.deepEqual(values, new Set(expected.keys()));
  for (const [choice, command] of expected) assert.deepEqual(studio.read([answer(choice)]), command);
});

test('a garment mention does not override feedback, a suggestion or an invalid action', () => {
  const jacket = { name: 'outerwear', choice: 'denim-jacket' };
  assert.deepEqual(studio.read([jacket, answer('feedback')]), { type: 'feedback' });
  assert.deepEqual(studio.read([answer('suggestion_anna'), jacket]), { type: 'suggestion', critic: 'anna' });
  for (const invalid of [undefined, null, {}, [jacket], [jacket, answer('ignore')], [null, answer('suggestion_stranger')]]) {
    assert.equal(studio.read(invalid), null);
  }
});

test('one clothing request can put on a top and remove a jacket, skipping unfinished garments', () => {
  const garments = [
    { id: 'hoodie', category: 'tops', name: 'Blue hoodie', status: 'ready' },
    { id: 'new', category: 'tops', name: 'Shirt', status: 'processing' },
  ];
  const questions = buildOutfitQuestions(garments);
  assert.equal(questions.length, 3);
  assert.ok(!questions.some(q => q.choices.some(c => c.value === 'new')));
  const answers = [answer('clothes'), { name: 'tops', choice: 'hoodie' }, { name: 'outerwear', choice: 'take_off' }];
  assert.equal(studio.read(answers), 'clothes');
  assert.deepEqual(readOutfitAnswers(answers, garments).changes, { tops: 'hoodie', outerwear: null });
});

test('turning off voice during microphone permission releases the late audio track before connecting', async t => {
  const permission = Promise.withResolvers();
  const controller = new AbortController();
  const stop = t.mock.fn();
  navigator.mediaDevices = { getUserMedia: () => permission.promise };
  t.after(() => { delete navigator.mediaDevices; });

  const connecting = openLiveSession({ signal: controller.signal });
  controller.abort();
  permission.resolve({ getTracks: () => [{ stop }] });
  await assert.rejects(connecting, { name: 'AbortError' });
  assert.equal(stop.mock.callCount(), 1);
});
