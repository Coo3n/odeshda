import assert from 'node:assert/strict';
import test from 'node:test';
import { sessionToken } from '../src/auth/sessionToken.ts';

const now = Math.floor(Date.now() / 1000);
const valid = { sub: 'studio-user', __raw: 'current-id', exp: now + 3600 };
const expired = { ...valid, __raw: 'old-id', exp: now - 60 };

test('valid ID tokens are reused without a network request', async () => {
  const token = await sessionToken(valid.sub, async () => valid, async () => assert.fail('unexpected renewal'));
  assert.equal(token, valid.__raw);
});

test('missing, expired and nearly expired tokens are renewed before an API call', async () => {
  for (const cached of [undefined, expired, { ...expired, exp: now + 30 }]) {
    let calls = 0;
    const token = await sessionToken(valid.sub, async () => calls ? valid : cached, async () => {
      calls++;
      return 'access-token';
    });
    assert.equal(calls, 1);
    assert.equal(token, valid.__raw);
  }
});

test('a failed renewal never returns a stale ID token or starts a loop', async () => {
  let calls = 0;
  await assert.rejects(sessionToken(valid.sub, async () => expired, async () => { calls++; }), /Sign in again/);
  assert.equal(calls, 1);
  await assert.rejects(sessionToken(valid.sub, async () => expired, async () => {
    throw new Error('login_required');
  }), /login_required/);
});

test('a refresh cannot switch an in-flight operation to another account', async () => {
  let current = expired;
  await assert.rejects(sessionToken(valid.sub, async () => current, async () => {
    current = { ...valid, sub: 'different-user' };
  }), /Sign in again/);
});
