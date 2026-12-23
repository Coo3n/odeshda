import { Euler, MathUtils, Quaternion, type Bone, type Object3D } from 'three';

export interface Armature {
  armatureRoot: Object3D;
  bones: Record<string, Bone>;
  restWorldQuats: Record<string, Quaternion>;
}

const TMP_PARENT_QUAT = new Quaternion();

/** Accumulate a node's orientation in armature space, independent of turntable rotation and non-uniform girth scale. */
function getArmatureQuaternion(node: Object3D, armatureRoot: Object3D, out: Quaternion): Quaternion {
  out.identity();
  let cur: Object3D | null = node;
  while (cur && cur !== armatureRoot) {
    out.premultiply(cur.quaternion);
    cur = cur.parent;
  }
  return out;
}

/**
 * Set a bone's local quaternion so its armature-space orientation equals `qDeltaArmature * restWorldQuats[boneKey]`.
 * Works reliably regardless of parent rotations or Blender bone roll.
 */
export function setBoneArmatureDelta(
  rig: Armature,
  boneKey: string,
  qDeltaArmature: Quaternion,
) {
  const bone = rig.bones[boneKey];
  const restWorldQ = rig.restWorldQuats[boneKey];
  if (!bone || !restWorldQ || !bone.parent) return;
  getArmatureQuaternion(bone.parent, rig.armatureRoot, TMP_PARENT_QUAT);
  bone.quaternion.copy(TMP_PARENT_QUAT).invert().multiply(qDeltaArmature).multiply(restWorldQ);
}

/** Start from the imported stance. Uneven feet make floor alignment roll the whole figure. */
export function applyStandingPose(rig: Armature, spread = 0) {
  const { degToRad } = MathUtils;
  const setDelta = (bone: string, x: number, y: number, z: number) => {
    const angles = new Euler(degToRad(x), degToRad(y), degToRad(z));
    setBoneArmatureDelta(rig, bone, new Quaternion().setFromEuler(angles));
  };

  // Keep the forearms relaxed and the palms facing the thighs. The angles
  // are absolute in armature space, so open the whole chain together.
  for (const side of ['L', 'R']) {
    const sign = side === 'L' ? 1 : -1;
    setDelta('UpperArm' + side, 2, 0, sign * (3 + spread));
    setDelta('LowerArm' + side, -8, -4 * sign, sign * (-6 + spread));
    setDelta('Hand' + side, -5, -8 * sign, sign * (-12 + spread));
  }
}
