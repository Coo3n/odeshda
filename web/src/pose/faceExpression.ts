import type { FaceExpression } from '../types';

type Score = { categoryName: string; score: number };

/** Ignore small resting scores. Full closure often gives a score below one. */
function strength(score: number, rest: number, full: number) {
  return Math.min(1, Math.max(0, (score - rest) / (full - rest)));
}

/** MediaPipe reports each eye on the user's own side. Swap sides to match the mirror. */
export function readExpression(scores: readonly Score[]): FaceExpression {
  const score = (name: string) => scores.find(item => item.categoryName === name)?.score ?? 0;
  return {
    blinkLeft: strength(score('eyeBlinkRight'), 0.1, 0.72),
    blinkRight: strength(score('eyeBlinkLeft'), 0.1, 0.72),
    smile: strength((score('mouthSmileLeft') + score('mouthSmileRight')) / 2, 0.12, 0.88),
  };
}

/** A blink has to close quickly. A grin needs more smoothing so a resting mouth stays still. */
export function smoothExpression(previous: FaceExpression | undefined, target: FaceExpression, elapsedMs: number) {
  if (!previous) return target;
  const follow = (key: keyof FaceExpression, timeMs: number) =>
    target[key] + (previous[key] - target[key]) * Math.exp(-elapsedMs / timeMs);
  return {
    blinkLeft: follow('blinkLeft', 18),
    blinkRight: follow('blinkRight', 18),
    smile: follow('smile', 65),
  };
}
