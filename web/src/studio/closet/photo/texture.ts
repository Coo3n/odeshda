// Переносит ткань с фото на развёртку готовой выкройки.
//
// Развёртка: слева перед в координатах фото вещи, правее спинка в тех же координатах, у худи ещё блок капюшона.
// Так же устроены текстуры обработчика head_worker (make_material), поэтому 3D-сцена работает с ними одинаково.

import { clamp, fillHoles, lerp, smoothstep, toBlob, type Pixels, type Point } from './pixels';
import templates from './templates.json';

export type Shape = keyof typeof templates;

/** Откуда на фото брать ткань. Все доли от 0 до 1. Точка null значит, что на фото этого места не видно. */
export interface Cloth {
  /** along: от плеч (или пояса) вниз до края. across: от -1 (левый край на фото) до 1. */
  body(along: number, across: number): Point | null;
  /** side: -1 слева на фото, 1 справа. along: от плеча до манжеты. across: от внутреннего края до внешнего. */
  sleeve?(side: number, along: number, across: number): Point | null;
  /** Штанина целиком, along от пояса до низа. across: от внутреннего шва до внешнего. */
  leg?(side: number, along: number, across: number): Point | null;
}

const WIDTH = 720;
const HEIGHT = 880;

const at = (values: number[], v: number) => {
  const x = clamp(v, 0, 1) * (values.length - 1);
  const i = Math.floor(x);
  return lerp(values[i], values[Math.min(values.length - 1, i + 1)], x - i);
};

function sample(image: Pixels, mask: Uint8Array, p: Point | null, out: Uint8ClampedArray, k: number) {
  if (!p) return;
  const x = Math.round(p.x), y = Math.round(p.y);
  if (x < 0 || y < 0 || x >= image.width || y >= image.height || !mask[y * image.width + x]) return;
  const x0 = clamp(Math.floor(p.x), 0, image.width - 2), y0 = clamp(Math.floor(p.y), 0, image.height - 2);
  const fx = clamp(p.x - x0, 0, 1), fy = clamp(p.y - y0, 0, 1);
  const i = 4 * (y0 * image.width + x0), row = 4 * image.width;
  for (let j = 0; j < 3; j++) {
    out[k + j] = lerp(lerp(image.data[i + j], image.data[i + 4 + j], fx), lerp(image.data[i + row + j], image.data[i + row + 4 + j], fx), fy);
  }
  out[k + 3] = 255;
}

function paintFront(image: Pixels, mask: Uint8Array, cloth: Cloth, shape: Shape): Pixels {
  const spec = templates[shape];
  const out = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  const bottoms = spec.category === 'bottoms';
  const top = bottoms ? 0.014 : spec.hood ? 0.13 : 0.07;
  const end = bottoms ? 0.985 : spec.hem - 0.012;
  for (let y = 0; y < HEIGHT; y++) {
    const v = (y + 0.5) / HEIGHT;
    // Выше проймы ширина торса на развёртке постоянная: рукав начинается сразу за ней.
    const half = Math.max(0.05, at(spec.torso, bottoms ? v : Math.max(v, spec.pit)));
    const inside = Math.max(at(spec.inside, v), half);
    const outside = Math.max(at(spec.outside, v), inside + 0.06);
    const gap = at(spec.gap, v);
    const along = clamp((v - top) / (end - top), 0, 1);
    const down = clamp((v - 0.1) / (spec.cuff - 0.012 - 0.1), 0, 1);
    for (let x = 0; x < WIDTH; x++) {
      const u = (x + 0.5) / WIDTH - 0.5;
      const side = u < 0 ? -1 : 1;
      const d = Math.abs(u);
      const k = 4 * (y * WIDTH + x);
      if (cloth.leg && v > 0.25) sample(image, mask, cloth.leg(side, along, clamp((d - gap) / Math.max(0.04, half - gap), 0, 1)), out, k);
      else if (!cloth.sleeve || d <= (inside + half) / 2) sample(image, mask, cloth.body(along, clamp(u / half, -1, 1)), out, k);
      else sample(image, mask, cloth.sleeve(side, down, clamp((d - inside) / (outside - inside), 0, 1)), out, k);
    }
  }
  const front = { width: WIDTH, height: HEIGHT, data: out };
  fillHoles(front);
  return front;
}

