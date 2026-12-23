import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createApp } from '../src/app.ts';
import { createTokenVerifier } from '../src/auth.ts';
import { openUsersDb } from '../src/usersDb.ts';

// Tests who may start a 3D clothes build, and what the website hears while a build runs (src/garment3dRoutes.ts).
// A stand-in plays the Python worker, so no garment is built and nothing goes to OpenAI.

const ISSUER = 'https://test-tenant.example/';
const AUDIENCE = 'test-client-id';
const KEY_ID = 'test-key';

const ANNA = { sub: 'auth0|anna', email: 'anna@example.com' };

const folder = mkdtempSync(join(tmpdir(), 'supergeil-garment-3d-test-'));
const garmentsDir = join(folder, 'garments_3d');

const trusted = await generateKeyPair('RS256');

let baseUrl = '';
let stopAll = () => {};

/** The ids of the builds that the stand-in worker was asked to start. */
const startedBuilds: string[] = [];

/** What the stand-in worker answers when it is asked how far a build is. A test sets the fields it needs. */
const workerBuildState = { kind: 'garment', status: 'running', step: 1, cutoutReady: false };

before(async () => {
  // The stand-in worker accepts every build and remembers its id.
  const workerServer = createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/jobs/garment') {
      let raw = '';
      req.on('data', chunk => { raw += chunk; });
      req.on('end', () => {
        const body = JSON.parse(raw) as { jobId: string };
        startedBuilds.push(body.jobId);
        res.writeHead(202, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ jobId: body.jobId, status: 'queued', step: 0, message: 'Queued' }));
      });
      return;
    }
    if (req.method === 'GET' && req.url?.startsWith('/jobs/')) {
      const jobId = req.url.slice('/jobs/'.length);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ jobId, ...workerBuildState, message: 'Working', error: null, result: null }));
      return;
    }
    res.writeHead(404).end();
  }).listen(0, '127.0.0.1');
  await new Promise(resolve => workerServer.once('listening', resolve));
  const workerUrl = `http://127.0.0.1:${(workerServer.address() as AddressInfo).port}`;

  const publicKey = { ...(await exportJWK(trusted.publicKey)), kid: KEY_ID, alg: 'RS256' };
  const verifyToken = createTokenVerifier({ issuer: ISSUER, audience: AUDIENCE, keys: createLocalJWKSet({ keys: [publicKey] }) });
  const users = openUsersDb(join(folder, 'test.sqlite'));
  const server = createApp({
    verifyToken,
    users,
    garment3dOptions: { garmentsDir, workerUrl },
  }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  stopAll = () => {
    server.close();
    workerServer.close();
    users.close();
  };
});

after(() => {
  stopAll();
  rmSync(folder, { recursive: true });
});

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

/** Sends one small stand-in photo to a start route. `token` is null for a request without sign-in. */
function startBuild(path: string, token: string | null): Promise<Response> {
  const form = new FormData();
  form.append('file', new File(['not a real picture'], 'shirt.png', { type: 'image/png' }));
  return fetch(baseUrl + path, {
    method: 'POST',
    body: form,
    headers: token ? { Authorization: 'Bearer ' + token } : {},
  });
}

// COST: a build can send the photo to OpenAI, which bills it. The public tunnel lets /api/garment-3d/jobs through.
// This test guards that nobody starts a build there without sign-in. If it fails, do not change the test: find the
// route that starts a build without the sign-in check.
test('does not start a build without sign-in', async () => {
  const buildsBefore = startedBuilds.length;
  const response = await startBuild('/api/garment-3d/jobs', null);
  assert.equal(response.status, 401);
  assert.equal(startedBuilds.length, buildsBefore, 'the worker must not get a build');
});

test('does not start a build with a token that is not valid', async () => {
  const buildsBefore = startedBuilds.length;
  const response = await startBuild('/api/garment-3d/jobs', 'not-a-token');
  assert.equal(response.status, 401);
  assert.equal(startedBuilds.length, buildsBefore, 'the worker must not get a build');
});

test('starts a build for a signed-in user and saves the photo', async () => {
  const response = await startBuild('/api/garment-3d/jobs', await tokenFor(ANNA));
  assert.equal(response.status, 202);
  const { jobId } = (await response.json()) as { jobId: string };
  assert.ok(startedBuilds.includes(jobId), 'the worker got this build');
  assert.ok(existsSync(join(garmentsDir, jobId, 'source.png')), 'the photo is in the folder of the build');
});

// The demo studio has no sign-in. Its route is under /api/demo, which the public tunnel blocks (docs/cloudflare-tunnel.md).
test('starts a build for a visitor of the demo studio through the /api/demo route', async () => {
  const response = await startBuild('/api/demo/garment-3d/jobs', null);
  assert.equal(response.status, 202);
  const { jobId } = (await response.json()) as { jobId: string };
  assert.ok(startedBuilds.includes(jobId), 'the worker got this build');
});

// The website shows the normalized clothing and names the garment from it while the 3D garment is still built.
// So the address of the cutout must come as soon as the worker has the cutout, and not before: a cutout file that
// is still being written would be a broken picture.
test('gives the address of the cutout as soon as the worker has it, before the garment is ready', async () => {
  const start = await startBuild('/api/demo/garment-3d/jobs', null);
  const { jobId } = (await start.json()) as { jobId: string };
  const askHowFar = async () => (await (await fetch(`${baseUrl}/api/garment-3d/jobs/${jobId}`)).json()) as { status: string; cutoutUrl: string | null };

  workerBuildState.cutoutReady = false;
  assert.deepEqual(await askHowFar().then(job => [job.status, job.cutoutUrl]), ['running', null]);

  workerBuildState.cutoutReady = true;
  assert.deepEqual(await askHowFar().then(job => [job.status, job.cutoutUrl]), ['running', `/api/garment-3d/assets/${jobId}/cutout.png`]);
});

test('never returns head progress through a public garment endpoint', async () => {
  const start = await startBuild('/api/demo/garment-3d/jobs', null);
  const { jobId } = (await start.json()) as { jobId: string };
  workerBuildState.kind = 'head';
  try {
    assert.equal((await fetch(`${baseUrl}/api/garment-3d/jobs/${jobId}`)).status, 404);
  } finally {
    workerBuildState.kind = 'garment';
  }
});
