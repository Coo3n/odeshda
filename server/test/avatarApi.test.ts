import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createApp } from '../src/app.ts';
import { createTokenVerifier } from '../src/auth.ts';
import { openUsersDb } from '../src/usersDb.ts';

const ISSUER = 'https://test-tenant.example/';
const AUDIENCE = 'test-client-id';
const KEY_ID = 'test-key';

const ANNA = { sub: 'auth0|anna', email: 'anna@example.com' };
const BEN = { sub: 'auth0|ben', email: 'ben@example.com' };

const folder = mkdtempSync(join(tmpdir(), 'supergeil-avatar-test-'));
const databaseFile = join(folder, 'test.sqlite');
const avatarsDir = join(folder, 'avatars');
const fakeBuiltGlb = join(folder, 'anna_built.glb');
writeFileSync(fakeBuiltGlb, Buffer.from('glTF-anna-v9-binary'));

const trusted = await generateKeyPair('RS256');

let baseUrl = '';
let restartApi: () => Promise<void>;
let stopAll = () => {};

/** What the stub worker answers for one job. */
interface StubWorkerJob {
  jobId: string;
  flux: boolean;
  previewSkinHex?: string;
  kind: string;
  errorCode?: string;
  status: string;
  step: number;
  message: string;
  result: unknown;
  /** The folder the server told the worker to use. The real worker saves its files there. */
  userDir: string;
}
// The stub worker reports every job as ready at once. playWorkerStep changes an entry to play a build that still runs.
const workerJobs = new Map<string, StubWorkerJob>();
let supportsFlux = true;

