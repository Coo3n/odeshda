// Guided body photo: the rules that decide what the user must do before the photo is taken.
//
// bodyTracker.ts measures the body in each camera picture. checkBody() below compares one measurement with the
// photo that is wanted and answers with one hint, for example "step back".
// studio/GuidedBodyCapture.tsx shows the hint and takes the photo.
//
// Every number that tunes the guide is in this file. Positions use the unit of BodyReading:
// 0 is the top (or left) edge of the photo, 1 is the bottom (or right) edge.

import type { BodyReading } from './bodyTracker';

// The frame that the whole body must fit in, from the top of the head to the feet. The space outside it stays
// free, so the photo does not cut the hair or the shoes. GuidedBodyCapture.tsx draws the frame at these places.
export const FRAME_TOP = 0.05;
export const FRAME_BOTTOM = 0.95;

/** The body, from head to feet, must be at least this high in the photo. A smaller body shows too little detail. */
const MIN_BODY_HEIGHT = 0.6;

/** How far the middle of the body may be from the middle of the photo, left or right. */
const CENTER_TOLERANCE = 0.12;

/**
 * The pose must be right and the body still for this long. Then the photo is taken. It is longer than for the
 * face photos: the user has just walked to their place and needs a moment to stand.
 */
export const HOLD_STILL_MS = 1500;
/**
 * "Still" means that the body moved less than this since the user started to hold. The limit is loose on purpose:
 * nobody can stand completely still. On top of this, studio/useHoldStillPhoto.ts forgives a short slip.
 */
const STILL_DISTANCE = 0.05;

/** One instruction for the user. 'hold-still' means that everything is right and the photo can be taken. */
export type Hint =
  | 'no-body'
  | 'move-back'
  | 'move-closer'
  | 'center'
  | 'arms-down'
  | 'hold-still';

export interface BodyCheck {
  hint: Hint;
  /** True when the top of the head is inside the frame. The screen shows it on the top corners of the frame. */
  headInFrame: boolean;
  /** True when the camera sees both feet and they are inside the frame. The screen shows it on the bottom corners. */
  feetInFrame: boolean;
}

/** Compares one measurement of the body with the photo that is wanted. `body` is null when no person is in view. */
export function checkBody(body: BodyReading | null): BodyCheck {
  if (!body) return { hint: 'no-body', headInFrame: false, feetInFrame: false };

  const headInFrame = body.headTop >= FRAME_TOP;
  const feetInFrame = body.feetVisible && body.feetBottom <= FRAME_BOTTOM;
  return { hint: bodyHint(body, headInFrame, feetInFrame), headInFrame, feetInFrame };
}

function bodyHint(body: BodyReading, headInFrame: boolean, feetInFrame: boolean): Hint {
  // The order matters: first the distance to the camera, then the place, then the pose.
  if (!headInFrame || !feetInFrame) return 'move-back';
  if (body.feetBottom - body.headTop < MIN_BODY_HEIGHT) return 'move-closer';
  if (Math.abs(body.centerX - 0.5) > CENTER_TOLERANCE) return 'center';
  if (!body.armsDown) return 'arms-down';
  return 'hold-still';
}

/** True when the body moved only a little between two measurements. A photo of a fast-moving body is blurred. */
export function isStill(before: BodyReading, now: BodyReading): boolean {
  return Math.abs(now.headTop - before.headTop) <= STILL_DISTANCE
    && Math.abs(now.feetBottom - before.feetBottom) <= STILL_DISTANCE
    && Math.abs(now.centerX - before.centerX) <= STILL_DISTANCE;
}
