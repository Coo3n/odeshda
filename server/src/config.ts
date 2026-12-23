import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

// The repo keeps one .env file in its root folder, two levels above this file.
const ENV_FILE = fileURLToPath(new URL('../../.env', import.meta.url));

/** The SQLite database file. Its folder is in .gitignore, because the file holds personal data. */
export const DATABASE_FILE = fileURLToPath(new URL('../data/supergeil.sqlite', import.meta.url));

/**
 * The work folder of the head builds: the uploaded face photos and the files the worker makes from them.
 * A finished head of a signed-in user is stored in the database, not here. Inside data/, which is in .gitignore.
 */
export const AVATARS_DIR = fileURLToPath(new URL('../data/avatars', import.meta.url));

/** The uploaded clothing photos and the 3D clothes made from them, one folder per build. Inside data/, which is in .gitignore. */
export const GARMENTS_3D_DIR = fileURLToPath(new URL('../data/garments_3d', import.meta.url));

/**
 * Where the Python worker listens (../../head_worker/service.py). main.ts starts the worker on the port of this
 * address when none runs yet. The address must have a port.
 */
export const HEAD_WORKER_URL = process.env.HEAD_WORKER_URL ?? 'http://127.0.0.1:7788';

/** The website sends its /api calls to this port (API_SERVER in web/vite.config.ts). Change both together. */
export const PORT = 8787;

export interface Auth0Settings {
  /** The Auth0 tenant, for example "dev-abc123.eu.auth0.com". */
  domain: string;
  /** The id of the website's Auth0 application. */
  clientId: string;
}

/**
 * The values in the .env file. Empty when the file does not exist.
 * The file is parsed here and not loaded into the process. So a value enters this server only when one of the
 * readers below asks for it, and the other secrets in the file never do.
 * Every value that a reader below takes from the file is listed in ../../.env.example. When you read a new value,
 * add it there too.
 */
function readEnvFile(): Record<string, string | undefined> {
  try {
    return parseEnv(readFileSync(ENV_FILE, 'utf8'));
  } catch {
    return {};
  }
}

/** Missing or incomplete settings leave only the public demo available. */
export function readAuth0Settings(env = readEnvFile()): Auth0Settings | null {
  const domain = (env.AUTH0_TENANT_DOMAIN ?? '').trim().replace(/^https?:\/\//, '').replace(/\/$/, '');
  const clientId = (env.AUTH0_CLIENT_ID ?? '').trim();
  return domain && clientId ? { domain, clientId } : null;
}

/**
 * Reads the OpenAI key from the .env file. Null when it is missing.
 *
 * SECRET: this is the only secret the server reads. It may go to OpenAI and nowhere else: never into an answer to
 * the browser, a log line or a commit. Read it when starting a voice session, naming clothes or reviewing an outfit.
 */
export function readOpenAiKey(): string | null {
  return readEnvFile().OPENAI_KEY || null;
}

/** Server-only ElevenLabs credentials and an optional saved voice override for the requested critic. */
export function readCriticVoice(critic: string, fallbackVoiceId: string): { key: string; voiceId: string } | null {
  const env = readEnvFile();
  const key = env.ELEVENLABS_KEY || env.ELEVENLABS_API_KEY;
  if (!key) return null;
  try {
    const voices = JSON.parse(env.ELEVENLABS_CRITIC_VOICES || '{}');
    const voiceId: unknown = voices?.[critic] ?? fallbackVoiceId;
    return typeof voiceId === 'string' && /^[\w-]{12,100}$/.test(voiceId) ? { key, voiceId } : null;
  } catch {
    return null;
  }
}