before(async () => {
  // Stub local Python worker so we can test multipart upload, job polling, SQLite persistence, and user isolation.
  const workerServer = createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ flux: supportsFlux, modelLoaded: true }));
      return;
    }
    if (req.method === 'POST' && req.url === '/jobs/head') {
      let raw = '';
      req.on('data', chunk => { raw += chunk; });
      req.on('end', () => {
        const body = JSON.parse(raw) as { jobId: string; userDir: string; flux: boolean };
        writeFileSync(join(body.userDir, 'head.glb'), readFileSync(fakeBuiltGlb));
        workerJobs.set(body.jobId, {
          kind: 'head',
          flux: body.flux,
          jobId: body.jobId,
          userDir: body.userDir,
          status: 'ready',
          step: 3,
          message: 'Avatar ready',
          result: {
            headGlbPath: fakeBuiltGlb,
            frontCutoutPath: fakeBuiltGlb,
            neckSkinHex: '#ad846f',
            timings: { totalSeconds: 112.4 },
          },
        });
        res.writeHead(202, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ jobId: body.jobId, status: 'queued', step: 0, message: 'Queued' }));
      });
      return;
    }
    if (req.method === 'GET' && req.url?.startsWith('/jobs/')) {
      const id = decodeURIComponent(req.url.slice('/jobs/'.length));
      const job = workerJobs.get(id);
      res.writeHead(job ? 200 : 404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(job ?? { error: 'Not found' }));
      return;
    }
    res.writeHead(404).end();
  }).listen(0, '127.0.0.1');
  await new Promise(resolve => workerServer.once('listening', resolve));
  const workerUrl = `http://127.0.0.1:${(workerServer.address() as AddressInfo).port}`;

  const publicKey = { ...(await exportJWK(trusted.publicKey)), kid: KEY_ID, alg: 'RS256' };
  const verifyToken = createTokenVerifier({ issuer: ISSUER, audience: AUDIENCE, keys: createLocalJWKSet({ keys: [publicKey] }) });
  const users = openUsersDb(databaseFile);
  const listen = () => createApp({ verifyToken, users, avatarOptions: { avatarsDir, workerUrl } }).listen(0, '127.0.0.1');
  let server = listen();
  async function ready() {
    await new Promise(resolve => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }
  await ready();
  restartApi = async () => {
    server.close();
    server = listen();
    await ready();
  };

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

// PRIVACY: a head is a person's face. These two tests guard that a visitor who is not signed in never gets a head
// that somebody else built. If one of them fails, do not change the test: find the route that gives the head away.
test('has no saved and no ready-made head for visitors who are not signed in', async () => {
  assert.equal((await fetch(baseUrl + '/api/demo/avatar')).status, 404);
  assert.equal((await fetch(baseUrl + '/api/demo/avatar/head.glb')).status, 404);
});

test('gives the head of a demo studio build only to the browser that knows the job id', async () => {
  const jobId = await startBuild(null);
  const otherJobId = await startBuild(null);
  // Two demo visitors never share a folder, so their photos and heads cannot mix.
  assert.notEqual(workerJobs.get(jobId)!.userDir, workerJobs.get(otherJobId)!.userDir);

  const job = (await (await fetch(`${baseUrl}/api/demo/avatar/jobs/${jobId}`)).json()) as { status: string; avatar: { headUrl: string } };
  assert.equal(job.status, 'ready');
  assert.equal(job.avatar.headUrl, `/api/demo/avatar/jobs/${jobId}/head.glb`);
  const head = await fetch(baseUrl + job.avatar.headUrl);
  assert.equal(head.status, 200);
  assert.equal(await head.text(), 'glTF-anna-v9-binary');

  // A job id that nobody was given leads to no head.
  assert.equal((await fetch(`${baseUrl}/api/demo/avatar/jobs/${randomUUID()}/head.glb`)).status, 404);
  // The finished build did not become a head for every visitor.
  assert.equal((await fetch(baseUrl + '/api/demo/avatar')).status, 404);
});

test('only accepts three distinct photo slots and always requests FLAME + FLUX', async () => {
  const submit = (body: FormData) => fetch(baseUrl + '/api/demo/avatar/face', { method: 'POST', body });
  const body = new FormData();
  for (const role of ['front', 'left', 'right']) {
    body.set(role, new Blob([role], { type: 'image/png' }), role + '.png');
    if (role !== 'right') assert.equal((await submit(body)).status, 400);
  }
  const response = await submit(body);
  assert.equal(response.status, 202);
  const { jobId } = await response.json() as { jobId: string };
  const job = workerJobs.get(jobId)!;
  assert.equal(job.flux, true);
  for (const role of ['front', 'left', 'right']) {
    assert.equal(readFileSync(join(job.userDir, 'uploads', `raw_${role}.png`), 'utf8'), role);
  }
  body.append('studio', new Blob(['extra']), 'extra.png');
  assert.equal((await submit(body)).status, 400);
  body.delete('studio');
  body.append('front', new Blob(['duplicate']), 'front.png');
  assert.equal((await submit(body)).status, 400);
  body.set('front', new Blob([]), 'empty.png');
  assert.equal((await submit(body)).status, 400);
});

test('shows only face availability and never dispatches another builder', async () => {
  const availability = () => fetch(baseUrl + '/api/demo/avatar/availability');
  assert.deepEqual(await (await availability()).json(), { available: true });
  assert.equal((await fetch(baseUrl + '/api/avatar/availability')).status, 401);
  const headers = { Authorization: 'Bearer ' + await tokenFor(ANNA) };
  const signedIn = await fetch(baseUrl + '/api/avatar/availability', { headers });
  assert.deepEqual(await signedIn.json(), { available: true });
  assert.equal((await fetch(baseUrl + '/api/demo/avatar/studio')).status, 404);

  const submit = (body: FormData) => fetch(baseUrl + '/api/demo/avatar/face', { method: 'POST', body });
  const count = workerJobs.size;
  const old = new FormData();
  for (let i = 0; i < 6; i++) old.append('studio', new Blob(['image']), i + '.png');
  assert.equal((await submit(old)).status, 400);

  const body = new FormData();
  for (const angle of FACE_ANGLES) body.set(angle, new Blob([angle]), angle + '.jpg');
  body.set('flux', 'false');
  assert.equal((await submit(body)).status, 400);
  body.delete('flux');
  try {
    supportsFlux = false;
    assert.deepEqual(await (await availability()).json(), { available: false });
    assert.equal((await submit(body)).status, 503);
    assert.equal(workerJobs.size, count);
  } finally {
    supportsFlux = true;
  }
  body.set('flux', 'true');
  assert.equal((await submit(body)).status, 202);
});

test('isolates user head builds, persists in SQLite, and streams the user GLB', async () => {
  const anna = await tokenFor(ANNA);
  const ben = await tokenFor(BEN);

  // Before building, Anna has no avatar
  const emptyRes = await fetch(baseUrl + '/api/avatar', { headers: { Authorization: 'Bearer ' + anna } });
  assert.deepEqual(await emptyRes.json(), { avatar: null });

  // Anna uploads 3 face photos
  const form = new FormData();
  form.append('front', new Blob([Buffer.from('jpeg-front')], { type: 'image/jpeg' }), 'front.jpg');
  form.append('left', new Blob([Buffer.from('jpeg-left')], { type: 'image/jpeg' }), 'left.jpg');
  form.append('right', new Blob([Buffer.from('jpeg-right')], { type: 'image/jpeg' }), 'right.jpg');

  const startRes = await fetch(baseUrl + '/api/avatar/face', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + anna },
    body: form,
  });
  assert.equal(startRes.status, 202);
  const started = (await startRes.json()) as { jobId: string };

  // Ben cannot inspect Anna's job
  const benPoll = await fetch(`${baseUrl}/api/avatar/jobs/${started.jobId}`, {
    headers: { Authorization: 'Bearer ' + ben },
  });
  assert.equal(benPoll.status, 404);

  // Anna polls her job -> persists in SQLite and returns ready avatar metadata
  const annaPoll = await fetch(`${baseUrl}/api/avatar/jobs/${started.jobId}`, {
    headers: { Authorization: 'Bearer ' + anna },
  });
  assert.equal(annaPoll.status, 200);
  const finished = (await annaPoll.json()) as { status: string; avatar: { headUrl: string; neckSkinHex: string } };
  assert.equal(finished.status, 'ready');
  assert.equal(finished.avatar.neckSkinHex, '#ad846f');

  // Reloading GET /api/avatar returns Anna's persisted head, while Ben still has null
  const annaReload = await fetch(baseUrl + '/api/avatar', { headers: { Authorization: 'Bearer ' + anna } });
  const annaMeta = (await annaReload.json()) as { avatar: { headUrl: string; neckSkinHex: string } };
  assert.equal(annaMeta.avatar.neckSkinHex, '#ad846f');

  const benReload = await fetch(baseUrl + '/api/avatar', { headers: { Authorization: 'Bearer ' + ben } });
  assert.deepEqual(await benReload.json(), { avatar: null });

  // Downloading Anna's GLB returns her exact binary.
  // The head is kept in the database, so the download also works while the worker's file is gone.
  const workerFile = readFileSync(fakeBuiltGlb);
  rmSync(fakeBuiltGlb);
  try {
    const glbRes = await fetch(baseUrl + annaMeta.avatar.headUrl, { headers: { Authorization: 'Bearer ' + anna } });
    assert.equal(glbRes.status, 200);
    assert.equal(glbRes.headers.get('content-type'), 'model/gltf-binary');
    assert.equal(await glbRes.text(), 'glTF-anna-v9-binary');
  } finally {
    // The later tests build more heads from this file.
    writeFileSync(fakeBuiltGlb, workerFile);
  }

  // Ben has no head, so he gets no file.
  const benGlb = await fetch(baseUrl + '/api/avatar/head.glb', { headers: { Authorization: 'Bearer ' + ben } });
  assert.equal(benGlb.status, 404);
});

