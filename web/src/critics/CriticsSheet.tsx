import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import portraits from '../assets/critics/portraits.webp';
import type { AvatarCaptureHandle } from '../avatar/MannequinAvatar';
import { AUTH0_ENABLED } from '../config';
import { Button } from '../components/core/Button';
import { IconButton } from '../components/core/IconButton';
import { Spinner } from '../components/core/Spinner';
import { TextButton } from '../components/core/TextButton';
import type { Garment, Outfit } from '../types';
import type { VoiceState } from '../voice/useVoiceControl';
import { CRITICS, fetchCritiques, localReview, type CriticReview, type CriticId, type CriticSuggestions } from './critics';
import { useCriticSpeech } from './useCriticSpeech';

interface CriticsSheetProps {
  outfit: readonly Garment[];
  garments: readonly Garment[];
  signedIn: boolean;
  unavailableReason: string | null;
  captureOutfit: AvatarCaptureHandle['captureOutfit'];
  getIdToken: () => Promise<string>;
  onSignIn?: () => Promise<void>;
  onClose: () => void;
  onTry: (changes: Partial<Outfit>) => void;
  onSuggestions: (suggestions: CriticSuggestions, focused: CriticId) => void;
  playSignature?: (id: CriticId) => void;
  voice?: { state: VoiceState; toggle: () => void; caption: string | null };
}

function Piece({ garment }: { garment: Garment }) {
  return (
    <span className="critic-piece">
      {garment.src
        ? <img src={garment.src} alt="" />
        : <span aria-hidden="true" style={{ backgroundColor: garment.color }} />}
      {garment.name}
    </span>
  );
}

