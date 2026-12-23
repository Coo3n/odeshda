import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { LOCAL_SIGN_IN, localSignInTarget } from '../src/auth/localSignIn.ts';

const registered = 'http://localhost:5173';

test('normal sign-in uses the current site on the primary address, hosted sites and production builds', async () => {
  const unexpected = async () => { throw new Error('unexpected network request'); };
  for (const site of [registered, 'https://mirror.example.com', 'https://localhost:5180', 'http://localhost.example.com']) {
    assert.equal(await localSignInTarget(site, registered, unexpected), null);
  }
  assert.equal(await localSignInTarget('http://127.0.0.1:5180', '', unexpected), null);
});

test('local previews only start sign-in at the registered Supergeil site', async () => {
  const manifest = await readFile(new URL('../public/supergeil.webmanifest', import.meta.url), 'utf8');
  for (const preview of ['http://127.0.0.1:5173', 'http://localhost:5180', 'http://[::1]:5180']) {
    const target = await localSignInTarget(preview, registered, async (url, opts) => {
      assert.equal(url, registered + '/supergeil.webmanifest');
      assert.equal(opts?.credentials, 'omit');
      assert.equal(opts?.redirect, 'error');
      assert.equal(opts?.referrerPolicy, 'no-referrer');
      return new Response(manifest);
    });
    assert.equal(target, registered + '/' + LOCAL_SIGN_IN);
  }
});

test('an occupied or offline port leaves the user in the demo', async () => {
  for (const request of [
    async () => Response.json({ name: 'Other application' }),
    async () => new Response('<html></html>'),
    async () => new Response('', { status: 404 }),
    async () => { throw new Error('offline'); },
  ]) {
    await assert.rejects(localSignInTarget('http://localhost:5180', registered, request), /Start Supergeil at http:\/\/localhost:5173/);
  }
});
