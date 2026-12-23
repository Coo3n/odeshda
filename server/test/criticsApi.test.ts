import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.ts';
import { MAX_OUTFIT_IMAGE_BYTES, readCritiques, readReview, type ReviewOutfit } from '../src/critics.ts';
import { openUsersDb } from '../src/usersDb.ts';

const users = openUsersDb(':memory:');
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xd9]);
const generated = { cruella: 'A', anna: 'B', karl: 'C', coco: 'D', law: 'E', iris: 'F' };
const images: Buffer[] = [];
const selectedLayers: unknown[] = [];
const wardrobes: unknown[] = [];
const spoken: unknown[] = [];
const clip = Buffer.from('test audio');
let result: Awaited<ReturnType<ReviewOutfit>> = { critiques: generated };
const server = createApp({
  users,
  verifyToken: async token => token === 'test-token' ? { userId: 'test-user', email: null } : null,
  reviewOutfit: async (image, _signal, layers, wardrobe) => {
    wardrobes.push(wardrobe);
    images.push(image);
    selectedLayers.push(layers);
    return result;
  },
  speakCritique: async speech => {
    spoken.push(speech);
    return { audio: clip };
  },
});

let url = '';
let listener: ReturnType<typeof server.listen>;

before(async () => {
  listener = server.listen(0, '127.0.0.1');
  await new Promise(resolve => listener.once('listening', resolve));
  url = `http://127.0.0.1:${(listener.address() as AddressInfo).port}/api/critics/review`;
});

after(() => {
  listener.close();
  users.close();
});

function review(image: Buffer, auth = true, layers = '') {
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'image/jpeg', 'X-Outfit-Layers': layers, ...(auth ? { Authorization: 'Bearer test-token' } : {}) },
    body: new Uint8Array(image),
  });
}

test('requires a valid ID token and a bounded JPEG before requesting model feedback', async () => {
  assert.equal((await review(jpeg, false)).status, 401);
  assert.equal((await review(Buffer.from('not a JPEG'))).status, 400);
  assert.equal((await review(Buffer.alloc(MAX_OUTFIT_IMAGE_BYTES + 1))).status, 413);
  assert.equal(images.length, 0);
});

test('passes the complete image through and returns the generated notes or the provider error', async () => {
  const response = await review(jpeg, true, 'tops,something-else,bottoms,tops');
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { critiques: generated });
  assert.deepEqual(images, [jpeg]);
  assert.deepEqual(selectedLayers, [['tops', 'bottoms']]);

  result = { status: 502, error: 'The critics could not review this image. Try again.' };
  const failure = await review(jpeg);
  assert.equal(failure.status, 502);
  assert.deepEqual(await failure.json(), { error: result.error });
});

test('plays one selected critic through the authenticated speech route', async () => {
  const speech = (critic: string, auth = true) => fetch(new URL('speech', url), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer test-token' } : {}) },
    body: JSON.stringify({ critic, text: generated.coco }),
  });

  assert.equal((await speech('coco', false)).status, 401);
  assert.equal((await speech('unknown')).status, 400);
  assert.equal(spoken.length, 0);

  const response = await speech('coco');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'audio/mpeg');
  assert.deepEqual(Buffer.from(await response.arrayBuffer()), clip);
  assert.deepEqual(spoken, [{ critic: 'coco', text: generated.coco }]);
});

test('reads the six critiques from an OpenAI reply and drops internal assessment fields', () => {
  const reply = {
    status: 'completed',
    output: [{
      type: 'message',
      content: [{
        type: 'output_text',
        text: JSON.stringify({
          visible_pieces: 'Grey sweater and blue jeans.',
          honest_flaws: 'Ordinary everyday basics with no drama.',
          outfit_grade: 'safe_and_plain',
          ...generated,
        }),
      }],
    }],
  };
  assert.deepEqual(readCritiques(reply), generated);
  assert.equal(readCritiques({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: '{bad json' }] }] }), null);
  assert.equal(readCritiques({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ cruella: 'Only one' }) }] }] }), null);
});

const pieces = [
  { id: 'old', name: 'Grey sweater', category: 'tops', worn: true },
  { id: 'fresh', name: 'White blouse', category: 'tops', worn: false },
] as const;
const swap = { tops: 'fresh' };
const suggestions = { cruella: swap, anna: swap, karl: swap, coco: swap, law: swap, iris: swap };

test('passes bounded wardrobe labels with the mirror frame, deriving selected layers from what is worn', async () => {
  const request = (wardrobe: unknown, image = jpeg) => fetch(url, {
    method: 'POST',
    headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({ wardrobe, jpeg: image.toString('base64') }),
  });
  const calls = images.length;
  assert.equal((await request([pieces[0], pieces[0]])).status, 400);
  assert.equal((await request([pieces[0], { ...pieces[1], worn: true }])).status, 400);
  assert.equal((await request([pieces[0], { ...pieces[1], category: 'shoes' }])).status, 400);
  assert.equal((await request(pieces, Buffer.from('not a JPEG'))).status, 400);
  assert.equal((await request(pieces, Buffer.alloc(MAX_OUTFIT_IMAGE_BYTES + 1))).status, 400);
  assert.equal(images.length, calls);

  result = { critiques: generated, suggestions };
  const response = await request([pieces[0], { ...pieces[1], src: 'private photo' }]);
  assert.equal(response.status, 200);
  assert.deepEqual(images.at(-1), jpeg);
  assert.deepEqual(wardrobes.at(-1), pieces);
  assert.deepEqual(selectedLayers.at(-1), ['tops']);
  assert.deepEqual(await response.json(), { critiques: generated, suggestions });
});

test('maps each model choice to the known garment category and rejects unknown or already worn IDs', () => {
  const reply = (choice: string) => ({
    status: 'completed',
    output: [{ type: 'message', content: [{
      type: 'output_text',
      text: JSON.stringify(Object.fromEntries(Object.entries(generated).map(([id, note]) => [
        id, { note, garmentId: id === 'anna' ? choice : 'fresh', category: 'bottoms' },
      ]))),
    }] }],
  });
  assert.deepEqual(readReview(reply('fresh'), pieces), { critiques: generated, suggestions });
  assert.equal(readReview(reply('unknown'), pieces), null);
  assert.equal(readReview(reply('old'), pieces), null);
  assert.equal(readReview(reply(''), pieces), null);
});
