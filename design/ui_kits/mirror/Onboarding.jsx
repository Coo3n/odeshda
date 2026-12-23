// Registration and setup. Neutral on purpose: black, white and the logo. Colour first appears on the backdrop step.
// Three steps: sign in (Auth0, one hosted flow for sign-in and sign-up), avatar, backdrop.
// Stacked in portrait, split (statement left, step right) in landscape.
const SG_ONB_STEPS = [
  { title: 'Get in.', desc: 'Sign in or sign up. It is the same flow.' },
  { title: 'Build your avatar.', desc: 'Three shots of your face, one of your body. You can redo it later.' },
  { title: 'Pick your backdrop.', desc: 'Change it any time, right on the mirror.' },
];

function Onboarding({ onDone, onDemo }) {
  const { Logo, Button, TextButton, BackdropPicker } = window.SupergeilDesignSystem_a3156e;
  const [step, setStep] = React.useState(0);
  const [busy, setBusy] = React.useState(false);
  const [account, setAccount] = React.useState(null);
  const [face, setFace] = React.useState({});
  const [body, setBody] = React.useState(null);
  const [mood, setMood] = React.useState('street');

  const signIn = async () => {
    setBusy(true);
    const res = await window.SupergeilAPI.auth();
    setBusy(false); setAccount(res); setStep(1);
  };
  const finish = () => onDone({ account, mood, hasPhotos: sgHasPhotos(face, body), avatar: sgAvatarPayload(face, body) });
  const s = SG_ONB_STEPS[step];

  return (
    <div className="kit-onb sg-neutral">
      <header className="kit-onb__bar">
        <Logo height={34} />
        <div className="kit-onb__nav">
          {step > 0 ? <TextButton tone="quiet" onClick={() => setStep(step - 1)}>Back</TextButton> : null}
          <span>{step + 1} / {SG_ONB_STEPS.length}</span>
        </div>
      </header>
      <div className="kit-onb__body">
        <div className="kit-onb__intro">
          <h1 className="kit-onb__title">{s.title}</h1>
          <p className="kit-onb__desc">{s.desc}</p>
        </div>
        <div className="kit-onb__step" key={step}>
          {step === 1 ? <AvatarCapture face={face} setFace={setFace} body={body} setBody={setBody} />
            : step === 2 ? <BackdropPicker size="lg" value={mood} onChange={setMood} />
            : <span />}
          <div className="kit-onb__actions">
            {step === 0 ? (<>
              <Button size="lg" block loading={busy} onClick={signIn}>Sign in</Button>
              <TextButton tone="quiet" onClick={onDemo}>Enter demo studio</TextButton>
            </>) : step === 1 ? (<>
              <Button size="lg" block disabled={!sgHasPhotos(face, body)} onClick={() => setStep(2)}>Continue</Button>
              <TextButton tone="quiet" onClick={() => setStep(2)}>Skip for now</TextButton>
            </>) : (
              <Button size="lg" block onClick={finish}>Open studio</Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { Onboarding });
