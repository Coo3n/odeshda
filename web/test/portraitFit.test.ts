import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Bone, BoxGeometry, BufferGeometry, Group, Matrix4, Mesh, Ray, SkinnedMesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MANNEQUIN_NECK_META } from '../src/avatar/mannequinNeckMeta.ts';
import { bindPortraitNeck, fitNeckRim, measurePortrait } from '../src/avatar/portraitFit.ts';

test('a taller or longer Hair mesh cannot move or resize the face', () => {
  const root = new Group();
  const face = new Mesh(new BoxGeometry(0.18, 0.26, 0.21));
  face.position.set(0.005, 0.135, 0.03);
  root.add(face);
  const original = measurePortrait(root);
  const hair = new Mesh(new BoxGeometry(0.3, 0.53, 0.35));
  hair.name = 'Hair';
  hair.position.set(-0.02, 0.145, -0.02);
  root.add(hair);
  const fitted = measurePortrait(root);
  assert.deepEqual(fitted.skin, [face]);
  assert.deepEqual(fitted.hair, [hair]);
  assert.equal(fitted.scale, original.scale);
  assert.equal(fitted.neckCx, original.neckCx);
  assert.equal(fitted.neckCz, original.neckCz);
  assert.ok(Math.abs(fitted.scale * fitted.box.getSize(new Vector3()).y - 0.275) < 1e-6);
});

test('a FLUX portrait follows height while keeping the chin and nose aligned with the neck joint', () => {
  const mesh = new Mesh(new BufferGeometry().setFromPoints([
    new Vector3(0, 0.21, 0), new Vector3(0.008, 0.06, 0.143),
    new Vector3(0.008, -0.015, 0.12), new Vector3(0.12, -0.25, 0.09),
  ]));
  mesh.name = 'Front-matched head';
  for (const [height, expected] of [[100, 1.14], [165, 180 / 165], [180, 1], [250, 0.98]]) {
    const { box, scale, neckCz } = measurePortrait(mesh, height);
    assert.equal(scale, expected);
    assert.ok(Math.abs((-0.015 - box.min.y) * scale - 0.03) < 1e-6);
    const noseDepth = (0.143 - neckCz) * scale;
    assert.ok(noseDepth > 0.125 && noseDepth < 0.147, 'the face should stay over the neck at every height');
  }
  assert.equal(measurePortrait(mesh).scale, 1);
});

test('a scaled FLUX neck sits inside the torso while the jaw and long curls stay free', () => {
  const geometry = new BufferGeometry().setFromPoints([
    new Vector3(0, 0.21, 0), new Vector3(0.008, 0.06, 0.143), new Vector3(0.008, -0.063, 0.056),
    new Vector3(0.12, -0.20, 0.09), new Vector3(0, -0.17, -0.15),
    new Vector3(0.008, -0.015, 0.12), new Vector3(0.008, -0.13, 0.068),
    new Vector3(0.12, -0.20, 0.15),
  ]);
  const mesh = new Mesh(geometry);
  mesh.name = 'Front-matched_head_and_curls';
  const { flux, box, scale, neckCx, neckCz } = measurePortrait(mesh, 165);
  assert.ok(flux);
  assert.ok(Math.abs(neckCx - 0.008) < 1e-6);
  assert.ok(Math.abs((0.143 - neckCz) * scale - 0.14) < 0.002, 'saved heads use the same profile depth');
  const socket = MANNEQUIN_NECK_META.female;
  geometry.translate(-neckCx, -box.min.y, -neckCz).scale(scale, scale, scale);
  geometry.translate(0, socket.neckWeldY - 0.002, socket.neckCenterZ);
  const original = geometry.attributes.position.clone();
  fitNeckRim(geometry, socket, 1, () => 0.055, flux, scale);
  const { position, aNeckRimDist } = geometry.attributes;
  assert.equal(position.getX(3), original.getX(3));
  assert.ok(position.getZ(3) > original.getZ(3));
  assert.equal(position.getZ(4), original.getZ(4));
  assert.equal(position.getZ(5), original.getZ(5));
  assert.ok(aNeckRimDist.getX(5) >= 0.045);
  assert.ok(position.getZ(6) < socket.neckCenterZ + 0.03);
  assert.equal(position.getZ(7), original.getZ(7), 'curls already in front of the chest stay in place');
  assert.ok(aNeckRimDist.getX(3) >= 0.045 && aNeckRimDist.getX(4) >= 0.045);
  assert.ok(position.getY(2) < socket.neckWeldY);
  assert.ok(position.array.every(Number.isFinite));
});

