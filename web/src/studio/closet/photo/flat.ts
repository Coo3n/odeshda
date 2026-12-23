// Вещь отдельно, без человека: отделяем её от фона и меряем силуэт по строкам.

import { clamp, keepLarge, lerp, smoothMask, type Pixels } from './pixels';
import type { Cloth, Shape } from './texture';

export function cutFromBackground(image: Pixels): Uint8Array | null {
  const { width: w, height: h, data } = image;
  let clear = 0;
  for (let k = 0; k < w * h; k++) if (data[4 * k + 3] < 128) clear++;
  if (clear > w * h * 0.03) {
    const mask = new Uint8Array(w * h);
    for (let k = 0; k < w * h; k++) mask[k] = data[4 * k + 3] >= 128 ? 1 : 0;
    return keepLarge(mask, w, h, 0.3);
  }
  // Идём от краёв внутрь, пока цвет похож на фон и меняется плавно. Белый принт внутри вещи так не теряется.
  const outside = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let tail = 0;
  const border: number[] = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) border.push(y * w, y * w + w - 1);
  const channel = (j: number) => {
    const values = border.map(k => data[4 * k + j]).sort((a, b) => a - b);
    return values[values.length >> 1];
  };
  const back = [channel(0), channel(1), channel(2)];
  const far = (k: number) => Math.max(Math.abs(data[4 * k] - back[0]), Math.abs(data[4 * k + 1] - back[1]), Math.abs(data[4 * k + 2] - back[2]));
  const spread = border.map(far).sort((a, b) => a - b)[Math.floor(border.length * 0.8)];
  // На ровном студийном фоне порог маленький: белая футболка отличается от него всего на несколько единиц.
  const limit = clamp(spread * 1.6 + 3, 4, 46);
  for (const k of border) {
    if (!outside[k] && far(k) < limit * 1.3) {
      outside[k] = 1;
      queue[tail++] = k;
    }
  }
  for (let head = 0; head < tail; head++) {
    const k = queue[head], x = k % w;
    for (const next of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w]) {
      if (next < 0 || next >= w * h || outside[next]) continue;
      const step = Math.max(Math.abs(data[4 * k] - data[4 * next]), Math.abs(data[4 * k + 1] - data[4 * next + 1]), Math.abs(data[4 * k + 2] - data[4 * next + 2]));
      if (far(next) > limit || step > 3 + spread) continue;
      outside[next] = 1;
      queue[tail++] = next;
    }
  }
  const mask = keepLarge(smoothMask(outside.map(v => 1 - v), w, h, 2), w, h, 0.3);
  const share = mask.reduce((a, b) => a + b, 0) / (w * h);
  return share > 0.05 && share < 0.93 ? mask : null;
}

/** Штаны и шорты: снизу две штанины, а сверху нет рукавов по бокам от торса. */
export function looksLikeBottoms(mask: Uint8Array, w: number, h: number) {
  const rows: number[] = [];
  let left = w, right = 0;
  for (let k = 0; k < mask.length; k++) {
    if (!mask[k]) continue;
    left = Math.min(left, k % w);
    right = Math.max(right, k % w);
  }
  for (let y = 0; y < h; y++) {
    let count = 0, start = -1;
    for (let x = 0; x <= w; x++) {
      const on = x < w && mask[y * w + x] === 1;
      if (on && start < 0) start = x;
      if (!on && start >= 0) {
        if (x - start > (right - left) * 0.05) count++;
        start = -1;
      }
    }
    if (count) rows.push(count);
  }
  const share = (from: number, to: number, test: (n: number) => boolean) => {
    const part = rows.slice(Math.floor(rows.length * from), Math.floor(rows.length * to));
    return part.filter(test).length / Math.max(1, part.length);
  };
  return share(0.62, 0.95, n => n === 2) > 0.7 && share(0, 0.25, n => n === 1) > 0.6 && share(0, 1, n => n >= 3) < 0.05;
}

