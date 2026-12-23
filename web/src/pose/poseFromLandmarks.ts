// Turns the body points that MediaPipe finds in one webcam picture into the pose that moves the avatar.
// This file is plain math: no camera, no MediaPipe calls, no React. webcamPoseTracker.ts feeds it.
//
// The avatar is the user's mirror image. The user's right arm moves the arm on the right side of the screen.
// That arm is the avatar's own left arm, so the user's right arm sets `leftArm`. The same goes for the legs.

import type { Landmark } from '@mediapipe/tasks-vision';
import { Euler, Matrix4, Vector3 } from 'three';
import type { Direction, LimbPose, LivePose } from '../types';

// Where the points we use sit in MediaPipe's list of 33 body points. "Left" and "right" are the user's own sides.
// Full list: https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker#pose_landmarker_model
const POINT = {
  nose: 0,
  leftEar: 7,
  rightEar: 8,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
  leftAnkle: 27,
  rightAnkle: 28,
} as const;

// MediaPipe says how sure it is that the camera sees a point, from 0 to 1. Below this value we do not trust the point.
const MIN_VISIBILITY = 0.5;

// The mannequin's hips do not turn. A larger twist of the upper body would look broken.
const MAX_TWIST = 0.6;

// How far a neck can move the head away from "straight ahead": about 70, 40 and 35 degrees.
// A larger angle is a measuring error, and the avatar's neck would look broken.
const MAX_HEAD_TURN = 1.2;
const MAX_HEAD_NOD = 0.7;
const MAX_HEAD_TILT = 0.6;

// Fallback calibration when FaceLandmarker cannot see the face (e.g. far from camera):
// in PoseLandmarker world landmarks, the nose sits ~11.5 degrees below the ear midpoint when looking straight ahead.
const NOSE_BELOW_EARS = 0.2;

/** A position or a direction in the avatar's space: x to the right of the screen, y up, z toward the viewer. Metres. */
interface Vector {
  x: number;
  y: number;
  z: number;
}

const SCREEN_UP: Vector = { x: 0, y: 1, z: 0 };

/** The three angles of the head. `LivePose` says what each one means. */
type HeadAngles = Pick<LivePose, 'headTilt' | 'headTurn' | 'headNod'>;

const HEAD_STRAIGHT: HeadAngles = { headTilt: 0, headTurn: 0, headNod: 0 };

function isVisible(point: Landmark): boolean {
  return point.visibility >= MIN_VISIBILITY;
}

/**
 * MediaPipe measures from the camera: x to the right of the picture, y down, z away from the camera.
 * The avatar's space has y up and z toward the viewer, so y and z change sign.
 * x changes sign too, because a mirror swaps left and right: the user's right hand must be on the right side of the screen.
 */
function toMirrorSpace(point: Landmark): Vector {
  return { x: -point.x, y: -point.y, z: -point.z };
}

function midpoint(a: Vector, b: Vector): Vector {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
}

