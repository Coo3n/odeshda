import { BufferAttribute, Mesh, Vector3, type Group } from 'three';
import type { FaceExpression } from '../types';

const channels = ['blinkLeft', 'blinkRight', 'smile'] as const;

/** Build three relative morph targets once per mounted head. The GPU blends them at draw time.
 * Old heads lack feature coordinates and keep their original, static expression. */
export function bindFaceExpressions(
  mounted: Mesh, source: Mesh, scale: number,
  neckCx: number, neckCz: number, minY: number, worldCx: number, worldCz: number, weldBaseY: number,
) {
  const features = source.geometry.userData.features ?? source.userData.features;
  if (!features || mounted.geometry.morphAttributes.position?.length) return;
  const keys = ['leftEye', 'rightEye', 'leftLip', 'rightLip'] as const;
  const points = keys.map(key => features[key]);
  if (!points.every(point => Array.isArray(point) && point.length === 3 && point.every(Number.isFinite))) return;

  // Use exactly the same change of coordinates as the head vertices in buildWeldedHeadForGender.
  const [leftEye, rightEye, leftLip, rightLip] = points.map(point => {
    const p = new Vector3().fromArray(point).applyMatrix4(source.matrixWorld);
    return p.set((p.x - neckCx) * scale + worldCx, (p.y - minY) * scale + weldBaseY, (p.z - neckCz) * scale + worldCz);
  });
  const eyeDistance = leftEye.distanceTo(rightEye);
  if (eyeDistance < 0.035 || eyeDistance > 0.095) return;
  const unit = eyeDistance / 0.063;

  const pos = mounted.geometry.getAttribute('position');
  const offsets = channels.map(name => {
    const offset = new BufferAttribute(new Float32Array(pos.count * 3), 3);
    offset.name = name;
    return offset;
  });
  const [blinkLeft, blinkRight, smile] = offsets;
  const middleX = (leftEye.x + rightEye.x) / 2;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const left = x > middleX;
    const eye = left ? leftEye : rightEye;
    const corner = left ? leftLip : rightLip;
    // The closed lid curves down at the pupil, then rises toward both corners.
    const dx = (x - eye.x) / unit;
    const dy = (y - eye.y) / unit;
    const dz = (z - eye.z) / unit;
    const radius = (dx / 0.022) ** 2 + (dy / 0.014) ** 2 + (dz / 0.025) ** 2;
    if (radius < 1) {
      const t = Math.max(0, (radius - 0.25) / 0.75);
      const weight = 1 - t * t * (3 - 2 * t);
      const crease = -0.0025 + 0.002 * Math.min(1, (dx / 0.012) ** 2);
      (left ? blinkLeft : blinkRight).setY(i, (crease - dy) * 0.95 * weight * unit);
    }
    // Lift and widen the corners gently, fading into the cheeks.
    const d = ((x - corner.x) / (0.034 * unit)) ** 2
      + ((y - corner.y) / (0.031 * unit)) ** 2
      + ((z - corner.z) / (0.035 * unit)) ** 2;
    if (d < 1) {
      const weight = (1 - d) ** 2 * unit;
      const side = Math.max(-1, Math.min(1, (x - middleX) / (0.018 * unit)));
      smile.setXYZ(i, side * 0.0035 * weight, 0.0045 * weight, -0.001 * weight);
    }
  }
  mounted.geometry.morphTargetsRelative = true;
  mounted.geometry.morphAttributes.position = offsets;
  mounted.updateMorphTargets();
}

export function applyFaceExpressions(group: Group | null, face?: FaceExpression) {
  group?.traverse(node => {
    if (!(node instanceof Mesh) || !node.morphTargetInfluences || !node.morphTargetDictionary) return;
    for (const channel of channels) {
      const index = node.morphTargetDictionary[channel];
      if (index !== undefined) node.morphTargetInfluences[index] = face?.[channel] ?? 0;
    }
  });
}
