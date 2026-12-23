import assert from 'node:assert/strict';
import { resolveObjectURL } from 'node:buffer';
import { registerHooks } from 'node:module';
import test from 'node:test';

// Match Vite's extensionless service imports in the Node test runner.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    return next(['./pollBuild', './privateFile'].includes(specifier) ? specifier + '.ts' : specifier, context);
  },
});
const { headAvailable, buildAvatarHead, loadSavedAvatarHead } = await import('../src/services/avatar.ts');
hooks.deregister();

for (const available of [true, false]) {
  test('resuming a FLUX build reaches the final head with ' + (available ? 'one preview' : 'an expired preview'), async t => {
    const calls: string[] = [];
    const previews: string[] = [];
    let polls = 0;
    t.mock.method(globalThis, 'setTimeout', (callback: () => void) => queueMicrotask(callback));
    t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit) => {
      assert.equal(new Headers(init.headers).get('authorization'), 'Bearer test');
      calls.push(path);
      if (path === '/api/avatar') return Response.json({ pending: { jobId: 'test' } });
      if (path === '/api/avatar/jobs/test') return Response.json(++polls < 3
        ? { status: 'running', step: 3, preview: { headUrl: '/preview', neckSkinHex: '#abcdef' } }
        : { status: 'ready', step: 3, avatar: { headUrl: '/final', neckSkinHex: '#abcdef' } });
      if (path === '/preview') return new Response('preview', { status: available ? 200 : 404 });
      assert.equal(path, '/final');
      return new Response('final');
    });
    const result = await loadSavedAvatarHead('test', () => {}, () => false, head => previews.push(head.blobUrl));
    assert.equal(calls.filter(path => path === '/preview').length, 1);
    assert.equal(previews.length, available ? 1 : 0);
    if (available) assert.equal(await resolveObjectURL(previews[0])?.text(), 'preview');
    assert.ok(result);
    assert.equal(await resolveObjectURL(result.blobUrl)?.text(), 'final');
    for (const url of [...previews, result.blobUrl]) URL.revokeObjectURL(url);
  });
}

test('the editor checks face availability using the right identity', async t => {
  const calls: [string, string | null][] = [];
  t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit) => {
    calls.push([path, new Headers(init.headers).get('authorization')]);
    return Response.json({ available: path === '/api/avatar/availability' });
  });
  const { signal } = new AbortController();
  assert.equal(await headAvailable(signal), false);
  assert.equal(await headAvailable(signal, async () => 'private'), true);
  assert.deepEqual(calls, [
    ['/api/demo/avatar/availability', null],
    ['/api/avatar/availability', 'Bearer private'],
  ]);
});

test('head builds send only the three face files and surface setup errors', async t => {
  t.mock.method(globalThis, 'fetch', async (path: string, init: RequestInit) => {
    assert.equal(path, '/api/demo/avatar/face');
    assert.ok(init.body instanceof FormData);
    assert.deepEqual([...init.body.keys()], ['front', 'left', 'right']);
    return Response.json({ error: 'FLAME + FLUX is unavailable.' }, { status: 503 });
  });
  const picture = new File(['portrait'], 'example.jpg');
  await assert.rejects(buildAvatarHead({ front: picture, left: picture, right: picture },
    null, () => {}), /FLAME \+ FLUX is unavailable/);
});
