// Shared by the two guided webcam photos: the face guide (faceCapture/) and the body guide (bodyCapture/).
// Copies the current camera picture into a photo file.

import type { Photo } from './types';

/** A rectangle inside the camera picture, in camera pixels. */
interface PictureArea {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The part of the camera picture that becomes the photo: the middle, in the upright 3:4 shape of the photo slots.
 * A preview that is 3:4 and uses "object-fit: cover" shows exactly this part.
 */
export function photoAreaOfVideo(video: HTMLVideoElement): PictureArea {
  // A wide camera picture loses its left and right sides. A very tall one loses its top and bottom.
  const height = Math.round(Math.min(video.videoHeight, video.videoWidth * 4 / 3));
  const width = Math.round(height * 3 / 4);
  return { left: (video.videoWidth - width) / 2, top: (video.videoHeight - height) / 2, width, height };
}

/** Number of quick burst frames sampled to pick the sharpest, least motion-blurred shot. */
const BURST_FRAMES = 4;
const BURST_STEP_MS = 45;
const SCORE_SIZE = 160;

/** Measures focus sharpness (Laplacian edge variance) in the center crop of a captured canvas. */
function measureCenterSharpness(source: HTMLCanvasElement, probeCtx: CanvasRenderingContext2D): number {
  const sw = Math.round(source.width * 0.6);
  const sh = Math.round(source.height * 0.6);
  const sx = Math.round((source.width - sw) / 2);
  const sy = Math.round((source.height - sh) / 2);
  probeCtx.drawImage(source, sx, sy, sw, sh, 0, 0, SCORE_SIZE, SCORE_SIZE);
  const data = probeCtx.getImageData(0, 0, SCORE_SIZE, SCORE_SIZE).data;

  const gray = new Float32Array(SCORE_SIZE * SCORE_SIZE);
  for (let i = 0, p = 0; i < gray.length; i += 1, p += 4) {
    gray[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
  }

  let sum = 0;
  let sumSq = 0;
  let count = 0;
  for (let y = 1; y < SCORE_SIZE - 1; y += 1) {
    const row = y * SCORE_SIZE;
    for (let x = 1; x < SCORE_SIZE - 1; x += 1) {
      const i = row + x;
      const lap = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - SCORE_SIZE] - gray[i + SCORE_SIZE];
      sum += lap;
      sumSq += lap * lap;
      count += 1;
    }
  }
  const mean = sum / Math.max(count, 1);
  return sumSq / Math.max(count, 1) - mean * mean;
}

function waitForNextFrame(video: HTMLVideoElement): Promise<void> {
  return new Promise(resolve => {
    const vWithRvfc = video as HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: () => void) => number;
    };
    if (typeof vWithRvfc.requestVideoFrameCallback === 'function') {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const fallback = window.setTimeout(done, BURST_STEP_MS * 2);
      vWithRvfc.requestVideoFrameCallback(() => {
        window.clearTimeout(fallback);
        done();
      });
      return;
    }
    window.setTimeout(resolve, BURST_STEP_MS);
  });
}

/**
 * Captures a short burst from `<video>`, keeps the sharpest frame (lowest motion blur), and encodes it as
 * lossless PNG (when `fileName` ends with `.png`) or high-quality JPEG (`0.98`).
 * The answer is null when the browser cannot make the photo.
 */
export async function photoFromVideo(video: HTMLVideoElement, fileName: string): Promise<Photo | null> {
  const area = photoAreaOfVideo(video);
  if (area.width < 2 || area.height < 2) return null;

  const bestCanvas = document.createElement('canvas');
  bestCanvas.width = area.width;
  bestCanvas.height = area.height;
  const bestCtx = bestCanvas.getContext('2d');
  if (!bestCtx) return null;

  const workCanvas = document.createElement('canvas');
  workCanvas.width = area.width;
  workCanvas.height = area.height;
  const workCtx = workCanvas.getContext('2d');

  const probeCanvas = document.createElement('canvas');
  probeCanvas.width = SCORE_SIZE;
  probeCanvas.height = SCORE_SIZE;
  const probeCtx = probeCanvas.getContext('2d', { willReadFrequently: true });

  // Do not flip the picture here. The preview on the screen is flipped like a mirror, but the photo must show
  // the user as a camera sees them. A flipped photo would swap the left and the right side.
  let bestScore = -1;
  for (let i = 0; i < BURST_FRAMES; i += 1) {
    if (i > 0) {
      await waitForNextFrame(video);
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.videoWidth < 2) break;
    }
    const targetCanvas = workCtx ? workCanvas : bestCanvas;
    const targetCtx = workCtx ?? bestCtx;
    const curArea = photoAreaOfVideo(video);
    targetCtx.drawImage(video, curArea.left, curArea.top, curArea.width, curArea.height, 0, 0, area.width, area.height);

    if (!probeCtx || !workCtx) {
      bestScore = 1;
      break;
    }
    const score = measureCenterSharpness(targetCanvas, probeCtx);
    if (score >= bestScore) {
      bestScore = score;
      bestCtx.drawImage(targetCanvas, 0, 0);
    }
  }

  const isPng = fileName.toLowerCase().endsWith('.png');
  const mime = isPng ? 'image/png' : 'image/jpeg';
  const quality = isPng ? undefined : 0.98;

  return new Promise(resolve => {
    bestCanvas.toBlob(blob => {
      resolve(blob ? { file: new File([blob], fileName, { type: mime }), url: URL.createObjectURL(blob) } : null);
    }, mime, quality);
  });
}
