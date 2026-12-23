// The Auth0 SDK stores its sign-in transaction on the site that started it.
// Move to the registered address before calling the SDK. Never forward a
// callback, code, session or return URL from another port.
export const LOCAL_SIGN_IN = '#supergeil-sign-in';

export async function localSignInTarget(origin: string, registered: string, request = fetch) {
  const { hostname, protocol } = new URL(origin);
  if (!registered || registered === origin || protocol !== 'http:' ||
      !['localhost', '127.0.0.1', '[::1]'].includes(hostname)) return null;

  // A different local project may own this port. Only switch if it serves our app.
  try {
    const response = await request(registered + '/supergeil.webmanifest', {
      credentials: 'omit', cache: 'no-store', redirect: 'error',
      referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(2500),
    });
    if (response.ok && (await response.json()).name === 'Supergeil fitting mirror') {
      return registered + '/' + LOCAL_SIGN_IN;
    }
  } catch {
    // Includes an unavailable port and an unrelated development server.
  }
  throw new Error('Start Supergeil at ' + registered + ' to sign in. Another app may be using that port. You can still use the demo.');
}
