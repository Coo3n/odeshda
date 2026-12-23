import assert from 'node:assert/strict';
import test from 'node:test';
import { avatarFiles } from '../src/studio/avatarFiles.ts';

const sample = (angle: string) => ({ file: new File([angle], angle + '.jpg'), url: 'blob:preview' });
const front = sample('front'), left = sample('left'), right = sample('right'), body = sample('body');

test('only a complete set or no portraits can leave the editor or setup wizard', () => {
  for (const partial of [{ front }, { left }, { right }, { front, left }, { front, right }, { left, right }]) {
    assert.equal(avatarFiles(partial, null), null);
    assert.equal(avatarFiles(partial, body), null);
  }
  const face = { front: front.file, left: left.file, right: right.file };
  assert.deepEqual(avatarFiles({ front, left, right }, null), { face });
  assert.deepEqual(avatarFiles({ front, left, right }, body), { face, body: body.file });
});

test('body photos and measurement changes work independently', () => {
  assert.deepEqual(avatarFiles({}, body), { body: body.file });
  assert.deepEqual(avatarFiles({}, null), {});
});
