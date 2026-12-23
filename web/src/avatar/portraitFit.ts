import {
  Bone, Box3, BufferAttribute, Float32BufferAttribute, MathUtils, Matrix4, Mesh, Object3D,
  Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3, type BufferGeometry,
} from 'three';
import type { NeckSocketMeta } from './mannequinNeckMeta';

// The portrait includes the upper neck. Separate hair can extend above the crown
// or down past the shoulders without changing the scale or location of the face.
export function measurePortrait(root: Object3D, heightCm = 180) {
  const box = new Box3();
  const skin: Mesh[] = [];
  const hair: Mesh[] = [];
  root.updateMatrixWorld(true);
  root.traverse(node => {
    if (!(node instanceof Mesh)) return;
    if (/^hair(?:$|[_. -]|\d)/i.test(node.name)) {
      hair.push(node);
      return;
    }
    skin.push(node);
    const geometry = node.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    box.union(geometry.boundingBox!.clone().applyMatrix4(node.matrixWorld));
  });
  if (box.isEmpty()) throw new Error('Portrait is missing its head mesh');
  // Both generations of FLUX heads are one surface in metres. Use the
  // nose to locate the neck independently of the length of the hair.
  const flux = skin.length === 1 && /^Front-matched head( and curls)?$/.test(skin[0].name.replaceAll('_', ' '));
  if (flux) {
    const mesh = skin[0];
    const pos = mesh.geometry.getAttribute('position');
    const point = new Vector3();
    const nose = new Vector3(0, 0, -Infinity);
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      if (Math.abs(point.x) < 0.035 && point.y > box.max.y - 0.21 && point.y < box.max.y - 0.09 &&
          point.z > nose.z) nose.copy(point);
    }
    if (!Number.isFinite(nose.z)) throw new Error('Missing FLUX face');
    // The body and clothes share a 180 cm rig even for shorter profiles.
    // Convert the life-size portrait to that rig, limiting the extremes so
    // the jaw still clears the socket. Weight must never stretch the face.
    const scale = MathUtils.clamp(180 / heightCm, 0.98, 1.14);
    // Allow ~75 mm from nose to chin in the FLAME mesh and keep 30 mm
    // between chin and socket in rig space, regardless of portrait size.
    box.min.y = nose.y - 0.075 - 0.030 / scale;
    // The fitted FLAME neck centre is about 128 mm behind the nose.
    // Anchor in portrait space so hair volume cannot shift the face.
    return { skin, hair, box, scale, neckCx: nose.x, neckCz: nose.z - 0.128, flux };
  }
  const scale = 0.275 / Math.max(0.05, box.max.y - box.min.y);
  const rim = new Box3();
  const point = new Vector3();
  for (const mesh of skin) {
    const pos = mesh.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      // The worker cuts the neck flat. Include the bottom row itself, even
      // when the next row is several millimetres higher on only one side.
      if ((point.y - box.min.y) * scale < 0.001) rim.expandByPoint(point);
    }
  }
  const center = (rim.isEmpty() ? box : rim).getCenter(point);
  return { skin, hair, box, scale, neckCx: center.x, neckCz: center.z, flux };
}

/** Tuck the complete open rim inside the closed mannequin neck. Keep the
 * transition below the chin and fade both the skin material and bone weights. */
