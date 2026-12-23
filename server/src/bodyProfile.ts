import { parseBodyProportions, type BodyProportions } from '../../shared/bodyProportions.ts';

export const GENDERS = ['female', 'male'] as const;
export type Gender = (typeof GENDERS)[number];

/** What a user tells us about their body. It sets the shape of their mannequin. */
export interface BodyProfile {
  gender: Gender;
  /** Whole centimetres. */
  heightCm: number;
  /** Whole kilograms. */
  weightKg: number;
  proportions?: BodyProportions;
}

// The website's form uses the same limits (web/src/services/bodyProfile.ts). Change both together.
const HEIGHT_CM = { min: 100, max: 250 };
const WEIGHT_KG = { min: 30, max: 300 };

const isWholeNumberBetween = (value: unknown, limits: { min: number; max: number }): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= limits.min && value <= limits.max;

/**
 * Checks data that came from outside, such as a request body.
 * Returns the profile, or a message that says what is wrong. Fields it does not know are dropped.
 */
export function parseBodyProfile(input: unknown): { profile: BodyProfile } | { error: string } {
  if (typeof input !== 'object' || input === null) return { error: 'Send gender, heightCm and weightKg as JSON.' };
  const { gender, heightCm, weightKg, proportions } = input as Record<string, unknown>;

  const knownGender = GENDERS.find(option => option === gender);
  if (!knownGender) return { error: `gender must be one of: ${GENDERS.join(', ')}.` };
  if (!isWholeNumberBetween(heightCm, HEIGHT_CM)) {
    return { error: `heightCm must be a whole number from ${HEIGHT_CM.min} to ${HEIGHT_CM.max}.` };
  }
  if (!isWholeNumberBetween(weightKg, WEIGHT_KG)) {
    return { error: `weightKg must be a whole number from ${WEIGHT_KG.min} to ${WEIGHT_KG.max}.` };
  }
  const profile: BodyProfile = { gender: knownGender, heightCm, weightKg };
  if (proportions !== undefined) {
    const checked = parseBodyProportions(proportions);
    if (!checked) return { error: 'Invalid body proportions.' };
    profile.proportions = checked;
  }
  return { profile };
}
