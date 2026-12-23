// Clothing photos go to the server. Body photos are measured locally in the browser.
import type { Category } from '../types';
import { pollBuild } from './pollBuild';
export { measureBodyPhoto } from '../bodyCapture/measureBodyPhoto';

/** One clothing photo on its way to the backend. */
export interface ClothesUpload {
  /** Id the browser gives the garment before the backend knows it. */
  id: string;
  file: File;
  name: string;
  /** Local URL of the photo, shown on the tile while the garment is processed. */
  previewUrl: string;
}

/**
 * What the backend reports when one uploaded garment is ready to wear.
 * The worker classifies the pattern. Optional names, descriptions and tags come from garmentLabels.ts.
 */
export interface ReadyGarment {
  /**
   * The picture for the tile: the normalized clothing, a clean cutout that the server made from the photo.
   * After a build that failed before the photo was normalized, there is no such picture, and this is the raw photo
   * (ClothesUpload.previewUrl).
   */
  src: string;
  color: string;
  meshUrl?: string;
  category?: Category;
}

/** What batchUploadClothes tells its caller about each uploaded photo. `id` is the id of the ClothesUpload. */
export interface ClothesUploadEvents {
  /**
   * Runs once per item, when the server starts its build. The first thing the build does is to normalize the photo.
   * Before that, the item waits behind the builds of the items before it.
   * Does not run for an item whose build fails before it starts.
   */
  onBuildStarted: (id: string) => void;
  /**
   * Runs once per item, when the server has normalized the photo. `pictureUrl` is the address of the normalized
   * clothing, a clean cutout of the garment. The server goes on to build the 3D garment from it.
   * Always runs before onReady. Only for an item whose build failed before this point it does not run at all.
   */
  onNormalized: (id: string, pictureUrl: string) => void;
  /**
   * Runs once per item, as the last event: when its 3D garment is ready, or when its build failed. After a failed
   * build the garment has no meshUrl, and the mannequin wears a simple shape in the average colour of the photo.
   */
  onReady: (id: string, garment: ReadyGarment) => void;
}

const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

/**
 * Guess the category from the file name, for example "black-jeans.png" is bottoms. Anything unknown is a top.
 * This is only the first guess for a new upload. For a signed-in user, garmentLabels.ts replaces it with the
 * category that the model sees in the photo.
 */
export function guessCategory(name: string): Category {
  const lower = name.toLowerCase();
  if (/(pant|trouser|jean|denim|skirt|short|legging|chino)/.test(lower)) return 'bottoms';
  if (/(coat|jacket|blazer|parka|trench|cardigan|gilet)/.test(lower)) return 'outerwear';
  return 'tops';
}

const FALLBACK_COLOR = '#9C958B';

/**
 * The average colour of a photo. A white backdrop is ignored.
 * Only for a garment whose 3D build failed: the mannequin then wears a simple shape in this colour (batchUploadClothes).
 */
function sampleColor(imageUrl: string): Promise<string> {
  return new Promise(resolve => {
    const image = new Image();
    image.onerror = () => resolve(FALLBACK_COLOR);
    image.onload = () => {
      const SIZE = 24;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = SIZE;
      const context = canvas.getContext('2d');
      if (!context) return resolve(FALLBACK_COLOR);
      context.drawImage(image, 0, 0, SIZE, SIZE);
      const pixels = context.getImageData(0, 0, SIZE, SIZE).data;

      // Sum the colour of all visible pixels, and separately of the visible pixels that are not near-white.
      const all = { r: 0, g: 0, b: 0, count: 0 };
      const notWhite = { r: 0, g: 0, b: 0, count: 0 };
      for (let i = 0; i < pixels.length; i += 4) {
        const [r, g, b, alpha] = [pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]];
        if (alpha < 128) continue;
        all.r += r; all.g += g; all.b += b; all.count += 1;
        if (r > 232 && g > 232 && b > 232) continue;
        notWhite.r += r; notWhite.g += g; notWhite.b += b; notWhite.count += 1;
      }
      // A garment that is white itself has no "not white" pixels, so fall back to all pixels.
      const sum = notWhite.count ? notWhite : all;
      if (!sum.count) return resolve(FALLBACK_COLOR);
      resolve(`rgb(${Math.round(sum.r / sum.count)},${Math.round(sum.g / sum.count)},${Math.round(sum.b / sum.count)})`);
    };
    image.src = imageUrl;
  });
}