const FACE_ANGLES = ['front', 'left', 'right'];

/** Starts a head build. Leave the token out for the demo studio. */
async function startBuild(token: string | null): Promise<string> {
  const form = new FormData();
  for (const role of FACE_ANGLES) {
    form.append(role, new Blob(['jpeg-' + role], { type: 'image/jpeg' }), role + '.jpg');
  }
  const response = await fetch(baseUrl + (token ? '/api/avatar/face' : '/api/demo/avatar/face'), {
    method: 'POST',
    headers: token ? { Authorization: 'Bearer ' + token } : {},
    body: form,
  });
  assert.equal(response.status, 202);
  return ((await response.json()) as { jobId: string }).jobId;
}

/**
 * Makes the stub worker act as if the job is running at this step.
 * The real worker saves the three normalized photos during step 0. So from step 1 on, the stub saves them too.
 */
function playWorkerStep(jobId: string, step: number): void {
  const job = workerJobs.get(jobId)!;
  if (step >= 1) {
    for (const angle of FACE_ANGLES) writeFileSync(join(job.userDir, `selfie_${angle}_normalized.png`), `png-${angle}`);
  }
  workerJobs.set(jobId, { ...job, status: 'running', step, message: 'Working', result: null });
}

/** The part of a job answer that names the normalized photos. */
interface JobAnswer {
  normalizedFaceUrls: Record<string, string> | null;
  preview?: { headUrl: string; neckSkinHex: string };
}

