import express, { type ErrorRequestHandler, type Request, type Response } from 'express';
import { CATEGORIES } from '../../shared/garmentVocabulary.ts';
import type { AuthUser, VerifyToken } from './auth.ts';
import { registerAvatarRoutes, type AvatarRouteOptions } from './avatarRoutes.ts';
import { parseBodyProfile } from './bodyProfile.ts';
import { parseSpeechRequest, speakCritiqueAtElevenLabs, type SpeakCritique } from './criticSpeech.ts';
import { parseReviewBody, MAX_OUTFIT_IMAGE_BYTES, reviewOutfitAtOpenAi, type ReviewOutfit } from './critics.ts';
import { registerGarment3dRoutes, type Garment3dRouteOptions } from './garment3dRoutes.ts';
import { labelGarmentAtOpenAi, MAX_PHOTO_BYTES, PHOTO_TYPES, type LabelGarment } from './garmentLabels.ts';
import { registerLookRenderRoutes, type LookRenderRouteOptions } from './lookRenderRoutes.ts';
import { parsePreferences } from './preferences.ts';
import type { UsersDb } from './usersDb.ts';
import { parseVoiceSessionRequest, startVoiceSessionAtOpenAi, type StartVoiceSession } from './voice.ts';
import { registerWardrobeRoutes } from './wardrobeRoutes.ts';

interface AppParts {
  verifyToken: VerifyToken;
  users: UsersDb;
  /** Starts a voice session at OpenAI. Leave it out to use the real one from voice.ts. The tests pass a fake. */
  startVoiceSession?: StartVoiceSession;
  /** Names a clothing photo at OpenAI. Leave it out to use the real one from garmentLabels.ts. The tests pass a fake. */
  labelGarment?: LabelGarment;
  avatarOptions?: AvatarRouteOptions;
  garment3dOptions?: Garment3dRouteOptions;
  lookRenderOptions?: LookRenderRouteOptions;
  /** Generates the six outfit notes. Tests can pass a stand-in. */
  reviewOutfit?: ReviewOutfit;
  speakCritique?: SpeakCritique;
}

/** The token from an "Authorization: Bearer <token>" header, or null. */
function bearerToken(request: Request): string | null {
  const match = /^Bearer (.+)$/.exec(request.headers.authorization ?? '');
  return match ? match[1] : null;
}

/**
 * Builds the HTTP API for the mirror.
 *
 *   GET /api/profile   -> { profile: { gender, heightCm, weightKg, proportions? } }, or { profile: null } when nothing is saved yet
 *   PUT /api/profile   <- { gender, heightCm, weightKg, proportions? }   -> { profile: ... }
 *   GET /api/preferences   -> { preferences: { mood } }, or { preferences: null } when nothing is saved yet
 *   PUT /api/preferences   <- { mood }   -> { preferences: ... }
 *   /api/garments...   the user's uploaded clothes, see wardrobeRoutes.ts
 *   /api/avatar...   the user's 3D head, see avatarRoutes.ts
 *   POST /api/voice/session   <- { sdp, questions }   -> { sdp }   starts a voice session at OpenAI, see voice.ts
 *   POST /api/garments/labels   <- one photo as the body   -> { labels: { name, description, category, tags } }   see garmentLabels.ts
 *   POST /api/critics/review  <- JPEG frame or { jpeg, wardrobe } -> { critiques, suggestions? }   see critics.ts
 *   POST /api/critics/speech  <- { critic, text }    -> MP3 audio       see criticSpeech.ts
 *
 * Every request in this list needs the header "Authorization: Bearer <Auth0 ID token>".
 * The 3D clothes are in garment3dRoutes.ts (/api/garment-3d...): starting a build needs the header too.
 * The local look render is in lookRenderRoutes.ts (/api/demo/look-render...).
 * Only the routes under /api/demo need no sign-in, so that the demo studio can build a head and 3D clothes.
 * The public tunnel blocks /api/demo (docs/cloudflare-tunnel.md). Their two files say more.
 */
