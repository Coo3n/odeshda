// The clothes a signed-in user has uploaded. The local server keeps them in SQLite, each with its photo
// (server/src/wardrobeRoutes.ts). So they are there again after a reload, and on every device the user signs in on.
//
// The demo studio has no account. Its uploads live in the page and are gone after a reload.
//
// What is kept is the picture on the garment's tile, and the "details" below. The picture is the normalized clothing:
// the clean cutout that the 3D build made from the user's photo (services/api.ts). The raw photo is not kept here.
// The server calls this picture the "photo". The 3D garment is not in the database either: the details hold its
// address (meshUrl), and the file stays in the server's folder for 3D builds.

import { CATEGORIES } from '../../../shared/garmentVocabulary';
import type { Garment } from '../types';
import { keepKnownTags } from './garmentLabels';
import { fetchAsBlob, fetchAsBlobUrl } from './privateFile';

/**
 * The fields of a garment that the server keeps as its "details". The server stores them as they are and never reads them.
 * To keep one more field: add it here, in saveGarment and in readDetails. The server needs no change.
 *
 * Not kept: `id` (it is in the address), `status` (a saved garment is always ready) and `src` (a blob: URL only
 * works in the page that made it, so the photo itself is sent as a file).
 */
type SavedDetails = Pick<Garment, 'name' | 'description' | 'category' | 'tags' | 'color' | 'meshUrl'>;

const signInHeader = (idToken: string) => ({ Authorization: 'Bearer ' + idToken });
const garmentUrl = (garmentId: string) => '/api/garments/' + encodeURIComponent(garmentId);

/** Why the server refused a call, in the server's own words when it gave any. */
async function whyRefused(response: Response): Promise<string> {
  // When the server is not running, the answer can be an error page and not JSON.
  const answer: unknown = await response.json().catch(() => null);
  const reason = typeof answer === 'object' && answer !== null && 'error' in answer ? String(answer.error) : 'no reason given';
  return `The server refused (status ${response.status}): ${reason}`;
}

/**
 * Checks details that come back from the server. They can be from an older version of the website, so every field
 * is checked. Returns null when the name or the category is missing, because a tile cannot be shown without them.
 */
function readDetails(details: unknown): SavedDetails | null {
  if (typeof details !== 'object' || details === null) return null;
  const { name, description, category, tags, color, meshUrl } = details as Record<string, unknown>;
  const knownCategory = CATEGORIES.find(known => known === category);
  if (typeof name !== 'string' || !name || !knownCategory) return null;
  const safeMeshUrl = typeof meshUrl === 'string' && meshUrl.startsWith('/') ? meshUrl : undefined;
  return {
    name,
    category: knownCategory,
    description: typeof description === 'string' ? description : undefined,
    tags: Array.isArray(tags) ? keepKnownTags(tags) : undefined,
    color: typeof color === 'string' ? color : undefined,
    meshUrl: safeMeshUrl,
  };
}

/**
 * Turns one entry of the server's list into a garment for the wardrobe, and downloads its photo.
 * Returns null for an entry that cannot be used. One broken garment must not hide all the others.
 */
async function toGarment(entry: unknown, idToken: string): Promise<Garment | null> {
  const { id, details, photoUrl } = (typeof entry === 'object' && entry !== null ? entry : {}) as Record<string, unknown>;
  const knownDetails = readDetails(details);
  if (typeof id !== 'string' || typeof photoUrl !== 'string' || !knownDetails) {
    console.warn('Left out a saved garment that this version of the website cannot read', entry);
    return null;
  }
  try {
    return { id, ...knownDetails, status: 'ready', src: await fetchAsBlobUrl(photoUrl, idToken) };
  } catch (error) {
    console.warn(`Left out the saved garment "${knownDetails.name}", because its photo did not load`, error);
    return null;
  }
}

/**
 * The saved garments of the signed-in user, newest first, ready to show.
 * The `src` of each garment is a blob: URL of its photo. Call URL.revokeObjectURL on it when the garment is not shown.
 * Throws when the server gives no list.
 */
export async function loadSavedGarments(idToken: string): Promise<Garment[]> {
  const response = await fetch('/api/garments', { headers: signInHeader(idToken) });
  if (!response.ok) throw new Error(await whyRefused(response));
  const answer: unknown = await response.json().catch(() => null);
  const entries: unknown = typeof answer === 'object' && answer !== null && 'garments' in answer ? answer.garments : null;
  if (!Array.isArray(entries)) throw new Error('The server sent no list of saved clothes.');
  const garments = await Promise.all(entries.map(entry => toGarment(entry, idToken)));
  return garments.filter(garment => garment !== null);
}

/**
 * Saves one garment in the signed-in user's account, with the picture on its tile (garment.src).
 * A saved garment with the same id is replaced.
 * The server takes JPEG, PNG and WebP pictures of up to 10 MB (server/src/wardrobeRoutes.ts).
 * Throws when the garment has no picture, when the picture cannot be downloaded, or when the server did not save
 * the garment.
 */
export async function saveGarment(idToken: string, garment: Garment): Promise<void> {
  if (!garment.src) throw new Error('The garment has no picture to save.');
  // The picture of a new upload needs no sign-in: it is a file of the 3D build, or a blob: URL of this page.
  const picture = await fetchAsBlob(garment.src, null);
  const details: SavedDetails = {
    name: garment.name,
    description: garment.description,
    category: garment.category,
    tags: garment.tags,
    color: garment.color,
    meshUrl: garment.meshUrl,
  };
  const form = new FormData();
  form.append('details', JSON.stringify(details));
  form.append('photo', picture);
  // No Content-Type header here: the browser writes it, with the line that separates the two parts of the form.
  const response = await fetch(garmentUrl(garment.id), { method: 'PUT', headers: signInHeader(idToken), body: form });
  if (!response.ok) throw new Error(await whyRefused(response));
}

/**
 * Removes one garment and its photo from the signed-in user's account.
 * Does nothing when the account has no garment with this id. Throws when the server did not answer.
 */
export async function deleteSavedGarment(idToken: string, garmentId: string): Promise<void> {
  const response = await fetch(garmentUrl(garmentId), { method: 'DELETE', headers: signInHeader(idToken) });
  if (!response.ok) throw new Error(await whyRefused(response));
}
