// Tests of the naming step, run with "npm test". They check four promises:
// 1. Only a signed-in user can have a photo named. Every photo costs money at OpenAI.
// 2. A request without a usable photo is refused before OpenAI is asked.
// 3. The answer for the browser holds the labels and nothing else.
// 4. Labels only ever hold words from shared/garmentVocabulary.ts, whatever OpenAI answers.
//
// The tests never call OpenAI. They give the server a fake "name this photo" function and look at what it got.
// The token check itself is tested in profileApi.test.ts, so here a fake check accepts one fixed token.
// To try the real call, run "npm run label-photo -- <photo>".

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { TAG_GROUPS } from '../../shared/garmentVocabulary.ts';
import { createApp } from '../src/app.ts';
import type { VerifyToken } from '../src/auth.ts';
import { MAX_PHOTO_BYTES, readLabelsFromReply, type GarmentLabelsResult, type GarmentPhoto } from '../src/garmentLabels.ts';
import { openUsersDb } from '../src/usersDb.ts';

const GOOD_TOKEN = 'token-of-anna';
const verifyToken: VerifyToken = async token => (token === GOOD_TOKEN ? { userId: 'auth0|anna', email: null } : null);

// Not a real picture. The server passes the bytes on and never looks inside, so a short text does the job.
const PHOTO = 'the bytes of a photo';
const HOODIE_LABELS = {
  name: 'City Marathon blue hoodie',
  description: 'blue hoodie with a zip',
  category: 'tops',
  tags: ['blue', 'hoodie', 'logo', 'casual'],
} as const;

// What the fake "name this photo" function was called with, and what it answers.
let receivedPhotos: GarmentPhoto[] = [];
let nextResult: GarmentLabelsResult = { labels: { ...HOODIE_LABELS, tags: [...HOODIE_LABELS.tags] } };

const folder = mkdtempSync(join(tmpdir(), 'supergeil-labels-test-'));
let baseUrl = '';
let stopServer = () => {};

before(async () => {
  const users = openUsersDb(join(folder, 'test.sqlite'));
  const labelGarment = async (photo: GarmentPhoto) => {
    receivedPhotos.push(photo);
    return nextResult;
  };
  const server = createApp({ verifyToken, users, labelGarment }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  stopServer = () => {
    server.close();
    users.close();
  };
});

beforeEach(() => {
  receivedPhotos = [];
  nextResult = { labels: { ...HOODIE_LABELS, tags: [...HOODIE_LABELS.tags] } };
});

after(() => {
  stopServer();
  rmSync(folder, { recursive: true });
});

function sendPhoto(body: string, contentType: string, token: string | null = GOOD_TOKEN) {
  return fetch(`${baseUrl}/api/garments/labels`, {
    method: 'POST',
    headers: { 'Content-Type': contentType, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body,
  });
}

/** A reply of OpenAI's Responses API that carries `answer` as its text. */
function replyWithAnswer(answer: unknown) {
  return { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(answer) }] }] };
}

test('a request without a token, or with a wrong one, names nothing', async () => {
  for (const token of [null, 'token-of-a-stranger']) {
    const response = await sendPhoto(PHOTO, 'image/jpeg', token);
    assert.equal(response.status, 401);
  }
  assert.equal(receivedPhotos.length, 0);
});

test('a signed-in user gets the labels of the photo', async () => {
  const response = await sendPhoto(PHOTO, 'image/png');

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { labels: HOODIE_LABELS });
  // OpenAI gets exactly the bytes and the type that the browser sent.
  assert.equal(receivedPhotos.length, 1);
  assert.equal(receivedPhotos[0].bytes.toString(), PHOTO);
  assert.equal(receivedPhotos[0].mimeType, 'image/png');
});

test('refuses a body that is not a photo', async () => {
  const notPhotos: Array<[body: string, contentType: string]> = [
    [JSON.stringify({ photo: 'none' }), 'application/json'],
    ['just text', 'text/plain'],
    [PHOTO, 'image/gif'],
    // An empty body.
    ['', 'image/jpeg'],
  ];
  for (const [body, contentType] of notPhotos) {
    const response = await sendPhoto(body, contentType);
    assert.equal(response.status, 400, `content type ${contentType}`);
  }
  assert.equal(receivedPhotos.length, 0);
});

test('refuses a photo that is too large', async () => {
  const response = await sendPhoto('x'.repeat(MAX_PHOTO_BYTES + 1), 'image/jpeg');

  assert.equal(response.status, 413);
  assert.equal(receivedPhotos.length, 0);
});

test('passes on why OpenAI gave no labels', async () => {
  nextResult = { status: 502, error: 'OpenAI did not name the garment.' };

  const response = await sendPhoto(PHOTO, 'image/jpeg');

  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: 'OpenAI did not name the garment.' });
});

test('reads the labels from an OpenAI reply', () => {
  const reply = replyWithAnswer({
    special: 'City Marathon [2024]',
    name: '  City Marathon blue hoodie ',
    description: 'blue hoodie with a zip',
    category: 'tops',
    // The answer has one list per tag group. The labels hold one flat list, in the order of the vocabulary.
    colour_tags: ['blue'],
    type_tags: ['hoodie'],
    pattern_tags: ['logo'],
    material_tags: [],
    style_tags: ['casual'],
  });

  assert.deepEqual(readLabelsFromReply(reply), HOODIE_LABELS);
});

test('drops words that are not in the vocabulary', () => {
  const reply = replyWithAnswer({
    special: '',
    name: 'Blue hoodie',
    description: 'blue hoodie',
    category: 'tops',
    // "turquoise" is no tag at all, "hoodie" is not a colour, and "blue" is there twice. type_tags is not a list.
    colour_tags: ['turquoise', 'hoodie', 'blue', 'blue'],
    type_tags: 'hoodie',
    pattern_tags: ['plain'],
  });

  assert.deepEqual(readLabelsFromReply(reply)?.tags, ['blue', 'plain']);
});

test('gives no labels for a reply it cannot use', () => {
  const goodAnswer = { special: '', name: 'Blue hoodie', description: 'blue hoodie', category: 'tops', colour_tags: ['blue'] };
  const unusableReplies: unknown[] = [
    null,
    { error: { message: 'Invalid model ID.' } },
    // OpenAI refused to answer.
    { status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'I cannot help with that.' }] }] },
    // The answer was cut off in the middle.
    { status: 'incomplete', output: [{ type: 'message', content: [{ type: 'output_text', text: '{"special":"","name":"Blue ho' }] }] },
    replyWithAnswer({ ...goodAnswer, name: '   ' }),
    replyWithAnswer({ ...goodAnswer, category: 'shoes' }),
  ];
  for (const reply of unusableReplies) {
    assert.equal(readLabelsFromReply(reply), null, JSON.stringify(reply));
  }
  // The same answer without a mistake is accepted, so the cases above fail for the reason they name.
  assert.notEqual(readLabelsFromReply(replyWithAnswer(goodAnswer)), null);
});

test('every tag is lower case and belongs to one group only', () => {
  const allTags: string[] = TAG_GROUPS.flatMap(group => [...group.tags]);

  for (const tag of allTags) assert.equal(tag, tag.toLowerCase(), `"${tag}" must be lower case`);
  const repeated = allTags.filter((tag, index) => allTags.indexOf(tag) !== index);
  assert.deepEqual(repeated, [], 'these tags are in more than one group, or twice in one');
});
