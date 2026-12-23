import {
  BufferGeometry, CatmullRomCurve3, Color, DoubleSide, Float32BufferAttribute, Matrix4, MeshStandardMaterial,
  SkinnedMesh, TubeGeometry, Uint16BufferAttribute, Vector3,
} from 'three';
import type { Gender } from '../services/bodyProfile';

const PI = Math.PI;
const point = (x: number, y: number, z: number) => new Vector3(x, y, z);

// Longitudinal sections of the shoe last in millimetres. Each row gives the distance ahead of
// the ankle, the lateral offset, the half width and the height of the leather over the instep.
const last = [
  [-61, 0, 0, 23], [-58, 0, 18, 78], [-50, 0, 34, 101], [-32, -1, 45, 106],
  [0, -2, 49, 108], [35, 0, 49, 113], [55, 3, 49, 120], [78, 6, 51, 106],
  [112, 10, 57, 86], [144, 10, 58, 72], [171, 7, 55, 64], [195, 1, 48, 59],
  [213, -4, 36, 54], [224, -8, 20, 45], [228, -9, 0, 23],
];

function section(z: number) {
  let i = 1;
  while (i < last.length - 1 && z > last[i][0]) i++;
  const a = last[i - 1], b = last[i], p = last[Math.max(0, i - 2)], q = last[Math.min(last.length - 1, i + 1)];
  const span = b[0] - a[0];
  const t = (z - a[0]) / span;
  function sample(k: number) {
    const m = span * (b[k] - p[k]) / (b[0] - p[0]);
    const n = span * (q[k] - a[k]) / (q[0] - a[0]);
    return a[k] + t * (m + t * ((3 - 2*t) * (b[k] - a[k]) - (2 - t)*m - (1 - t)*n));
  }
  return { center: sample(1), width: sample(2), height: sample(3) };
}

const toeLift = (z: number) => 11 * Math.max(0, (z - 150) / 78) ** 2;

// u is the arc across the leather from the inside edge (-1) to the outside edge (1).
function leather(u: number, z: number, raised = 0) {
  const { center, width, height } = section(z);
  const a = u * PI / 2;
  const dome = Math.max(0, Math.cos(a)) ** 0.72;
  const toe = Math.max(0, (z - 177) / 51);
  // The quarter slips inside the heel counter, leaving a smooth uninterrupted back.
  const tuck = Math.max(0, Math.min(1, (32 - z) / 58));
  return point((center + (width + raised * (1 - toe)) * Math.sin(a)) * (1 - tuck * 0.21),
    23 + toeLift(z) + (height - 23 + raised * (1 - toe)) * dome, z + raised * toe + 18*tuck);
}

