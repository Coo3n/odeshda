import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Vector3, type SkinnedMesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fitBodySkeleton } from '../src/avatar/fitBodySkeleton.ts';

for (const gender of ['female', 'male'] as const) {
  test(gender + ' fit moves the torso and clothes, preserves neck and soles, and can be reset', async () => {
    const file = new URL('../public/mannequins/' + gender + '_realistic.glb', import.meta.url);
    const model = (await new GLTFLoader().parseAsync(new Uint8Array(await readFile(file)).buffer, '')).scene;
    const body = model.getObjectByName('MannequinBody') as SkinnedMesh;
    const shirt = model.getObjectByName('Garment_Top_Long') as SkinnedMesh;
    assert.equal(body.skeleton, shirt.skeleton);
    const vertices = (mesh: SkinnedMesh) => Array.from(
      { length: mesh.geometry.getAttribute('position').count }, (_, i) => mesh.getVertexPosition(i, new Vector3()),
    );
    model.updateMatrixWorld(true);
    const rest = vertices(body);
    const restShirt = vertices(shirt);
    const proportions = { shoulderWidth: 0.32, waistWidth: 0.23, hipWidth: 0.27, torsoLength: 0.25, legLength: 0.57 };
    const profile = { gender, heightCm: 180, weightKg: 71, proportions };
    const fit = () => {
      fitBodySkeleton(body.skeleton, profile, 1);
      model.updateMatrixWorld(true);
      return vertices(body);
    };
    const fitted = fit();
    const neckOrSole = (v: Vector3) => v.y < 0.02 || (Math.abs(v.y - 1.534) < 0.004 && Math.abs(v.x) < 0.08);
    assert.ok(rest.some(neckOrSole));
    assert.ok(rest.every((v, i) => !neckOrSole(v) || v.distanceTo(fitted[i]) < 0.0001));
    assert.ok(rest.some((v, i) => Math.abs(v.y - 0.945) < 0.01 && fitted[i].y - v.y > 0.025));
    assert.ok(vertices(shirt).some((v, i) => v.distanceTo(restShirt[i]) > 0.02));
    assert.ok(fit().every((v, i) => v.equals(fitted[i])));
    fitBodySkeleton(body.skeleton, null, 1);
    model.updateMatrixWorld(true);
    assert.ok(vertices(body).every((v, i) => v.equals(rest[i])));
  });
}