export function fitNeckRim(geometry: BufferGeometry, socket: NeckSocketMeta, girth: number, radius: (angle: number) => number, flux = false, scale = 1) {
  const pos = geometry.getAttribute('position');
  const distance = new Float32Array(pos.count);
  const cx = socket.neckCenterX * girth;
  const cz = socket.neckCenterZ * girth;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const dy = y - socket.neckWeldY;
    distance[i] = Math.max(0, dy);
    if (dy >= 0.045) continue;
    const dx = pos.getX(i) - cx;
    const dz = pos.getZ(i) - cz;
    // The matched reference includes a strip of upper chest between the
    // curls. Fade the tuck out across the hairline and leave the back rigid.
    const hair = flux ? Math.max(MathUtils.smoothstep(Math.abs(dx) / scale, 0.046, 0.072),
      1 - MathUtils.smoothstep(dz / scale, -0.035, 0.01)) : 0;
    // Let the front locks clear the chest. Moving strands that already
    // clear it stretches the curls out in front of the shoulders in profile.
    const clearance = (0.070 + 0.060 * MathUtils.smoothstep(-dy, 0.045, 0.18)) * girth;
    const drape = MathUtils.clamp((clearance - dz) * 0.8, 0, 0.055) * hair *
      MathUtils.smoothstep(dz, 0.01, 0.055) * MathUtils.smoothstep(-dy, 0, 0.10);
    distance[i] += hair * 0.05;
    if (hair === 1) {
      if (drape) pos.setZ(i, cz + dz + drape);
      continue;
    }
    const r = Math.hypot(dx, dz);
    if (r < 0.0001) continue;
    const edge = radius(Math.atan2(dz, dx));
    const jaw = MathUtils.smoothstep(dy, 0.005, 0.018) * MathUtils.smoothstep(r - edge, 0.012, 0.035);
    distance[i] += jaw * 0.05;
    const tuck = 1 - MathUtils.smoothstep(dy, -0.002, 0.009);
    const blend = (1 - hair) * (1 - jaw) * (1 - MathUtils.smoothstep(dy, 0.003, 0.043));
    const depth = dy - 0.009 * tuck;
    // The FLUX chest extends well below the socket. Pull it inside the
    // torso so its flat, baked skin cannot show through the lit collarbone.
    const inset = flux ? 0.30 * MathUtils.smoothstep(-depth, 0.010, 0.036) : 0;
    const target = edge * (0.82 - inset + 0.18 * MathUtils.smoothstep(depth, -0.011, 0.001));
    const fit = MathUtils.lerp(r, target, blend) / r;
    pos.setXYZ(i, cx + dx * fit, socket.neckWeldY + MathUtils.lerp(depth, dy, hair), cz + dz * fit + drape);
  }
  pos.needsUpdate = true;
  geometry.setAttribute('aNeckRimDist', new BufferAttribute(distance, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

// Match both surfaces at the overlap, including the edge vertices that
// interpolate into visible triangles on either side of the junction.
export function smoothNeckNormals(geometry: BufferGeometry, socket: NeckSocketMeta, girth: number) {
  const { position, normal, aNeckRimDist } = geometry.attributes;
  const outward = new Vector3();
  const result = new Vector3();
  for (let i = 0; i < position.count; i++) {
    const dy = aNeckRimDist ? aNeckRimDist.getX(i) : Math.abs(position.getY(i) - socket.neckWeldY);
    if (dy >= 0.031) continue;
    const dx = position.getX(i) - socket.neckCenterX * girth;
    const dz = position.getZ(i) - socket.neckCenterZ * girth;
    const r = Math.hypot(dx, dz);
    if (r < 0.0001 || r > 0.115) continue;
    const blend = (1 - MathUtils.smoothstep(dy, 0.010, 0.031)) * (1 - MathUtils.smoothstep(r, 0.092, 0.115));
    outward.set(dx / r, 0.035, dz / r);
    result.fromBufferAttribute(normal, i).lerp(outward, blend).normalize();
    normal.setXYZ(i, result.x, result.y, result.z);
  }
  normal.needsUpdate = true;
}

/** Use the same bones as the body at the seam. The last bone carries the rigid
 * portrait, whose width is independent of the body girth. All per-frame work
 * stays in the renderer's ordinary skinning pass. */
export function bindPortraitNeck(mesh: SkinnedMesh, body: SkinnedMesh, rigid: Bone, socket: NeckSocketMeta, girth: number) {
  const { bones, boneInverses } = body.skeleton;
  const undoGirth = new Matrix4().makeScale(1 / girth, 1, 1 / girth);
  const inverses = boneInverses.map(m => m.clone().multiply(undoGirth));
  const skeleton = new Skeleton([...bones, rigid], [...inverses, new Matrix4()]);
  const source = body.geometry.attributes;
  const donors: number[] = [];
  for (let i = 0; i < source.position.count; i++) {
    const y = source.position.getY(i);
    if (y >= socket.neckWeldY - 0.018 && y <= socket.neckWeldY + 0.004) donors.push(i);
  }
  const { position, aNeckRimDist } = mesh.geometry.attributes;
  const indices = new Uint16BufferAttribute(new Uint16Array(position.count * 4), 4);
  const weights = new Float32BufferAttribute(new Float32Array(position.count * 4), 4);
  const p = new Vector3();
  const q = new Vector3();
  for (let i = 0; i < position.count; i++) {
    const face = MathUtils.smoothstep(aNeckRimDist.getX(i), 0.001, 0.045);
    indices.setX(i, bones.length);
    weights.setX(i, 1);
    if (face === 1 || !donors.length) continue;
    p.fromBufferAttribute(position, i).applyMatrix4(undoGirth);
    p.y = Math.min(socket.neckWeldY, p.y);
    let closest = 0;
    let best = Infinity;
    for (const index of donors) {
      const d = q.fromBufferAttribute(source.position, index).distanceToSquared(p);
      if (d < best) {
        closest = index;
        best = d;
      }
    }
    // Reserve one of four bone slots for the portrait and keep the three
    // largest body contributions, normalized to the remaining weight.
    const slots = [0, 1, 2, 3].sort((a, b) => source.skinWeight.getComponent(closest, b) - source.skinWeight.getComponent(closest, a));
    const total = slots.slice(0, 3).reduce((sum, slot) => sum + source.skinWeight.getComponent(closest, slot), 0);
    if (!total) continue;
    weights.setX(i, face);
    for (let j = 0; j < 3; j++) {
      indices.setComponent(i, j + 1, source.skinIndex.getComponent(closest, slots[j]));
      weights.setComponent(i, j + 1, (1 - face) * source.skinWeight.getComponent(closest, slots[j]) / total);
    }
  }
  mesh.geometry.setAttribute('skinIndex', indices);
  mesh.geometry.setAttribute('skinWeight', weights);
  mesh.bind(skeleton, new Matrix4());
}
