import assert from 'node:assert/strict';
import test from 'node:test';
import { readProportions } from '../src/bodyCapture/readProportions.ts';

function figure(width = 500, waist = 90) {
  const height = 600;
  const pixels = new Float32Array(width * height);
  for (let y = 50; y < 550; y++) {
    const breadth = y < 145 ? 62 : y < 175 ? 125 : y < 275 ? waist : y < 320 ? 105 : 88;
    const start = y * width + Math.round((width - breadth) / 2);
    pixels.fill(1, start, start + breadth);
  }
  const point = (x: number, y: number) => ({ x: 0.5 + x / width, y: y / height, visibility: 1 });
  const points = Array.from({ length: 33 }, () => point(0, 100));
  for (const [index, x, y] of [[11, 48, 150], [13, 75, 235], [15, 77, 312], [23, 35, 300],
    [25, 30, 423], [27, 24, 528]]) {
    points[index] = point(x, y);
    points[index + 1] = point(-x, y);
  }
  return { points, mask: { pixels, width, height } };
}

test('reads the silhouette in pixels, independent of photo aspect ratio and mirroring', () => {
  const expected = { shoulderWidth: 0.25, waistWidth: 0.18, hipWidth: 0.21, torsoLength: 0.3, legLength: 0.5 };
  for (const width of [400, 900]) {
    const { points, mask } = figure(width);
    assert.deepEqual(readProportions(points, mask), expected);
    assert.deepEqual(readProportions(points.map(p => ({ ...p, x: 1 - p.x })), mask), expected);
  }
  const { points, mask } = figure(500, 70);
  assert.ok(readProportions(points, mask).waistWidth < expected.waistWidth);
});

test('rejects unreliable ankles, cropped hair and a raised arm', () => {
  const { points, mask } = figure();
  points[27].visibility = 0.1;
  assert.throws(() => readProportions(points, mask), /both feet/);
  points[27].visibility = 1;
  points[15].y = 0.15;
  assert.throws(() => readProportions(points, mask), /arms down/);
  points[15].y = 0.52;
  mask.pixels.fill(1, 0, 50 * mask.width);
  assert.throws(() => readProportions(points, mask), /both feet/);
});
