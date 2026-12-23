import { Matrix4, Vector3, type Skeleton } from 'three';
import type { BodyProfile } from '../services/bodyProfile';

interface RestPose {
  inverses: Matrix4[];
  positions: Vector3[];
}

const originals = new WeakMap<Skeleton, RestPose>();

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));

/**
 * Body, tailored shells and generated clothing all use this skeleton. Adjust the transform from
 * the original model into each bone's coordinates once. The existing weights blend the changes
 * and keep working during live movement. Always start from the imported pose on account edits.
 */
export function fitBodySkeleton(skeleton: Skeleton, profile: BodyProfile | null, bodyGirth: number) {
  const { bones, boneInverses } = skeleton;
  let rest = originals.get(skeleton);
  if (!rest) {
    rest = {
      inverses: boneInverses.map(matrix => matrix.clone()),
      positions: bones.map(bone => bone.position.clone()),
    };
    originals.set(skeleton, rest);
  }
  for (let i = 0; i < bones.length; i++) {
    boneInverses[i].copy(rest.inverses[i]);
    bones[i].position.copy(rest.positions[i]);
  }
  const shape = profile?.proportions;
  if (!shape) return;

  // Reference widths measured by the same model on front renders of the two 1.80 m rigs.
  // The parent group already scales for BMI.
  // Leave some weight on that estimate because a single front photo includes clothes and
  // gives no depth information. Limit changes at the joints to avoid folding the mesh.
  const female = profile.gender === 'female';
  const shoulder = clamp((shape.shoulderWidth / bodyGirth - (female ? 0.255 : 0.282)) * 0.6, 0.026);
  const waist = clamp((shape.waistWidth / bodyGirth / (female ? 0.145 : 0.176) - 1) * 0.68, 0.20);
  const hip = clamp((shape.hipWidth / bodyGirth / (female ? 0.212 : 0.208) - 1) * 0.68, 0.14);
  // Hip height relative to the shoulders cancels out extra height from hair.
  const lift = clamp((shape.legLength / (shape.legLength + shape.torsoLength) - (female ? 0.645 : 0.638)) * 1.1, 0.038);

  for (const [i, bone] of bones.entries()) {
    // Scale in the model's axes, before the rotation into local bone space. Keep the lower
    // legs, soles, chest and neck socket fixed while redistributing torso and thigh length.
    const transform = new Matrix4();
    if (bone.name === 'Hips') {
      transform.makeScale(1 + hip, 1, 1 + hip * 0.5).setPosition(0, lift, 0);
    } else if (bone.name === 'Spine') {
      transform.makeScale(1 + waist, 1, 1 + waist * 0.5).setPosition(0, lift * 0.55, 0);
    } else if (bone.name.startsWith('UpperLeg')) {
      const kneeY = 0.51;
      const stretch = lift / (0.945 - kneeY);
      transform.makeScale(1 + hip * 0.75, 1 + stretch, 1 + hip * 0.4).setPosition(0, -kneeY * stretch, 0);
    } else if (bone.name.startsWith('UpperArm')) {
      // Move the pivot and its whole arm together. A wider shoulder must still stay attached
      // when the user lifts their hands. The parent's inverse maps a sideways offset to local axes.
      const parentIndex = bones.findIndex(parent => parent === bone.parent);
      if (parentIndex >= 0) {
        const axis = new Vector3(1, 0, 0).transformDirection(rest.inverses[parentIndex]);
        bone.position.addScaledVector(axis, bone.name.endsWith('L') ? shoulder : -shoulder);
      }
      continue;
    } else continue;
    boneInverses[i].multiply(transform);
  }
}
