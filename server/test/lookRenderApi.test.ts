import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.ts';
import { createAuth0Verifier } from '../src/auth.ts';
import { pythonRenderer, type LookRenderRequest, type LookRenderRouteOptions } from '../src/lookRenderRoutes.ts';
import { openUsersDb, type UsersDb } from '../src/usersDb.ts';

// The local look render (src/lookRenderRoutes.ts). A stand-in plays the MFLUX script, so no model runs.

const folder = mkdtempSync(join(tmpdir(), 'odeshda-look-render-test-'));
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

const renders: LookRenderRequest[] = [];
let failNext = false;
let missing = '';
let working = '';
const servers: Server[] = [];
const dbs: UsersDb[] = [];

async function start(name: string, lookRenderOptions: LookRenderRouteOptions): Promise<string> {
  const verifyToken = createAuth0Verifier(null);
  const users = openUsersDb(join(folder, `${name}.sqlite`));
  const server = createApp({ verifyToken, users, lookRenderOptions }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  servers.push(server);
  dbs.push(users);
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

before(async () => {
  missing = await start('missing', {
    dataDir: join(folder, 'missing'),
    pythonBin: join(folder, 'no-such-env', 'bin', 'python'),
    weightsDir: join(folder, 'no-such-weights'),
  });
  working = await start('working', {
    dataDir: join(folder, 'working'),
    isAvailable: () => true,
    runRender: async (request, onProgress) => {
      renders.push(structuredClone(request));
      onProgress(0.5);
      if (failNext) {
        failNext = false;
        throw new Error('failed');
      }
      writeFileSync(request.output, PNG);
    },
  });
});

after(() => {
  for (const server of servers) server.close();
  for (const db of dbs) db.close();
  rmSync(folder, { recursive: true, force: true });
});

function lookForm(items: Record<string, 'worn' | 'flat'>, { me = true, angle = 'front' } = {}): FormData {
  const form = new FormData();
  form.append('angle', angle);
  if (me) form.append('me', new File([PNG], 'me.jpg', { type: 'image/jpeg' }));
  for (const [slot, kind] of Object.entries(items)) {
    form.append(`item_${slot}`, new File([PNG], `${slot}.png`, { type: 'image/png' }));
    form.append(`kind_${slot}`, kind);
  }
  return form;
}

const post = (base: string, form: FormData) => fetch(`${base}/api/demo/look-render/jobs`, { method: 'POST', body: form });

async function waitForJob(base: string, jobId: string) {
  for (let i = 0; i < 100; i++) {
    const job = (await (await fetch(`${base}/api/demo/look-render/jobs/${jobId}`)).json()) as
      { status: string; progress: number; imageUrl?: string; error?: string };
    if (job.status === 'ready' || job.status === 'failed') return job;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  throw new Error('the job did not finish');
}

test('is unavailable when the MFLUX Python environment is missing', async () => {
  const response = await fetch(`${missing}/api/demo/look-render/availability`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { available: false });
});

test('refuses to start a render when the model is not installed', async () => {
  const response = await post(missing, lookForm({ tops: 'flat' }));
  assert.equal(response.status, 503);
  assert.match(((await response.json()) as { error: string }).error, /недоступна/);
});

test('needs at least one garment', async () => {
  const response = await post(working, lookForm({}));
  assert.equal(response.status, 400);
  assert.equal(((await response.json()) as { error: string }).error, 'Выберите хотя бы одну вещь.');
});

test('rejects an unknown angle and an unknown garment kind', async () => {
  assert.equal((await post(working, lookForm({ tops: 'flat' }, { angle: 'top' }))).status, 400);
  const form = lookForm({ tops: 'flat' });
  form.set('kind_tops', 'folded');
  assert.equal((await post(working, form)).status, 400);
});

test('answers 404 for an unknown job and its image', async () => {
  for (const path of ['jobs/00000000-0000-4000-8000-000000000000', 'jobs/not-a-job', 'jobs/../../etc/image']) {
    assert.equal((await fetch(`${working}/api/demo/look-render/${path}`)).status, 404, path);
  }
  assert.equal((await fetch(`${working}/api/demo/look-render/jobs/00000000-0000-4000-8000-000000000000/image`)).status, 404);
});

test('renders a look with the person first and serves the picture by job id', async () => {
  const response = await post(working, lookForm({ shoes: 'flat', tops: 'worn' }, { angle: 'side' }));
  assert.equal(response.status, 202);
  const { jobId } = (await response.json()) as { jobId: string };
  const job = await waitForJob(working, jobId);
  assert.equal(job.status, 'ready');
  assert.equal(job.progress, 1);
  assert.equal(job.imageUrl, `/api/demo/look-render/jobs/${jobId}/image`);

  const request = renders.at(-1)!;
  assert.equal(request.angle, 'side');
  assert.ok(request.person?.endsWith('me.jpg'));
  assert.deepEqual(request.garments.map(g => [g.slot, g.kind]), [['tops', 'worn'], ['shoes', 'flat']]);
  // The uploads are gone once the render ends. Only the picture stays.
  assert.equal(existsSync(request.person!), false);
  assert.equal(request.garments.some(g => existsSync(g.path)), false);

  const image = await fetch(working + job.imageUrl);
  assert.equal(image.status, 200);
  assert.equal(image.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), PNG);
});

test('renders without a person photo and reports a failure in Russian', async () => {
  failNext = true;
  const { jobId } = (await (await post(working, lookForm({ bottoms: 'flat' }, { me: false }))).json()) as { jobId: string };
  const job = await waitForJob(working, jobId);
  assert.equal(renders.at(-1)!.person, null);
  assert.equal(job.status, 'failed');
  assert.match(job.error!, /Не получилось собрать образ/);
  assert.equal((await fetch(`${working}/api/demo/look-render/jobs/${jobId}/image`)).status, 404);
});

test('the process runner sends the request on stdin and reads PROGRESS lines', async () => {
  const script = join(folder, 'fake_render.mjs');
  writeFileSync(script, [
    "import { writeFileSync } from 'node:fs';",
    "let raw = '';",
    "process.stdin.on('data', c => { raw += c; }).on('end', () => {",
    "  const request = JSON.parse(raw);",
    "  console.log('loading weights'); console.log('PROGRESS 0.25'); console.log('PROGRESS 0.900');",
    "  writeFileSync(request.output, 'png');",
    "});",
  ].join('\n'));
  const output = join(folder, 'runner.png');
  const seen: number[] = [];
  await pythonRenderer(process.execPath, script)({
    weights: 'w', output, angle: 'front', person: null, garments: [], width: 64, height: 64, steps: 1, seed: 1,
  }, share => seen.push(share));
  assert.deepEqual(seen, [0.25, 0.9]);
  assert.ok(existsSync(output));
  await assert.rejects(pythonRenderer(process.execPath, join(folder, 'missing.mjs'))({
    weights: 'w', output: join(folder, 'never.png'), angle: 'front', person: null, garments: [], width: 64, height: 64, steps: 1, seed: 1,
  }, () => {}));
});
