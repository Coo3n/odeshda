import { MathUtils, Vector3, type SkinnedMesh } from 'three';
import type { Category } from '../types';

export interface GarmentPanel {
  mesh: SkinnedMesh;
  pristinePos: Float32Array;
  /** Older single-surface garments identify sleeves by vertex instead of panel name. */
  fusedSleeves?: Int8Array;
}

// All distances are metres in the shared rest pose. The same skeleton then
// moves the body and its layers together for waist, hip and leg adjustments.
const { clamp, lerp, smoothstep } = MathUtils;
const LOW = 0.50;
const STEP = 0.010;
const ROWS = 81;
const N = 48;
const cos = Array.from({ length: N }, (_, i) => Math.cos(i * 2 * Math.PI / N));
const sin = Array.from({ length: N }, (_, i) => Math.sin(i * 2 * Math.PI / N));

function armWeight(mesh: SkinnedMesh, arms: boolean[], i: number) {
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  let weight = 0;
  for (let j = 0; j < 4; j++) {
    if (arms[skinIndex.getComponent(i, j)]) weight += skinWeight.getComponent(i, j);
  }
  return weight;
}

/** Measure the dressed figure in the relaxed stance, after applying the
 * profile to the skeleton. Each side needs room for the wrist and fingers.
 * The wider side determines a symmetric opening angle in degrees. */
export function standingArmSpread(body: SkinnedMesh, panels: GarmentPanel[], shoulderY: number) {
  const inside = new Float32Array(ROWS).fill(Infinity);
  const outside = new Float32Array(ROWS);
  const armBones = body.skeleton.bones.map(b => /Arm|Hand/.test(b.name));
  const point = new Vector3();
  for (const mesh of [body, ...panels.map(panel => panel.mesh)]) {
    const { position } = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i);
      if (y < 0.65 || y > 1 || Math.abs(position.getX(i)) < 0.12) continue;
      mesh.applyBoneTransform(i, point.fromBufferAttribute(position, i));
      if (point.y < 0.70 || point.y > 0.94) continue;
      const row = Math.round((point.y - LOW) / STEP);
      if (armWeight(mesh, armBones, i) > 0.5) inside[row] = Math.min(inside[row], Math.abs(point.x));
      else outside[row] = Math.max(outside[row], Math.abs(point.x));
    }
  }
  let slope = 0;
  for (let i = 1; i < ROWS - 1; i++) {
    const width = Math.max(outside[i - 1], outside[i], outside[i + 1]);
    const reach = shoulderY - (LOW + i * STEP);
    slope = Math.max(slope, (width + 0.014 - inside[i]) / reach);
  }
  return Math.min(9, MathUtils.radToDeg(Math.atan(slope)));
}

// The sleeve cap crosses the armhole. Measure the combined shoulder and
// chest in several directions so front and side views share the same fit.
class Shoulder {
  private readonly rows = Array.from({ length: 52 }, () => new Float32Array(N));

  add(x: number, y: number, z: number) {
    const row = Math.round((y - 1) / STEP);
    for (let i = row - 1; i <= row + 1; i++) {
      const bounds = this.rows[i];
      if (!bounds) continue;
      for (let j = 0; j < N; j++) {
        bounds[j] = Math.max(bounds[j], Math.abs(x) * cos[j] + z * sin[j]);
      }
    }
  }

  fit(x: number, y: number, z: number, ease: number) {
    const row = (y - 1) / STEP;
    const a = this.rows[Math.floor(row)], b = this.rows[Math.ceil(row)];
    let dx = 0, dz = 0, weight = 0;
    // Take up the surplus along the surface normal. Blend nearby normals
    // to avoid a ridge where the shoulder turns into the back or sleeve.
    for (let j = 0; j < N; j++) {
      if (cos[j] < 0) continue;
      const gap = Math.abs(x)*cos[j] + z*sin[j] - lerp(a[j], b[j], row % 1) - ease;
      if (gap <= 0) continue;
      const w = gap ** 3;
      dx -= Math.sign(x) * cos[j] * gap * w;
      dz -= sin[j] * gap * w;
      weight += w;
    }
    const front = smoothstep(z, -0.02, 0.05);
    const blend = smoothstep(y, 1.01, 1.16) * (1 - smoothstep(y, 1.43, 1.50))
      * smoothstep(Math.abs(x), lerp(0.10, 0.15, front), lerp(0.17, 0.19, front))
      * lerp(0.90, 0.52, front) / Math.max(weight, 1e-10);
    return { dx: dx * blend, dz: dz * blend };
  }
}

// Mirror the arms onto one side. Sample their actual width and depth at
// each height so a sleeve follows the bend of its own rig's elbow.
class ArmSections {
  private readonly rows = Array.from({ length: ROWS }, () =>
    ({ left: Infinity, right: -Infinity, back: Infinity, front: -Infinity }));
  hem = Infinity;

