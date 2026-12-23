// Одежда на человеке: где верх, где низ, какой длины рукава, и как ткань лежит вдоль рук и ног.

import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { clamp, keepLarge, lerp, patch, smoothMask, type Pixels, type Point } from './pixels';
import type { Cloth, Shape } from './texture';

export interface Found {
  slot: 'tops' | 'bottoms';
  shape: Shape;
  mask: Uint8Array;
  cloth: Cloth;
}

interface Arm {
  /** Плечо, локоть, кисть. */
  line: Point[];
  /** Доля длины руки, которую закрывает рукав. */
  covered: number;
}

const length = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const between = (a: Point, b: Point, t: number): Point => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });

function pointOn(line: Point[], t: number) {
  const lengths = line.slice(1).map((p, i) => length(line[i], p));
  let rest = t * lengths.reduce((a, b) => a + b, 0);
  let i = 0;
  while (i < lengths.length - 1 && rest > lengths[i]) rest -= lengths[i++];
  const step = lengths[i] || 1;
  const a = line[i], b = line[i + 1];
  return { ...between(a, b, rest / step), dx: (b.x - a.x) / step, dy: (b.y - a.y) / step };
}

const chroma = (r: number, g: number, b: number) => ({
  l: 0.299 * r + 0.587 * g + 0.114 * b,
  cb: -0.169 * r - 0.331 * g + 0.5 * b,
  cr: 0.5 * r - 0.419 * g - 0.081 * b,
});

/** Общее правило для любой кожи: тёплый цвет средней насыщенности. */
const looksLikeSkin = (r: number, g: number, b: number) => {
  const c = chroma(r, g, b);
  return c.l > 30 && c.cr > 6 && c.cr < 46 && c.cb < -3 && c.cb > -48 && r > g && g > b * 0.88;
};

/**
 * Маска кожи. Тон берём с лица, рук и ног этого же человека: свет на них разный.
 * Кожей считаются только пятна, которые связаны с телом, поэтому розовая футболка целиком в кожу не попадает.
 */
function findSkin(image: Pixels, person: Uint8Array, face: Point[], limbs: Point[], size: number) {
  const { width: w, height: h, data } = image;
  const tones: { l: number; cb: number; cr: number }[] = [];
  const faces = face.map(p => patch(image, p.x, p.y, size, person)).filter(c => c !== null).filter(c => looksLikeSkin(c.r, c.g, c.b));
  if (faces.length) {
    faces.sort((a, b) => a.r + a.g + a.b - b.r - b.g - b.b);
    const c = faces[faces.length >> 1];
    tones.push(chroma(c.r, c.g, c.b));
  }
  for (const p of limbs) {
    const c = patch(image, p.x, p.y, size, person);
    if (!c || !looksLikeSkin(c.r, c.g, c.b)) continue;
    const tone = chroma(c.r, c.g, c.b);
    // Рука или нога должна быть похожа на лицо, иначе это бежевая ткань.
    if (tones[0] && faces.length && Math.abs(Math.atan2(tone.cb, tone.cr) - Math.atan2(tones[0].cb, tones[0].cr)) > 0.42) continue;
    tones.push(tone);
  }
  const matches = (k: number) => {
    const c = chroma(data[k], data[k + 1], data[k + 2]);
    return tones.some(tone => {
      const scale = clamp(c.l / tone.l, 0.4, 1.4);
      const full = Math.hypot(tone.cb, tone.cr) * scale;
      // Чёрная и серая ткань почти бесцветная, а кожа даже в тени остаётся тёплой.
      return Math.hypot(c.cb, c.cr) > Math.max(5, full * 0.5) && c.l > tone.l * 0.35 && c.l < tone.l * 1.6 && Math.hypot(c.cb - tone.cb * scale, c.cr - tone.cr * scale) < 5 + 0.3 * Math.hypot(tone.cb, tone.cr);
    });
  };
  let skin: Uint8Array = new Uint8Array(w * h);
  for (let k = 0; k < w * h; k++) {
    skin[k] = person[k] && (tones.length ? matches(4 * k) : looksLikeSkin(data[4 * k], data[4 * k + 1], data[4 * k + 2])) ? 1 : 0;
  }
  skin = smoothMask(skin, w, h, Math.max(1, Math.round(size * 0.5)));
  const linked = new Uint8Array(w * h);
  const queue: number[] = [];
  const seed = (p: Point) => {
    const radius = Math.round(size * 1.6);
    for (let y = Math.round(p.y) - radius; y <= p.y + radius; y++) {
      for (let x = Math.round(p.x) - radius; x <= p.x + radius; x++) {
        const k = y * w + x;
        if (x < 0 || y < 0 || x >= w || y >= h || !skin[k] || linked[k]) continue;
        linked[k] = 1;
        queue.push(k);
      }
    }
  };
  [...face, ...limbs].forEach(seed);
  while (queue.length) {
    const k = queue.pop()!;
    const x = k % w;
    for (const next of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w]) {
      if (next < 0 || next >= w * h || !skin[next] || linked[next]) continue;
      linked[next] = 1;
      queue.push(next);
    }
  }
  return { skin: linked, matches: (x: number, y: number) => {
    const c = patch(image, x, y, size, person);
    return c !== null && skin[Math.round(y) * w + Math.round(x)] === 1;
  } };
}

