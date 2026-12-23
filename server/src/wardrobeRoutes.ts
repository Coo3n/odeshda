// The clothes a signed-in user has uploaded. The database keeps one row per garment, with its photo (usersDb.ts).
//
//   GET    /api/garments             -> { garments: [{ id, details, photoUrl }] }, newest first
//   PUT    /api/garments/:id         <- a multipart form with "details" (JSON text) and "photo" (one image file)
//                                    -> { garment: { id, details, photoUrl } }
//   GET    /api/garments/:id/photo   -> the photo
//   DELETE /api/garments/:id         -> status 204
//
// "details" is what the website needs to show the garment again: its name, description, category, tags and colour.
// The server does not read these fields. It checks that details is a JSON object of a sane size, keeps it, and gives
// it back unchanged. The website decides which fields exist and checks them when it loads a garment
// (web/src/services/wardrobe.ts). So a new field on the website needs no change here.
//
// The demo studio has no account, so it has no routes here: its uploads stay in the browser page.

import type { Express } from 'express';
import type { ForSignedInUser } from './auth.ts';
import { readMultipartForm, sendBytes, UploadError } from './binaryHttp.ts';
import { PHOTO_TYPES } from './garmentLabels.ts';
import type { StoredGarment, UsersDb } from './usersDb.ts';

/** The largest photo the server keeps. A phone photo has 2 to 6 MB. */
export const MAX_GARMENT_PHOTO_BYTES = 10 * 1024 * 1024;
/** The largest "details" text. The details of a garment have a few hundred characters. */
export const MAX_DETAILS_CHARS = 4000;
/** One user can keep this many garments. The limit stops one account from filling the disk. */
export const MAX_GARMENTS_PER_USER = 200;
// The whole form is a little larger than the photo in it: the details and the form's own lines come on top.
const MAX_FORM_BYTES = MAX_GARMENT_PHOTO_BYTES + 64 * 1024;

// The website makes the id. It becomes part of an address, so only letters, digits, "-" and "_" are allowed.
const GARMENT_ID = /^[A-Za-z0-9_-]{1,80}$/;

/** A garment the way the website gets it. The photo has its own address, because it is a file and not JSON. */
function toAnswer(garment: StoredGarment) {
  return {
    id: garment.id,
    details: JSON.parse(garment.detailsJson) as Record<string, unknown>,
    photoUrl: `/api/garments/${garment.id}/photo`,
  };
}

/** True for JSON text that holds an object, such as {"name":"Blue jeans"}. A list, a number or broken JSON is not accepted. */
function isJsonObject(text: string): boolean {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
}

/**
 * Reads and checks the form of a PUT request. Throws an UploadError that says what is wrong.
 * This is the only door for garment data into the database, so every rule is checked here.
 */
async function readGarmentForm(form: FormData): Promise<{ detailsJson: string; photoBytes: Uint8Array; photoType: string }> {
  const details = form.get('details');
  if (typeof details !== 'string' || details.length > MAX_DETAILS_CHARS || !isJsonObject(details)) {
    throw new UploadError(400, `details must be a JSON object with at most ${MAX_DETAILS_CHARS} characters.`);
  }
  const photo = form.get('photo');
  if (!(photo instanceof File) || photo.size === 0) {
    throw new UploadError(400, 'Attach the photo of the garment as "photo".');
  }
  // Only these picture types are kept. The photo is sent back with its type, and a browser must never get
  // a file from us that it would run as a web page or a script.
  if (!PHOTO_TYPES.includes(photo.type)) {
    throw new UploadError(400, `The photo must be one of: ${PHOTO_TYPES.join(', ')}.`);
  }
  if (photo.size > MAX_GARMENT_PHOTO_BYTES) {
    throw new UploadError(413, 'The photo is too large.');
  }
  return { detailsJson: details, photoBytes: new Uint8Array(await photo.arrayBuffer()), photoType: photo.type };
}

/**
 * Adds the wardrobe routes to the app.
 * Every route is wrapped in forSignedInUser. So the user always comes from the token, never from the request:
 * one user cannot read, change or remove the garments of another.
 */
export function registerWardrobeRoutes(app: Express, users: UsersDb, forSignedInUser: ForSignedInUser): void {
  app.get('/api/garments', forSignedInUser((user, _request, response) => {
    response.json({ garments: users.listGarments(user.userId).map(toAnswer) });
  }));

  app.put('/api/garments/:id', forSignedInUser(async (user, request, response) => {
    const id = String(request.params.id ?? '');
    if (!GARMENT_ID.test(id)) {
      response.status(400).json({ error: 'The garment id may only have letters, digits, "-" and "_", and at most 80 characters.' });
      return;
    }
    // Saving an id again replaces that garment, so the limit only counts for a new id.
    if (!users.hasGarment(user.userId, id) && users.countGarments(user.userId) >= MAX_GARMENTS_PER_USER) {
      response.status(409).json({ error: `The wardrobe is full. It holds at most ${MAX_GARMENTS_PER_USER} garments.` });
      return;
    }

    let garment: Awaited<ReturnType<typeof readGarmentForm>>;
    try {
      garment = await readGarmentForm(await readMultipartForm(request, MAX_FORM_BYTES));
    } catch (error) {
      // Any other error is a bug and goes to the error handler in app.ts.
      if (!(error instanceof UploadError)) throw error;
      response.status(error.status).json({ error: error.message });
      return;
    }

    const stored: StoredGarment = { id, detailsJson: garment.detailsJson };
    users.saveGarment(user.userId, stored, { bytes: garment.photoBytes, contentType: garment.photoType });
    response.json({ garment: toAnswer(stored) });
  }));

  app.get('/api/garments/:id/photo', forSignedInUser((user, request, response) => {
    const photo = users.getGarmentPhoto(user.userId, String(request.params.id ?? ''));
    if (!photo) {
      response.status(404).json({ error: 'Garment not found.' });
      return;
    }
    sendBytes(response, photo.bytes, photo.contentType);
  }));

  app.delete('/api/garments/:id', forSignedInUser((user, request, response) => {
    users.deleteGarment(user.userId, String(request.params.id ?? ''));
    response.status(204).end();
  }));
}
