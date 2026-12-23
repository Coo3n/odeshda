// Asks our server for the labels of a garment: its name, a short description, its category and its tags.
//
// The labels are made from a picture of the garment. For a new upload that is the normalized clothing, the clean
// cutout that the 3D build made from the photo (addClothes in studio/Studio.tsx). It is not the raw photo: a raw
// photo can show a room, a person or other clothes, and the model would describe those too.
// The server passes the picture on to an OpenAI model that looks at it (server/src/garmentLabels.ts).
// Only signed-in users can do this, because every picture costs a little money at OpenAI.

import { CATEGORIES, TAG_GROUPS, type Category, type GarmentTag } from '../../../shared/garmentVocabulary';
import { fetchAsBlob } from './privateFile';

/** What the server found out about one garment. The fields have the same meaning as in the Garment type. */
export interface GarmentLabels {
  name: string;
  description: string;
  category: Category;
  tags: GarmentTag[];
}

// The picture is made smaller before it is sent. A large picture has many megabytes, which the model does not need.
// At this size small print on a garment is still readable.
const MAX_SIDE_PX = 1600;
const JPEG_QUALITY = 0.85;

/** A smaller JPEG copy of a picture. See-through parts become white, because JPEG cannot be see-through. */
async function shrinkPicture(picture: Blob): Promise<Blob> {
  const image = await createImageBitmap(picture);
  const scale = Math.min(1, MAX_SIDE_PX / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot resize pictures.');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('This browser could not resize the picture.'))), 'image/jpeg', JPEG_QUALITY);
  });
}

/** The tags from a list that this version of the website knows, in the order of the wardrobe filter. Other entries are dropped. */
export function keepKnownTags(tags: unknown[]): GarmentTag[] {
  return TAG_GROUPS.flatMap(group => group.tags.filter((tag: GarmentTag) => tags.includes(tag)));
}

/** The labels in the server's answer, or null when the answer is not what we expect. */
function readLabels(answer: unknown): GarmentLabels | null {
  const labels = typeof answer === 'object' && answer !== null && 'labels' in answer ? answer.labels : null;
  if (typeof labels !== 'object' || labels === null) return null;
  const { name, description, category, tags } = labels as Record<string, unknown>;

  const knownCategory = CATEGORIES.find(known => known === category);
  if (typeof name !== 'string' || !name || typeof description !== 'string' || !knownCategory || !Array.isArray(tags)) return null;
  return { name, description, category: knownCategory, tags: keepKnownTags(tags) };
}

/**
 * Sends one picture of a garment to the server and returns the garment's labels. Takes about 5 seconds.
 * `pictureUrl` is the address of the picture. It needs no sign-in: a file of the 3D build on our server, or a
 * blob: URL of this page.
 * Throws when the picture cannot be read or the server gives no labels. The caller then keeps the name it has.
 */
export async function requestGarmentLabels(idToken: string, pictureUrl: string): Promise<GarmentLabels> {
  const smallPicture = await shrinkPicture(await fetchAsBlob(pictureUrl, null));
  const response = await fetch('/api/garments/labels', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + idToken, 'Content-Type': 'image/jpeg' },
    body: smallPicture,
  });
  // When the server is not running, the answer can be an error page and not JSON.
  const answer: unknown = await response.json().catch(() => null);
  const labels = response.ok ? readLabels(answer) : null;
  if (!labels) throw new Error(`The server gave no labels for the picture (status ${response.status}).`);
  return labels;
}
