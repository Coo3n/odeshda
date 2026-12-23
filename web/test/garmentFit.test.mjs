import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { Mesh, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fitGarmentLayer, measureBodyContour, standingArmSpread } from '../src/avatar/garmentFit.ts';
import { applyStandingPose } from '../src/avatar/bonePose.ts';
import { fitBodySkeleton } from '../src/avatar/fitBodySkeleton.ts';

// Use the shipped geometry. The test runner doesn't need a browser to decode textures.
async function model(path) {
  const loader = new GLTFLoader().register(() => ({
    name: 'GeometryOnly',
    loadMaterial: async () => new MeshBasicMaterial(),
  }));
  const file = new URL('../public/' + path, import.meta.url);
  return (await loader.parseAsync(new Uint8Array(await readFile(file)).buffer, '')).scene;
}

async function garment(name, gender) {
  const scene = await model('demo-garments/g-' + name + '/garment_' + gender + '.glb');
  const panels = [];
  scene.traverse(mesh => {
    if (mesh instanceof Mesh) panels.push({ mesh, pristinePos: mesh.geometry.attributes.position.array.slice() });
  });
  return panels;
}

function widthAt(panel, height, original = false) {
  const pos = original ? panel.pristinePos : panel.mesh.geometry.attributes.position.array;
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    if (Math.abs(pos[i + 1] - height) > 0.006) continue;
    min = Math.min(min, pos[i]);
    max = Math.max(max, pos[i]);
  }
  assert.ok(max > min);
  return max - min;
}

function checkGap(panel, inner, lo, hi, girth, minimum) {
  const pos = panel.mesh.geometry.attributes.position;
  let count = 0;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < lo || y > hi) continue;
    const x = pos.getX(i), z = pos.getZ(i);
    const gap = Math.hypot(x, z) - inner.radius(y, Math.atan2(z, x));
    assert.ok(gap * girth >= minimum - 1e-6, `clearance at ${y} is ${gap * girth}`);
    count++;
  }
  assert.ok(count > 100);
}

// The back of a sleeve can look very wide on a turn even when its
// straight-on width is correct. Compare at the same upper-arm height.
function shoulderExtent(meshes) {
  const angle = 40 * Math.PI / 180;
  let extent = -Infinity;
  for (const mesh of meshes) {
    const pos = mesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (Math.abs(pos.getY(i) - 1.30) > 0.010) continue;
      extent = Math.max(extent, Math.abs(pos.getX(i))*Math.cos(angle) - pos.getZ(i)*Math.sin(angle));
    }
  }
  return extent;
}

function checkArmholes(panels) {
  const seam = new Map();
  for (const { mesh, pristinePos } of panels) {
    const pos = mesh.geometry.attributes.position.array;
    let shared = 0;
    for (let i = 0; i < pos.length; i += 3) {
      if (pristinePos[i + 1] < 1.24) continue;
      const key = pristinePos.slice(i, i + 3).join();
      if (mesh.name === 'bodice') seam.set(key, pos.slice(i, i + 3));
      else if (seam.has(key)) {
        assert.deepEqual(pos.slice(i, i + 3), seam.get(key), 'armhole seam');
        shared++;
      }
    }
    if (mesh.name.startsWith('sleeve')) assert.ok(shared >= 48);
  }
}

