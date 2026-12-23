import { readCriticVoice } from './config.ts';
import { isCriticId, type CriticId } from './critics.ts';

// ElevenLabs Infinity voices, assigned to distinct delivery styles for the imagined critics.
const VOICES = {
  cruella: { id: '22N9cF8z0o7y23njdyaY', stability: 0.35, speed: 0.95 }, // Florence
  anna: { id: 'BFd5oBc2DDna33pSi4Gf', stability: 0.75, speed: 0.97 }, // Alicia
  karl: { id: 'fnYMz3F5gMEDGMWcH1ex', stability: 0.68, speed: 1.03 }, // Finley
  coco: { id: 'QtY3JBOUKEB5xzrRfOKc', stability: 0.62, speed: 0.9 }, // Maisie
  law: { id: '7QN34D2r3hCNwbOYIeK0', stability: 0.48, speed: 1.03 }, // Warren
  iris: { id: 'g7LVvkPWALzPxOQbF6OE', stability: 0.4, speed: 1.08 }, // Jade
} satisfies Record<CriticId, { id: string; stability: number; speed: number }>;

interface SpeechRequest {
  critic: CriticId;
  text: string;
}

type SpeechResult = { audio: Buffer } | { error: string; status: number };
export type SpeakCritique = (request: SpeechRequest, signal: AbortSignal) => Promise<SpeechResult>;

export function parseSpeechRequest(body: unknown): SpeechRequest | null {
  if (!body || typeof body !== 'object') return null;
  const { critic, text } = body as Record<string, unknown>;
  if (!isCriticId(critic) || typeof text !== 'string' || text.length > 1000 || !text.trim()) return null;
  return { critic, text: text.trim() };
}

export const speakCritiqueAtElevenLabs: SpeakCritique = async ({ critic, text }, signal) => {
  const { id, stability, speed } = VOICES[critic];
  const voice = readCriticVoice(critic, id);
  if (!voice) return { status: 503, error: 'This critic’s voice is not set up yet.' };

  try {
    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice.voiceId}?output_format=mp3_44100_128`, {
      method: 'POST',
      headers: { 'xi-api-key': voice.key, Accept: 'audio/mpeg', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        model_id: 'eleven_multilingual_v2',
        voice_settings: { stability, speed, similarity_boost: 0.75 },
      }),
      signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
    });
    if (response.ok && response.headers.get('content-type')?.startsWith('audio/')) {
      const audio = Buffer.from(await response.arrayBuffer());
      if (audio.length) return { audio };
    }
    console.warn('ElevenLabs did not return critic audio.', response.status, response.headers.get('request-id'));
  } catch (error) {
    if (!signal.aborted) console.warn('Critic audio request failed.', error instanceof Error ? error.name : 'Unknown error');
  }
  return { status: 502, error: 'This comment could not be played. Try again.' };
};
