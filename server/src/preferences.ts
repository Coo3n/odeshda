import { MOODS, type Mood } from '../../shared/moods.ts';

/** Small choices the mirror remembers for a signed-in user. They follow the user to every device. */
export interface Preferences {
  /** The chosen backdrop. */
  mood: Mood;
}

/**
 * Checks data that came from outside, such as a request body.
 * Returns the preferences, or a message that says what is wrong. Fields it does not know are dropped.
 */
export function parsePreferences(input: unknown): { preferences: Preferences } | { error: string } {
  if (typeof input !== 'object' || input === null) return { error: 'Send mood as JSON.' };
  const { mood } = input as Record<string, unknown>;

  const knownMood = MOODS.find(option => option === mood);
  if (!knownMood) return { error: `mood must be one of: ${MOODS.join(', ')}.` };
  return { preferences: { mood: knownMood } };
}
