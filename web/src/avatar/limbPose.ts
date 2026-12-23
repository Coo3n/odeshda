// Pose math for the mannequin: the form of a pose that the rig works with, how the figure moves toward a new pose
// step by step, and how the arms stay out of the torso.
//
// This file only does math on three.js vectors and rotations. It draws nothing and turns no bone.
// mannequinRig.ts calls these functions on every screen refresh and turns the bones of the mannequin itself.

import { Quaternion, Vector3 } from 'three';
import type { Direction, LivePose } from '../types';

const ANGLE_NAMES = ['lean', 'twist', 'headTilt', 'headTurn', 'headNod'] as const;
// "Left" and "right" are the figure's own sides. It faces the viewer, so its left side is on the right of the screen (+x).
const LIMB_NAMES = ['leftArm', 'rightArm', 'leftLeg', 'rightLeg'] as const;
export type LimbName = (typeof LIMB_NAMES)[number];

// How fast the figure follows a new pose: the share of the remaining way that it moves per screen refresh.
// 1 would jump there at once. A smaller value is smoother but slower.
const POSE_EASE = 0.16;
// Below these differences a value counts as "arrived". Angles are in radians. Directions have length 1.
const ANGLE_ARRIVED = 0.0004;
const DIRECTION_ARRIVED = 0.0003;
// The torso ends at the shoulders. Above them, the tube that stands for the torso gets narrower over this height
// (metres) and then ends, like a rounded top. See `keepArmOutsideTorso`.
const TORSO_TOP_FADE = 0.15;
// How many times an arm part is corrected until it ends outside the torso. See `aimOutsideTorso`.
const AIM_ROUNDS = 4;

const DOWN = new Vector3(0, -1, 0);

/** Where the two parts of one limb point, as three.js vectors of length 1. */
export interface LimbDirections {
  /** The upper arm, or the thigh. */
  upper: Vector3;
  /** The forearm, or the shin. */
  lower: Vector3;
}

/** A pose in the form the rig works with: every limb has directions. */
export interface RigPose {
  lean: number;
  twist: number;
  headTilt: number;
  headTurn: number;
  headNod: number;
  limbs: Record<LimbName, LimbDirections>;
}

/**
 * The torso in a simple form that is easy to calculate with: an upright oval tube around the middle line of the body.
 * Make it a little larger than the torso itself, so that there is room for the thickness of the arm and its sleeve.
 */
export interface TorsoTube {
  /** Half of the width of the tube (along x), in metres. */
  halfWidth: number;
  /** Half of the depth of the tube (along z), in metres. */
  halfDepth: number;
}

/** Prepare a pose for the rig. A limb that the pose leaves out hangs straight down. With null, the whole figure rests. */
export function toRigPose(pose: LivePose | null): RigPose {
  const toVector = (direction: Direction | undefined) => (direction ? new Vector3(direction.x, direction.y, direction.z) : DOWN.clone());
  const limb = (name: LimbName): LimbDirections => ({ upper: toVector(pose?.[name]?.upper), lower: toVector(pose?.[name]?.lower) });
  return {
    lean: pose?.lean ?? 0,
    twist: pose?.twist ?? 0,
    headTilt: pose?.headTilt ?? 0,
    headTurn: pose?.headTurn ?? 0,
    headNod: pose?.headNod ?? 0,
    limbs: { leftArm: limb('leftArm'), rightArm: limb('rightArm'), leftLeg: limb('leftLeg'), rightLeg: limb('rightLeg') },
  };
}