export function createApp({
  verifyToken, users, avatarOptions, garment3dOptions, lookRenderOptions, startVoiceSession = startVoiceSessionAtOpenAi,
  labelGarment = labelGarmentAtOpenAi, reviewOutfit = reviewOutfitAtOpenAi, speakCritique = speakCritiqueAtElevenLabs,
}: AppParts) {
  const app = express();
  // The review can include a 512 KiB JPEG encoded as base64 alongside wardrobe labels.
  app.post('/api/critics/review', express.json({ limit: '768kb' }));
  app.use(express.json());

  /**
   * Wraps a route so it only runs for a request with a valid Auth0 token.
   * The route gets the user from the token. It must never take a user id from the URL or the request body:
   * that would let one user read or change the row of another.
   */
  const forSignedInUser = (route: (user: AuthUser, request: Request, response: Response) => void | Promise<void>) =>
    async (request: Request, response: Response) => {
      const token = bearerToken(request);
      const user = token ? await verifyToken(token) : null;
      if (!user) {
        response.status(401).json({ error: 'Sign in again.' });
        return;
      }
      await route(user, request, response);
    };

  app.get('/api/profile', forSignedInUser((user, _request, response) => {
    response.json({ profile: users.getProfile(user.userId) });
  }));

  app.put('/api/profile', forSignedInUser((user, request, response) => {
    const result = parseBodyProfile(request.body);
    if ('error' in result) {
      response.status(400).json({ error: result.error });
      return;
    }
    users.saveProfile(user, result.profile);
    response.json({ profile: result.profile });
  }));

  app.get('/api/preferences', forSignedInUser((user, _request, response) => {
    response.json({ preferences: users.getPreferences(user.userId) });
  }));

  app.put('/api/preferences', forSignedInUser((user, request, response) => {
    const result = parsePreferences(request.body);
    if ('error' in result) {
      response.status(400).json({ error: result.error });
      return;
    }
    users.savePreferences(user.userId, result.preferences);
    response.json({ preferences: result.preferences });
  }));

  // Voice control: the browser sends its connection offer and gets OpenAI's answer back. voice.ts explains the steps.
  app.post('/api/voice/session', forSignedInUser(async (_user, request, response) => {
    const parsed = parseVoiceSessionRequest(request.body);
    if ('error' in parsed) {
      response.status(400).json({ error: parsed.error });
      return;
    }
    const result = await startVoiceSession(parsed.request);
    if ('error' in result) {
      response.status(result.status).json({ error: result.error });
      return;
    }
    response.status(201).json({ sdp: result.sdp });
  }));

  // Garment labels: the browser sends one clothing photo as the request body and gets the garment's name, description,
  // category and tags back. garmentLabels.ts explains the steps.
  // readPhoto turns the body into bytes when it has one of the photo types. A larger body ends in onError below.
  const readPhoto = express.raw({ type: PHOTO_TYPES, limit: MAX_PHOTO_BYTES });
  app.post('/api/garments/labels', readPhoto, forSignedInUser(async (_user, request, response) => {
    const mimeType = request.is(PHOTO_TYPES);
    const bytes: unknown = request.body;
    if (!mimeType || !Buffer.isBuffer(bytes) || bytes.length === 0) {
      response.status(400).json({ error: `Send one photo as the request body. Its content type must be one of: ${PHOTO_TYPES.join(', ')}.` });
      return;
    }
    const result = await labelGarment({ bytes, mimeType });
    if ('error' in result) {
      response.status(result.status).json({ error: result.error });
      return;
    }
    response.json({ labels: result.labels });
  }));

  const readOutfitFrame = express.raw({ type: 'image/jpeg', limit: MAX_OUTFIT_IMAGE_BYTES });
  app.post('/api/critics/review', readOutfitFrame, forSignedInUser(async (_user, request, response) => {
    const frame = parseReviewBody(request.body);
    if (!frame) {
      response.status(400).json({ error: 'Send a JPEG of the mirror outfit and valid wardrobe choices.' });
      return;
    }
    const selected = frame.wardrobe.length
      ? frame.wardrobe.filter(piece => piece.worn).map(piece => piece.category)
      : (request.get('X-Outfit-Layers') ?? '').split(',');
    const layers = CATEGORIES.filter(category => selected.includes(category));
    const controller = new AbortController();
    const abortReview = () => controller.abort();
    response.once('close', abortReview);
    try {
      const result = await reviewOutfit(frame.image, controller.signal, layers, frame.wardrobe);
      if (controller.signal.aborted) return;
      if ('error' in result) response.status(result.status).json({ error: result.error });
      else response.json(result);
    } finally {
      response.off('close', abortReview);
    }
  }));

  app.post('/api/critics/speech', forSignedInUser(async (_user, request, response) => {
    const speech = parseSpeechRequest(request.body);
    if (!speech) {
      response.status(400).json({ error: 'Choose a critic and send their comment.' });
      return;
    }
    const controller = new AbortController();
    const abortSpeech = () => controller.abort();
    response.once('close', abortSpeech);
    try {
      const result = await speakCritique(speech, controller.signal);
      if (controller.signal.aborted) return;
      if ('error' in result) response.status(result.status).json({ error: result.error });
      else response.set('Cache-Control', 'no-store').type('audio/mpeg').send(result.audio);
    } finally {
      response.off('close', abortSpeech);
    }
  }));

  registerAvatarRoutes(app, users, forSignedInUser, avatarOptions);
  registerWardrobeRoutes(app, users, forSignedInUser);
  registerGarment3dRoutes(app, forSignedInUser, garment3dOptions);
  registerLookRenderRoutes(app, lookRenderOptions);

  app.use((_request, response) => {
    response.status(404).json({ error: 'Not found.' });
  });

  // Express calls this for every error thrown above. It needs all four parameters to count as an error handler.
  const onError: ErrorRequestHandler = (error, _request, response, _next) => {
    // express.json() marks a request body that is not valid JSON with status 400.
    if (error?.status === 400) {
      response.status(400).json({ error: 'The request body is not valid JSON.' });
      return;
    }
    // Both image routes return 413 when their body exceeds the allowed size.
    if (error?.status === 413) {
      response.status(413).json({ error: 'The photo is too large.' });
      return;
    }
    console.error(error);
    response.status(500).json({ error: 'The server had a problem.' });
  };
  app.use(onError);

  return app;
}