for (const gender of ['female', 'male']) {
  test(gender + ' fit keeps a small gap at the hips across body sizes without flaring the shirt', async () => {
    const mannequin = await model('mannequins/' + gender + '_realistic.glb');
    const body = measureBodyContour(mannequin.getObjectByName('MannequinBody'));
    const [jeans, tee, loose, blazer] = await Promise.all(
      ['denim', 'fitted', 'oversized', 'blazer'].map(name => garment(name, gender)));
    for (const girth of [0.86, 0.9658, 1, 1.26]) {
      const bottom = fitGarmentLayer('bottoms', jeans, body, girth);
      const shirt = fitGarmentLayer('tops', tee, body, girth, bottom);
      fitGarmentLayer('tops', loose, body, girth, bottom);
      fitGarmentLayer('outerwear', blazer, body, girth, bottom, shirt);
      checkGap(jeans[0], body, 0.82, 1.018, girth, 0.004);
      checkGap(tee[0], bottom, 0.95, 1.018, girth, 0.004);
      checkGap(blazer[0], shirt, 0.96, 1.17, girth, 0.007);
      assert.ok(widthAt(tee[0], 0.964) < widthAt(tee[0], 0.964, true));
      assert.ok(widthAt(jeans[0], 0.88) < widthAt(jeans[0], 0.88, true));
      assert.ok(widthAt(loose[0], 1.14) > widthAt(tee[0], 1.14) + 0.03);
    }
  });

  test(gender + ' shared hip seams stay closed and changing layers is reversible', async () => {
    const mannequin = await model('mannequins/' + gender + '_realistic.glb');
    const body = measureBodyContour(mannequin.getObjectByName('MannequinBody'));
    const [pants, hoodie, skirt] = await Promise.all(['trouser', 'hoodie', 'skirt'].map(name => garment(name, gender)));
    const bottom = fitGarmentLayer('bottoms', pants, body, 1);
    const seam = new Map();
    for (const panel of pants) {
      const pos = panel.mesh.geometry.attributes.position.array;
      const src = panel.pristinePos;
      for (let i = 0; i < pos.length; i += 3) {
        if (src[i + 1] < 0.60) assert.equal(pos[i], src[i], 'keep the wide leg cut');
        if (Math.abs(src[i + 1] - 0.817) > 0.001) continue;
        const key = src.slice(i, i + 3).join();
        const point = pos.slice(i, i + 3);
        if (panel.mesh.name === 'waistband') seam.set(key, point);
        else assert.deepEqual(point, seam.get(key));
      }
    }
    assert.ok(seam.size > 100);
    fitGarmentLayer('tops', hoodie, body, 1, bottom);
    const fitted = hoodie[0].mesh.geometry.attributes.position.array.slice();
    const original = hoodie[0].pristinePos;
    for (let i = 0; i < original.length; i += 3) {
      if (original[i + 1] >= 1.25 && Math.abs(original[i]) < 0.15 && original[i + 2] > 0.06) {
        assert.equal(fitted[i + 2], original[i + 2], 'sleeve taper must leave the front panel intact');
      }
    }
    const sleeve = hoodie.find(panel => panel.mesh.name === 'sleeve_left').mesh.geometry.attributes.position;
    const sleeveFit = sleeve.array.slice();
    const pleats = fitGarmentLayer('bottoms', skirt, body, 1);
    fitGarmentLayer('tops', hoodie, body, 1, pleats);
    assert.notDeepEqual(hoodie[0].mesh.geometry.attributes.position.array, fitted);
    assert.deepEqual(sleeve.array, sleeveFit, 'changing bottoms should not affect the sleeves');
    fitGarmentLayer('tops', hoodie, body, 1, bottom);
    assert.deepEqual(hoodie[0].mesh.geometry.attributes.position.array, fitted);
    checkArmholes(hoodie);
  });

  test(gender + ' sleeves keep the shoulder seam and leave room for a long inner sleeve', async () => {
    const mannequin = await model('mannequins/' + gender + '_realistic.glb');
    const body = measureBodyContour(mannequin.getObjectByName('MannequinBody'));
    const [tee, knit, coat] = await Promise.all(['fitted', 'knit', 'coat'].map(name => garment(name, gender)));
    for (const girth of [0.86, 1, 1.26]) {
      const short = fitGarmentLayer('tops', tee, body, girth);
      const long = fitGarmentLayer('tops', knit, body, girth);
      const light = fitGarmentLayer('outerwear', coat, body, girth, undefined, short);
      const layered = fitGarmentLayer('outerwear', coat, body, girth, undefined, long);
      checkArmholes(tee);
      checkArmholes(knit);
      checkArmholes(coat);
      const shoulder = shoulderExtent([mannequin.getObjectByName('MannequinBody')]);
      const knitEdge = shoulderExtent(knit.map(panel => panel.mesh));
      const coatEdge = shoulderExtent(coat.map(panel => panel.mesh));
      assert.ok(shoulder < knitEdge && knitEdge < coatEdge, 'the two sleeves must clear the upper arm');
      assert.ok(coatEdge - shoulder < 0.030, 'excess fabric behind the shoulder on a turn');
      const arm = body.arm.at(1.10), sweater = long.arm.at(1.10), jacket = layered.arm.at(1.10);
      assert.ok(sweater.right > arm.right && jacket.right > sweater.right);
      assert.ok(jacket.back < sweater.back && jacket.front > sweater.front);
      assert.ok(jacket.right > light.arm.at(1.10).right, 'short sleeves need less room at the forearm');
      assert.ok(layered.arm.at(1.23).right - body.arm.at(1.23).right < 0.035);
    }
  });

  test(gender + ' sleeveless panels keep their original armholes', async () => {
    const mannequin = await model('mannequins/' + gender + '_realistic.glb');
    const body = measureBodyContour(mannequin.getObjectByName('MannequinBody'));
    const tank = await garment('tank', gender);
    const top = fitGarmentLayer('tops', tank, body, 1);
    const { mesh, pristinePos } = tank[0];
    const pos = mesh.geometry.attributes.position.array;
    assert.equal(top.arm.at(1.3), undefined);
    for (let i = 0; i < pos.length; i += 3) {
      if (pristinePos[i + 1] < 1.25) continue;
      assert.equal(pos[i], pristinePos[i]);
      assert.equal(pos[i + 2], pristinePos[i + 2]);
    }
  });

  test(gender + ' relaxed arms clear fitted clothes and reset when the profile changes', async () => {
    const scene = await model('mannequins/' + gender + '_realistic.glb');
    const body = scene.getObjectByName('MannequinBody');
    const panels = [{ mesh: scene.getObjectByName('Garment_Bottom_Trouser') }];
    scene.updateMatrixWorld(true);
    const bones = Object.fromEntries(body.skeleton.bones.map(b => [b.name, b]));
    const restWorldQuats = Object.fromEntries(body.skeleton.bones.map(b => [b.name, b.getWorldQuaternion(new Quaternion())]));
    const pose = spread => {
      applyStandingPose({ armatureRoot: scene, bones, restWorldQuats }, spread);
      scene.updateMatrixWorld(true);
    };
    const measure = pieces => standingArmSpread(body, pieces, bones.UpperArmL.getWorldPosition(new Vector3()).y);
    pose(0);
    assert.equal(measure(panels), 0);
    const proportions = { hipWidth: 0.28, shoulderWidth: 0.23, waistWidth: 0.215, legLength: 0.55, torsoLength: 0.25 };
    fitBodySkeleton(body.skeleton, { gender, proportions }, 1);
    pose(0);
    const spread = measure(panels);
    assert.ok(spread > measure([]) && spread < 9);
    pose(spread);
    assert.ok(measure(panels) < 0.25, 'hands should clear the trouser sides');
    fitBodySkeleton(body.skeleton, null, 1);
    pose(0);
    assert.equal(measure(panels), 0);
  });
}