/** Build the upper, sole and trims in one indexed mesh, then mirror it for the other foot. */
function makeShoe() {
  const positions: Vector3[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const calf = 0xf3ebdb, suede = 0xd4c7b2, trim = 0xe7dcca, rubber = 0xf9f3e5;
  const seam = 0xa5957d, thread = 0xfff9e9, shadow = 0x746756;

  function patch(tint: number, cols: number, rows: number, sample: (u: number, v: number) => Vector3) {
    const color = new Color(tint);
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const id = positions.length;
        positions.push(sample(i / cols, j / rows));
        colors.push(color.r, color.g, color.b);
        if (i && j) indices.push(id - cols - 2, id - 1, id, id - cols - 2, id, id - cols - 1);
      }
    }
  }

  function piping(tint: number, radius: number, path: Vector3[], segments = 18, closed = false) {
    const tube = new TubeGeometry(new CatmullRomCurve3(path, closed), segments, radius, 6, closed);
    const color = new Color(tint);
    const start = positions.length;
    const pos = tube.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      positions.push(new Vector3().fromBufferAttribute(pos, i));
      colors.push(color.r, color.g, color.b);
    }
    for (const index of tube.index!.array) indices.push(start + index);
  }

  const path = (n: number, sample: (t: number) => Vector3) => Array.from({ length: n + 1 }, (_, i) => sample(i/n));
  function stitches(n: number, sample: (t: number) => Vector3) {
    for (let i = 0; i < n; i++) {
      piping(thread, 0.46, [sample(i/n), sample((i + 0.62)/n)], 1);
    }
  }

  // The heel and toe need more cross sections than the gently curved sides.
  const length = (v: number) => 83.5 - 144.5 * Math.cos(v * PI);
  patch(calf, 32, 54, (u, v) => leather(2*u - 1, length(v)));

  // Stacked rubber foxing, a recessed channel and a warm gum contact layer.
  const courses = [
    [0, 0.99, 0x8c7660], [2, 1.03, 0xb29a79], [5, 1.035, 0x987e60], [6, 1.045, rubber],
    [16, 1.04, rubber], [17, 1.02, 0xc2b59d], [18, 1.04, rubber], [23, 1.04, rubber],
    [25, 1.02, 0xddd2bf], [25, 0.97, 0xab9c82],
  ];
  function sole(u: number, v: number, scale: number, y: number) {
    const z = length(v);
    const { center, width } = section(z);
    return point(center + u * width * scale, toeLift(z) + y, 80 + (z - 80) * (1 + (scale - 1) * 0.4));
  }
  patch(0x937858, 1, 44, (u, v) => sole(2*u - 1, v, courses[0][1], 0));
  for (const side of [-1, 1]) {
    for (let i = 1; i < courses.length; i++) {
      patch(courses[i][2], 1, 44, (u, v) => {
        const [y, scale] = courses[i - 1 + u];
        return sole(side, v, scale, y);
      });
    }
  }

  // Cut leather toe guard and the curved heel counter.
  const cap = (u: number) => 179 - 45 * u*u;
  patch(trim, 32, 16, (u, v) => {
    const s = 2*u - 1;
    return leather(s, cap(s) + (228 - cap(s)) * (1 - (1-v)**2), 1.5);
  });
  const toeEdge = (t: number, shift: number) => leather(2*t - 1, cap(2*t - 1) + shift, 1.6);
  piping(seam, 0.56, path(32, t => toeEdge(t, 0)), 42);
  stitches(34, t => toeEdge(t, 3));
  // Two staggered rows of punched vents across the vamp.
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 7 - row; i++) {
      const arc = (i - 3 + row * 0.5) * 0.11;
      const z = 158 + row * 10 - 36*arc*arc;
      patch(seam, 8, 1, (u, v) => leather(arc + v*0.017*Math.cos(u*2*PI), z + v*1.5*Math.sin(u*2*PI), 0.6));
    }
  }

  // Padded collar and raised tongue. The dark edge provides contact shading at the ankle.
  function heel(a: number, t: number, trim = 0) {
    const r = 1 - (1-t)**3;
    return point(-2 + (43 + 8*r + trim) * Math.sin(a),
      24 + (1-t) * (75 + 12 * Math.cos(a) ** 2),
      6 + (52 + 16*r + trim) * Math.cos(a));
  }
  patch(trim, 44, 10, (u, v) => heel(2*PI*u, v));
  patch(suede, 30, 9, (u, v) => heel(PI + (2*u-1)*(0.77 + 0.88*v), v, 1.1));
  patch(0xb7a58d, 14, 5, (u, v) => heel(PI + (2*u-1)*0.51, 0.34*v, 2));
  stitches(10, t => heel(PI + (2*t-1)*0.46, 0.30, 2.3));
  const collar = path(32, t => heel(t*PI*2, 0)).slice(0, -1);
  piping(shadow, 5.3, collar, 40, true);
  piping(trim, 4.7, collar.map(p => p.clone().add(point(0, 2.8, 0))), 40, true);

  const tongue = (u: number, v: number) => leather(u * 0.36, 42 + 105*v + 4*u*u, 1.5 + 9*(1-v)**4);
  patch(0xe4d9c6, 14, 15, (u, v) => tongue(2*u - 1, v));
  piping(calf, 2.7, path(8, t => tongue(2*t - 1, 0)));
  patch(suede, 10, 3, (u, v) => tongue(1.3*u - 0.65, 0.04 + v*0.1).add(point(0, 1, 0)));

  // Quarter panels sweep up from the sole to a row of inset eyelets on either side.
  const eye = (s: number, row: number, lift: number) => leather(s * (0.32 - row * 0.017), 65 + row * 15, lift);
  for (const s of [-1, 1]) {
    const quarter = (u: number, v: number, rise: number) => {
      const arc = 0.235 - 0.08*v;
      const back = 51 - 75*u + 10*Math.sin(u*PI);
      const front = 151 - 37*Math.sin(u*PI*0.8);
      return leather(s * (arc + (1-arc)*u), back + v*(front-back), rise);
    };
    patch(trim, 12, 14, (u, v) => quarter(u, v, 2.4));
    piping(seam, 0.62, path(12, t => quarter(t, 1, 2.5)));
    stitches(16, t => quarter(t, 0.966, 2.75));
    for (let row = 0; row < 6; row++) {
      const rim = eye(s, row, 4.1);
      const loop = path(10, t => {
        const a = t * 2*PI;
        return rim.clone().add(point(3.2*Math.sin(a), -1.6*Math.cos(a) - s*1.1*Math.sin(a), 3.2*Math.cos(a)));
      }).slice(0, -1);
      piping(shadow, 1.4, loop, 10, true);
      if (row === 5) continue;
      const a = eye(s, row, 6.5), b = eye(-s, row+1, 6.5);
      const mid = leather(0, (a.z + b.z)/2, s === 1 ? 12 : 8);
      piping(thread, 2.35, [a, mid, b], 10);
    }
  }

  // Tied bow with asymmetrical loops, loose ends and small waxed tips.
  const knot = leather(0, 65, 14);
  const at = (x: number, y: number, z: number) => knot.clone().add(point(x, y, z));
  for (const s of [-1, 1]) {
    const k = s > 0 ? 1 : 0.85;
    piping(thread, 2.3, [eye(s, 0, 6), knot, at(23*s, 4, -5), at(43*k*s, -2, 1),
      at(37*k*s, -5, 11), at(19*s, -2, 11), knot]);
    const tip = at(s*44, -30, 30*k);
    piping(thread, 2.2, [knot, at(s*14, 4, 14), at(s*34, -9, 24*k), tip]);
    piping(seam, 1.8, [tip, at(s*46, -40, 32*k)], 2);
  }
  piping(calf, 4.5, [at(-3, 1, -3), at(0, 2, 1), at(3, 1, 4)], 5);
  return { positions, colors, indices };
}

