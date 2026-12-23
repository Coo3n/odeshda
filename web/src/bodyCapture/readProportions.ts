import type { BodyProportions } from '../services/bodyProfile';

interface Point {
  x: number;
  y: number;
  visibility: number;
}

interface Silhouette {
  width: number;
  height: number;
  pixels: Float32Array;
}

const visible = (p: Point) => p.visibility >= 0.5 && p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1;
const mean = (a: number, b: number) => (a + b) / 2;
const rounded = (value: number) => Math.round(value * 10000) / 10000;

function median(values: number[]) {
  values.sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)];
}

const framing = 'Use a photo that shows your whole body, including your head and both feet.';
const posture = 'Face the camera and stand straight with your arms down, slightly away from your sides.';

/**
 * Read a standing figure in the person's own mask. MediaPipe reports points as shares of image width
 * and height. Convert to pixels before measuring so portrait and landscape give the same proportions.
 */
export function readProportions(points: Point[], mask: Silhouette): BodyProportions {
  const { width, height, pixels } = mask;
  if (![0, 11, 12, 23, 24, 25, 26, 27, 28].every(i => points[i] && visible(points[i]))) {
    throw new Error(framing);
  }
  const p = points.map(point => ({ x: point.x * width, y: point.y * height }));
  const shoulders = mean(p[11].y, p[12].y);
  const hips = mean(p[23].y, p[24].y);
  const torso = hips - shoulders;
  const span = Math.abs(p[11].x - p[12].x);
  if (torso <= 0 || p[0].y >= shoulders || span < torso * 0.42 ||
      Math.abs(p[11].y - p[12].y) > span * 0.28 ||
      Math.abs(p[11].x + p[12].x - p[23].x - p[24].x) > torso * 0.5 ||
      [0, 1].some(i => p[25 + i].y <= hips || p[27 + i].y <= p[25 + i].y ||
        (visible(points[15 + i]) && p[15 + i].y < p[13 + i].y))) {
    throw new Error(posture);
  }

  // Follow the silhouette above the nose and below each ankle. Stop at empty rows so a stray
  // patch of foreground at the top or bottom of the image cannot distort all five estimates.
  function edge(start: number, direction: -1 | 1) {
    const { x, y } = p[start];
    const left = Math.max(0, Math.round(x - span * 0.35));
    const right = Math.min(width, Math.round(x + span * 0.35));
    for (let row = Math.round(y); row >= 0 && row < height; row += direction) {
      let count = 0;
      for (let col = left; col < right; col++) if (pixels[row * width + col] >= 0.5) count++;
      if (count < Math.max(2, span * 0.04)) return row;
    }
    throw new Error(framing);
  }
  const top = edge(0, -1) + 1;
  const bottom = mean(edge(27, 1), edge(28, 1));
  const size = bottom - top;
  if (size < height * 0.4 || size < 160) throw new Error('Move closer so your whole body fills the photo.');

  // When a sleeve touches the trunk, the connected outline also contains the arm. Estimate the
  // inside of the sleeve from the elbow and wrist on that side and stop there.
  function armLimit(side: number, row: number, center: number) {
    const end = row < p[13 + side].y ? 13 + side : 15 + side;
    const a = p[end - 2], b = p[end];
    // A hand resting beside the hip can extend below the wrist.
    const bottom = b.y + (end >= 15 ? size * 0.07 : 0);
    if (!visible(points[end - 2]) || !visible(points[end]) || row < a.y || row > bottom || b.y <= a.y) {
      return Infinity;
    }
    const distance = Math.abs(a.x + (b.x - a.x) * (Math.min(row, b.y) - a.y) / (b.y - a.y) - center);
    return distance > 0.075 * size ? distance - size * 0.018 : Infinity;
  }

  function band(fraction: number) {
    const widths: number[] = [];
    for (let sample = -4; sample <= 4; sample++) {
      const t = fraction + sample * 0.012;
      const row = Math.round(shoulders + t * torso);
      const center = Math.round(mean(p[11].x, p[12].x) * (1 - t) + mean(p[23].x, p[24].x) * t);
      if (pixels[row * width + center] < 0.5) continue;
      let across = 0;
      for (const side of [0, 1]) {
        const direction = p[11 + side].x > p[12 - side].x ? 1 : -1;
        let x = center;
        while (x >= 0 && x < width && pixels[row * width + x] >= 0.5) x += direction;
        if (x < 0 || x >= width) throw new Error(framing);
        const limit = fraction < 0.2 ? Infinity : armLimit(side, row, center);
        // Each side includes half of the same center pixel.
        across += Math.min(Math.abs(x - center) - 0.5, limit);
      }
      widths.push(across / size);
    }
    if (widths.length < 5) throw new Error(posture);
    return rounded(median(widths));
  }

  return {
    shoulderWidth: band(0.06),
    waistWidth: band(0.62),
    hipWidth: band(1),
    torsoLength: rounded(torso / size),
    legLength: rounded((bottom - hips) / size),
  };
}