  add(x: number, y: number, z: number) {
    this.hem = Math.min(this.hem, y);
    const row = Math.round((y - 0.8) / STEP);
    for (let i = row - 1; i <= row + 1; i++) {
      const bounds = this.rows[i];
      if (!bounds) continue;
      bounds.left = Math.min(bounds.left, Math.abs(x));
      bounds.right = Math.max(bounds.right, Math.abs(x));
      bounds.back = Math.min(bounds.back, z);
      bounds.front = Math.max(bounds.front, z);
    }
  }

  at(y: number) {
    const row = (y - 0.8) / STEP;
    const a = this.rows[Math.floor(row)], b = this.rows[Math.ceil(row)];
    if (!a || !b || a.right <= a.left || b.right <= b.left) return;
    return {
      left: lerp(a.left, b.left, row % 1), right: lerp(a.right, b.right, row % 1),
      back: lerp(a.back, b.back, row % 1), front: lerp(a.front, b.front, row % 1),
    };
  }
}

/** Horizontal convex sections. Fabric spans the small hollows of the body.
 * Measure the farthest point along each normal, then intersect those planes
 * with radial lines. This also handles a skirt or two separate trouser legs. */
export class LayerContour {
  readonly arm = new ArmSections();
  shoulder?: Shoulder;
  private readonly radii = new Float32Array(ROWS * N);
  private first = ROWS;
  private last = -1;

  add(x: number, y: number, z: number) {
    const row = Math.round((y - LOW) / STEP);
    if (row < 0 || row >= ROWS) return;
    this.first = Math.min(row, this.first);
    this.last = Math.max(row, this.last);
    for (let j = 0; j < N; j++) {
      const k = row * N + j;
      this.radii[k] = Math.max(this.radii[k], x * cos[j] + z * sin[j]);
    }
  }

  finish() {
    // Bridge sparse rows, and smooth over a few cm so seams and individual
    // pleats don't leave sharp ridges in the garment on top.
    const extent = this.radii.slice();
    for (let row = this.first; row <= this.last; row++) {
      for (let j = 0; j < N; j++) {
        const k = row * N + j;
        extent[k] = Math.max(this.radii[k], this.radii[k - N] ?? 0, this.radii[k + N] ?? 0);
      }
    }
    for (let row = this.first; row <= this.last; row++) {
      for (let j = 0; j < N; j++) {
        let r = Infinity;
        for (let d = 1 - N / 4; d < N / 4; d++) {
          const k = row * N + (j + N + d) % N;
          const smoothed = (2 * extent[k] + (row > this.first ? extent[k - N] : extent[k])
            + (row < this.last ? extent[k + N] : extent[k])) / 4;
          r = Math.min(r, smoothed / cos[Math.abs(d)]);
        }
        this.radii[row * N + j] = r;
      }
    }
    return this;
  }

  radius(y: number, angle: number) {
    if (this.last < this.first) return 0;
    const row = clamp((y - LOW) / STEP, this.first, this.last);
    const a = (angle / (2 * Math.PI) + 1) * N;
    const i = Math.floor(a) % N, j = (i + 1) % N;
    const lo = Math.floor(row) * N, hi = Math.ceil(row) * N;
    return lerp(lerp(this.radii[lo + i], this.radii[lo + j], a % 1),
      lerp(this.radii[hi + i], this.radii[hi + j], a % 1), row % 1);
  }

  // Ease out of contact above the waistband and just below a shirt hem.
  clearance(y: number, angle: number, gap: number) {
    if (this.last < this.first) return 0;
    const outside = Math.max(0, y - LOW - this.last * STEP, LOW + this.first * STEP - y);
    return this.radius(y, angle) + gap - outside * (0.55 + 3 * outside);
  }
}

export function measureBodyContour(body: SkinnedMesh) {
  const shape = new LayerContour();
  shape.shoulder = new Shoulder();
  const { position } = body.geometry.attributes;
  const arms = body.skeleton.bones.map(b => /Arm|Hand/.test(b.name));
  for (let i = 0; i < position.count; i++) {
    const section = armWeight(body, arms, i) > 0.45 ? shape.arm : shape;
    section.add(position.getX(i), position.getY(i), position.getZ(i));
    if (position.getY(i) > 1) shape.shoulder.add(position.getX(i), position.getY(i), position.getZ(i));
  }
  return shape.finish();
}

