// Tests of the voice route, run with "npm test". They check three promises:
// 1. Only a signed-in user can start a voice session. Every session costs money at OpenAI.
// 2. A request without a usable offer or questions is refused before OpenAI is asked.
// 3. The answer for the browser holds OpenAI's SDP answer and nothing else.
//
// The tests never call OpenAI. They give the server a fake "start a voice session" function and look at what it got.
// The token check itself is tested in profileApi.test.ts, so here a fake check accepts one fixed token.

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, test } from 'node:test';
import { createApp } from '../src/app.ts';
import type { VerifyToken } from '../src/auth.ts';
import { openUsersDb } from '../src/usersDb.ts';
import type { VoiceSessionRequest, VoiceSessionResult } from '../src/voice.ts';

const GOOD_TOKEN = 'token-of-anna';
const verifyToken: VerifyToken = async token => (token === GOOD_TOKEN ? { userId: 'auth0|anna', email: null } : null);

const OFFER = 'v=0 (the offer of the browser)';
const QUESTIONS = [{ type: 'choice', name: 'tops', instructions: 'Which top?', choices: [{ value: 'keep' }, { value: 'take_off' }] }];

// What the fake "start a voice session" function was called with, and what it answers.
let receivedRequests: VoiceSessionRequest[] = [];
let nextResult: VoiceSessionResult = { sdp: 'v=0 (the answer of OpenAI)' };

const folder = mkdtempSync(join(tmpdir(), 'supergeil-voice-test-'));
let baseUrl = '';
let stopServer = () => {};

before(async () => {
  const users = openUsersDb(join(folder, 'test.sqlite'));
  const startVoiceSession = async (request: VoiceSessionRequest) => {
    receivedRequests.push(request);
    return nextResult;
  };
  const server = createApp({ verifyToken, users, startVoiceSession }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  stopServer = () => {
    server.close();
    users.close();
  };
});

beforeEach(() => {
  receivedRequests = [];
  nextResult = { sdp: 'v=0 (the answer of OpenAI)' };
});

after(() => {
  stopServer();
  rmSync(folder, { recursive: true });
});

function startSession(body: unknown, token: string | null = GOOD_TOKEN) {
  return fetch(`${baseUrl}/api/voice/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
}

test('a request without a token, or with a wrong one, starts no session', async () => {
  for (const token of [null, 'token-of-a-stranger']) {
    const response = await startSession({ sdp: OFFER, questions: QUESTIONS }, token);
    assert.equal(response.status, 401);
  }
  assert.equal(receivedRequests.length, 0);
});

test('a signed-in user gets the SDP answer, and OpenAI gets the offer and the questions', async () => {
  const response = await startSession({ sdp: OFFER, questions: QUESTIONS, somethingElse: 'dropped' });
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { sdp: 'v=0 (the answer of OpenAI)' });
  assert.deepEqual(receivedRequests, [{ sdp: OFFER, questions: QUESTIONS }]);
});

test('a request with a missing or wrong part is refused and starts no session', async () => {
  const wrongBodies = [
    {},
    { sdp: OFFER },
    { questions: QUESTIONS },
    { sdp: '   ', questions: QUESTIONS },
    { sdp: 'x'.repeat(20_001), questions: QUESTIONS },
    { sdp: OFFER, questions: [] },
    { sdp: OFFER, questions: ['not an object'] },
    { sdp: OFFER, questions: Array.from({ length: 11 }, () => QUESTIONS[0]) },
  ];
  for (const body of wrongBodies) {
    const response = await startSession(body);
    assert.equal(response.status, 400, JSON.stringify(body).slice(0, 80));
    assert.equal(typeof (await response.json()).error, 'string');
  }
  assert.equal(receivedRequests.length, 0);
});

test('when OpenAI does not start the session, the browser gets the error and its status', async () => {
  nextResult = { status: 502, error: 'OpenAI did not start the voice session.' };
  const response = await startSession({ sdp: OFFER, questions: QUESTIONS });
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: 'OpenAI did not start the voice session.' });
});