/**
 * Upload clothing photos to the local server. It builds one 3D garment (.glb) per photo, in a version for the male
 * and one for the female mannequin. All builds start at once; the server works through them one after another.
 *
 * Starting a build needs a sign-in. Pass `getIdToken` for a signed-in user. Pass null for a visitor of the demo
 * studio: the build then starts through /api/demo/garment-3d/jobs, which needs no sign-in. That route only works on
 * this computer's own address. The public tunnel address blocks it, so there a visitor's garment becomes the simple
 * shape of a failed build. server/src/garment3dRoutes.ts explains why.
 *
 * The server does not say how far a build is. It only says that the build waits, runs, is ready or has failed.
 * ClothesUploadEvents lists what the caller hears about. Call the returned function to stop listening.
 */
export function batchUploadClothes(
  items: ClothesUpload[],
  { onBuildStarted, onNormalized, onReady }: ClothesUploadEvents,
  getIdToken: (() => Promise<string>) | null,
): () => void {
  let stopped = false;

  const processOne = async (item: ClothesUpload) => {
    // The address of the normalized clothing, once the server has made it.
    let normalizedUrl: string | null = null;
    try {
      const form = new FormData();
      form.append('file', item.file);
      // The token is asked for again for each photo, so it is never out of date.
      const startRes = getIdToken
        ? await fetch('/api/garment-3d/jobs', { method: 'POST', body: form, headers: { Authorization: 'Bearer ' + (await getIdToken()) } })
        : await fetch('/api/demo/garment-3d/jobs', { method: 'POST', body: form });
      if (!startRes.ok) throw new Error(`Garment upload failed (${startRes.status})`);
      const started = (await startRes.json()) as { jobId: string };

      const pollUrl = `/api/garment-3d/jobs/${encodeURIComponent(started.jobId)}`;
      let buildStarted = false;
      while (!stopped) {
        await wait(buildStarted ? 650 : 320);
        if (stopped) return;
        const pollRes = await pollBuild(pollUrl, undefined, () => stopped);
        if (!pollRes.ok) throw new Error(`Garment poll failed (${pollRes.status})`);
        const job = (await pollRes.json()) as {
          status: 'queued' | 'running' | 'ready' | 'failed';
          error?: string | null;
          /** The normalized clothing while the 3D garment is still built. Null before the server has made it. */
          cutoutUrl?: string | null;
          garment?: { cutoutUrl: string; meshUrl: string; color: string; category?: Category };
        };
        if (job.status === 'failed') {
          throw new Error(job.error ?? '3D garment generation failed');
        }
        // The status is 'queued' while the item waits behind other builds, and 'running' from the start of its own build.
        if (job.status === 'running' && !buildStarted && !stopped) {
          buildStarted = true;
          onBuildStarted(item.id);
        }
        // A fast build can deliver the cutout and meshes in the same response.
        const newNormalizedUrl = job.cutoutUrl ?? job.garment?.cutoutUrl;
        if (newNormalizedUrl && !normalizedUrl && !stopped) {
          normalizedUrl = newNormalizedUrl;
          onNormalized(item.id, normalizedUrl);
        }
        if (job.status === 'ready' && job.garment) {
          if (!stopped) {
            onReady(item.id, {
              src: job.garment.cutoutUrl,
              meshUrl: job.garment.meshUrl,
              color: job.garment.color,
              ...(job.garment.category ? { category: job.garment.category } : {}),
            });
          }
          return;
        }
      }
    } catch (error) {
      if (stopped) return;
      console.error(`3D garment generation failed for "${item.name}", falling back to tailored shell`, error);
      if (!stopped) {
        // The tile keeps the normalized clothing when the build got that far. It goes back to the raw photo only when not.
        onReady(item.id, { src: normalizedUrl ?? item.previewUrl, color: await sampleColor(item.previewUrl) });
      }
    }
  };

  for (const item of items) {
    void processOne(item);
  }
  return () => {
    stopped = true;
  };
}
