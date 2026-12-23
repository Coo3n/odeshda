import { parseBodyProportions, type BodyProportions } from '../../../shared/bodyProportions';
export type { BodyProportions } from '../../../shared/bodyProportions';

export const GENDERS = ['female', 'male'] as const;
export type Gender = (typeof GENDERS)[number];

export interface BodyProfile {
  gender: Gender;
  /** Whole centimetres. */
  heightCm: number;
  /** Whole kilograms. */
  weightKg: number;
  proportions?: BodyProportions;
}

// The server checks the same limits (server/src/bodyProfile.ts). Change both together.
export const HEIGHT_CM = { min: 100, max: 250 };
export const WEIGHT_KG = { min: 30, max: 300 };

/** Why a call to the server failed. 'signed-out': the server did not accept the sign-in. 'failed': everything else. */
export class BodyProfileError extends Error {
  readonly reason: 'signed-out' | 'failed';

  constructor(reason: 'signed-out' | 'failed') {
    super(reason === 'signed-out'
      ? 'Your sign-in has ended. Reload the page and sign in again.'
      : 'The server did not answer. Check that it is running, then try again.');
    this.reason = reason;
  }
}

function isBodyProfile(value: unknown): value is BodyProfile {
  if (typeof value !== 'object' || value === null) return false;
  const { gender, heightCm, weightKg, proportions } = value as Record<string, unknown>;
  return GENDERS.some(option => option === gender) && typeof heightCm === 'number' && typeof weightKg === 'number'
    && (proportions === undefined || parseBodyProportions(proportions) !== null);
}

/**
 * Calls /api/profile on the server. The ID token tells the server who the user is, so the user id is never sent.
 * Throws a BodyProfileError when the call fails.
 */
async function callProfileApi(idToken: string, profileToSave?: BodyProfile): Promise<BodyProfile | null> {
  let response: Response;
  try {
    response = await fetch('/api/profile', {
      method: profileToSave ? 'PUT' : 'GET',
      headers: { Authorization: 'Bearer ' + idToken, ...(profileToSave ? { 'Content-Type': 'application/json' } : {}) },
      body: profileToSave ? JSON.stringify(profileToSave) : undefined,
    });
  } catch {
    throw new BodyProfileError('failed');
  }
  if (response.status === 401) throw new BodyProfileError('signed-out');
  if (!response.ok) throw new BodyProfileError('failed');

  // When the server is not running, the answer can be an error page and not JSON.
  const answer: unknown = await response.json().catch(() => null);
  const profile = typeof answer === 'object' && answer !== null && 'profile' in answer ? answer.profile : undefined;
  if (profile === null || isBodyProfile(profile)) return profile;
  throw new BodyProfileError('failed');
}

/** The saved body details of the signed-in user, or null when the user has not saved any yet. */
export function loadBodyProfile(idToken: string): Promise<BodyProfile | null> {
  return callProfileApi(idToken);
}

/** Saves the body details in the signed-in user's own row. */
export async function saveBodyProfile(idToken: string, profile: BodyProfile): Promise<void> {
  await callProfileApi(idToken, profile);
}