test('only the current FLUX job can preview a head and only the final head is saved', async () => {
  const token = await tokenFor(ANNA);
  const headers = { Authorization: 'Bearer ' + token };
  const ben = { Authorization: 'Bearer ' + await tokenFor(BEN) };
  const saved = () => fetch(baseUrl + '/api/avatar/head.glb', { headers }).then(response => response.text());
  const previous = await saved();
  for (const demo of [false, true]) {
    const jobId = await startBuild(demo ? null : token);
    const path = (demo ? '/api/demo/avatar/jobs/' : '/api/avatar/jobs/') + jobId;
    const init = demo ? {} : { headers };
    const poll = async () => (await (await fetch(baseUrl + path, init)).json()) as JobAnswer;
    const job = workerJobs.get(jobId)!;
    const stage = join(job.userDir, 'uploads', 'flux-head');
    mkdirSync(stage);
    playWorkerStep(jobId, 3);
    workerJobs.get(jobId)!.previewSkinHex = '#bd9681';
    assert.equal((await poll()).preview, undefined);
    writeFileSync(join(stage, 'preview.glb'), 'preview only');
    const { preview } = await poll();
    assert.deepEqual(preview, { headUrl: path + '/preview.glb', neckSkinHex: '#bd9681' });
    const url = baseUrl + preview!.headUrl;
    const response = await fetch(url, init);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(await response.text(), 'preview only');
    assert.equal(await saved(), previous);
    if (!demo) {
      assert.equal((await fetch(url)).status, 401);
      assert.equal((await fetch(url, { headers: ben })).status, 404);
      assert.equal((await fetch(baseUrl + '/api/demo/avatar/jobs/' + jobId + '/preview.glb')).status, 404);
      await startBuild(token);
      assert.equal((await poll()).preview, undefined);
    } else {
      workerJobs.set(jobId, job);
      await poll();
    }
    assert.equal((await fetch(url, init)).status, 404);
  }
});

test('names the normalized face photos once the worker has made them, and sends them only to the owner of the job', async () => {
  const anna = { Authorization: 'Bearer ' + (await tokenFor(ANNA)) };
  const ben = { Authorization: 'Bearer ' + (await tokenFor(BEN)) };
  const jobId = await startBuild(await tokenFor(ANNA));
  const jobUrl = `${baseUrl}/api/avatar/jobs/${jobId}`;

  // Step 0: the worker still normalizes the photos, so the server names none.
  playWorkerStep(jobId, 0);
  const early = (await (await fetch(jobUrl, { headers: anna })).json()) as JobAnswer;
  assert.equal(early.normalizedFaceUrls, null);

  // Step 1: the photos exist, and the server names all three.
  playWorkerStep(jobId, 1);
  const { normalizedFaceUrls } = (await (await fetch(jobUrl, { headers: anna })).json()) as JobAnswer;
  assert.deepEqual(Object.keys(normalizedFaceUrls ?? {}), FACE_ANGLES);

  // Anna gets her photo.
  const leftUrl = baseUrl + normalizedFaceUrls!.left;
  const photo = await fetch(leftUrl, { headers: anna });
  assert.equal(photo.status, 200);
  assert.equal(photo.headers.get('content-type'), 'image/png');
  assert.equal(await photo.text(), 'png-left');

  // Ben does not get it, and neither does a request without a token.
  assert.equal((await fetch(leftUrl, { headers: ben })).status, 404);
  assert.equal((await fetch(leftUrl)).status, 401);

  // Only the three known angles exist.
  assert.equal((await fetch(`${jobUrl}/faces/back`, { headers: anna })).status, 404);
});