export function readWorn(image: Pixels, points: NormalizedLandmark[], body: { width: number; height: number; data: Float32Array }): Found[] {
  const { width: w, height: h } = image;
  const p = (i: number): Point => ({ x: points[i].x * w, y: points[i].y * h });

  let person: Uint8Array = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = Math.min(body.height - 1, Math.floor(((y + 0.5) / h) * body.height)) * body.width;
    for (let x = 0; x < w; x++) person[y * w + x] = body.data[row + Math.min(body.width - 1, Math.floor(((x + 0.5) / w) * body.width))] > 0.5 ? 1 : 0;
  }
  person = keepLarge(person, w, h, 0.2);

  // «Левое» и «правое» здесь по фото, а не по человеку.
  const pair = (a: number, b: number): [Point, Point] => (p(11).x <= p(12).x ? [p(a), p(b)] : [p(b), p(a)]);
  const shoulders = pair(11, 12);
  const hips = pair(23, 24);
  const neck = between(shoulders[0], shoulders[1], 0.5);
  const waist = between(hips[0], hips[1], 0.5);
  const torso = Math.max(20, waist.y - neck.y);
  const broad = Math.max(length(shoulders[0], shoulders[1]), torso * 0.45);

  const face = (points[0].visibility ?? 1) > 0.5
    ? [p(0), between(p(0), p(7), 0.45), between(p(0), p(8), 0.45), between(p(9), p(7), 0.4), between(p(10), p(8), 0.4)]
    : [];
  const along = (a: Point, b: Point, ...shares: number[]) => shares.map(t => between(a, b, t));
  const limbs = [
    ...[15, 16, 17, 18, 19, 20, 21, 22].map(p),
    ...along(p(11), p(13), 0.35, 0.7, 1), ...along(p(12), p(14), 0.35, 0.7, 1),
    ...along(p(13), p(15), 0.4, 0.8), ...along(p(14), p(16), 0.4, 0.8),
    ...along(p(23), p(25), 0.6, 0.85, 1), ...along(p(24), p(26), 0.6, 0.85, 1),
    ...along(p(25), p(27), 0.35, 0.7), ...along(p(26), p(28), 0.35, 0.7),
  ];
  const { skin, matches } = findSkin(image, person, face, limbs, Math.max(3, broad * 0.03));
  // Вещь телесного или розового цвета: на груди её от кожи по цвету не отличить. Там убираем только кисти рук.
  let alike = 0, probes = 0;
  for (const t of [0.35, 0.45, 0.55, 0.65, 0.75]) {
    for (const d of [-0.2, 0, 0.2]) {
      const x = lerp(neck.x, waist.x, t) + d * broad, y = neck.y + t * torso;
      if (y >= h) continue;
      probes++;
      alike += matches(x, y) ? 1 : 0;
    }
  }
  if (alike > probes * 0.4) {
    // Предплечья и кисти перед торсом остаются кожей.
    const arms = [[13, 15, 19], [14, 16, 20]].flatMap(([a, b, c]) => [[p(a), p(b)], [p(b), p(c)]]);
    const onArm = (x: number, y: number) => arms.some(([a, b]) => {
      const t = clamp(((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / Math.max(1, (b.x - a.x) ** 2 + (b.y - a.y) ** 2), 0, 1);
      return Math.hypot(x - lerp(a.x, b.x, t), y - lerp(a.y, b.y, t)) < broad * 0.14;
    });
    for (let y = Math.max(0, Math.round(neck.y + torso * 0.08)); y < Math.min(h, neck.y + torso * 1.3); y++) {
      const t = (y - neck.y) / torso;
      const half = lerp(broad * 0.5, Math.max(length(hips[0], hips[1]) * 0.86, broad * 0.46), clamp(t, 0, 1)) * lerp(0.86, 1, clamp(t / 0.4, 0, 1));
      // Вырез у шеи остаётся кожей.
      const collar = broad * 0.24 * (1 - (t - 0.08) / 0.16);
      for (let x = Math.max(0, Math.round(lerp(neck.x, waist.x, t) - half)); x < Math.min(w, lerp(neck.x, waist.x, t) + half); x++) {
        if (Math.abs(x - lerp(neck.x, waist.x, t)) < collar) continue;
        if (onArm(x, y)) continue;
        skin[y * w + x] = 0;
      }
    }
  }
  let cloth: Uint8Array = person.map((v, k) => (v && !skin[k] ? 1 : 0));
  cloth = smoothMask(cloth, w, h, Math.max(1, Math.round(broad * 0.012)));

  const clothAt = (x: number, y: number) => {
    const i = Math.round(x), j = Math.round(y);
    return i >= 0 && j >= 0 && i < w && j < h && cloth[j * w + i] === 1;
  };
  const inPhoto = (q: Point) => q.x >= 0 && q.y >= 0 && q.x < w && q.y < h;

  // Рукав кончается там, где дальше по руке идёт кожа.
  const covered = (line: Point[]) => {
    let last = 0;
    const steps = 24;
    let known = 0;
    for (let i = 0; i <= steps; i++) {
      const q = pointOn(line, i / steps);
      if (!inPhoto(q)) break;
      known = i / steps;
      let hits = 0;
      const r = broad * 0.05;
      for (const d of [-r, -r / 2, 0, r / 2, r]) hits += clothAt(q.x - q.dy * d, q.y + q.dx * d) ? 1 : 0;
      if (hits >= 3) last = i / steps;
      else if (i / steps - last > 0.16) return last;
    }
    // Рука уходит за край фото: рукав скорее всего длинный.
    return known < 0.95 && last > known - 0.1 ? 1 : last;
  };
  const elbows = pair(13, 14), wrists = pair(15, 16);
  const arms: Arm[] = [0, 1].map(i => {
    const line = [shoulders[i], elbows[i], wrists[i]];
    return { line, covered: covered(line) };
  });
  const sleeve = Math.max(...arms.map(a => a.covered));
  const topShape: Shape = sleeve < 0.14 ? 'tank' : sleeve < 0.66 ? 'tee' : 'longsleeve';

  // Граница верха и низа: строка, на которой сильнее всего меняется цвет одежды.
  const centre = (y: number) => lerp(neck.x, waist.x, (y - neck.y) / torso);
  const rows: { y: number; c: number[]; n: number }[] = [];
  const from = Math.round(neck.y + torso * 0.42), to = Math.min(h - 1, Math.round(neck.y + torso * 1.75));
  for (let y = from; y <= to; y += 2) {
    const c = [0, 0, 0];
    let n = 0;
    for (let i = -12; i <= 12; i++) {
      const x = Math.round(centre(y) + (i / 12) * broad * 0.38);
      if (!clothAt(x, y)) continue;
      const k = 4 * (y * w + x);
      for (let j = 0; j < 3; j++) c[j] += image.data[k + j];
      n++;
    }
    if (n > 3) rows.push({ y, c: c.map(v => v / n), n });
  }
  let hem = neck.y + torso * 1.12;
  let contrast = 0;
  const total = [0, 1, 2].map(j => rows.reduce((s, r) => s + r.c[j], 0));
  const sum = [0, 0, 0];
  rows.forEach((row, i) => {
    for (let j = 0; j < 3; j++) sum[j] += row.c[j];
    const a = i + 1, b = rows.length - a;
    if (row.y < neck.y + torso * 0.6 || b < 4) return;
    const gap = Math.hypot(...[0, 1, 2].map(j => sum[j] / a - (total[j] - sum[j]) / b));
    const score = gap * Math.sqrt((a * b) / (rows.length * rows.length)) * 2;
    if (score > contrast) {
      contrast = score;
      if (score > 11) hem = row.y;
    }
  });
  hem = Math.min(hem, h - 1);

  const topLine = neck.y - broad * 0.2;
  const found: Found[] = [];
  const spread = (t: number) => lerp(broad * 0.5, Math.max(length(hips[0], hips[1]) * 0.86, broad * 0.46), clamp(t, 0, 1));

  /** Половина ширины торса в строке y в одну сторону: до края одежды, но без руки. */
  const halfAt = (side: number, y: number) => {
    const t = (y - neck.y) / torso;
    const limit = spread(t) * 1.08;
    const x0 = centre(y);
    let last = 0;
    for (let d = 0; d <= limit; d += 2) if (clothAt(x0 + side * d, y)) last = d;
    return Math.max(last, limit * 0.72);
  };
  const profile = (y0: number, y1: number) => {
    const n = 48;
    const raw = [-1, 1].map(side => Array.from({ length: n + 1 }, (_, i) => halfAt(side, lerp(y0, y1, i / n))));
    const smooth = raw.map(list => list.map((_, i) => {
      const near = list.slice(Math.max(0, i - 3), i + 4);
      return near.reduce((a, b) => a + b, 0) / near.length;
    }));
    return (side: number, t: number) => {
      const x = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(x));
      const list = smooth[side < 0 ? 0 : 1];
      return lerp(list[i], list[i + 1], x - i);
    };
  };

  // Ширина рукава или штанины поперёк линии кости.
  const across = (q: { x: number; y: number; dx: number; dy: number }, sign: number, limit: number) => {
    let last = 0;
    for (let d = 0; d <= limit; d += 1.5) {
      if (clothAt(q.x - q.dy * d * sign, q.y + q.dx * d * sign)) last = d;
      else if (d - last > limit * 0.25) break;
    }
    return last;
  };
  const tube = (line: Point[], side: number, end: number, limits: [number, number]) => {
    const n = 40;
    const edges = Array.from({ length: n + 1 }, (_, i) => {
      const q = pointOn(line, (i / n) * end);
      // Нормаль (-dy, dx) у линии, идущей вниз, смотрит влево на фото.
      const limit = lerp(limits[0], limits[1], i / n);
      return { q, out: Math.max(across(q, side < 0 ? 1 : -1, limit), limit * 0.45), inn: Math.max(across(q, side < 0 ? -1 : 1, limit * 0.8), limit * 0.35) };
    });
    const soft = edges.map((e, i) => {
      const near = edges.slice(Math.max(0, i - 3), i + 4);
      return { q: e.q, out: near.reduce((s, x) => s + x.out, 0) / near.length, inn: near.reduce((s, x) => s + x.inn, 0) / near.length };
    });
    // Дальше края фото ткани не видно: повторяем видимую часть в обратную сторону.
    let visible = n;
    while (visible > 8 && !inPhoto(soft[visible].q)) visible--;
    const shortest = visible * 0.45;
    return (along: number, acrossShare: number): Point => {
      let i = clamp(along, 0, 1) * n;
      if (i > visible) {
        const wave = (i - visible) % (2 * (visible - shortest));
        i = wave < visible - shortest ? visible - wave : 2 * shortest - visible + wave;
      }
      const a = soft[Math.floor(i)], b = soft[Math.min(n, Math.floor(i) + 1)], f = i - Math.floor(i);
      const d = lerp(-lerp(a.inn, b.inn, f), lerp(a.out, b.out, f), 0.04 + 0.9 * acrossShare) * (side < 0 ? 1 : -1);
      return { x: lerp(a.q.x, b.q.x, f) - a.q.dy * d, y: lerp(a.q.y, b.q.y, f) + a.q.dx * d };
    };
  };

  // Верх
  const topMask = new Uint8Array(w * h);
  const headRadius = broad * 0.42;
  const nose = p(0);
  // На самой границе пиксели смешанные, их не берём.
  const trim = Math.max(2, broad * 0.02);
  for (let y = Math.max(0, Math.floor(topLine)); y <= hem - trim; y++) {
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (cloth[k] && !(y < neck.y && face.length && Math.hypot(x - nose.x, y - nose.y) < headRadius)) topMask[k] = 1;
    }
  }
  // Рукава могут быть ниже края майки: вдоль рук берём ткань до манжеты.
  for (const arm of arms) {
    if (arm.covered < 0.5) continue;
    for (let i = 0; i <= 200; i++) {
      const q = pointOn(arm.line, (i / 200) * arm.covered);
      if (q.y < hem) continue;
      const r = broad * 0.13;
      for (let d = -r; d <= r; d++) {
        const x = Math.round(q.x - q.dy * d), y = Math.round(q.y + q.dx * d);
        for (const k of [y * w + x, y * w + x + 1]) if (inPhoto({ x, y }) && cloth[k]) topMask[k] = 1;
      }
    }
  }
  const top = keepLarge(topMask, w, h, 0.06);
  if (top.reduce((a, b) => a + b, 0) > w * h * 0.012) {
    const y0 = topLine + broad * 0.05;
    const half = profile(y0, hem);
    const sleeves = topShape === 'tank' ? undefined : arms.map((arm, i) => {
      // Чуть выше сустава начинается плечевой шов.
      const start = { x: arm.line[0].x, y: arm.line[0].y - broad * 0.08 };
      return tube([start, ...arm.line.slice(1)], i === 0 ? -1 : 1, Math.max(0.2, arm.covered), [broad * 0.2, broad * (topShape === 'tee' ? 0.2 : 0.13)]);
    });
    found.push({
      slot: 'tops',
      shape: topShape,
      mask: top,
      cloth: {
        body: (along, s) => {
          const y = lerp(y0, hem - trim * 1.5, along);
          return { x: centre(y) + s * half(s, along) * 0.96, y };
        },
        sleeve: sleeves && ((side, along, s) => sleeves[side < 0 ? 0 : 1](along, s)),
      },
    });
  }

  // Низ
  const knees = pair(25, 26), ankles = pair(27, 28);
  const legs = [0, 1].map(i => [{ x: hips[i].x, y: Math.max(hips[i].y, hem) }, knees[i], ankles[i]]);
  const legCovered = Math.max(...legs.map(covered));
  const visibleBottom = Math.min(h, ankles[0].y) - hem;
  const bottomMask = new Uint8Array(w * h);
  // Предплечье и кисть у бедра к штанам не относятся.
  const nearArm = (x: number, y: number) => [0, 1].some(i => {
    const a = elbows[i], b = { x: wrists[i].x + (wrists[i].x - elbows[i].x) * 0.35, y: wrists[i].y + (wrists[i].y - elbows[i].y) * 0.35 };
    const t = clamp(((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / Math.max(1, (b.x - a.x) ** 2 + (b.y - a.y) ** 2), 0, 1);
    return Math.hypot(x - lerp(a.x, b.x, t), y - lerp(a.y, b.y, t)) < broad * 0.13;
  });
  const floor = Math.min(h - 1, Math.max(ankles[0].y, ankles[1].y) - broad * 0.02);
  const reach = Math.max(length(hips[0], hips[1]), broad * 0.7);
  for (let y = Math.ceil(hem + trim); y <= floor; y++) {
    for (let x = 0; x < w; x++) {
      const k = y * w + x;
      if (cloth[k] && !top[k] && !nearArm(x, y) && x > Math.min(hips[0].x, knees[0].x) - reach * 0.6 && x < Math.max(hips[1].x, knees[1].x) + reach * 0.6) bottomMask[k] = 1;
    }
  }
  const bottom = keepLarge(bottomMask, w, h, 0.12);
  if (visibleBottom > torso * 0.3 && bottom.reduce((a, b) => a + b, 0) > w * h * 0.012) {
    const short = legCovered < 0.62;
    const crotch = hem + (Math.min(knees[0].y, knees[1].y) - hem) * 0.32;
    const between2 = Math.round((knees[0].x + knees[1].x + hips[0].x + hips[1].x) / 4);
    let joined = 0, checked = 0;
    const end = pointOn(legs[0], legCovered).y;
    for (let y = Math.round(lerp(crotch, end, 0.45)); y < Math.min(h, end - 4); y += 2, checked++) joined += clothAt(between2, y) ? 1 : 0;
    const shape: Shape = short ? (checked > 3 && joined / checked > 0.8 ? 'skirt' : 'shorts') : 'trousers';
    const last = shape === 'trousers' ? ankles[0].y : end;
    const half = (() => {
      const limitAt = (y: number) => reach * lerp(0.72, 0.95, clamp((y - hem) / Math.max(1, crotch - hem), 0, 1));
      return (side: number, y: number) => {
        const x0 = waist.x;
        let far = 0;
        for (let d = 0; d <= limitAt(y); d += 2) if (clothAt(x0 + side * d, y)) far = d;
        return Math.max(far, reach * 0.42);
      };
    })();
    const tubes = legs.map((line, i) => tube([{ x: line[0].x, y: lerp(hem, crotch, 0.6) }, line[1], line[2]], i === 0 ? -1 : 1, shape === 'trousers' ? 1 : Math.max(0.25, legCovered), [reach * 0.42, reach * 0.3]));
    found.push({
      slot: 'bottoms',
      shape,
      mask: bottom,
      cloth: {
        body: (along, s) => {
          const y = shape === 'skirt' ? lerp(hem + trim * 1.6, last - trim * 1.5, along) : lerp(hem + trim * 1.6, crotch, along / 0.25);
          return { x: waist.x + s * half(s, y) * 0.95, y };
        },
        leg: shape === 'skirt' ? undefined : (side, along, s) => tubes[side < 0 ? 0 : 1](clamp((along - 0.24) / 0.76, 0, 1), s),
      },
    });
  }
  return found;
}
