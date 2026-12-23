import { useEffect, useState } from 'react';
import { useSession } from './auth/useSession';
import { Button } from './components/core/Button';
import { Spinner } from './components/core/Spinner';
import { TextButton } from './components/core/TextButton';
import { BodyProfileError, loadBodyProfile, type BodyProfile } from './services/bodyProfile';
import { loadAccountMood } from './services/preferences';
import { Closet } from './studio/closet/Closet';
import { Studio, type StudioProps } from './studio/Studio';
import type { Mood } from './types';

/** Full-screen spinner for the moments before the studio can open. */
function Splash() {
  return (
    <div className="kit-splash sg-neutral">
      <Spinner size={20} />
    </div>
  );
}

/** Where the loading of the user's saved data stands. */
type Load =
  | { status: 'loading' }
  | { status: 'loaded'; profile: BodyProfile | null; mood: Mood | null }
  // signedOut: the server did not accept the sign-in. Otherwise the server could not be reached.
  | { status: 'failed'; signedOut: boolean };

/**
 * The studio of a signed-in user. It first asks the server for what the studio needs before it can open:
 * - the saved body details, which decide whether the setup wizard must open
 * - the saved backdrop choice, so the mirror does not open with one backdrop and then jump to another
 */
function SignedInStudio(props: Omit<StudioProps, 'savedBodyProfile' | 'savedMood'>) {
  const { getIdToken, onSignOut } = props;
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  // "Try again" raises this number, which runs the effect below again.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Set when this run is out of date: "Try again" started a newer one, or the component is gone.
    let outdated = false;
    getIdToken()
      // Only the body details can fail here. Without a saved backdrop the studio opens with the one this browser remembers.
      .then(idToken => Promise.all([loadBodyProfile(idToken), loadAccountMood(idToken)]))
      .then(
        ([profile, mood]) => {
          if (!outdated) setLoad({ status: 'loaded', profile, mood });
        },
        (error: unknown) => {
          if (!outdated) setLoad({ status: 'failed', signedOut: error instanceof BodyProfileError && error.reason === 'signed-out' });
        },
      );
    return () => {
      outdated = true;
    };
  }, [getIdToken, attempt]);

  const tryAgain = () => {
    setLoad({ status: 'loading' });
    setAttempt(count => count + 1);
  };

  if (load.status === 'loading') return <Splash />;
  if (load.status === 'failed') {
    if (load.signedOut) {
      return <Studio {...props} key="demo" session={{ kind: 'demo', expired: true }} savedBodyProfile={null} savedMood={null} />;
    }
    return (
      <div className="kit-splash sg-neutral">
        <div className="kit-notice" role="alert">
          <p className="kit-notice__text">
            Your details did not load. Check that the Supergeil server is running.
          </p>
          <Button onClick={tryAgain}>Try again</Button>
          <TextButton tone="quiet" onClick={onSignOut}>Sign out</TextButton>
        </div>
      </div>
    );
  }
  return <Studio {...props} savedBodyProfile={load.profile} savedMood={load.mood} />;
}

/** Главный экран — фото-гардероб. Старая 3D-примерка открывается по адресу #3d. */
export function App() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const onHash = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  if (hash !== '#3d') return <Closet onOpen3d={() => (window.location.hash = '3d')} />;
  return (
    <>
      <StudioApp />
      <a className="od-back" href="#">← Гардероб</a>
    </>
  );
}

/** Waits until Auth0 knows who is signed in, then shows the studio for that session. */
function StudioApp() {
  const { isLoading, session, signInError, signIn, signOut, getIdToken } = useSession();

  // This takes a moment after a sign-in redirect. Without the wait, a signed-in user would first see the demo studio.
  if (isLoading) return <Splash />;

  const studioProps = { session, signInError, onSignIn: signIn, onSignOut: signOut, getIdToken };
  // The demo studio has no user, so there is nothing to load from the server.
  return session.kind === 'user' ? <SignedInStudio key={session.userId} {...studioProps} /> : <Studio {...studioProps} savedBodyProfile={null} savedMood={null} />;
}
