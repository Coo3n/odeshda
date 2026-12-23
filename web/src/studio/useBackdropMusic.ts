import { useEffect, useRef, useState } from 'react';
import clubTrack from '../assets/soundtracks/club/concrete-pulse.mp3';
import galaTrack from '../assets/soundtracks/gala/satin-afterglow.mp3';
import streetTrack from '../assets/soundtracks/street/tramline-shuffle.mp3';
import type { CriticId } from '../critics/critics';
import type { Mood } from '../types';
import { createMusicPlayer } from './musicPlayer';

// One instrumental loop per backdrop. To change a track: put the new file in src/assets/soundtracks/ and change its import above.
// A track must be cut to a whole number of bars, with no silence at its start or end, or the loop will have a break.
const TRACKS: Record<Mood, string> = {
  street: streetTrack,
  club: clubTrack,
  gala: galaTrack,
};

// Music always starts off. The button click enables audio for both the backdrop and the stylists.
export function useBackdropMusic(mood: Mood, quiet = false) {
  const [musicOn, setMusicOn] = useState(false);
  const player = useRef<{ context: AudioContext; mixer: ReturnType<typeof createMusicPlayer> } | null>(null);

  useEffect(() => {
    if (!musicOn) return;
    const context = new AudioContext();
    player.current = { context, mixer: createMusicPlayer(context) };
    return () => {
      player.current = null;
      void context.close();
    };
  }, [musicOn]);

  useEffect(() => {
    player.current?.mixer.setQuiet(quiet);
  }, [musicOn, quiet]);

  useEffect(() => {
    const active = player.current;
    if (!active) return;
    const { context, mixer } = active;
    const controller = new AbortController();
    const { signal } = controller;

    async function loadTrack() {
      const response = await fetch(TRACKS[mood], { signal });
      if (!response.ok) throw new Error(`Could not load music: ${response.status}`);
      const sound = await context.decodeAudioData(await response.arrayBuffer());
      // An earlier backdrop can finish decoding after the next one.
      if (!signal.aborted) mixer.changeTrack(sound);
    }

    void loadTrack().catch(error => {
      if (signal.aborted) return;
      console.error('Could not play the backdrop music', error);
      setMusicOn(false);
    });
    return () => controller.abort();
  }, [mood, musicOn]);

  const playSignature = (id: CriticId) => {
    if (musicOn) player.current?.mixer.playSignature(id);
  };
  return { musicOn, toggleMusic: () => setMusicOn(on => !on), playSignature };
}
