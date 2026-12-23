// Shared by the three webcam trackers: pose/webcamPoseTracker.ts, faceCapture/faceTracker.ts
// and bodyCapture/bodyTracker.ts.

/** Used when the browser does not tell how many pictures per second the camera delivers. Most webcams deliver 30. */
const USUAL_PICTURES_PER_SECOND = 30;

/**
 * Calls `onPicture` about once for each new picture that the camera delivers to `video`.
 * Returns the function that stops the calls. `video` must already have the camera stream as its `srcObject`.
 *
 * Why this exists: a tracker should run its model once per camera picture. The screen refreshes 60 to 120 times
 * per second, but a camera delivers only about 30 pictures. Running the model on every screen refresh looks at
 * the same picture up to four times and keeps the page busy for nothing.
 *
 * How it works: it wakes up on every screen refresh (requestAnimationFrame) and lets a call through only when
 * the time between two camera pictures has passed.
 *
 * Two things that look simpler are not used, on purpose:
 * - `video.currentTime`: for a live camera it changes on every screen refresh, not once per picture.
 * - `video.requestVideoFrameCallback`: it is meant for a video that is shown on the page. The pose tracker's video
 *   is never on the page. Chrome still runs the callback for it, but the web standard does not promise that.
 */
export function forEachCameraPicture(video: HTMLVideoElement, onPicture: () => void): () => void {
  const stream = video.srcObject;
  const cameraTrack = stream instanceof MediaStream ? stream.getVideoTracks()[0] : undefined;
  const picturesPerSecond = cameraTrack?.getSettings().frameRate || USUAL_PICTURES_PER_SECOND;
  // Screen refreshes do not come at exact times. So a call goes through when 90% of the time between two pictures
  // has passed. With the full time, a refresh that comes a moment early would be skipped, and every second picture
  // would be lost.
  const waitMs = 0.9 * 1000 / picturesPerSecond;

  let lastPictureAt = -Infinity;
  let refreshRequest = 0;

  /** Runs once per screen refresh. `now` is the time of the refresh in milliseconds. */
  const onScreenRefresh = (now: number) => {
    refreshRequest = requestAnimationFrame(onScreenRefresh);
    // The video has no picture yet while the camera starts.
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
    if (now - lastPictureAt < waitMs) return;
    lastPictureAt = now;
    onPicture();
  };
  refreshRequest = requestAnimationFrame(onScreenRefresh);

  return () => cancelAnimationFrame(refreshRequest);
}
