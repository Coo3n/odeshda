import { useEffect, useRef } from 'react';
import avatarReadyUrl from '../assets/sound-effects/avatar-ready.wav';

interface CuePlayer {
  context: AudioContext;
  buffer: AudioBuffer | null;
}

async function loadCue(context: AudioContext): Promise<AudioBuffer> {
  const response = await fetch(avatarReadyUrl);
  if (!response.ok) throw new Error(`Could not load the avatar sound (${response.status})`);
  return context.decodeAudioData(await response.arrayBuffer());
}

/** Prepare audio during the submit click. The build can finish after the browser's user gesture has expired. */
export function useAvatarReadySound() {
  const playerRef = useRef<CuePlayer | null>(null);

  useEffect(() => () => {
    const player = playerRef.current;
    playerRef.current = null;
    if (player) void player.context.close().catch(() => {});
  }, []);

  return function prepareAvatarReadySound() {
    try {
      const player = playerRef.current ??= { context: new AudioContext(), buffer: null };
      const ready = Promise.all([player.context.resume(), player.buffer ?? loadCue(player.context)])
        .then(([, buffer]) => {
          player.buffer = buffer;
          return buffer;
        })
        .catch(() => null);

      return () => {
        void ready.then(buffer => {
          if (!buffer || playerRef.current !== player || player.context.state !== 'running') return;
          const source = player.context.createBufferSource();
          source.buffer = buffer;
          source.connect(player.context.destination);
          source.start();
        });
      };
    } catch {
      // The avatar can still finish when Web Audio is unavailable.
      return undefined;
    }
  };
}