/** Mount once on a freshly loaded mannequin, before caching clothing occlusion indices. */
export function createStudioSneakers(body: SkinnedMesh, gender: Gender) {
  const female = gender === 'female';
  const x = female ? 135 : 188, z = female ? -48 : -64;
  const yaw = female ? 0.18 : 0.30;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const shoe = makeShoe();
  const positions: number[] = [], indices: number[] = [], joints: number[] = [], weights: number[] = [];
  for (const side of [1, -1]) {
    const name = side > 0 ? 'FootL' : 'FootR';
    const joint = body.skeleton.bones.findIndex(b => b.name.replace('.', '') === name);
    if (joint < 0) throw new Error('Missing sneaker attachment bone ' + name);
    const start = positions.length / 3;
    for (const p of shoe.positions) {
      const width = p.x * (female ? 0.945 : 1);
      positions.push(side * (x + width*c + p.z*s) * 0.001, p.y * 0.001, (z + p.z*c - width*s) * 0.001);
      joints.push(joint, 0, 0, 0);
      weights.push(1, 0, 0, 0);
    }
    for (const index of shoe.indices) indices.push(start + index);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute([...shoe.colors, ...shoe.colors], 3));
  geometry.setAttribute('skinIndex', new Uint16BufferAttribute(joints, 4));
  geometry.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.61, side: DoubleSide });
  const shoes = new SkinnedMesh(geometry, material);
  shoes.name = 'Studio sneakers';
  shoes.frustumCulled = false;
  shoes.castShadow = shoes.receiveShadow = true;
  shoes.bind(body.skeleton, new Matrix4());
  geometry.addEventListener('dispose', () => material.dispose());

  // Remove skin inside the shoe permanently. Keep the ankle tucked below its padded rim
  // so bending a knee never exposes an open edge or lets the toes poke through.
  const skin = body.geometry.getAttribute('position');
  const source = body.geometry.index!.array;
  const visible: number[] = [];
  for (let i = 0; i < source.length; i += 3) {
    const a = source[i], b = source[i + 1], d = source[i + 2];
    if (Math.max(skin.getY(a), skin.getY(b), skin.getY(d)) > 0.080) visible.push(a, b, d);
  }
  body.geometry.setIndex(visible);
  return shoes;
}