for (const gender of ['female', 'male'] as const) {
  test(gender + ' neck rim stays inside the moving socket while the face stays rigid', async () => {
    const file = new URL('../public/mannequins/' + gender + '_realistic.glb', import.meta.url);
    const model = (await new GLTFLoader().parseAsync(new Uint8Array(await readFile(file)).buffer, '')).scene;
    const body = model.getObjectByName('MannequinBody') as SkinnedMesh;
    const source = model.getObjectByName('DefaultHead') as SkinnedMesh;
    const socket = MANNEQUIN_NECK_META[gender];
    const rigid = new Bone();
    const { box, scale, neckCx, neckCz } = measurePortrait(source);
    const head = new SkinnedMesh(source.geometry.clone());
    const geometry = head.geometry;
    const girth = gender === 'female' ? 0.86 : 1.26;
    geometry.translate(-neckCx, -box.min.y, -neckCz).scale(scale, scale, scale);
    geometry.translate(0, socket.neckWeldY - 0.002, socket.neckCenterZ * girth);
    const radii = socket.profileRadii.at(-1)!;
    fitNeckRim(geometry, socket, girth, angle => radii[Math.floor((angle + Math.PI) * radii.length / (2 * Math.PI)) % radii.length] * girth);
    bindPortraitNeck(head, body, rigid, socket, girth);
    rigid.add(head);
    const positions = geometry.getAttribute('position');
    const rim = Array.from({ length: positions.count }, (_, i) => i).filter(i => positions.getY(i) < socket.neckWeldY - 0.01);
    assert.ok(rim.length > 70);
    const index = body.geometry.index!;
    const bodyPositions = body.geometry.getAttribute('position');
    const upper: number[][] = [];
    for (let i = 0; i < index.count; i += 3) {
      const tri = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      if (tri.some(j => bodyPositions.getY(j) > 1.45)) upper.push(tri);
    }
    const skull = body.skeleton.bones.find(b => b.name === 'Head')!;
    const neck = body.skeleton.bones.find(b => b.name === 'Neck')!;
    model.updateMatrixWorld(true);
    const inverse = skull.matrixWorld.clone().invert();
    const neckRest = neck.quaternion.clone();
    const skullRest = skull.quaternion.clone();
    model.scale.set(girth, 1, girth);
    const undoGirth = new Matrix4().makeScale(1 / girth, 1, 1 / girth);
    for (const turn of [0, 0.55, -0.55]) {
      neck.quaternion.copy(neckRest);
      skull.quaternion.copy(skullRest);
      neck.rotateY(turn * 0.35);
      skull.rotateY(turn * 0.65);
      skull.rotateX(turn * 0.5);
      skull.rotateZ(-turn * 0.45);
      model.updateMatrixWorld(true);
      rigid.matrixAutoUpdate = false;
      rigid.matrix.copy(undoGirth).multiply(skull.matrixWorld).multiply(inverse);
      rigid.updateMatrixWorld(true);
      const points = Array.from({ length: bodyPositions.count }, (_, i) =>
        body.getVertexPosition(i, new Vector3()).applyMatrix4(body.matrixWorld));
      const ray = new Ray(new Vector3(), new Vector3(0, 1, 0));
      const hit = new Vector3();
      for (const i of rim) {
        head.getVertexPosition(i, ray.origin).applyMatrix4(head.matrixWorld);
        const crossings = upper.filter(([a, b, c]) => ray.intersectTriangle(points[a], points[b], points[c], false, hit));
        assert.equal(crossings.length % 2, 1, 'open edge must sit below the closed neck surface');
      }
      const vertex = Array.from({ length: positions.count }, (_, i) => i).find(i => positions.getY(i) > 1.72);
      assert.ok(vertex !== undefined);
      const rest = new Vector3().fromBufferAttribute(positions, vertex);
      assert.ok(head.getVertexPosition(vertex, new Vector3()).distanceTo(rest) < 1e-5);
    }
  });
}
