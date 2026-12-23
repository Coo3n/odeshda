import { forEachCameraPicture } from '../cameraPictures';
import type { LivePose } from '../types';
import { createPoseDetector } from './detectPose';
import type { Picture, PoseMessage } from './pose.worker';

/**
 * Track one camera locally. Only one picture can be in flight, so a busy device skips frames
 * instead of showing the user increasingly old movements. The caller owns the stream.
 */
export function startPoseTracking(stream: MediaStream, onPose: (pose: LivePose | null) => void, onError: () => void): () => void {
  let stopped = false;
  let stopPictures = () => {};
  let worker: Worker | null = null;
  let timeout = 0;

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;

  function stopProcessing() {
    stopPictures();
    clearTimeout(timeout);
    worker?.terminate();
    worker = null;
  }

  function stop() {
    stopped = true;
    stopProcessing();
    video.srcObject = null;
  }

  function fail(error: unknown) {
    if (stopped) return;
    console.error('Pose tracking failed', error);
    stop();
    onError();
  }

  async function trackOnPage() {
    const detect = await createPoseDetector();
    if (stopped) return;
    let next = 0;
    stopPictures = forEachCameraPicture(video, () => {
      const now = performance.now();
      if (now < next) return;
      try {
        const pose = detect(video, now);
        // Keep at least half the page's time free for the UI and the 3D mirror.
        next = now + Math.max(50, (performance.now() - now) * 2);
        onPose(pose);
      } catch (error) {
        fail(error);
      }
    });
  }

  function trackInWorker() {
    const tracker = new Worker(new URL('./pose.worker.ts', import.meta.url), { type: 'module' });
    worker = tracker;
    let busy = false;

    function fallback() {
      if (worker !== tracker) return;
      stopProcessing();
      trackOnPage().catch(fail);
    }

    timeout = window.setTimeout(fallback, 20000);
    tracker.onerror = tracker.onmessageerror = fallback;
    tracker.onmessage = ({ data }: MessageEvent<PoseMessage>) => {
      if (worker !== tracker) return;
      clearTimeout(timeout);
      if (data.type === 'error') return fallback();
      if (data.type === 'pose') {
        busy = false;
        onPose(data.pose);
        return;
      }

      stopPictures = forEachCameraPicture(video, async () => {
        if (busy) return;
        busy = true;
        const timestamp = performance.now();
        timeout = window.setTimeout(fallback, 5000);
        let bitmap: ImageBitmap | undefined;
        try {
          bitmap = await createImageBitmap(video);
          if (worker !== tracker) return bitmap.close();
          tracker.postMessage({ bitmap, timestamp } satisfies Picture, [bitmap]);
        } catch {
          bitmap?.close();
          fallback();
        }
      });
    };
  }

  video.play().then(() => {
    if (stopped) return;
    if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && typeof createImageBitmap === 'function') {
      try {
        trackInWorker();
        return;
      } catch {
        // A browser or security setting may prevent the page from creating a worker.
      }
    }
    return trackOnPage();
  }).catch(fail);

  return stop;
}
