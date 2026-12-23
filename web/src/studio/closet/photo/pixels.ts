// Простые операции с пикселями. Всё считается в браузере, фото никуда не отправляется.

export interface Pixels {
  width: number;
  height: number;
  /** RGBA, по байту на канал. */
  data: Uint8ClampedArray;
}

export interface Point {
  x: number;
  y: number;
}

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

export function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Браузер не дал обработать фото');
  return { canvas, context };
}

export async function decode(photo: Blob, limit = 1280) {
  const bitmap = await createImageBitmap(photo).catch(() => {
    throw new Error('Не открыл это фото. Нужен JPEG, PNG или WebP');
  });
  const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
  // MediaPipe падает на маске, у которой ширина не кратна восьми.
  const even = (v: number) => Math.max(16, Math.round((v * scale) / 8) * 8);
  const { canvas, context } = canvasOf(even(bitmap.width), even(bitmap.height));
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  return { canvas, pixels: { width: canvas.width, height: canvas.height, data } as Pixels };
}

export function toBlob(pixels: Pixels, type: 'image/png' | 'image/jpeg') {
  const { canvas, context } = canvasOf(pixels.width, pixels.height);
  const image = context.createImageData(pixels.width, pixels.height);
  image.data.set(pixels.data);
  context.putImageData(image, 0, 0);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('Не удалось сохранить картинку'))), type, 0.9),
  );
}

/** Средний цвет вокруг точки по пикселям, которые подходят под маску. */
export function patch(image: Pixels, x: number, y: number, radius: number, mask?: Uint8Array) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let j = Math.round(y - radius); j <= y + radius; j++) {
    for (let i = Math.round(x - radius); i <= x + radius; i++) {
      if (i < 0 || j < 0 || i >= image.width || j >= image.height) continue;
      const k = j * image.width + i;
      if (mask && !mask[k]) continue;
      r += image.data[4 * k];
      g += image.data[4 * k + 1];
      b += image.data[4 * k + 2];
      n++;
    }
  }
  return n ? { r: r / n, g: g / n, b: b / n, n } : null;
}

/** Усредняет маску в окне (2r+1)² и снова делает её чёткой: убирает шум и сглаживает край. */
export function smoothMask(mask: Uint8Array, w: number, h: number, r: number, level = 0.5) {
  const sums = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += mask[y * w + x] ? 1 : 0;
      sums[(y + 1) * (w + 1) + x + 1] = sums[y * (w + 1) + x + 1] + row;
    }
  }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const s = sums[y1 * (w + 1) + x1] - sums[y0 * (w + 1) + x1] - sums[y1 * (w + 1) + x0] + sums[y0 * (w + 1) + x0];
      out[y * w + x] = s > level * (y1 - y0) * (x1 - x0) ? 1 : 0;
    }
  }
  return out;
}

/** Оставляет крупные связные куски: самый большой и те, что не меньше указанной доли от него. */
export function keepLarge(mask: Uint8Array, w: number, h: number, share: number) {
  const label = new Int32Array(w * h);
  const sizes = [0];
  const queue = new Int32Array(w * h);
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || label[start]) continue;
    const id = sizes.length;
    let head = 0, tail = 0;
    queue[tail++] = start;
    label[start] = id;
    while (head < tail) {
      const k = queue[head++];
      const x = k % w;
      for (const next of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w]) {
        if (next < 0 || next >= mask.length || !mask[next] || label[next]) continue;
        label[next] = id;
        queue[tail++] = next;
      }
    }
    sizes.push(tail);
  }
  const limit = Math.max(...sizes) * share;
  return mask.map((_, k) => (label[k] && sizes[label[k]] >= limit ? 1 : 0));
}

/** Закрашивает пустые пиксели (alpha = 0) цветом ближайших соседей через уменьшенные копии. */
export function fillHoles(image: Pixels) {
  const levels: { w: number; h: number; c: Float32Array }[] = [];
  let w = image.width, h = image.height;
  let c: Float32Array = new Float32Array(w * h * 4);
  for (let k = 0; k < w * h; k++) {
    const a = image.data[4 * k + 3] > 127 ? 1 : 0;
    for (let j = 0; j < 3; j++) c[4 * k + j] = image.data[4 * k + j] * a;
    c[4 * k + 3] = a;
  }
  levels.push({ w, h, c });
  while (w > 1 || h > 1) {
    const nw = Math.max(1, Math.ceil(w / 2)), nh = Math.max(1, Math.ceil(h / 2));
    const next = new Float32Array(nw * nh * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const from = 4 * (y * w + x), to = 4 * ((y >> 1) * nw + (x >> 1));
        for (let j = 0; j < 4; j++) next[to + j] += c[from + j];
      }
    }
    for (let k = 0; k < nw * nh; k++) {
      const a = next[4 * k + 3];
      if (a > 1) for (let j = 0; j < 4; j++) next[4 * k + j] /= a;
    }
    levels.push({ w: nw, h: nh, c: next });
    [w, h, c] = [nw, nh, next];
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const fine = levels[l], coarse = levels[l + 1];
    for (let y = 0; y < fine.h; y++) {
      const cy = clamp((y + 0.5) / 2 - 0.5, 0, coarse.h - 1), y0 = Math.floor(cy), y1 = Math.min(coarse.h - 1, y0 + 1);
      for (let x = 0; x < fine.w; x++) {
        const k = 4 * (y * fine.w + x);
        const a = fine.c[k + 3];
        if (a >= 1) continue;
        const cx = clamp((x + 0.5) / 2 - 0.5, 0, coarse.w - 1), x0 = Math.floor(cx), x1 = Math.min(coarse.w - 1, x0 + 1);
        for (let j = 0; j < 3; j++) {
          const top = lerp(coarse.c[4 * (y0 * coarse.w + x0) + j], coarse.c[4 * (y0 * coarse.w + x1) + j], cx - x0);
          const bottom = lerp(coarse.c[4 * (y1 * coarse.w + x0) + j], coarse.c[4 * (y1 * coarse.w + x1) + j], cx - x0);
          fine.c[k + j] += (1 - a) * lerp(top, bottom, cy - y0);
        }
        fine.c[k + 3] = 1;
      }
    }
  }
  const { c: full } = levels[0];
  for (let k = 0; k < image.width * image.height; k++) {
    if (image.data[4 * k + 3] <= 127) for (let j = 0; j < 3; j++) image.data[4 * k + j] = full[4 * k + j];
    image.data[4 * k + 3] = 255;
  }
}
