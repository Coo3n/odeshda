// Tests of the routes for the backdrop choice (/api/preferences) and the uploaded clothes (/api/garments).
// Run them with "npm test". They check three promises:
// 1. Only a request with a valid Auth0 token gets in.
// 2. Each user reads, changes and removes only their own rows.
// 3. Only data that passes the rules reaches the database.
//
// Like profileApi.test.ts, the tests sign their own tokens and never call Auth0.

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createApp } from '../src/app.ts';
import { createTokenVerifier } from '../src/auth.ts';
import { openUsersDb } from '../src/usersDb.ts';
import { MAX_DETAILS_CHARS, MAX_GARMENT_PHOTO_BYTES, MAX_GARMENTS_PER_USER } from '../src/wardrobeRoutes.ts';

const ISSUER = 'https://test-tenant.example/';
const AUDIENCE = 'test-client-id';
const KEY_ID = 'test-key';

const ANNA = { sub: 'auth0|anna', email: 'anna@example.com' };
const BEN = { sub: 'auth0|ben', email: 'ben@example.com' };
// Used only by the test of the wardrobe limit, which fills this user's wardrobe.
const CARLA = { sub: 'auth0|carla', email: 'carla@example.com' };

const folder = mkdtempSync(join(tmpdir(), 'supergeil-wardrobe-test-'));
const trusted = await generateKeyPair('RS256');

let baseUrl = '';
let stopServer = () => {};