test('sends the normalized face photos of a demo studio build without a token', async () => {
  const jobId = await startBuild(null);
  playWorkerStep(jobId, 1);

  const { normalizedFaceUrls } = (await (await fetch(`${baseUrl}/api/demo/avatar/jobs/${jobId}`)).json()) as JobAnswer;
  const photo = await fetch(baseUrl + normalizedFaceUrls!.front);
  assert.equal(photo.status, 200);
  assert.equal(await photo.text(), 'png-front');
});

test('keeps build ownership across restarts and prevents older polls replacing a newer head', async () => {
  const token = await tokenFor(ANNA);
  const headers = { Authorization: 'Bearer ' + token };
  const old = await startBuild(token);
  const current = await startBuild(token);
  const demo = await startBuild(null);
  const folder = workerJobs.get(current)!.userDir;
  assert.notEqual(workerJobs.get(old)!.userDir, folder);
  writeFileSync(join(folder, 'head.glb'), 'new head');
  const poll = (id: string) => fetch(`${baseUrl}/api/avatar/jobs/${id}`, { headers });
  await restartApi();
  const pending = async (token: string) => {
    const reply = await fetch(baseUrl + '/api/avatar', { headers: { Authorization: 'Bearer ' + token } });
    return (await reply.json() as { pending?: { jobId: string } }).pending;
  };
  assert.deepEqual(await pending(token), { jobId: current });
  assert.equal(await pending(await tokenFor(BEN)), undefined);
  assert.equal((await fetch(`${baseUrl}/api/demo/avatar/jobs/${current}`)).status, 404);
  assert.equal((await poll(demo)).status, 404);
  assert.equal((await poll(current)).status, 200);
  assert.equal(await pending(token), undefined);
  assert.equal((await fetch(`${baseUrl}/api/demo/avatar/jobs/${demo}`)).status, 200);
  await restartApi();
  assert.equal((await poll(current)).status, 200);
  assert.equal((await poll(old)).status, 409);
  assert.equal(await (await fetch(baseUrl + '/api/avatar/head.glb', { headers })).text(), 'new head');
  assert.equal((await fetch(`${baseUrl}/api/demo/avatar/jobs/${demo}/head.glb`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/demo/avatar/jobs/${current}/head.glb`)).status, 404);
});

test('explains invalid photos without exposing worker paths', async () => {
  const jobId = await startBuild(null);
  const job = workerJobs.get(jobId)!;
  workerJobs.set(jobId, { ...job, status: 'failed', errorCode: 'multiple_faces', result: null });
  const reply = await fetch(`${baseUrl}/api/demo/avatar/jobs/${jobId}`);
  const body = await reply.text();
  assert.match(body, /only your face/);
  assert.equal(body.includes(job.userDir), false);
});

test('a signed-in FLUX build can reconnect, and a failure leaves the previous head intact', async () => {
  const token = await tokenFor({ sub: 'auth0|flux-test', email: 'flux@example.com' });
  const headers = { Authorization: 'Bearer ' + token };
  const poll = (id: string) => fetch(`${baseUrl}/api/avatar/jobs/${id}`, { headers });
  const metadata = async () => (await fetch(baseUrl + '/api/avatar', { headers })).json() as
    Promise<{ pending?: { jobId: string }; avatar: unknown }>;
  await poll(await startBuild(token));
  const before = await metadata();
  assert.ok(before.avatar);
  const body = new FormData();
  for (const role of ['front', 'left', 'right']) body.set(role, new Blob([role]), role + '.jpg');
  const submit = () => fetch(baseUrl + '/api/avatar/face', { method: 'POST', headers, body });
  // An older worker must never silently substitute the standard pipeline.
  try {
    supportsFlux = false;
    assert.equal((await submit()).status, 503);
    assert.deepEqual(await metadata(), before);
  } finally {
    supportsFlux = true;
  }
  const response = await submit();
  assert.equal(response.status, 202);
  const { jobId } = await response.json() as { jobId: string };
  playWorkerStep(jobId, 2);
  await restartApi();
  assert.deepEqual((await metadata()).pending, { jobId });
  const job = workerJobs.get(jobId)!;
  workerJobs.set(jobId, { ...job, status: 'failed', errorCode: 'flux_failed', result: null });
  const failed = await (await poll(jobId)).text();
  assert.match(failed, /FLAME \+ FLUX/);
  assert.ok(!failed.includes(job.userDir));
  assert.deepEqual(await metadata(), before);
});
