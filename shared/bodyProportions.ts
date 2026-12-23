/** Front-view estimates as fractions of standing height. Widths are straight across, not circumferences. */
export interface BodyProportions {
  shoulderWidth: number;
  waistWidth: number;
  hipWidth: number;
  /** Shoulder line to hip joints. */
  torsoLength: number;
  /** Hip joints to the floor. */
  legLength: number;
}

function inRange(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && value >= min && value <= max;
}

/** Reject implausible photos or requests. Only these five numbers can reach storage. */
export function parseBodyProportions(value: unknown): BodyProportions | null {
  if (!value || typeof value !== 'object') return null;
  const { shoulderWidth, waistWidth, hipWidth, torsoLength, legLength } = value as Record<string, unknown>;
  if (!inRange(shoulderWidth, 0.14, 0.38) || !inRange(waistWidth, 0.09, 0.42) ||
      !inRange(hipWidth, 0.12, 0.42) || !inRange(torsoLength, 0.19, 0.41) ||
      !inRange(legLength, 0.4, 0.64) || !inRange(legLength + torsoLength, 0.72, 0.91)) return null;
  return { shoulderWidth, waistWidth, hipWidth, torsoLength, legLength };
}