export function CriticsSheet({
  outfit, garments, signedIn, unavailableReason, captureOutfit, getIdToken, onSignIn, onClose, onTry, onSuggestions, playSignature, voice,
}: CriticsSheetProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<string>();
  const [remote, setRemote] = useState<CriticReview>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [critic, setCritic] = useState<(typeof CRITICS)[number]>(CRITICS[0]);
  const speech = useCriticSpeech(getIdToken);
  // Keep the choices fixed for this review. A background upload should not start another paid review.
  const [wardrobe] = useState(garments);
  const local = useMemo(() => localReview(outfit, wardrobe), [outfit, wardrobe]);
  const review = remote ?? local;
  const note = review.critiques[critic.id];
  const changes = review.suggestions[critic.id];
  const next = garments.find(piece => piece.status === 'ready' && changes?.[piece.category] === piece.id);
  const previous = outfit.find(piece => piece.category === next?.category);
  const canReview = outfit.length > 0 && !unavailableReason;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  const publish = useEffectEvent(onSuggestions);
  useEffect(() => {
    publish(canReview ? review.suggestions : {}, critic.id);
  }, [canReview, review, critic]);

  const stopSpeech = useEffectEvent(speech.stop);
  useEffect(() => {
    stopSpeech();
  }, [critic, note]);

  useEffect(() => {
    if (!canReview) return;
    const controller = new AbortController();
    const { signal } = controller;
    let url: string | undefined;
    setRemote(undefined);
    setPreview(undefined);
    setFailed(false);
    async function runReview() {
      try {
        const image = await captureOutfit(signal);
        if (signal.aborted) return;
        if (!image) throw new Error('No mirror frame.');
        url = URL.createObjectURL(image);
        setPreview(url);
        if (!signedIn || !Object.keys(local.suggestions).length) return;
        const idToken = await getIdToken();
        if (signal.aborted) return;
        const answer = await fetchCritiques(image, outfit, wardrobe, idToken, signal);
        if (!signal.aborted) setRemote(answer);
      } catch {
        if (!signal.aborted) setFailed(true);
      }
    }
    void runReview();
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [attempt, canReview, captureOutfit, getIdToken, outfit, wardrobe, local, signedIn]);

  const playing = speech.playback?.status === 'playing';
  const voiceHint = voice?.state === 'off' ? 'Turn on voice and say “show me”.'
    : voice?.state === 'starting' ? 'Connecting…' : 'Say “show me” to try this suggestion.';
  return (
    <dialog
      ref={dialogRef} className="sg-sheet critics-sheet" aria-labelledby="critics-title"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => {
        if (event.target !== event.currentTarget) return;
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect();
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) onClose();
      }}
    >
      <header className="sg-sheet__head critics-sheet__head">
        <div>
          <h2 className="sg-sheet__title" id="critics-title">The stylists</h2>
          <p className="sg-sheet__desc">Six imagined takes, inspired by fashion icons.</p>
        </div>
        <IconButton icon="x" label="Close outfit feedback" variant="ghost" onClick={onClose} />
      </header>

      <div className="critics-sheet__body" tabIndex={0} role="region" aria-label="Outfit critiques">
        <audio ref={speech.audioRef} onEnded={speech.finish} aria-hidden="true" />
        <div className="critics-picker" role="group" aria-label="Choose a stylist">
          {CRITICS.map((person, index) => (
            <button type="button" key={person.id} aria-label={person.name} aria-pressed={critic.id === person.id}
              onClick={() => {
                setCritic(person);
                playSignature?.(person.id);
              }}>
              <span className="critics-picker__portrait" aria-hidden="true"
                style={{ backgroundImage: `url(${portraits})`, backgroundPosition: `${(index % 3) * 50}% ${index < 3 ? 0 : 100}%` }} />
              {person.name.split(' ')[0]}
            </button>
          ))}
        </div>
        {canReview ? (
          <article className="critic-card" aria-label={critic.name}>
            {preview ? <img className="critic-card__frame" src={preview} alt={`In your mirror: ${outfit.map(item => item.name).join(', ')}`} /> : null}
            <div className="critic-card__content">
              <div className="critic-card__head">
                <div>
                  <h3>{critic.name}</h3>
                  <p>{critic.lens}</p>
                </div>
                <Button size="sm" variant="outline" icon={playing ? 'volume-x' : 'volume-2'}
                  aria-label={playing ? `Stop ${critic.name}` : `Listen to ${critic.name}`}
                  loading={speech.playback?.status === 'loading'} onClick={() => void speech.listen(critic.id, note, signedIn)}>
                  {playing ? 'Stop' : 'Listen'}
                </Button>
              </div>
              <p className="critic-card__note" aria-live="polite">“{note}”</p>
              {speech.playback?.status === 'error' ? <p className="critic-card__error" role="alert">{speech.playback.message}</p> : null}
              {next && changes ? (
                <div className="critic-card__swap">
                  <div className="critic-card__pieces">
                    {previous ? <><Piece garment={previous} /><span aria-label="replace with">→</span></> : <span>Add</span>}
                    <Piece garment={next} />
                  </div>
                  <Button onClick={() => onTry(changes)}>Try it</Button>
                </div>
              ) : null}
            </div>
          </article>
        ) : <p role="status">{unavailableReason ?? 'Put on a piece in the mirror to get a critique.'}</p>}
        {canReview && next ? (
          <div className="critics-review__status" role="status">
            {signedIn && !remote && !failed ? <><Spinner size={14} />Reviewing the mirror image…</> : null}
            {signedIn && !remote && failed ? (
              <>Using local suggestions.<Button variant="outline" size="sm" onClick={() => setAttempt(count => count + 1)}>Retry review</Button></>
            ) : null}
            {!signedIn ? (
              <>
                Demo suggestions from your wardrobe
                {AUTH0_ENABLED && onSignIn ? <TextButton onClick={() => void onSignIn()}>Sign in for a mirror review</TextButton> : null}
              </>
            ) : null}
            {voice ? (
              <div className="critics-review__voice">
                <IconButton icon={voice.state === 'off' ? 'mic-off' : 'mic'} label="Voice control" size="sm"
                  aria-pressed={voice.state !== 'off'} onClick={voice.toggle} />
                <span>{voice.caption || voiceHint}</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </dialog>
  );
}
