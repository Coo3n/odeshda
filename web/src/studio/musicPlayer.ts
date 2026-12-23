import type { CriticId } from '../critics/critics';

// Short original phrases. Each pair is a start time in seconds and a MIDI pitch (69 is A at 440 Hz).
const SIGNATURES: Record<CriticId, { wave: 'sine' | 'triangle'; notes: [number, number][] }> = {
  cruella: { wave: 'triangle', notes: [[0, 55], [.14, 62], [.22, 63], [.37, 54]] },
  anna:    { wave: 'sine',     notes: [[0, 81], [.13, 69]] },
  karl:    { wave: 'triangle', notes: [[0, 62], [.11, 69], [.22, 62], [.33, 74]] },
  coco:    { wave: 'sine',     notes: [[0, 65], [.09, 69], [.25, 76]] },
  law:     { wave: 'triangle', notes: [[0, 48], [.19, 55], [.28, 58], [.47, 63]] },
  iris:    { wave: 'sine',     notes: [[0, 72], [.08, 79], [.18, 74], [.26, 83], [.41, 88]] },
};

const CROSSFADE_SECONDS = 0.85;

/** Keep the same audio clock across backdrop changes. Load the next track before fading out the old one. */
export function createMusicPlayer(context: AudioContext) {
  const bed = context.createGain();
  bed.connect(context.destination);
  let current: { source: AudioBufferSourceNode; level: GainNode } | undefined;
  let phrase: GainNode | undefined;

  function setQuiet(quiet: boolean) {
    bed.gain.setTargetAtTime(quiet ? 0.11 : 0.5, context.currentTime, quiet ? 0.04 : 0.17);
  }

  function changeTrack(buffer: AudioBuffer) {
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const level = context.createGain();
    source.connect(level);
    level.connect(bed);
    level.gain.setValueAtTime(0, now);
    level.gain.linearRampToValueAtTime(1, now + (current ? CROSSFADE_SECONDS : 0.25));
    source.start(now);
    if (current) {
      // A quick second switch can interrupt a fade while it is still in progress.
      const gain = current.level.gain;
      const value = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(value, now);
      gain.linearRampToValueAtTime(0, now + CROSSFADE_SECONDS);
      current.source.stop(now + CROSSFADE_SECONDS);
    }
    current = { source, level };
  }

  function playSignature(id: CriticId) {
    const { wave, notes } = SIGNATURES[id];
    const now = context.currentTime;
    phrase?.gain.setTargetAtTime(0, now, 0.012);
    phrase = context.createGain();
    phrase.connect(context.destination);
    for (const [offset, pitch] of notes) {
      const start = now + offset;
      const tone = context.createOscillator();
      tone.type = wave;
      tone.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
      const envelope = context.createGain();
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(0.055, start + 0.012);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
      tone.connect(envelope);
      envelope.connect(phrase);
      tone.start(start);
      tone.stop(start + 0.43);
    }
  }

  return { setQuiet, changeTrack, playSignature };
}
