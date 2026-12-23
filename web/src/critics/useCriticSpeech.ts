import { useEffect, useRef, useState } from 'react';
import type { CriticId } from './critics';

type Playback =
  | { critic: CriticId; status: 'loading' | 'playing' }
  | { critic: CriticId; status: 'error'; message: string };

/** Speak only on request, and keep each clip in this pop-up so it can be replayed. */
export function useCriticSpeech(getIdToken: () => Promise<string>) {
  const [playback, setPlayback] = useState<Playback | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const request = useRef<AbortController | null>(null);
  const clips = useRef(new Map<string, string>());

  useEffect(() => {
    const audio = audioRef.current;
    const urls = clips.current;
    return () => {
      request.current?.abort();
      audio?.pause();
      if (utterance.current) window.speechSynthesis.cancel();
      urls.forEach(url => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const stop = () => {
    request.current?.abort();
    audioRef.current?.pause();
    if (utterance.current) {
      utterance.current = null;
      window.speechSynthesis.cancel();
    }
    setPlayback(null);
  };

  const speakOnDevice = (critic: CriticId, text: string) => {
    const unavailable = () => setPlayback({ critic, status: 'error', message: 'Speech is unavailable on this device.' });
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return unavailable();
    const line = new SpeechSynthesisUtterance(text);
    line.lang = 'en-US';
    line.onend = line.onerror = (event: SpeechSynthesisEvent) => {
      if (utterance.current !== line) return;
      utterance.current = null;
      if (event.type === 'error') unavailable();
      else setPlayback(null);
    };
    utterance.current = line;
    setPlayback({ critic, status: 'playing' });
    window.speechSynthesis.speak(line);
  };

  const listen = async (critic: CriticId, text: string, signedIn: boolean) => {
    const audio = audioRef.current;
    if (!audio) return;
    stop();
    if (playback?.critic === critic && playback.status === 'playing') {
      return;
    }

    if (!signedIn) return speakOnDevice(critic, text);

    const controller = new AbortController();
    request.current = controller;
    const { signal } = controller;
    try {
      const key = `${critic}:${text}`;
      let url = clips.current.get(key);
      if (!url) {
        setPlayback({ critic, status: 'loading' });
        const idToken = await getIdToken();
        if (signal.aborted) return;
        const response = await fetch('/api/critics/speech', {
          method: 'POST',
          headers: { Authorization: `Bearer ${idToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ critic, text }),
          signal,
        });
        if (!response.ok) throw new Error('Voice unavailable.');
        const clip = await response.blob();
        if (signal.aborted) return;
        if (!clip.size || !clip.type.startsWith('audio/')) throw new Error('Audio is unavailable. Try again.');
        url = URL.createObjectURL(clip);
        clips.current.set(key, url);
      }
      audio.src = url;
      await audio.play();
      if (!signal.aborted && !audio.ended) setPlayback({ critic, status: 'playing' });
    } catch (error) {
      if (signal.aborted) return;
      if (error instanceof Error && error.name === 'NotAllowedError') {
        setPlayback({ critic, status: 'error', message: 'Audio is ready. Select Listen again to play it.' });
      } else speakOnDevice(critic, text);
    }
  };

  const finish = () => {
    if (audioRef.current?.ended) setPlayback(null);
  };

  return { audioRef, playback, listen, stop, finish };
}
