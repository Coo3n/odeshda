import type { Request, Response } from 'express';
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { Auth0Settings } from './config.ts';

/** The signed-in user, as proven by a valid Auth0 token. */
export interface AuthUser {
  /** Auth0's permanent id of the user (the "sub" value in the token), for example "auth0|65f1c0a9". */
  userId: string;
  /** Null when the sign-in method gives no email address. */
  email: string | null;
}

/** Returns the user when the token is valid. Returns null when it is not. */
export type VerifyToken = (token: string) => Promise<AuthUser | null>;

/**
 * Wraps a route so that it only runs for a request with a valid token, and gives the route the user from that token.
 * app.ts makes the wrapper (forSignedInUser) and hands it to the files that add more routes.
 */
export type ForSignedInUser = (
  route: (user: AuthUser, request: Request, response: Response) => void | Promise<void>,
) => (request: Request, response: Response) => Promise<void>;

/** Without Auth0, even a request with an authorization header stays anonymous. */
export function createAuth0Verifier(settings: Auth0Settings | null): VerifyToken {
  if (!settings) return async () => null;
  const issuer = `https://${settings.domain}/`;
  return createTokenVerifier({
    issuer,
    audience: settings.clientId,
    keys: createRemoteJWKSet(new URL('.well-known/jwks.json', issuer)),
  });
}

interface VerifierSettings {
  /** Who must have issued the token: "https://<Auth0 domain>/". */
  issuer: string;
  /** Who the token must be made for: the client id of the website's Auth0 application. */
  audience: string;
  /** Finds the public key that must have signed the token. */
  keys: JWTVerifyGetKey;
}

/**
 * Builds the function that checks an Auth0 ID token (a signed text that says who the user is).
 * A token is accepted only if Auth0 signed it, it was made for this website, and it has not expired.
 *
 * This is the only place that decides who a request comes from. Never read the user id from anywhere else.
 */
export function createTokenVerifier({ issuer, audience, keys }: VerifierSettings): VerifyToken {
  return async token => {
    try {
      const { payload } = await jwtVerify(token, keys, { issuer, audience, algorithms: ['RS256'] });
      if (!payload.sub) return null;
      return { userId: payload.sub, email: typeof payload.email === 'string' ? payload.email : null };
    } catch (error) {
      // A JOSEError means the token itself is bad: wrong signature, wrong issuer or audience, expired, or not a token.
      if (error instanceof errors.JOSEError) {
        console.warn(`Rejected a token: ${error.code}`);
        return null;
      }
      // Anything else is our problem, for example no network to fetch Auth0's keys. Do not call that "signed out".
      throw error;
    }
  };
}