before(async () => {
  const publicKey = { ...(await exportJWK(trusted.publicKey)), kid: KEY_ID, alg: 'RS256' };
  const verifyToken = createTokenVerifier({ issuer: ISSUER, audience: AUDIENCE, keys: createLocalJWKSet({ keys: [publicKey] }) });
  const users = openUsersDb(join(folder, 'test.sqlite'));
  const server = createApp({ verifyToken, users }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  stopServer = () => {
    server.close();
    users.close();
  };
});

after(() => {
  stopServer();
  rmSync(folder, { recursive: true });
});

/** Signs an ID token like the ones Auth0 gives the website. */
function tokenFor(user: { sub: string; email: string }): Promise<string> {
  return new SignJWT({ email: user.email })
    .setProtectedHeader({ alg: 'RS256', kid: KEY_ID })
    .setSubject(user.sub)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(trusted.privateKey);
}

const authHeader = (token: string | null): Record<string, string> => (token ? { Authorization: 'Bearer ' + token } : {});

/** Calls a route that speaks JSON. The body of a 204 answer is empty, so it is read as null. */
async function callJson(method: string, path: string, token: string | null, body?: unknown) {
  const response = await fetch(baseUrl + path, {
    method,
    headers: { ...authHeader(token), ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: response.status === 204 ? null : await response.json() };
}

interface GarmentToSave {
  /** The JSON text of the details. A test can pass text that breaks a rule. */
  details?: string;
  /** Leave it out to send a small PNG. Pass null to send no photo at all. */
  photo?: Blob | null;
}

const SMALL_PNG = new Blob([Buffer.from('png-bytes')], { type: 'image/png' });

/** Saves one garment the way the website does: a form with the details as JSON text and the photo as a file. */
async function saveGarment(token: string | null, id: string, garment: GarmentToSave = {}) {
  const form = new FormData();
  form.append('details', garment.details ?? JSON.stringify({ name: id }));
  const photo = garment.photo === undefined ? SMALL_PNG : garment.photo;
  if (photo) form.append('photo', photo, 'photo');
  const response = await fetch(`${baseUrl}/api/garments/${id}`, { method: 'PUT', headers: authHeader(token), body: form });
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

/** The ids of the garments a user has, in the order the server lists them. */
async function listedIds(token: string): Promise<string[]> {
  const { body } = await callJson('GET', '/api/garments', token);
  return (body as { garments: { id: string }[] }).garments.map(garment => garment.id);
}

test('refuses every route without a valid token', async () => {
  for (const token of [null, 'not-a-token']) {
    assert.equal((await callJson('GET', '/api/preferences', token)).status, 401);
    assert.equal((await callJson('PUT', '/api/preferences', token, { mood: 'club' })).status, 401);
    assert.equal((await callJson('GET', '/api/garments', token)).status, 401);
    assert.equal((await saveGarment(token, 'jeans')).status, 401);
    assert.equal((await callJson('GET', '/api/garments/jeans/photo', token)).status, 401);
    assert.equal((await callJson('DELETE', '/api/garments/jeans', token)).status, 401);
  }
  assert.deepEqual(await listedIds(await tokenFor(ANNA)), [], 'a refused request must not write anything');
});

test('keeps the backdrop choice of each user apart', async () => {
  const anna = await tokenFor(ANNA);
  const ben = await tokenFor(BEN);
  assert.deepEqual(await callJson('GET', '/api/preferences', anna), { status: 200, body: { preferences: null } });

  assert.deepEqual(await callJson('PUT', '/api/preferences', anna, { mood: 'club' }), { status: 200, body: { preferences: { mood: 'club' } } });
  assert.deepEqual(await callJson('PUT', '/api/preferences', ben, { mood: 'gala' }), { status: 200, body: { preferences: { mood: 'gala' } } });
  assert.deepEqual((await callJson('GET', '/api/preferences', anna)).body, { preferences: { mood: 'club' } });

  // Saving again replaces the choice.
  await callJson('PUT', '/api/preferences', anna, { mood: 'street' });
  assert.deepEqual((await callJson('GET', '/api/preferences', anna)).body, { preferences: { mood: 'street' } });
  assert.deepEqual((await callJson('GET', '/api/preferences', ben)).body, { preferences: { mood: 'gala' } });
});

test('refuses a backdrop that does not exist', async () => {
  const anna = await tokenFor(ANNA);
  for (const body of [{ mood: 'beach' }, { mood: 7 }, {}, 'club']) {
    assert.equal((await callJson('PUT', '/api/preferences', anna, body)).status, 400, JSON.stringify(body));
  }
  assert.deepEqual((await callJson('GET', '/api/preferences', anna)).body, { preferences: { mood: 'street' } });
});

test('saves a garment with its photo and gives both back', async () => {
  const anna = await tokenFor(ANNA);
  const details = { name: 'Blue jeans', category: 'bottoms', tags: ['blue', 'jeans'], color: '#4E5F78' };
  const jpeg = new Blob([Buffer.from('jpeg-bytes-of-the-jeans')], { type: 'image/jpeg' });

  const saved = await saveGarment(anna, 'upload-1-0', { details: JSON.stringify(details), photo: jpeg });
  assert.equal(saved.status, 200);
  const expected = { id: 'upload-1-0', details, photoUrl: '/api/garments/upload-1-0/photo' };
  assert.deepEqual(saved.body, { garment: expected });
  // The details come back exactly as they were sent. The server does not read or change the fields.
  assert.deepEqual((await callJson('GET', '/api/garments', anna)).body, { garments: [expected] });

  const photo = await fetch(baseUrl + expected.photoUrl, { headers: authHeader(anna) });
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get('content-type'), 'image/jpeg');
  assert.equal(await photo.text(), 'jpeg-bytes-of-the-jeans');

  await callJson('DELETE', '/api/garments/upload-1-0', anna);
});

test('lists the newest garment first, and saving an id again replaces that garment', async () => {
  const anna = await tokenFor(ANNA);
  await saveGarment(anna, 'first');
  await saveGarment(anna, 'second');
  assert.deepEqual(await listedIds(anna), ['second', 'first']);

  await saveGarment(anna, 'first', { details: JSON.stringify({ name: 'Renamed' }), photo: new Blob([Buffer.from('new-photo')], { type: 'image/webp' }) });
  const { body } = await callJson('GET', '/api/garments', anna);
  assert.deepEqual(body, {
    garments: [
      { id: 'second', details: { name: 'second' }, photoUrl: '/api/garments/second/photo' },
      { id: 'first', details: { name: 'Renamed' }, photoUrl: '/api/garments/first/photo' },
    ],
  });
  const photo = await fetch(`${baseUrl}/api/garments/first/photo`, { headers: authHeader(anna) });
  assert.equal(photo.headers.get('content-type'), 'image/webp');
  assert.equal(await photo.text(), 'new-photo');

  await callJson('DELETE', '/api/garments/first', anna);
  await callJson('DELETE', '/api/garments/second', anna);
});

test('each user sees, changes and removes only their own garments', async () => {
  const anna = await tokenFor(ANNA);
  const ben = await tokenFor(BEN);
  await saveGarment(anna, 'coat', { photo: new Blob([Buffer.from('photo-of-anna')], { type: 'image/png' }) });

  // Ben does not see Anna's garment and cannot get its photo.
  assert.deepEqual(await listedIds(ben), []);
  assert.equal((await callJson('GET', '/api/garments/coat/photo', ben)).status, 404);

  // The same id is free for Ben. His garment is another row, and removing it leaves Anna's garment alone.
  await saveGarment(ben, 'coat', { photo: new Blob([Buffer.from('photo-of-ben')], { type: 'image/png' }) });
  assert.equal((await callJson('DELETE', '/api/garments/coat', ben)).status, 204);
  assert.deepEqual(await listedIds(ben), []);
  assert.deepEqual(await listedIds(anna), ['coat']);
  const photo = await fetch(`${baseUrl}/api/garments/coat/photo`, { headers: authHeader(anna) });
  assert.equal(await photo.text(), 'photo-of-anna');

  // Anna removes it. Removing it again is not an error.
  assert.equal((await callJson('DELETE', '/api/garments/coat', anna)).status, 204);
  assert.equal((await callJson('DELETE', '/api/garments/coat', anna)).status, 204);
  assert.deepEqual(await listedIds(anna), []);
  assert.equal((await callJson('GET', '/api/garments/coat/photo', anna)).status, 404);
});

test('refuses a garment that breaks a rule', async () => {
  const anna = await tokenFor(ANNA);
  const tooLargePhoto = new Blob([Buffer.alloc(MAX_GARMENT_PHOTO_BYTES + 1)], { type: 'image/png' });
  // A form that is far over the limit is refused before the server reads it.
  const hugePhoto = new Blob([Buffer.alloc(MAX_GARMENT_PHOTO_BYTES + 1024 * 1024)], { type: 'image/png' });

  const broken: Record<string, { id?: string; garment: GarmentToSave; status: number }> = {
    'an id with a dot': { id: 'jeans.png', garment: {}, status: 400 },
    'an id that is too long': { id: 'x'.repeat(81), garment: {}, status: 400 },
    'details that are not JSON': { garment: { details: 'blue jeans' }, status: 400 },
    'details that are a list': { garment: { details: '["blue"]' }, status: 400 },
    'details that are too long': { garment: { details: JSON.stringify({ name: 'x'.repeat(MAX_DETAILS_CHARS) }) }, status: 400 },
    'no photo': { garment: { photo: null }, status: 400 },
    'an empty photo': { garment: { photo: new Blob([], { type: 'image/png' }) }, status: 400 },
    // A browser would run an SVG or HTML file as code, so only plain picture types are kept.
    'a photo that is an SVG': { garment: { photo: new Blob(['<svg/>'], { type: 'image/svg+xml' }) }, status: 400 },
    'a photo that is a web page': { garment: { photo: new Blob(['<html>'], { type: 'text/html' }) }, status: 400 },
    'a photo that is one byte too large': { garment: { photo: tooLargePhoto }, status: 413 },
    'a photo that is far too large': { garment: { photo: hugePhoto }, status: 413 },
  };
  for (const [name, { id = 'jeans', garment, status }] of Object.entries(broken)) {
    const answer = await saveGarment(anna, id, garment);
    assert.equal(answer.status, status, name);
    assert.equal(typeof answer.body.error, 'string', name);
  }
  assert.deepEqual(await listedIds(anna), [], 'a refused garment must not be saved');

  // A body that is not a form at all is refused too.
  assert.equal((await callJson('PUT', '/api/garments/jeans', anna, { details: {} })).status, 400);
});

test('stops at the largest number of garments for one user', async () => {
  const carla = await tokenFor(CARLA);
  for (let number = 0; number < MAX_GARMENTS_PER_USER; number += 1) {
    assert.equal((await saveGarment(carla, `garment-${number}`)).status, 200);
  }
  assert.equal((await saveGarment(carla, 'one-too-many')).status, 409);
  // A garment that exists can still be saved again, because that adds no row.
  assert.equal((await saveGarment(carla, 'garment-0')).status, 200);
  assert.equal((await listedIds(carla)).length, MAX_GARMENTS_PER_USER);
  // The limit is per user: Anna can still save.
  const anna = await tokenFor(ANNA);
  assert.equal((await saveGarment(anna, 'scarf')).status, 200);
  await callJson('DELETE', '/api/garments/scarf', anna);
});
