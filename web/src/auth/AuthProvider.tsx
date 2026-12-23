import { Auth0Provider } from '@auth0/auth0-react';
import type { ReactNode } from 'react';
import { AUTH0_CLIENT_ID, AUTH0_DOMAIN, AUTH0_ENABLED } from '../config';

/**
 * Connects the app to Auth0. Sign-in and sign-up happen on Auth0's own hosted page ("Universal Login"),
 * so this app has no password form and never sees a password.
 *
 * The Auth0 application must be of type "Single Page Application" and must list the address of this site
 * (http://localhost:5173) under Allowed Callback URLs, Allowed Logout URLs and Allowed Web Origins.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  if (!AUTH0_ENABLED) return children;
  return (
    <Auth0Provider
      domain={AUTH0_DOMAIN}
      clientId={AUTH0_CLIENT_ID}
      // After sign-in Auth0 sends the browser back to this address.
      authorizationParams={{ redirect_uri: window.location.origin }}
      // Keep the session in localStorage so a page reload does not sign the user out. The default (memory only)
      // needs third-party cookies to restore a session, and browsers block those on localhost.
      // Trade-off: a script injected into the page could read the session. That is acceptable for the local demo.
      cacheLocation="localstorage"
    >
      {children}
    </Auth0Provider>
  );
}
