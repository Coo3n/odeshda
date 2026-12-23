// Фото вещи → вырезанная картинка и ткань для 3D. Работает целиком в браузере.

import { PoseLandmarker } from '@mediapipe/tasks-vision';
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import modelAssetPath from '../../../assets/pose/pose_landmarker_full.task?url';
import type { PhotoKind, Slot } from '../closetTypes';
import { cutFromBackground, looksLikeBottoms, readFlat } from './flat';
import { decode, smoothMask, toBlob, type Pixels } from './pixels';
import { makeTexture, type Cloth, type Shape } from './texture';
import { readWorn } from './worn';

export interface Piece {
  slot: Slot;
  shape: Shape;
  kind: PhotoKind;
  /** Вырезанная вещь на прозрачном фоне. */
  cutout: Blob;
  /** Ткань для 3D. Для другой формы её можно собрать заново. */
  texture: (shape: Shape) => Promise<Blob>;
}

let detector: Promise<PoseLandmarker> | null = null;
function loadDetector() {
  detector ??= PoseLandmarker.createFromOptions(
    { wasmLoaderPath, wasmBinaryPath },
    { baseOptions: { modelAssetPath, delegate: 'CPU' }, runningMode: 'IMAGE', outputSegmentationMasks: true, numPoses: 1 },
  ).catch(error => {
    detector = null;
    throw error;
  });
  return detector;
}

async function cutout(image: Pixels, mask: Uint8Array) {
  let x0 = image.width, x1 = 0, y0 = image.height, y1 = 0;
  for (let k = 0; k < mask.length; k++) {
    if (!mask[k]) continue;
    const x = k % image.width, y = Math.floor(k / image.width);
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
  const width = x1 - x0 + 1, height = y1 - y0 + 1;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const from = (y + y0) * image.width + x + x0, to = 4 * (y * width + x);
      data.set(image.data.subarray(4 * from, 4 * from + 3), to);
      data[to + 3] = mask[from] ? 255 : 0;
    }
  }
  return toBlob({ width, height, data }, 'image/png');
}

const piece = async (image: Pixels, mask: Uint8Array, cloth: Cloth, slot: Slot, shape: Shape, kind: PhotoKind): Promise<Piece> => ({
  slot,
  shape,
  kind,
  cutout: await cutout(image, mask),
  // По самому краю пиксели смешаны с фоном, поэтому ткань берём чуть глубже.
  texture: next => makeTexture(image, smoothMask(mask, image.width, image.height, Math.max(2, Math.round(image.width * 0.004)), 0.94), cloth, next),
});

/** Все вещи, которые нашлись на фото. Пустой список, если ничего не удалось отделить. */
export async function readPhoto(photo: Blob, slot: Slot): Promise<Piece[]> {
  const { canvas, pixels } = await decode(photo);
  const flat = async () => {
    const mask = cutFromBackground(pixels);
    if (!mask) return [];
    const where = slot === 'bottoms' || looksLikeBottoms(mask, pixels.width, pixels.height) ? 'bottoms' : slot === 'outerwear' ? 'outerwear' : 'tops';
    const read = readFlat(pixels, mask, where === 'bottoms');
    return [await piece(pixels, mask, read.cloth, where, where === 'outerwear' ? 'jacket' : read.shape, 'flat')];
  };
  const engine = await Promise.race([
    loadDetector(),
    new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Не загрузился поиск человека на фото. Обнови страницу')), 90_000)),
  ]);
  const result = engine.detect(canvas);
  try {
    const points = result.landmarks[0], mask = result.segmentationMasks?.[0];
    const shoulders = points && Math.min(points[11].visibility ?? 0, points[12].visibility ?? 0);
    if (!points || !mask || !shoulders || shoulders < 0.5) return await flat();
    // Модель иногда видит человека в пустой футболке. Лица там нет, а фон ровный.
    if ((points[0].visibility ?? 0) < 0.6) {
      const alone = await flat();
      if (alone.length) return alone;
    }
    const found = readWorn(pixels, points, { width: mask.width, height: mask.height, data: mask.getAsFloat32Array() });
    return await Promise.all(found.map(f => {
      const outer = f.slot === 'tops' && slot === 'outerwear';
      return piece(pixels, f.mask, f.cloth, outer ? 'outerwear' : f.slot, outer ? 'jacket' : f.shape, 'worn');
    }));
  } finally {
    result.close();
  }
}
