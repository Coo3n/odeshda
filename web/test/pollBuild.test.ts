import assert from 'node:assert/strict';
import test from 'node:test';
import { pollBuild } from '../src/services/pollBuild.ts';

test('polling recovers from a restart using only the original signed GET', async t => {
  const url = '/api/avatar/jobs/test';
  const headers = { Authorization: 'Bearer test' };
  const statuses = [503, 200];
  const request = t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit) => {
    assert.equal(path, url);
    assert.deepEqual(init.headers, headers);
    assert.equal(init.method ?? 'GET', 'GET');
    return new Response(null, { status: statuses.shift() });
  });
  assert.equal((await pollBuild(url, headers)).status, 200);
  assert.equal(request.mock.callCount(), 2);
});

test('polling stops on access errors and when a garment upload is cancelled', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }));
  assert.equal((await pollBuild('/api/avatar/jobs/test')).status, 401);
  await assert.rejects(pollBuild('/api/garment-3d/jobs/test', undefined, () => true), { name: 'AbortError' });
  assert.equal(request.mock.callCount(), 1);
});
