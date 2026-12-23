import { useAuth0 } from '@auth0/auth0-react';
import { useCallback, useEffect, useState } from 'react';
import { AUTH0_ENABLED, AUTH0_LOCAL_ORIGIN } from '../config';
import { LOCAL_SIGN_IN, localSignInTarget } from './localSignIn';
import { sessionToken } from './sessionToken';

/** Who is using the mirror: a visitor in the demo studio, or a signed-in user. */
export type Session =
  | { kind: 'demo'; expired?: boolean }
  | { kind: 'user'; userId: string; email: string };

/**
 * The only place the app asks Auth0 who is signed in. The rest of the app uses this hook and does not import Auth0.
 * Sign-in and sign-out both leave the page for Auth0 and come back, so the app always restarts with a fresh session.
 */
function useAuth0Session() {
  const { isLoading, isAuthenticated, user, error, loginWithRedirect, logout, getIdTokenClaims, getAccessTokenSilently } = useAuth0();
  const [startError, setStartError] = useState<string | null>(null);
  const [expiredUser, setExpiredUser] = useState<string>();

  const signIn = useCallback(async () => {
    setStartError(null);
    try {
      const target = await localSignInTarget(window.location.origin, AUTH0_LOCAL_ORIGIN);
      if (target) window.location.assign(target);
      else await loginWithRedirect();
    } catch (reason) {
      setStartError(reason instanceof Error ? reason.message : 'Could not open the sign-in page.');
    }
  }, [loginWithRedirect]);

  useEffect(() => {
    if (isLoading || location.origin !== AUTH0_LOCAL_ORIGIN || location.search || location.hash !== LOCAL_SIGN_IN) return;
    window.history.replaceState({}, document.title, location.pathname);
    if (!error) void signIn();
  }, [isLoading, isAuthenticated, error, signIn]);

  // A failed sign-in leaves "?error=…" in the address bar. Remove it, so a page reload does not show the old error again.
  useEffect(() => {
    if (error) window.history.replaceState({}, document.title, window.location.pathname);
  }, [error]);

  // The SDK shares concurrent renewal requests. Never send its access token
  // in place of the ID token expected by this API.
  const getIdToken = useCallback(async () => {
    if (!user?.sub) throw new Error('Nobody is signed in.');
    try {
      return await sessionToken(user.sub, getIdTokenClaims, () =>
        getAccessTokenSilently({ cacheMode: 'off', timeoutInSeconds: 8 }));
    } catch (reason) {
      setExpiredUser(user.sub);
      throw reason;
    }
  }, [user?.sub, getIdTokenClaims, getAccessTokenSilently]);

  const session: Session = isAuthenticated && user?.sub && user.sub !== expiredUser
    // Some sign-in methods give no email address. Then show the name instead.
    ? { kind: 'user', userId: user.sub, email: user.email ?? user.name ?? 'your account' }
    : { kind: 'demo', expired: Boolean(expiredUser) };

  return {
    /** True while Auth0 restores the session or finishes a sign-in. Show nothing user-specific until it is false. */
    isLoading,
    session,
    /** Why the last sign-in failed, or null. */
    signInError: startError ?? error?.message ?? null,
    /** Goes to Auth0's hosted page. Sign-in and sign-up are the same flow there. */
    signIn,
    /** Ends the Auth0 session and returns to the demo studio. */
    signOut: () => logout({ logoutParams: { returnTo: window.location.origin } }),
    /**
     * The Auth0 ID token of the signed-in user: a signed text that proves who the user is. Send it to our server
     * with every call. It is valid for some hours after sign-in. Fails when nobody is signed in.
     */
    getIdToken,
  };
}

async function unavailable(): Promise<never> {
  throw new Error('Accounts are disabled in this local demo.');
}

function useLocalSession(): ReturnType<typeof useAuth0Session> {
  return {
    isLoading: false,
    session: { kind: 'demo' },
    signInError: null,
    signIn: unavailable,
    signOut: unavailable,
    getIdToken: unavailable,
  };
}

// The build settings are constant. Demo-only builds never try to restore a cached Auth0 session.
export const useSession = AUTH0_ENABLED ? useAuth0Session : useLocalSession;
