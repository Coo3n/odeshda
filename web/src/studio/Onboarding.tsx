import { useState } from 'react';
import { Button } from '../components/core/Button';
import { Logo } from '../components/core/Logo';
import { TextButton } from '../components/core/TextButton';
import { BackdropPicker } from '../components/overlay/BackdropPicker';
import { Sheet } from '../components/overlay/Sheet';
import type { BodyProfile } from '../services/bodyProfile';
import type { AvatarFiles, FacePhotos, Mood, Photo } from '../types';
import { AvatarCapture } from './AvatarCapture';
import { avatarFiles } from './avatarFiles';
import { BodyDetailsForm, EMPTY_BODY_DETAILS, toBodyProfile } from './BodyDetailsForm';

const STEPS = [
  { title: 'Set your size.', description: 'Gender, height and weight shape your mannequin.' },
  { title: 'Build your avatar.', description: 'Personalize your face or body now, or come back to this in Edit avatar.' },
  { title: 'Pick your backdrop.', description: 'Change it any time, right on the mirror.' },
];
const BODY_STEP = 0;
const AVATAR_STEP = 1;
const BACKDROP_STEP = 2;

/** What the user chose in the wizard. */
export interface SetupResult {
  bodyProfile: BodyProfile;
  mood: Mood;
  /** Null when the user skipped the photos. */
  avatarFiles: AvatarFiles | null;
}

interface OnboardingProps {
  /** A signed-in user starts at the body step. A visitor starts at the sign-in step. */
  signedIn: boolean;
  getIdToken: () => Promise<string>;
  /** Why the last sign-in failed, or null. Shown on the sign-in step. */
  signInError: string | null;
  /** The backdrop that is selected when the wizard opens. */
  initialMood: Mood;
  /** Leaves the page for Auth0. When the user comes back signed in, the app opens the wizard at the body step. */
  onSignIn: () => Promise<void>;
  /** Closes the wizard and stays in the demo studio. */
  onEnterDemo: () => void;
  /** Opens the critics panel during signed-in setup. */
  onOpenCritics?: () => void;
  /**
   * The signed-in user finished the last step. The parent saves the result and then closes the wizard.
   * When saving fails, the promise must fail: the wizard then stays open and shows the error.
   */
  onDone: (result: SetupResult) => Promise<void>;
}

/** Keep the mirror visible until sign-in. New accounts then set up their model in three steps. */
export function Onboarding({ signedIn, getIdToken, signInError, initialMood, onSignIn, onEnterDemo, onOpenCritics, onDone }: OnboardingProps) {
  const [step, setStep] = useState(BODY_STEP);
  const [leavingForAuth0, setLeavingForAuth0] = useState(false);
  const [bodyDetails, setBodyDetails] = useState(EMPTY_BODY_DETAILS);
  const [face, setFace] = useState<FacePhotos>({});
  const [body, setBody] = useState<Photo | null>(null);
  const [mood, setMood] = useState<Mood>(initialMood);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Null while the body step is not filled in correctly.
  const bodyProfile = toBodyProfile(bodyDetails);
  const files = avatarFiles(face, body);
  const hasPhotos = files?.face || files?.body;

  const signIn = () => {
    setLeavingForAuth0(true);
    onSignIn().finally(() => setLeavingForAuth0(false));
  };

  if (!signedIn) {
    return (
      <Sheet title="Your wardrobe" onClose={onEnterDemo}
        description="Sign in or create an account to save your avatar and the clothes you upload. Demo items won’t transfer to your account."
        footer={
          <>
            <Button size="lg" block loading={leavingForAuth0} onClick={signIn}>Sign in</Button>
            <TextButton tone="quiet" onClick={onEnterDemo}>Enter demo studio</TextButton>
          </>
        }>
        {signInError && <p className="kit-onb__error" role="alert">Sign-in failed. {signInError}</p>}
      </Sheet>
    );
  }

  const finish = () => {
    // The body step does not let the user continue without valid details, so this is never null here.
    if (!bodyProfile) return;
    setSaving(true);
    setSaveError(null);
    // On success the parent closes the wizard. Only a failure comes back here.
    onDone({ bodyProfile, mood, avatarFiles: hasPhotos ? files : null }).catch((error: unknown) => {
      setSaving(false);
      setSaveError(error instanceof Error ? error.message : 'Try again.');
    });
  };

  return (
    <div className="kit-onb sg-neutral">
      <header className="kit-onb__bar">
        <Logo height={40} />
        <div className="kit-onb__nav">
          {step > BODY_STEP ? <TextButton tone="quiet" onClick={() => setStep(step - 1)}>Back</TextButton> : null}
          <span>{step + 1} / {STEPS.length}</span>
        </div>
      </header>
      <div className="kit-onb__body">
        <div className="kit-onb__intro">
          <h1 className="kit-onb__title">{STEPS[step].title}</h1>
          <p className="kit-onb__desc">{STEPS[step].description}</p>
          {onOpenCritics ? (
            <TextButton style={{ alignSelf: 'flex-start' }} aria-haspopup="dialog" onClick={onOpenCritics}>Get outfit feedback</TextButton>
          ) : null}
        </div>
        {/* The key restarts the entry animation on every step. */}
        <div className="kit-onb__step" key={step}>
          {step === BODY_STEP ? <BodyDetailsForm value={bodyDetails} onChange={setBodyDetails} />
            : step === AVATAR_STEP ? <AvatarCapture getIdToken={getIdToken} face={face} setFace={setFace} body={body} setBody={setBody} />
            : <BackdropPicker size="lg" value={mood} onChange={setMood} />}
          <div className="kit-onb__actions">
            {step === BODY_STEP ? (
              // No "Skip": the mannequin needs these details.
              <Button size="lg" block disabled={!bodyProfile} onClick={() => setStep(AVATAR_STEP)}>Continue</Button>
            ) : step === AVATAR_STEP ? (
              <>
                <Button size="lg" block disabled={!hasPhotos} onClick={() => setStep(BACKDROP_STEP)}>Continue</Button>
                <TextButton tone="quiet" onClick={() => {
                  setFace({});
                  setBody(null);
                  setStep(BACKDROP_STEP);
                }}>Skip for now</TextButton>
              </>
            ) : (
              <>
                <Button size="lg" block loading={saving} onClick={finish}>Open studio</Button>
                {saveError ? <p className="kit-onb__error" role="alert">Your details were not saved. {saveError}</p> : null}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