/** The line that leads from one position to another. */
function lineBetween(from: Vector, to: Vector): Vector {
  return { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
}

/** The angle from one line to another, as seen on the screen. Positive is counterclockwise. Depth (z) is ignored. */
function screenAngle(from: Vector, to: Vector): number {
  return Math.atan2(from.x * to.y - from.y * to.x, from.x * to.x + from.y * to.y);
}

/** Keeps an angle between `-limit` and `+limit`. */
function limitAngle(angle: number, limit: number): number {
  return Math.max(-limit, Math.min(limit, angle));
}

/** The direction in which the body part between two points is pointing. Null when both points are in the same place. */
function directionBetween(from: Landmark, to: Landmark): Direction | null {
  const line = lineBetween(toMirrorSpace(from), toMirrorSpace(to));
  const length = Math.hypot(line.x, line.y, line.z);
  if (length === 0) return null;
  return { x: line.x / length, y: line.y / length, z: line.z / length };
}

/**
 * Where the two parts of one arm or leg point. `top`, `middle` and `end` are the three joints of the limb:
 * shoulder, elbow and wrist, or hip, knee and ankle. Returns null when the camera does not see the upper part.
 */
function limbPose(top: Landmark, middle: Landmark, end: Landmark): LimbPose | null {
  // MediaPipe guesses the points it cannot see, and a guessed limb would wave around. So a limb out of view rests.
  if (!isVisible(top) || !isVisible(middle)) return null;
  const upper = directionBetween(top, middle);
  if (!upper) return null;
  // When only the lower part is out of view, the limb stays straight.
  const lower = isVisible(end) ? directionBetween(middle, end) : null;
  return { upper, lower: lower ?? upper };
}

/**
 * How the head is held, measured from the nose and the two ears. "Left" and "right" are the user's own sides.
 * The head looks straight ahead when the camera does not see all three points.
 *
 * `lean` and `twist` are the angles of the avatar's upper body. The head sits on it and moves with it,
 * so only the rest of each measured angle belongs to the head.
 */
function headAngles(nose: Landmark, leftEar: Landmark, rightEar: Landmark, lean: number, twist: number): HeadAngles {
  if (!isVisible(nose) || !isVisible(leftEar) || !isVisible(rightEar)) return HEAD_STRAIGHT;

  // In the mirror, the user's left side is on the left side of the screen.
  const earOnScreenLeft = toMirrorSpace(leftEar);
  const earOnScreenRight = toMirrorSpace(rightEar);
  const earLine = lineBetween(earOnScreenLeft, earOnScreenRight);
  const noseLine = lineBetween(midpoint(earOnScreenLeft, earOnScreenRight), toMirrorSpace(nose));

  // Where the nose is, seen from the middle between the ears: out of the face and a little down.
  const toNose = new Vector3(noseLine.x, noseLine.y, noseLine.z).normalize();

  // The three directions of the head itself, as three.js vectors of length 1.
  // "Side": from ear to ear. The ears are the two face points that are farthest apart, which keeps this line steady.
  // `projectOnPlane` makes it stand exactly at a right angle to the nose line.
  const side = new Vector3(earLine.x, earLine.y, earLine.z).projectOnPlane(toNose).normalize();
  // "Forward": straight out of the face. That is the nose line, turned up by the angle that the nose sits below the ears.
  const forward = toNose.clone().applyAxisAngle(side, -NOSE_BELOW_EARS);
  // "Up": out of the top of the head, at a right angle to the other two.
  const up = new Vector3().crossVectors(forward, side);

  // three.js finds the three angles that bring a head from "straight ahead" to these three directions.
  // 'YXZ' means: turn first, then nod, then tilt. mannequinRig.ts puts the angles together again in the same order.
  const angles = new Euler().setFromRotationMatrix(new Matrix4().makeBasis(side, up, forward), 'YXZ');

  return {
    headTilt: limitAngle(angles.z - lean, MAX_HEAD_TILT),
    headTurn: limitAngle(angles.y - twist, MAX_HEAD_TURN),
    // In three.js a positive angle around x moves the face down. In `LivePose` a positive nod moves it up.
    // The avatar's upper body never bends forward or back, so the whole nod belongs to the head.
    headNod: limitAngle(-angles.x, MAX_HEAD_NOD),
  };
}

/**
 * Exact 3D head angles from MediaPipe FaceLandmarker's 4x4 column-major facial transformation matrix.
 * Mirrors across the YZ plane (x -> -x) so the avatar turns and tilts like a mirror reflection.
 */
function headAnglesFromFaceMatrix(faceMatrix: readonly number[], lean: number, twist: number): HeadAngles {
  const m = new Matrix4().fromArray(faceMatrix);
  const e = m.elements;
  // Reflect rotation R across x = 0: S * R * S with S = diag(-1, 1, 1) flips entries (1,0), (2,0), (0,1), and (0,2).
  e[1] = -e[1];
  e[2] = -e[2];
  e[4] = -e[4];
  e[8] = -e[8];
  const rot = new Matrix4().extractRotation(m);
  const angles = new Euler().setFromRotationMatrix(rot, 'YXZ');

  return {
    headTilt: limitAngle(angles.z - lean, MAX_HEAD_TILT),
    headTurn: limitAngle(angles.y - twist, MAX_HEAD_TURN),
    // In three.js a positive angle around x moves the face down. In `LivePose` a positive nod moves it up.
    headNod: limitAngle(-angles.x, MAX_HEAD_NOD),
  };
}

/**
 * The avatar pose for the body points of one person, or null when the camera does not see both shoulders.
 * Pass MediaPipe's "world" landmarks: they are in metres, so the result does not depend on the shape of the picture.
 * When `faceMatrix` (FaceLandmarker's 4x4 column-major head transform) is provided, it drives accurate 3D head
 * nod, turn, and tilt instead of the coarse nose-and-ears estimate from body landmarks.
 */
export function poseFromLandmarks(landmarks: Landmark[], faceMatrix?: readonly number[]): LivePose | null {
  /** The body point with this name. "Left" and "right" are the user's own sides. */
  const user = (name: keyof typeof POINT) => landmarks[POINT[name]];
  if (!isVisible(user('leftShoulder')) || !isVisible(user('rightShoulder'))) return null;

  // In the mirror, the user's left side is on the left side of the screen.
  const shoulderOnScreenLeft = toMirrorSpace(user('leftShoulder'));
  const shoulderOnScreenRight = toMirrorSpace(user('rightShoulder'));
  const shoulderLine = lineBetween(shoulderOnScreenLeft, shoulderOnScreenRight);

  const hipCentre = midpoint(toMirrorSpace(user('leftHip')), toMirrorSpace(user('rightHip')));
  const shoulderCentre = midpoint(shoulderOnScreenLeft, shoulderOnScreenRight);
  const spine = lineBetween(hipCentre, shoulderCentre);

  const lean = screenAngle(SCREEN_UP, spine);
  // Seen from above: how far the shoulder line has turned away from "straight across the screen".
  const twist = limitAngle(Math.atan2(-shoulderLine.z, shoulderLine.x), MAX_TWIST);

  const head = faceMatrix && faceMatrix.length === 16
    ? headAnglesFromFaceMatrix(faceMatrix, lean, twist)
    : headAngles(user('nose'), user('leftEar'), user('rightEar'), lean, twist);

  return {
    lean,
    twist,
    ...head,
    // The mirror swaps the sides: the user's right arm and leg are the avatar's left arm and leg.
    leftArm: limbPose(user('rightShoulder'), user('rightElbow'), user('rightWrist')),
    rightArm: limbPose(user('leftShoulder'), user('leftElbow'), user('leftWrist')),
    leftLeg: limbPose(user('rightHip'), user('rightKnee'), user('rightAnkle')),
    rightLeg: limbPose(user('leftHip'), user('leftKnee'), user('leftAnkle')),
  };
}