export function fitGarmentLayer(category: Category, panels: GarmentPanel[], body: LayerContour, girth: number,
  bottoms?: LayerContour, top?: LayerContour) {
  const shell = new LayerContour();
  const outer = category === 'outerwear';
  const pants = category === 'bottoms';
  const hasSleeves = panels.some(({ mesh, fusedSleeves }) => fusedSleeves || /^(sleeve|cuff)/.test(mesh.name));
  for (const { mesh, pristinePos, fusedSleeves } of panels) {
    const { geometry, name } = mesh;
    const pos = geometry.getAttribute('position');
    const upper = name.startsWith('bodice') || (!pants && (!!fusedSleeves || panels.length === 1));
    const sleevePanel = /^(sleeve|cuff)/.test(name);
    const skirt = name === 'skirt';
    const waist = name === 'waistband' || name.startsWith('leg_') || skirt || (pants && panels.length === 1);
    if (!upper && !waist && !sleevePanel) continue;
    for (let i = 0; i < pos.count; i++) {
      const sleeve = sleevePanel || !!fusedSleeves?.[i];
      const bodice = upper && !sleeve;
      const x = pristinePos[3 * i], y = pristinePos[3 * i + 1], z = pristinePos[3 * i + 2];
      let dx = 0, dy = 0, dz = 0;
      const r = Math.hypot(x, z);
      if ((bodice || waist) && r > 0.02 && y < 1.25) {
        const angle = Math.atan2(z, x);
        const skin = body.radius(y, angle);
        // Keep the cut and folds of the original panels. Take up surplus
        // fabric around the waistband, fading into the chest and free hems.
        // The leg panels meet the waistband at 0.817 m. Keep their fit
        // identical there, then release the cloth gradually down the thigh.
        const lower = skirt ? smoothstep(y, 0.72, 0.94) :
          pants ? smoothstep(y, 0.62, 0.80) : smoothstep(y, 0.70, 0.81);
        const adjust = lower * (1 - smoothstep(y, 1.135, 1.25));
        const ease = (pants ? 0.006 : outer ? 0.015 : 0.007) / girth;
        const excess = clamp((r - skin - ease) * (pants ? 0.77 : 0.56), 0, pants ? 0.025 : outer ? 0.022 : 0.014);
        let target = r - adjust * excess;
        const gap = (outer ? 0.007 : 0.004) / girth;
        if (bottoms) target = Math.max(target, bottoms.clearance(y, angle, gap));
        if (top) target = Math.max(target, top.clearance(y, angle, gap));
        const scale = (target / r - 1) * (1 - smoothstep(y, 1.17, 1.25));
        dx = x * scale;
        dz = z * scale;
      }
      if (hasSleeves && (sleeve || (bodice && y > 1.17))) {
        // At the armhole the two panels share a seam. Blend both into
        // exactly the same fit before reaching its lowest stitch.
        const join = smoothstep(y, 1.17, 1.25);
        // The chest projects in front of the upper arm. Keep sleeve
        // taper outside the front panel even where their heights overlap.
        const edge = lerp(0.10, 0.16, smoothstep(z, -0.02, 0.04));
        const arm = lerp(sleeve ? 1 : 0, smoothstep(Math.abs(x), edge, edge + 0.08), join);
        const bounds = body.arm.at(y);
        if (bounds) {
          const ease = (outer ? 0.010 : 0.005) / girth;
          const taper = arm * smoothstep(y, 0.92, 1.08) * (1 - smoothstep(y, 1.29, 1.43));
          const takeIn = (v: number, lo: number, hi: number) =>
            clamp((clamp(v, lo - ease, hi + ease) - v) * 0.60, -0.024, 0.024);
          dx += Math.sign(x) * taper * takeIn(Math.abs(x), bounds.left, bounds.right);
          dz += taper * takeIn(z, bounds.back, bounds.front);
        }
        if (outer && top) {
          // Lift the outer shoulder over the shirt at the top of the
          // seam, where moving out horizontally alone leaves a gap.
          const cap = smoothstep(y, 1.36, 1.46);
          dx += join * x * lerp(0.047, 0.029, arm);
          dy += cap * smoothstep(Math.abs(x), 0.05, 0.12) * 0.005;
          dz += join * z * lerp(0.09, z > 0 ? 0.09 : 0, arm);
          const inner = top.arm.at(y);
          if (inner) {
            const overlap = arm * smoothstep(y, top.arm.hem - 0.015, top.arm.hem + 0.025);
            dx += overlap * (x - Math.sign(x) * (inner.left + inner.right) / 2) * 0.065;
            dz += overlap * (z - (inner.back + inner.front) / 2) * 0.065;
            // A folded underarm can bulge behind the elbow. Ease this
            // edge towards the back of the inner sleeve.
            const underarm = smoothstep(y, 1.14, 1.25) * (1 - smoothstep(y, 1.25, 1.36));
            const surplus = Math.max(0, inner.back - 0.013 - z - dz);
            dz += underarm * smoothstep(Math.abs(x), 0.105, 0.145) * surplus * 0.58;
          }
        }
        if (body.shoulder && y > 1.01 && y < 1.50) {
          // Keep the outside of a layered sleeve clear of shirt folds.
          const extra = outer && top ? 0.005 * smoothstep(z, -0.02, 0.04) : 0;
          const fit = body.shoulder.fit(x + dx, y, z + dz, (outer ? 0.013 + extra : 0.004) / girth);
          dx += fit.dx;
          dz += fit.dz;
        }
      }
      pos.setXYZ(i, x + dx, y + dy, z + dz);
      if (sleeve) shell.arm.add(x + dx, y + dy, z + dz);
      else shell.add(x + dx, y + dy, z + dz);
    }
    pos.needsUpdate = true;
    geometry.computeVertexNormals();
  }
  return shell.finish();
}