export function readFlat(image: Pixels, mask: Uint8Array, bottoms: boolean): { shape: Shape; cloth: Cloth } {
  const { width: w, height: h } = image;
  let x0 = w, x1 = 0, y0 = h, y1 = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  const wide = x1 - x0 + 1, tall = y1 - y0 + 1;
  // Непрозрачные отрезки каждой строки, без тонких ниток.
  const runs = Array.from({ length: tall }, (_, i) => {
    const row = (y0 + i) * w;
    const list: [number, number][] = [];
    let start = -1;
    for (let x = x0; x <= x1 + 1; x++) {
      const on = x <= x1 && mask[row + x] === 1;
      if (on && start < 0) start = x;
      if (!on && start >= 0) {
        if (x - start > wide * 0.03) list.push([start, x - 1]);
        start = -1;
      }
    }
    return list;
  });
  const row = (t: number) => {
    let i = Math.round(clamp(t, 0, 1) * (tall - 1));
    while (i > 0 && !runs[i].length) i--;
    return runs[i].length ? runs[i] : ([[x0, x1]] as [number, number][]);
  };
  const y = (t: number) => y0 + clamp(t, 0, 1) * (tall - 1);
  const edge = (list: [number, number][]) => [list[0][0], list[list.length - 1][1]] as const;

  if (bottoms) {
    let two = 0;
    for (let t = 0.6; t < 0.92; t += 0.02) two += row(t).length >= 2 ? 1 : 0;
    const shape: Shape = two < 5 ? 'skirt' : tall / wide < 1.24 ? 'shorts' : 'trousers';
    return {
      shape,
      cloth: {
        body: (along, s) => {
          const [a, b] = edge(row(along));
          return { x: lerp(a, b, 0.5 + s * 0.48), y: y(along) };
        },
        leg: shape === 'skirt' ? undefined : (side, along, s) => {
          const list = row(along);
          const [a, b] = edge(list);
          const middle = (a + b) / 2;
          const inner = list.length >= 2 ? (side < 0 ? list[0][1] : list[list.length - 1][0]) : middle;
          return { x: lerp(inner, side < 0 ? a : b, 0.03 + s * 0.93), y: y(along) };
        },
      },
    };
  }

  // Строки, где видны три отрезка: рукав, торс, рукав.
  const middle = (x0 + x1) / 2;
  const split: number[] = [];
  const centre = runs.map((list, i) => {
    const run = list.find(([a, b]) => a <= middle && b >= middle);
    if (run && list.length >= 3 && run[1] - run[0] > wide * 0.2) split.push(i);
    return run;
  });
  const hem = Math.max(0.5, (centre.reduce((last, run, i) => (run ? i : last), 0) + 1) / tall);
  const hasSplit = split.length > tall * 0.035;
  // Рукав кончается там, где кончается первый сплошной участок. Ниже бывают разрезы и завязки.
  let last = split[0] ?? 0;
  for (const i of split) {
    if (i - last > tall * 0.04 && last - split[0] > tall * 0.03) break;
    last = i;
  }
  const cuff = hasSplit ? (last + 1) / tall : 1;
  const widthAt = (t: number) => {
    const [a, b] = edge(row(t));
    return b - a;
  };
  const upper = Math.max(...[0.15, 0.2, 0.25, 0.3, 0.35, 0.4].map(widthAt));
  const shape: Shape = hasSplit ? (cuff > 0.7 ? 'longsleeve' : 'tee') : upper > widthAt(0.62) * 1.18 ? 'tee' : 'tank';
  // Там, где рукав ещё не отделился, ширину торса держим по ближайшей строке ниже.
  const lower = hasSplit ? split[Math.floor(split.length * 0.15)] : Math.round(tall * 0.62);
  const torso = (t: number): [number, number] => {
    const i = Math.round(clamp(t, 0, 1) * (tall - 1));
    if (shape === 'tank') return edge(row(t)) as [number, number];
    const run = centre[Math.max(i, lower)] ?? centre[lower] ?? [x0, x1];
    return run;
  };
  const end = shape === 'tee' ? (hasSplit ? cuff : 0.42) : Math.min(1, cuff);
  return {
    shape,
    cloth: {
      body: (along, s) => {
        const t = lerp(0.015, hem - 0.01, along);
        const [a, b] = torso(t);
        return { x: lerp(a, b, 0.5 + s * 0.485), y: y(t) };
      },
      sleeve: shape === 'tank' ? undefined : (side, along, s) => {
        const t = lerp(0.1, end - 0.012, along);
        const list = row(t);
        const [a, b] = edge(list);
        const [inA, inB] = torso(t);
        const separate = list.length >= 3;
        const inner = side < 0 ? (separate ? list[0][1] : inA) : separate ? list[list.length - 1][0] : inB;
        const outer = side < 0 ? a : b;
        return { x: lerp(inner, outer, 0.05 + s * 0.89), y: y(t) };
      },
    },
  };
}
