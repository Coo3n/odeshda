interface Claims {
  __raw: string;
  sub?: string;
  exp?: number;
}

// Auth0 can restore a profile after the ID token has expired. Reading claims
// alone never renews it. Let the SDK renew once, then read the new ID token.
// The API still verifies the signature, issuer, audience and expiration.
export async function sessionToken(
  userId: string,
  read: () => Promise<Claims | undefined>,
  renew: () => Promise<unknown>,
) {
  let claims = await read();
  if (!claims || (claims.exp ?? 0) <= Date.now() / 1000 + 60) {
    await renew();
    claims = await read();
  }
  // An old component must never make a request for a different account.
  if (claims?.sub !== userId || !claims.__raw || !claims.exp || claims.exp <= Date.now() / 1000) {
    throw new Error('Sign in again to use your saved wardrobe.');
  }
  return claims.__raw;
}
