import { useEffect, useRef, useState } from 'react';
import { photoFromVideo } from '../photoFromVideo';
import type { Photo } from '../types';

/** After a photo, the check mark stays this long. Then the guide hands the photo over. */
const CHECK_MARK_MS = 900;

/**
 * Nobody stands completely still, and the tracking shakes a little too. So a short slip does not restart the
 * waiting: the pose may be wrong, or the user may move too far, for up to this long.
 */
const SLIP_MS = 400;

/**
 * The part that the two webcam guides share: GuidedFaceCapture.tsx and GuidedBodyCapture.tsx.
 * It waits until the user holds still in the right pose, it takes the photo, and it runs the short pause
 * with the check mark after a photo.
 *
 * `Reading` is the guide's measurement of one camera picture: a FaceReading or a BodyReading.
 * `holdMs`: the pose must be right and the user still for this long, in milliseconds.
 * `isStill`: answers true when the user is still close to where they started to hold.
 *
 * A guide does this for every camera picture:
 * 1. Nothing, while isPaused() answers true.
 * 2. It calls hasHeldStill(). When the answer is true, it calls takePhoto().
 * The guide's "take the photo now" button calls takePhoto() directly.
 */
export function useHoldStillPhoto<Reading>(holdMs: number, isStill: (before: Reading, now: Reading) => boolean) {
  // What the screen shows.
  /** True while the check mark of a new photo is on screen. */
  const [photoTaken, setPhotoTaken] = useState(false);
  /** True while the waiting time runs: the user is holding still in the right pose. It stays true during a short slip. */
  const [holding, setHolding] = useState(false);
  /** Goes up by one each time the waiting time starts. As a React `key`, it restarts the hold animation. */
  const [holdCount, setHoldCount] = useState(0);

  // What is remembered between camera pictures. These are refs, because the next camera picture
  // must see a change at once, before React has drawn the screen again.
  /**
   * The waiting time that runs now, or null when none runs.
   * `reading` and `startTime`: the measurement when the user started to hold still, and when that was.
   * `lastGoodTime`: the time of the newest camera picture that was in the right pose and still.
   */
  const hold = useRef<{ reading: Reading; startTime: number; lastGoodTime: number } | null>(null);
  const pausedForPhoto = useRef(false);
  const pauseTimer = useRef(0);

  const stopHold = () => {
    hold.current = null;
    setHolding(false);
  };

  // When the guide closes, a photo that is still waiting behind its check mark is dropped.
  useEffect(() => () => {
    window.clearTimeout(pauseTimer.current);
    pausedForPhoto.current = false;
    setPhotoTaken(false);
    stopHold();
  }, []);

  /** True from the moment a photo is taken until it is handed over. The guide must ignore camera pictures meanwhile. */
  const isPaused = () => pausedForPhoto.current;

  /**
   * Call this for every camera picture. Pass the measurement when the pose is right, and null when it is not.
   * The answer is true when the pose has been right and still for long enough: take the photo now.
   */
  const hasHeldStill = (readingInRightPose: Reading | null): boolean => {
    const now = performance.now();

    if (hold.current) {
      const isGoodPicture = readingInRightPose !== null && isStill(hold.current.reading, readingInRightPose);
      if (isGoodPicture) {
        hold.current.lastGoodTime = now;
        return now - hold.current.startTime >= holdMs;
      }
      // A slip: the pose is wrong in this picture, or the user moved too far. A short slip is forgiven and the
      // waiting time runs on. But no photo is taken during a slip.
      if (now - hold.current.lastGoodTime <= SLIP_MS) return false;
    }

    // No waiting time runs, or the slip was too long. Start a new one if the pose is right in this picture.
    if (readingInRightPose !== null) {
      hold.current = { reading: readingInRightPose, startTime: now, lastGoodTime: now };
      setHolding(true);
      setHoldCount(count => count + 1);
    } else {
      stopHold();
    }
    return false;
  };

  /**
   * Takes a photo of what `video` shows right now, as a file with the name `fileName`. Then it shows the check
   * mark for a moment and gives the photo to `onPhoto`. It does nothing while the check mark of the last photo
   * is still on screen, and nothing before the camera has delivered its first picture.
   */
  const takePhoto = (video: HTMLVideoElement | null, fileName: string, onPhoto: (photo: Photo) => void) => {
    if (!video || pausedForPhoto.current || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
    const photoReady = photoFromVideo(video, fileName);
    pausedForPhoto.current = true;
    stopHold();
    setPhotoTaken(true);
    pauseTimer.current = window.setTimeout(async () => {
      const photo = await photoReady;
      pausedForPhoto.current = false;
      setPhotoTaken(false);
      // `photo` is null when the browser could not make the file. Then nothing is handed over.
      if (photo) onPhoto(photo);
    }, CHECK_MARK_MS);
  };

  return { photoTaken, holding, holdCount, isPaused, hasHeldStill, takePhoto };
}
