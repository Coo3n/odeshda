import assert from 'node:assert/strict';
import test from 'node:test';
import { CRITICS } from '../src/critics/critics.ts';
import { createMusicPlayer } from '../src/studio/musicPlayer.ts';

// Record the Web Audio schedule without opening a speaker.
function audioClock() {
  const sources = [];
  const tones = [];
  const node = () => ({
    connect(output) { this.output = output; },
    start(time) { this.startAt = time; },
    stop(time) { this.stopAt = time; },
  });
  const context = {
    currentTime: 0,
    destination: {},
    createGain: () => ({
      ...node(),
      gain: {
        setTargetAtTime(value) { this.target = value; },
        setValueAtTime(value) { this.value = value; },
        cancelScheduledValues() {},
        linearRampToValueAtTime(value, time) { this.ramp = { value, time }; },
        exponentialRampToValueAtTime(value, time) { this.ramp = { value, time }; },
      },
    }),
    createBufferSource() { const source = node(); sources.push(source); return source; },
    createOscillator() { const tone = { ...node(), frequency: {} }; tones.push(tone); return tone; },
  };
  return { context, sources, tones, player: createMusicPlayer(context) };
}

test('backdrops overlap during a fade and voice lowers both tracks without restarting them', () => {
  const { context, player, sources } = audioClock();
  player.setQuiet(false);
  player.changeTrack('street');
  context.currentTime = 3;
  player.changeTrack('gala');
  const [before, after] = sources;
  assert.ok(after.startAt < before.stopAt);
  assert.deepEqual(before.output.gain.ramp, { value: 0, time: before.stopAt });
  assert.deepEqual(after.output.gain.ramp, { value: 1, time: before.stopAt });
  const volume = after.output.output.gain;
  assert.equal(volume, before.output.output.gain);
  const normal = volume.target;
  player.setQuiet(true);
  assert.ok(volume.target < normal);
  player.setQuiet(false);
  assert.equal(volume.target, normal);
  assert.equal(sources.length, 2);
});

test('each stylist plays a different phrase under a second and fades the previous phrase', () => {
  const { player, tones } = audioClock();
  const melodies = new Set();
  let previous;
  for (const { id } of CRITICS) {
    player.playSignature(id);
    if (previous) assert.equal(previous.gain.target, 0);
    previous = tones[0].output.output;
    assert.ok(tones.every(tone => tone.startAt < tone.stopAt && tone.stopAt < 1));
    melodies.add(tones.map(tone => tone.frequency.value).join(','));
    tones.length = 0;
  }
  assert.equal(melodies.size, 6);
});
