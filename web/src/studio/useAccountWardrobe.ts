import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { deleteSavedGarment, loadSavedGarments, saveGarment } from '../services/wardrobe';
import type { Garment } from '../types';

interface AccountWardrobeOptions {
  /** False in the demo studio. The hook then does nothing, because there is no account to keep clothes in. */
  signedIn: boolean;
  /** The Auth0 ID token for calls to our server. */
  getIdToken: () => Promise<string>;
  /** The wardrobe on screen. */
  garments: Garment[];
  setGarments: Dispatch<SetStateAction<Garment[]>>;
}

/**
 * Keeps the uploaded clothes of a signed-in user in the user's account on the server (services/wardrobe.ts):
 * - When the studio opens, it adds the clothes from earlier visits to the wardrobe.
 * - It saves a new upload as soon as that garment is ready.
 * - It removes a garment from the account when the user removes it from the wardrobe.
 *
 * The wardrobe on screen never waits for the server. A call that fails is reported in the browser console only,
 * and the difference shows after the next reload.
 */
export function useAccountWardrobe({ signedIn, getIdToken, garments, setGarments }: AccountWardrobeOptions) {
  // The ids of the new uploads that are not saved yet.
  const unsavedUploads = useRef(new Set<string>());
  // The newest server call for each garment id. See inOrder.
  const lastCall = useRef(new Map<string, Promise<void>>());

  /**
   * Runs the server calls for one garment one after another, in the order they were asked for.
   * Without this, a delete could reach the server while the photo of the same garment is still uploading.
   * The server would then finish the save last, and keep a garment that the user has removed.
   */
  const inOrder = useCallback((garmentId: string, whatFailed: string, call: (idToken: string) => Promise<void>) => {
    const previous = lastCall.current.get(garmentId) ?? Promise.resolve();
    // The catch also means that a failed call does not stop the calls after it.
    lastCall.current.set(garmentId, previous.then(getIdToken).then(call).catch(error => console.warn(whatFailed, error)));
  }, [getIdToken]);

  // Load the clothes from earlier visits.
  useEffect(() => {
    if (!signedIn) return;
    // Set when the studio has gone away before the answer came.
    let cancelled = false;
    getIdToken().then(loadSavedGarments).then(
      saved => {
        if (cancelled) {
          // Nobody will show these photos, so free the memory they use.
          saved.forEach(garment => { if (garment.src) URL.revokeObjectURL(garment.src); });
          return;
        }
        // The saved clothes go in front of the demo wardrobe.
        // A garment that was uploaded while the list was loading is on screen already, so it is not added again.
        setGarments(list => [...saved.filter(garment => !list.some(item => item.id === garment.id)), ...list]);
      },
      (error: unknown) => console.warn('Could not load the saved clothes', error),
    );
    return () => {
      cancelled = true;
    };
  }, [signedIn, getIdToken, setGarments]);

  // Save each new upload once it is ready. From then on its picture is the normalized clothing, and its name,
  // category and tags are final (addClothes in Studio.tsx).
  useEffect(() => {
    for (const garment of garments) {
      if (!unsavedUploads.current.has(garment.id) || garment.status !== 'ready' || garment.labeling) continue;
      unsavedUploads.current.delete(garment.id);
      inOrder(garment.id, `Could not save "${garment.name}" in the account`, idToken => saveGarment(idToken, garment));
    }
  }, [garments, inOrder]);

  return {
    /** Call for each new upload. The garment is saved in the account when it turns ready. */
    saveWhenReady(garmentId: string) {
      if (signedIn) unsavedUploads.current.add(garmentId);
    },
    /** Call when the user removes a garment from the wardrobe. */
    removeFromAccount(garment: Garment) {
      unsavedUploads.current.delete(garment.id);
      if (!signedIn) return;
      // The demo garments are not in the account. The server ignores a delete for a garment it does not have.
      inOrder(garment.id, `Could not remove "${garment.name}" from the account`, idToken => deleteSavedGarment(idToken, garment.id));
    },
  };
}
