import assert from 'node:assert/strict';
import test from 'node:test';
import { CylinderGeometry, SkinnedMesh } from 'three';
import { createFabricMotion } from '../src/avatar/fabricMotion.ts';
import { toRigPose } from '../src/avatar/limbPose.ts';

function skirt(fabric, material = 'cotton') {
  const mesh = new SkinnedMesh(new CylinderGeometry(0.18, 0.25, 0.5, 48, 16, true)
    .scale(1, 1, 0.72).translate(0, 0.75, 0));
  fabric.attach(mesh, { category: 'bottoms', cut: 'skirt' }, 'skirt', material);
  return mesh;
}

test('skirt keeps the waist fixed and both directions of swing clear the fitted oval', () => {
  const { geometry } = skirt(createFabricMotion());
  const base = geometry.getAttribute('position');
  assert.equal(geometry.morphTargetsRelative, true);
  for (const delta of geometry.morphAttributes.position) {
    for (let i = 0; i < base.count; i++) {
      const x = base.getX(i);
      const z = base.getZ(i) / 0.72;
      const dx = delta.getX(i);
      const dz = delta.getZ(i) / 0.72;
      if (base.getY(i) > 0.95) assert.equal(Math.hypot(dx, dz, delta.getY(i)), 0);
      if (base.getY(i) < 0.55) assert.ok(Math.hypot(dx, dz) > 0.02);
      assert.ok(Math.hypot(x + dx, z + dz) >= Math.hypot(x, z));
    }
  }
  for (const delta of geometry.morphAttributes.normal) assert.ok(delta.array.every(Number.isFinite));
});

test('cloth trails turns, settles, and responds consistently across frame rates', () => {
  const pose = toRigPose(null);
  function swing(material, fps) {
    const fabric = createFabricMotion();
    const mesh = skirt(fabric, material);
    for (let i = 0; i <= fps / 2; i++) fabric.update(i * 1000 / fps, i * 2 / fps, pose, 0);
    const [forward, trailing] = mesh.morphTargetInfluences;
    assert.equal(forward, 0);
    assert.ok(trailing > 0);
    assert.equal(fabric.update(516, 1, pose, 0), true);
    for (let i = 1; i < 180; i++) fabric.update(516 + i * 16, 1, pose, 0);
    assert.equal(fabric.update(3396, 1, pose, 0), false);
    assert.deepEqual(mesh.morphTargetInfluences, [0, 0]);
    return trailing;
  }
  assert.ok(Math.abs(swing('cotton', 24) - swing('cotton', 120)) < 0.04);
  assert.ok(swing('silk', 60) > swing('denim', 60));
});

test('the left arm only moves its own sleeve and resuming a tab clears momentum', () => {
  const fabric = createFabricMotion();
  const pose = toRigPose(null);
  const [left, right] = ['left', 'right'].map(side => {
    const mesh = new SkinnedMesh(new CylinderGeometry(0.04, 0.04, 0.5).translate(side === 'left' ? 0.3 : -0.3, 1.15, 0));
    fabric.attach(mesh, { category: 'tops' }, 'sleeve_' + side);
    return mesh;
  });
  fabric.update(0, 0, pose, 1);
  pose.limbs.leftArm.upper.set(1, 0, 0);
  fabric.update(16, 0, pose, 1);
  assert.ok(left.morphTargetInfluences[1] > 0);
  assert.deepEqual(right.morphTargetInfluences, [0, 0]);
  fabric.update(5000, 0, pose, 1);
  assert.deepEqual(left.morphTargetInfluences, [0, 0]);
  fabric.detach(left);
  pose.limbs.leftArm.upper.set(0, -1, 0);
  assert.equal(fabric.update(5016, 0, pose, 1), false);
});
