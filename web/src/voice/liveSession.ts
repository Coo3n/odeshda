// The connection to GPT-Live, OpenAI's voice model: microphone in, spoken replies out, events in both directions.
//
// The browser talks to OpenAI directly over WebRTC (a live audio connection between two computers). Only the first
// step goes through our own server: it holds the secret OpenAI key and starts the session (server/src/voice.ts).
// The key never reaches the browser.
//
// This file knows nothing about clothes. useVoiceControl.ts decides what the events mean.
// Reference: https://developers.openai.com/api/docs/guides/realtime-webrtc (section "Connect a browser to GPT-Live")

import type { ChoiceQuestion } from './outfitQuestions';

/** One message from or to GPT-Live. `type` says what it is, for example "session.started" or "decision.event". */
export type LiveEvent = { type: string; [field: string]: unknown };

/** A running voice session. */
export interface LiveSession {
  /** Sends one event to GPT-Live. Does nothing when the connection is not open. */
  send: (event: LiveEvent) => void;
  /** Ends the session and turns the microphone off. Calling it twice is fine. */
  close: () => void;
}

interface LiveSessionOptions {
  /** Cancels setup if the user leaves the mirror or turns off voice. */
  signal: AbortSignal;
  /** The Auth0 ID token. Our server starts sessions only for signed-in users. */
  idToken: string;
  /** The mirror and wardrobe questions GPT-Live asks the Decisions API for each request. */
  questions: ChoiceQuestion[];
  /** Called for every event GPT-Live sends. */
  onEvent: (event: LiveEvent) => void;
  /** Called once when the session ends by itself: the connection broke or OpenAI closed it. Not called after close(). */
  onEnded: () => void;
}

/** Why a voice session could not start. The message is short enough for the caption on the mirror. */
export class VoiceStartError extends Error {}

// The browser finds its own network addresses before it can make an offer. Give up after this time.
const ADDRESS_SEARCH_TIMEOUT_MS = 10_000;
// After close(), wait this long for GPT-Live to confirm the end of the session, then drop the connection anyway.
const CLOSE_CONFIRM_TIMEOUT_MS = 2_000;

/** Resolves when the browser has found its network addresses ("ICE gathering"). The offer is complete only then. */
function addressesFound(peer: RTCPeerConnection): Promise<void> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new VoiceStartError('Voice could not connect')), ADDRESS_SEARCH_TIMEOUT_MS);
    const check = () => {
      if (peer.iceGatheringState !== 'complete') return;
      clearTimeout(timeout);
      peer.removeEventListener('icegatheringstatechange', check);
      resolve();
    };
    peer.addEventListener('icegatheringstatechange', check);
    check();
  });
}

/** Sends our offer to our server and returns OpenAI's answer. */
async function exchangeOffer(idToken: string, offerSdp: string, questions: ChoiceQuestion[]): Promise<string> {
  let response: Response;
  try {
    response = await fetch('/api/voice/session', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + idToken, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sdp: offerSdp, questions }),
    });
  } catch {
    throw new VoiceStartError('The server did not answer');
  }
  if (response.status === 401) throw new VoiceStartError('Sign in again to use voice');
  // When the server is not running, the answer can be an error page and not JSON.
  const answer: unknown = await response.json().catch(() => null);
  const sdp = typeof answer === 'object' && answer !== null && 'sdp' in answer ? answer.sdp : null;
  if (!response.ok || typeof sdp !== 'string') throw new VoiceStartError('Voice is not available');
  return sdp;
}

/**
 * Asks for the microphone and starts a voice session. Throws a VoiceStartError when that fails.
 * The session is ready for send() once GPT-Live has sent the event "session.started".
 */
export async function openLiveSession({ idToken, questions, onEvent, onEnded, signal }: LiveSessionOptions): Promise<LiveSession> {
  signal.throwIfAborted();
  let microphone: MediaStream;
  try {
    // The mirror also plays music and the voice's own replies. Echo cancellation keeps most of that out of the microphone.
    microphone = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch {
    // No microphone, or the user refused permission.
    throw new VoiceStartError('No microphone found');
  }

  const stopMicrophone = () => microphone.getTracks().forEach(track => track.stop());
  // A browser permission prompt can outlive the mirror. Drop late permission before starting a paid session.
  if (signal.aborted) {
    stopMicrophone();
    throw signal.reason;
  }
  const peer = new RTCPeerConnection();
  // The events travel on a data channel. OpenAI expects it to exist before the offer is made, with this name.
  const channel = peer.createDataChannel('oai-events');
  const speaker = new Audio();
  speaker.autoplay = true;
  // True once this side has given the session up: after close(), or after the connection ended by itself.
  let over = false;

  const releaseDevices = () => {
    stopMicrophone();
    speaker.srcObject = null;
  };
  // The session ended without close(): the connection broke, or OpenAI ended it.
  const endedByItself = () => {
    if (over) return;
    over = true;
    releaseDevices();
    peer.close();
    onEnded();
  };

  microphone.getAudioTracks().forEach(track => peer.addTrack(track, microphone));
  // GPT-Live's voice arrives as an audio track. Play it.
  peer.addEventListener('track', event => {
    speaker.srcObject = new MediaStream([event.track]);
  });
  peer.addEventListener('connectionstatechange', () => {
    if (peer.connectionState === 'failed') endedByItself();
  });
  channel.addEventListener('close', endedByItself);
  channel.addEventListener('message', message => {
    const event = JSON.parse(message.data) as LiveEvent;
    if (event.type === 'session.closed') {
      // After close() this is the confirmation we waited for. Otherwise OpenAI ended the session, for example at its time limit.
      if (over) peer.close();
      else endedByItself();
      return;
    }
    if (!over) onEvent(event);
  });

  signal.addEventListener('abort', stopMicrophone, { once: true });
  try {
    await peer.setLocalDescription(await peer.createOffer());
    await addressesFound(peer);
    signal.throwIfAborted();
    const offerSdp = peer.localDescription?.sdp;
    if (!offerSdp) throw new VoiceStartError('Voice could not connect');
    // If already sent, finish the handshake so the caller can explicitly close the paid session.
    const answerSdp = await exchangeOffer(idToken, offerSdp, questions);
    await peer.setRemoteDescription({ type: 'answer', sdp: answerSdp });
  } catch (error) {
    over = true;
    releaseDevices();
    peer.close();
    throw error instanceof VoiceStartError ? error : new VoiceStartError('Voice could not connect');
  } finally {
    signal.removeEventListener('abort', stopMicrophone);
  }

  return {
    send: event => {
      if (!over && channel.readyState === 'open') channel.send(JSON.stringify(event));
    },
    close: () => {
      if (over) return;
      over = true;
      releaseDevices();
      if (channel.readyState !== 'open') {
        peer.close();
        return;
      }
      // Tell OpenAI to end the session, so it stops billing. Just dropping the connection would leave that to a timeout.
      channel.send(JSON.stringify({ type: 'session.close' }));
      setTimeout(() => peer.close(), CLOSE_CONFIRM_TIMEOUT_MS);
    },
  };
}
