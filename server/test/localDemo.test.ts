import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { createApp } from '../src/app.ts';
import { createAuth0Verifier } from '../src/auth.ts';
import { readAuth0Settings } from '../src/config.ts';
import { openUsersDb } from '../src/usersDb.ts';

test('only enables account verification with both Auth0 settings', () => {
  assert.equal(readAuth0Settings({}), null);
  assert.equal(readAuth0Settings({ AUTH0_TENANT_DOMAIN: 'tenant.example' }), null);
  assert.equal(readAuth0Settings({ AUTH0_CLIENT_ID: 'client', AUTH0_TENANT_DOMAIN: '  ' }), null);
  assert.deepEqual(readAuth0Settings({ AUTH0_TENANT_DOMAIN: 'https://tenant.example/', AUTH0_CLIENT_ID: 'client' }),
    { domain: 'tenant.example', clientId: 'client' });
});

test('demo mode keeps private routes locked even with a bearer token', async t => {
  const users = openUsersDb(':memory:');
  const verifyToken = createAuth0Verifier(readAuth0Settings({}));
  const server = createApp({ verifyToken, users }).listen(0, '127.0.0.1');
  t.after(() => { server.close(); users.close(); });
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  for (const [method, routes] of [
    ['GET', ['/api/profile', '/api/preferences', '/api/garments', '/api/avatar', '/api/avatar/head.glb']],
    ['POST', ['/api/avatar/face', '/api/garment-3d/jobs', '/api/voice/session', '/api/garments/labels',
      '/api/critics/review', '/api/critics/speech']],
  ] as const) {
    for (const route of routes) {
      const response = await fetch(origin + route, { method, headers: { Authorization: 'Bearer test-token' } });
      assert.equal(response.status, 401, route);
    }
  }
  // An empty demo upload reaches the normal input checks without starting a worker job.
  for (const route of ['/api/demo/avatar/face', '/api/demo/garment-3d/jobs']) {
    assert.equal((await fetch(origin + route, { method: 'POST' })).status, 400, route);
  }
});
