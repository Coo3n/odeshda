// Small choices the mirror remembers per user.
//
// Where they are kept:
// - This browser's localStorage keeps all of them, per user. The demo studio has its own entry.
// - For a signed-in user, the local server also keeps the backdrop choice, in SQLite (server/src/preferences.ts).
//   So the backdrop is the same on every device the user signs in on. studio/Studio.tsx uses the copy in the
//   browser only when the server has none.

import { MOODS, type Mood } from '../../../shared/moods';

export interface Preferences {
  /** The chosen backdrop. */
  mood: Mood;
}

const DEFAULTS: Preferences = { mood: 'street' };

// --- This browser ---

// userKey is the Auth0 user id, or 'demo' for the demo studio.
const storageKey = (userKey: string) => 'supergeil.preferences.' + userKey;

export function loadPreferences(userKey: string): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(userKey)) ?? '{}');
    // Stored data can be old or edited by hand, so check every field.
    return { mood: MOODS.includes(saved.mood) ? saved.mood : DEFAULTS.mood };
  } catch {
    return DEFAULTS;
  }
}

export function savePreferences(userKey: string, preferences: Preferences): void {
  try {
    localStorage.setItem(storageKey(userKey), JSON.stringify(preferences));
  } catch {
    // Storage can be full or blocked (private browsing). The choice then lasts until the page reloads.
  }
}

// --- The server: the backdrop choice of a signed-in user ---

/**
 * The backdrop the server has for the signed-in user. Null when the user has saved none yet.
 * This never throws. When the server gives no usable answer, the result is null too: the mirror then opens with
 * the backdrop this browser remembers and not with an error.
 */
export async function loadAccountMood(idToken: string): Promise<Mood | null> {
  try {
    const response = await fetch('/api/preferences', { headers: { Authorization: 'Bearer ' + idToken } });
    if (!response.ok) return null;
    // The answer is { preferences: { mood } }, or { preferences: null } when nothing is saved.
    const answer = (await response.json()) as { preferences?: { mood?: unknown } | null } | null;
    return MOODS.find(known => known === answer?.preferences?.mood) ?? null;
  } catch {
    return null;
  }
}

/** Saves the backdrop choice in the signed-in user's own row. Throws when the server did not save it. */
export async function saveAccountMood(idToken: string, mood: Mood): Promise<void> {
  const response = await fetch('/api/preferences', {
    method: 'PUT',
    headers: { Authorization: 'Bearer ' + idToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ mood }),
  });
  if (!response.ok) throw new Error(`The server did not save the backdrop choice (status ${response.status}).`);
}