/** Спинка: у боковых швов та же ткань, что спереди, а в середине без принта, карманов и застёжек. */
function paintBack(front: Pixels, shape: Shape, width: number): Pixels {
  const spec = templates[shape];
  const { height } = front;
  const bottoms = spec.category === 'bottoms';
  const out = new Uint8ClampedArray(width * height * 4);
  const halves = Array.from({ length: height }, (_, y) => Math.max(0.05, at(spec.torso, Math.max((y + 0.5) / height, bottoms ? 0 : spec.pit))));
  const sides = [-1, 1].map(side => {
    const raw = halves.map((half, y) => {
      const c = [0, 0, 0];
      for (let i = 0; i < 8; i++) {
        const x = clamp(Math.round((0.5 + side * half * (0.88 + 0.0125 * i)) * front.width), 0, front.width - 1);
        for (let j = 0; j < 3; j++) c[j] += front.data[4 * (y * front.width + x) + j] / 8;
      }
      return c;
    });
    const radius = Math.round(height / 40);
    return raw.map((_, y) => [0, 1, 2].map(j => {
      let s = 0, n = 0;
      for (let i = Math.max(0, y - radius); i <= Math.min(height - 1, y + radius); i++, n++) s += raw[i][j];
      return s / n;
    }));
  });
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const across = ((x + 0.5) / width - 0.5) / halves[y];
      const from = 4 * (y * front.width + Math.floor(((x + 0.5) / width) * front.width));
      let keep = smoothstep((Math.abs(across) - 0.86) / 0.11);
      if (shape === 'skirt') keep = 1;
      else if (bottoms) {
        keep = Math.max(keep, smoothstep((v - 0.25) / 0.09), smoothstep((Math.abs(across) - 0.2) / 0.22) * smoothstep((v - 0.11) / 0.07));
      }
      const mix = smoothstep(across * 0.5 + 0.5);
      const shade = 1 + 0.02 * Math.sin(5 * across + 7 * v) * Math.cos(9 * v - 3 * across) + (Math.random() - 0.5) * 0.03;
      const k = 4 * (y * width + x);
      for (let j = 0; j < 3; j++) out[k + j] = lerp(lerp(sides[0][y][j], sides[1][y][j], mix) * shade, front.data[from + j], keep);
      out[k + 3] = 255;
    }
  }
  return { width, height, data: out };
}

export async function makeTexture(image: Pixels, mask: Uint8Array, cloth: Cloth, shape: Shape): Promise<Blob> {
  const front = paintFront(image, mask, cloth, shape);
  const side = WIDTH / 3;
  const back = paintBack(front, shape, side);
  const { hood } = templates[shape];
  const width = WIDTH + side * (hood ? 2 : 1);
  const data = new Uint8ClampedArray(width * HEIGHT * 4);
  const middle = 4 * (Math.round(HEIGHT * 0.6) * side + side / 2);
  for (let y = 0; y < HEIGHT; y++) {
    data.set(front.data.subarray(4 * y * WIDTH, 4 * (y + 1) * WIDTH), 4 * y * width);
    data.set(back.data.subarray(4 * y * side, 4 * (y + 1) * side), 4 * (y * width + WIDTH));
    if (!hood) continue;
    // Капюшон: подкладка чуть темнее, остальное цветом спинки.
    const lining = clamp((0.207 - (y / HEIGHT - 0.71) / 0.28) / 0.027, 0, 1);
    for (let x = 0; x < side; x++) {
      const k = 4 * (y * width + WIDTH + side + x);
      const shade = 1 - 0.22 * lining + (Math.random() - 0.5) * 0.04;
      for (let j = 0; j < 3; j++) data[k + j] = back.data[middle + j] * shade;
      data[k + 3] = 255;
    }
  }
  return toBlob({ width, height: HEIGHT, data }, 'image/jpeg');
}