/** Move `pose` one step toward `target`. Returns false when it is already there. */
export function easePose(pose: RigPose, target: RigPose): boolean {
  let moved = false;
  for (const name of ANGLE_NAMES) {
    const left = target[name] - pose[name];
    if (Math.abs(left) > ANGLE_ARRIVED) {
      pose[name] += left * POSE_EASE;
      moved = true;
    }
  }
  for (const name of LIMB_NAMES) {
    for (const part of ['upper', 'lower'] as const) {
      const direction = pose.limbs[name][part];
      const targetDirection = target.limbs[name][part];
      if (direction.distanceTo(targetDirection) > DIRECTION_ARRIVED) {
        // `wholeTurn` is the turn that leads all the way to the target. The direction takes a share of that turn.
        const wholeTurn = new Quaternion().setFromUnitVectors(direction, targetDirection);
        direction.applyQuaternion(new Quaternion().slerp(wholeTurn, POSE_EASE)).normalize();
        moved = true;
      }
    }
  }
  return moved;
}

/**
 * Move the end point of an arm part sideways until it is outside the torso tube. Its height does not change.
 * `start` is where the arm part begins. A point above the shoulders is only moved while it is still inside the
 * rounded top of the tube. Returns false when the point was outside already.
 */
function pushOutOfTorso(point: Vector3, start: Vector3, shoulderHeight: number, torso: TorsoTube): boolean {
  // 1 up to the shoulders. Above them it falls to 0, and the tube ends.
  const tubeSize = Math.min(1, 1 - (point.y - shoulderHeight) / TORSO_TOP_FADE);
  if (tubeSize <= 0) return false;

  // Measure the point in "tube units": the tube's wall is at distance 1 from the middle line, in every direction.
  const x = point.x / (torso.halfWidth * tubeSize);
  const z = point.z / (torso.halfDepth * tubeSize);
  const distance = Math.hypot(x, z);
  if (distance >= 1) return false;

  const isAcrossTheBody = point.x * start.x <= 0;
  if (isAcrossTheBody) {
    // The arm part reaches past the middle line. Sliding its end outward would bring it out on the far side, and
    // the part would go right through the body. So the end comes out at the front instead, where an arm crosses
    // the body. Only a part that starts behind the body comes out at the back.
    const frontOrBack = start.z < 0 ? -1 : 1;
    point.z = frontOrBack * torso.halfDepth * tubeSize * Math.sqrt(1 - x * x);
  } else {
    // Slide the point straight away from the middle line until it reaches the wall.
    point.x /= distance;
    point.z /= distance;
  }
  return true;
}

/**
 * Turn `direction` so that an arm part ends outside the torso. The part starts at `start` and is `length` long.
 * Returns the point where the part ends.
 */
function aimOutsideTorso(start: Vector3, direction: Vector3, length: number, shoulderHeight: number, torso: TorsoTube): Vector3 {
  const end = new Vector3();
  // One correction is not exact: the pushed point is usually not exactly `length` away from `start`, so the part can
  // still end a little inside the tube. Every further round makes that rest much smaller.
  for (let round = 0; round < AIM_ROUNDS; round += 1) {
    end.copy(start).addScaledVector(direction, length);
    if (!pushOutOfTorso(end, start, shoulderHeight, torso)) return end;
    direction.subVectors(end, start).normalize();
  }
  return end.copy(start).addScaledVector(direction, length);
}

/**
 * Change the directions of one arm so that its elbow and its hand stay outside the torso.
 * Without this, an arm that hangs down would cut into the hips, and a hand in front of the belly could sink into the body.
 * An arm that is already outside keeps its directions, so the arms can cross in front of the body.
 *
 * Everything is in the space of the upper body: x to the figure's left, y up, z to its front. The middle line of
 * the torso tube is at x = 0 and z = 0. `shoulder` is where the arm starts. The lengths are in metres.
 */
export function keepArmOutsideTorso(arm: LimbDirections, shoulder: Vector3, upperArmLength: number, forearmLength: number, torso: TorsoTube) {
  const elbow = aimOutsideTorso(shoulder, arm.upper, upperArmLength, shoulder.y, torso);
  // The forearm starts where the elbow is after its correction.
  aimOutsideTorso(elbow, arm.lower, forearmLength, shoulder.y, torso);
}
