import { useEffect, useRef, useState } from 'react';
import { MOODS } from '../../../shared/moods';
import { CRITICS } from '../critics/critics';
import type { Garment, Outfit } from '../types';
import { openLiveSession, VoiceStartError, type LiveEvent, type LiveSession } from './liveSession';
import { buildOutfitQuestions, readOutfitAnswers } from './outfitQuestions';
import { buildStudioCommands, type StudioAction } from './studioCommands';

export type { StudioAction };

const studio = buildStudioCommands(CRITICS, MOODS);
const voiceQuestions = (garments: Garment[]) => [studio.question, ...buildOutfitQuestions(garments)];

/** off: the microphone is off. starting: asking for the microphone and connecting. on: the mirror listens. */
export type VoiceState = 'off' | 'starting' | 'on';

// How long the mirror shows what it did, or why voice stopped.
const CAPTION_MS = 7000;

interface VoiceControlOptions {
  /** The wardrobe. The user can ask for every garment in it that is ready. */
  garments: Garment[];
  /** The Auth0 ID token for our server. Voice works only for signed-in users. */
  getIdToken: () => Promise<string>;
  /** Called with what the user asked for: per category a garment id to put on, or null to wear nothing there. */
  onOutfitChange: (changes: Partial<Outfit>) => void;
  /** Run a mirror control and return a short caption describing the result, including any reason it failed. */
  onStudioAction: (action: StudioAction) => string;
}

function applyDecision(answers: unknown, controls: VoiceControlOptions): string | null {
  const command = studio.read(answers);
  if (!command) return null;
  if (command !== 'clothes') return controls.onStudioAction(command);
  const { changes, report } = readOutfitAnswers(answers, controls.garments);
  if (Object.keys(changes).length) controls.onOutfitChange(changes);
  return report;
}

/**
 * The answers in a "decision.event", with the id GPT-Live gave the request. Null for every other event.
 * The answers are passed on as they arrived; applyDecision checks them.
 */
function finishedDecision(event: LiveEvent): { delegationId: string; answers: unknown } | null {
  const inner = event.event as { type?: unknown; decision?: { answers?: unknown } } | undefined;
  if (event.type !== 'decision.event' || typeof event.delegation_id !== 'string' || inner?.type !== 'decision.completed') return null;
  return { delegationId: event.delegation_id, answers: inner.decision?.answers };
}

/**
 * GPT-Live passes the user's request to the Decisions API. The browser applies the selected
 * mirror action or garment changes and reports what happened so GPT-Live can say it aloud.
 */
export function useVoiceControl(controls: VoiceControlOptions) {
  const { garments, getIdToken } = controls;
  const [voiceState, setVoiceState] = useState<VoiceState>('off');
  const [voiceCaption, setVoiceCaption] = useState<string | null>(null);

  // The running session and the questions GPT-Live has for it (as JSON text, to compare them cheaply).
  const session = useRef<LiveSession | null>(null);
  const sentQuestions = useRef('');
  // Stopping while waiting for permission or signing out must also cancel a pending session.
  const connection = useRef<AbortController | null>(null);
  // The events arrive long after the render that started the session. This ref gives them the newest wardrobe and callback.
  const latest = useRef(controls);
  latest.current = controls;

  const stopVoice = (caption: string | null = null) => {
    connection.current?.abort();
    connection.current = null;
    session.current?.close();
    session.current = null;
    setVoiceState('off');
    setVoiceCaption(caption);
  };

  const onEvent = (event: LiveEvent) => {
    // GPT-Live accepts commands only after this event.
    if (event.type === 'session.started') {
      setVoiceState('on');
      setVoiceCaption('Listening. Ask “How do I look?” or tell me what to wear.');
    }
    if (event.type === 'error') console.error('GPT-Live reported an error', event.error);

    const decision = finishedDecision(event);
    if (!decision) return;
    const report = applyDecision(decision.answers, latest.current);
    if (!report) return;
    setVoiceCaption(report);
    // "commentary" is text GPT-Live says aloud in its own words. The delegation id ties it to the user's request.
    session.current?.send({ type: 'session.commentary.append', delegation_id: decision.delegationId, content: report });
  };

  const startVoice = async () => {
    const controller = new AbortController();
    connection.current = controller;
    const { signal } = controller;
    setVoiceState('starting');
    setVoiceCaption(null);
    const questions = voiceQuestions(latest.current.garments);
    try {
      const live = await openLiveSession({
        idToken: await getIdToken(),
        questions,
        signal,
        onEvent: event => { if (!signal.aborted) onEvent(event); },
        onEnded: () => { if (!signal.aborted) stopVoice('Voice stopped'); },
      });
      // The user may have turned voice off while the browser asked for the microphone.
      if (signal.aborted) {
        live.close();
        return;
      }
      session.current = live;
      sentQuestions.current = JSON.stringify(questions);
    } catch (error) {
      if (signal.aborted) return;
      console.error('Voice control did not start', error);
      stopVoice(error instanceof VoiceStartError ? error.message : 'Voice is not available');
    }
  };

  const toggleVoice = () => {
    if (voiceState === 'off') startVoice();
    else stopVoice();
  };

  // While voice is on, tell GPT-Live when the wardrobe changes, so new garments can be asked for and removed ones cannot.
  useEffect(() => {
    if (voiceState !== 'on') return;
    const questions = voiceQuestions(garments);
    const questionsAsText = JSON.stringify(questions);
    if (questionsAsText === sentQuestions.current) return;
    sentQuestions.current = questionsAsText;
    // The delegation type must be repeated in an update. OpenAI rejects the event without it.
    session.current?.send({ type: 'session.update', session: { delegation: { type: 'decisions', decisions: { questions } } } });
  }, [voiceState, garments]);

  // The caption goes away by itself.
  useEffect(() => {
    if (voiceCaption === null) return;
    const timer = setTimeout(() => setVoiceCaption(null), CAPTION_MS);
    return () => clearTimeout(timer);
  }, [voiceCaption]);

  // When the studio goes away: end the session, so the microphone turns off and OpenAI stops billing.
  useEffect(() => () => {
    connection.current?.abort();
    session.current?.close();
  }, []);

  return { voiceState, voiceCaption, toggleVoice };
}
