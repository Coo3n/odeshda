// Главные цвета вещи по её фото: всё считается в браузере.

import type { Picture } from './closetTypes';

const toBlob = async (picture: Picture) => (typeof picture === 'string' ? (await fetch(picture)).blob() : picture);
const hex = (r: number, g: number, b: number) => '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');

/** До трёх цветов, от самого заметного. Прозрачный фон и почти белый фон фото не считаются. */
export async function pictureColors(picture: Picture): Promise<string[]> {
  const bitmap = await createImageBitmap(await toBlob(picture));
  const size = 48;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, size, size);
  bitmap.close();
  const { data } = ctx.getImageData(0, 0, size, size);
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  // Край кадра обычно фон: его цвет запоминаем и пропускаем похожие.
  const corner = [data[0], data[1], data[2]];
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
    if (a < 128) continue;
    if (r > 236 && g > 236 && b > 236) continue;
    if (Math.abs(r - corner[0]) + Math.abs(g - corner[1]) + Math.abs(b - corner[2]) < 24 && data[3] > 250) continue;
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const bucket = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    bucket.n++;
    bucket.r += r;
    bucket.g += g;
    bucket.b += b;
    buckets.set(key, bucket);
  }
  const total = [...buckets.values()].reduce((s, b) => s + b.n, 0) || 1;
  return [...buckets.values()]
    .sort((a, b) => b.n - a.n)
    .filter((b, i) => i === 0 || b.n / total > 0.08)
    .slice(0, 3)
    .map(b => hex(Math.round(b.r / b.n), Math.round(b.g / b.n), Math.round(b.b / b.n)));
}
