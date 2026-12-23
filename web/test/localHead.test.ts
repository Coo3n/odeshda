import assert from 'node:assert/strict';
import test from 'node:test';
import { isLocalHead } from '../src/services/localHead.ts';

// A minimal GLB header, description and binary chunk. No real portrait data.
function model(name: string, image: object = { bufferView: 1 }, buffer: object = {}, extensions?: object) {
  const json = JSON.stringify({
    asset: { version: '2.0' },
    meshes: [{ name, primitives: [{ attributes: { POSITION: 0 } }] }],
    accessors: [{ bufferView: 0, type: 'VEC3', count: 3 }],
    buffers: [{ byteLength: 48, ...buffer }],
    bufferViews: [{ buffer: 0, byteLength: 36 }, { buffer: 0, byteOffset: 36, byteLength: 12 }],
    images: [image],
    materials: [{ extensions }],
  });
  const length = Math.ceil(json.length / 4) * 4;
  return new Blob([
    new Uint32Array([0x46546c67, 2, 28 + length + 48, length, 0x4e4f534a]),
    json.padEnd(length),
    new Uint32Array([48, 0x004e4942]),
    new Uint8Array(48),
  ]);
}

test('the preview accepts both generations of self-contained Supergeil heads', async () => {
  assert.equal(await isLocalHead(model('SupergeilPhotorealHead')), true);
  assert.equal(await isLocalHead(model('Portrait')), true);
});

test('the finished FLUX head can use baked lighting but cannot load external resources', async () => {
  const name = 'Front-matched head and curls';
  const unlit = { KHR_materials_unlit: {} };
  assert.equal(await isLocalHead(model('Front-matched head', undefined, {}, unlit)), true);
  assert.equal(await isLocalHead(model(name, undefined, {}, unlit)), true);
  assert.equal(await isLocalHead(model(name, { uri: 'face.png', bufferView: 1 }, {}, unlit)), false);
  assert.equal(await isLocalHead(model(name, undefined, {}, { ...unlit, unknown: {} })), false);
  assert.equal(await isLocalHead(model(name, undefined, {}, { KHR_materials_unlit: { extra: 1 } })), false);
});

test('rejects broken files and unrelated models', async () => {
  const head = model('Portrait');
  assert.equal(await isLocalHead(new Blob(['bad file'])), false);
  assert.equal(await isLocalHead(head.slice(0, -4)), false);
  assert.equal(await isLocalHead(model('Garment')), false);
  assert.equal(await isLocalHead(model('Portrait', { bufferView: 5 })), false);
  assert.equal(await isLocalHead(model('Portrait', undefined, { byteLength: 40 })), false);
});

test('a preview cannot refer to other files or remote images', async () => {
  assert.equal(await isLocalHead(model('Portrait', { uri: 'https://example.org/face.png', bufferView: 1 })), false);
  assert.equal(await isLocalHead(model('Portrait', undefined, { uri: 'mesh.bin' })), false);
});
