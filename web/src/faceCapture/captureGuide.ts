// Guided face capture: the rules that decide what the user must do before a photo is taken.
//
// faceTracker.ts measures the face in each camera picture. checkFace() below compares one measurement with the
// photo that is wanted and answers with one hint, for example "move closer".
// studio/GuidedFaceCapture.tsx shows the hint and takes the photo.
//
// Every number that tunes the guide is in this file.

import type { FaceAngle } from '../types';
import type { FaceReading } from './faceTracker';

/** How far the head must be turned for the left and the right photo (matches the 30-degree studio normalization). */
const SIDE_TURN_DEGREES = 32;
/** A side photo is taken when the turn is this close to SIDE_TURN_DEGREES. */
const SIDE_TURN_TOLERANCE_DEGREES = 7;
/** The front photo is taken when the head is turned less than this. */
const FRONT_TURN_TOLERANCE_DEGREES = 8;
/**
 * No photo is taken while the face points up or down more than this. The limit is wide on purpose:
 * a webcam often sits above or below the screen the user is looking at.
 */
const PITCH_TOLERANCE_DEGREES = 20;

// The wanted face height, in the unit of FaceReading.size. In this range the whole head fits in the photo
// and the face is still large enough to show detail.
const MIN_FACE_SIZE = 0.38;
const MAX_FACE_SIZE = 0.52;

// How far the middle of the face may be from the middle of the picture, in the unit of FaceReading.size.
// The side photos allow more, because a turned head moves the face sideways while the user stays in place.
const CENTER_TOLERANCE_FRONT = 0.1;
const CENTER_TOLERANCE_SIDE = 0.25;

/** The pose must be right and the head still for this long. Then the photo is taken. */
export const HOLD_STILL_MS = 800;
// "Still" means that the head moved less than this since the user started to hold. Tight limits keep webcam
// photos free of motion blur while studio/useHoldStillPhoto.ts still forgives a brief slip.
const STILL_DEGREES = 5;
const STILL_OFFSET = 0.05;

/** One instruction for the user. 'hold-still' means that everything is right and the photo can be taken. */
export type Hint =
  | 'no-face'
  | 'move-closer'
  | 'move-back'
  | 'center'
  | 'look-straight'
  | 'turn-left'
  | 'turn-right'
  | 'turn-less'
  | 'level'
  | 'hold-still';

export interface FaceCheck {
  hint: Hint;
  /**
   * Side photos only: how much of the wanted turn is done, from 0 (looking at the camera) to 1 (turned far enough).
   * Always 0 for the front photo.
   */
  turnProgress: number;
}

/** Compares one measurement of the face with the photo that is wanted. `face` is null when no face is in view. */
export function checkFace(angle: FaceAngle, face: FaceReading | null): FaceCheck {
  if (!face) return { hint: 'no-face', turnProgress: 0 };
  if (angle === 'front') return { hint: frontHint(face), turnProgress: 0 };

  // FaceReading.turnDegrees is positive for a turn to the left. Flip it for the right photo,
  // so that from here on a positive number always means "toward the wanted side".
  const turn = angle === 'left' ? face.turnDegrees : -face.turnDegrees;
  return {
    hint: sideHint(angle, face, turn),
    turnProgress: Math.min(Math.max(turn / SIDE_TURN_DEGREES, 0), 1),
  };
}

function frontHint(face: FaceReading): Hint {
  return placementHint(face, CENTER_TOLERANCE_FRONT)
    ?? (Math.abs(face.turnDegrees) > FRONT_TURN_TOLERANCE_DEGREES ? 'look-straight' : null)
    ?? levelHint(face)
    ?? 'hold-still';
}

/** `turn` is the head turn toward the wanted side, in degrees. */
function sideHint(angle: 'left' | 'right', face: FaceReading, turn: number): Hint {
  return placementHint(face, CENTER_TOLERANCE_SIDE)
    ?? (turn < SIDE_TURN_DEGREES - SIDE_TURN_TOLERANCE_DEGREES ? (angle === 'left' ? 'turn-left' : 'turn-right') : null)
    ?? (turn > SIDE_TURN_DEGREES + SIDE_TURN_TOLERANCE_DEGREES ? 'turn-less' : null)
    ?? levelHint(face)
    ?? 'hold-still';
}

/** Checks the distance to the camera and the place in the picture. Null when both are fine. */
function placementHint(face: FaceReading, centerTolerance: number): Hint | null {
  if (face.size < MIN_FACE_SIZE) return 'move-closer';
  if (face.size > MAX_FACE_SIZE) return 'move-back';
  if (Math.hypot(face.offsetX, face.offsetY) > centerTolerance) return 'center';
  return null;
}

function levelHint(face: FaceReading): Hint | null {
  return Math.abs(face.pitchDegrees) > PITCH_TOLERANCE_DEGREES ? 'level' : null;
}

/** True when the head moved only a little between two measurements. A photo of a fast-moving head is blurred. */
export function isStill(before: FaceReading, now: FaceReading): boolean {
  return Math.abs(now.turnDegrees - before.turnDegrees) <= STILL_DEGREES
    && Math.abs(now.pitchDegrees - before.pitchDegrees) <= STILL_DEGREES
    && Math.hypot(now.offsetX - before.offsetX, now.offsetY - before.offsetY) <= STILL_OFFSET;
}
