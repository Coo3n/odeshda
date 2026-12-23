// Run with node --test web/test/pose.test.mjs. No camera, photos or network needed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BufferGeometry, Float32BufferAttribute, Group, Mesh } from 'three';
import { readExpression, smoothExpression } from '../src/pose/faceExpression.ts';
import { applyFaceExpressions, bindFaceExpressions } from '../src/pose/faceRig.ts';
import { PoseHistory } from '../src/pose/poseReplay.ts';

test('a loop keeps the latest three seconds and stays frozen when new poses arrive', () => {
  const history = new PoseHistory();
  assert.equal(history.snapshot(), null);
  const frames = Array.from({ length: 41 }, (_, lean) => ({ lean }));
  frames.forEach((frame, i) => history.add(i * 100, frame));
  const clip = history.snapshot();
  assert.equal(clip.poseAt(0), frames[10]);
  assert.equal(clip.poseAt(790), frames[17]);
  assert.equal(clip.poseAt(clip.duration - 1), frames[40]);
  history.add(7100, null);
  assert.equal(history.ready, false);
  assert.equal(clip.poseAt(clip.duration), frames[10]);
  assert.equal(clip.poseAt(clip.duration * 3 + 800), frames[18]);
});

test('replay keeps the timing of an uneven camera and ignores short, missing detections', () => {
  const history = new PoseHistory();
  history.add(500, { lean: 1 });
  history.add(640, null);
  assert.equal(history.ready, false);
  history.add(700, { lean: 2 });
  history.add(1100, { lean: 3 });
  const clip = history.snapshot();
  assert.equal(clip.poseAt(199).lean, 1);
  assert.equal(clip.poseAt(200).lean, 2);
  assert.equal(clip.poseAt(599).lean, 2);
  assert.equal(clip.poseAt(600).lean, 3);
});

test('mirror a wink, ignore resting scores, and follow a blink faster than a smile', () => {
  const resting = readExpression([]);
  const target = readExpression([
    { categoryName: 'eyeBlinkLeft', score: 0.05 },
    { categoryName: 'eyeBlinkRight', score: 0.9 },
    { categoryName: 'mouthSmileLeft', score: 1 },
    { categoryName: 'mouthSmileRight', score: 0.8 },
  ]);
  assert.deepEqual(resting, { blinkLeft: 0, blinkRight: 0, smile: 0 });
  assert.deepEqual(target, { blinkLeft: 1, blinkRight: 0, smile: 1 });
  const step = smoothExpression(resting, target, 33);
  assert.ok(step.blinkLeft > step.smile && step.smile > 0);
  assert.ok(Math.abs(smoothExpression(step, target, 33).smile - smoothExpression(resting, target, 66).smile) < 1e-8);
});

test('only marked heads move, eyelids stay independent and the mouth lifts at both corners', () => {
  const features = {
    leftEye: [0.0315, 0.1, 0.075], rightEye: [-0.0315, 0.1, 0.075],
    leftLip: [0.022, 0.04, 0.08], rightLip: [-0.022, 0.04, 0.08],
  };
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute([
    0.0315, 0.105, 0.075, -0.0315, 0.105, 0.075,
    ...features.leftLip, ...features.rightLip, 0, 0, 0,
  ], 3));
  const source = new Mesh(geometry);
  const mounted = source.clone();
  mounted.geometry = geometry.clone();
  const bind = () => bindFaceExpressions(mounted, source, 1, 0, 0, 0, 0, 0, 0);
  bind();
  assert.equal(mounted.morphTargetInfluences, undefined);
  source.userData.features = features;
  bind();
  const [left, right, smile] = mounted.geometry.morphAttributes.position;
  assert.ok(left.getY(0) < 0 && right.getY(1) < 0);
  assert.equal(left.getY(1), 0);
  assert.equal(right.getY(0), 0);
  assert.ok(smile.getX(2) > 0 && smile.getX(3) < 0);
  assert.ok(smile.getY(2) > 0 && smile.getY(3) > 0);
  assert.equal(smile.getY(4), 0);
  const group = new Group().add(mounted);
  applyFaceExpressions(group, { blinkLeft: 0.9, blinkRight: 0, smile: 0.5 });
  assert.deepEqual(mounted.morphTargetInfluences, [0.9, 0, 0.5]);
  applyFaceExpressions(group);
  assert.deepEqual(mounted.morphTargetInfluences, [0, 0, 0]);
});
