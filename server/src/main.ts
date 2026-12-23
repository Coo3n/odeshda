// Starts the Supergeil server. Run it with "npm start" in the server/ folder.

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { createAuth0Verifier } from './auth.ts';
import { DATABASE_FILE, HEAD_WORKER_URL, PORT, readAuth0Settings } from './config.ts';
import { openUsersDb } from './usersDb.ts';

const PYTHON_BIN = fileURLToPath(new URL('../../.venv/bin/python', import.meta.url));
const WORKER_SCRIPT = fileURLToPath(new URL('../../head_worker/service.py', import.meta.url));

async function workerReady(): Promise<boolean> {
  let response: Response;
  try {
    response = await fetch(`${HEAD_WORKER_URL}/health`, { signal: AbortSignal.timeout(1000), redirect: 'error' });
  } catch {
    return false;
  }
  const health = await response.json().catch(() => null) as { protocol?: number; ok?: boolean } | null;
  if (!response.ok || !health?.ok || health.protocol !== 2) {
    throw new Error(`Another service is using ${HEAD_WORKER_URL}. Stop the old worker before starting Supergeil 2.0.`);
  }
  return true;
}

/** Start the local worker before accepting uploads. An existing worker stays independent of Node. */
async function ensureHeadWorker(): Promise<void> {
  const url = new URL(HEAD_WORKER_URL);
  if (!['localhost', '127.0.0.1'].includes(url.hostname) || url.protocol !== 'http:' || !url.port) {
    throw new Error('HEAD_WORKER_URL must be a local HTTP address with a port.');
  }
  if (await workerReady()) {
    console.log(`Using the existing worker at ${HEAD_WORKER_URL}`);
    return;
  }

  if (!existsSync(PYTHON_BIN) || !existsSync(WORKER_SCRIPT)) {
    console.warn('3D builds unavailable. See head_worker/README.md to set up the Python environment.');
    return;
  }

  const worker = spawn(PYTHON_BIN, [WORKER_SCRIPT, '--port', url.port], { stdio: 'inherit' });
  let stopped = false;
  worker.once('error', error => {
    stopped = true;
    console.warn(`Could not start the Python worker: ${error.message}`);
  });
  worker.once('exit', () => {
    stopped = true;
    if (!worker.killed) console.warn('3D worker stopped. Check head_worker/README.md and restart the server.');
  });
  const cleanup = () => {
    if (!stopped && !worker.killed) worker.kill('SIGTERM');
  };
  process.once('SIGINT', () => process.exit(0));
  process.once('SIGTERM', () => process.exit(0));
  process.once('exit', cleanup);

  const deadline = Date.now() + 15_000;
  while (!stopped && Date.now() < deadline) {
    await delay(200);
    if (await workerReady()) return;
  }
  if (!stopped) console.warn('The Python worker is still starting. Builds will be available when it is ready.');
}

const auth0 = readAuth0Settings();
if (!auth0) console.log('Local demo only. Set both Auth0 values in .env to enable accounts.');
const verifyToken = createAuth0Verifier(auth0);
const users = openUsersDb(DATABASE_FILE);

await ensureHeadWorker();

// 127.0.0.1 means that only programs on this computer can reach the server.
createApp({ verifyToken, users }).listen(PORT, '127.0.0.1', error => {
  // Express also calls this function when the server could not start, for example because another program
  // already uses the port. Then it passes the error.
  if (error) {
    console.error(`The Supergeil server could not start at http://127.0.0.1:${PORT}: ${error.message}`);
    process.exit(1);
  }
  console.log(`Supergeil server is running at http://127.0.0.1:${PORT}`);
  console.log(`Database: ${DATABASE_FILE}`);
});
