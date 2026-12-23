// Guided face capture: finds the user's face in the webcam picture and measures where it is and how it is turned.
//
// MediaPipe Face Landmarker (a face tracking model from Google) does the finding. It runs inside the browser:
// the model file and the MediaPipe code are served by this website, and no picture leaves the computer.
// captureGuide.ts decides from these measurements what the user must do next.
//
// MediaPipe guide for the web: https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker/web_js

import { FaceLandmarker, type FaceLandmarkerResult } from '@mediapipe/tasks-vision';
// MediaPipe's engine is a WebAssembly program: a loader script and a binary file. "?url" makes Vite give us the
// address of each file, so they always match the installed version of the package.
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import modelPath from '../assets/face/face_landmarker.task?url';
import { forEachCameraPicture } from '../cameraPictures';

/** One measurement of the face in one camera picture. */
export interface FaceReading {
  /**
   * How far the head is turned to the side, in degrees. 0: the face points at the camera.
   * Positive: the user turned to their own left. Negative: to their own right.
   */
  turnDegrees: number;
  /** How far the face points up or down, in degrees. 0: level. Positive: up. */
  pitchDegrees: number;
  /**
   * Height of the face, from the forehead to the chin, as a share of the shorter side of the camera picture.
   * 0.5: the face is half as high as that side. A bigger number means that the user is closer to the camera.
   */
  size: number;
  /**
   * Where the middle of the face is, measured from the middle of the camera picture, in the same unit as `size`.
   * Both are 0 when the face is centred. Positive X: toward the right edge of the picture. Positive Y: toward the bottom.
   */
  offsetX: number;
  offsetY: number;
}

// Loading MediaPipe and the model takes about a second. So it happens once, on the first start,
// and every later start uses the same loaded model.
let loadingLandmarker: Promise<FaceLandmarker> | null = null;

function loadLandmarker(): Promise<FaceLandmarker> {
  loadingLandmarker ??= FaceLandmarker.createFromOptions(
    { wasmLoaderPath, wasmBinaryPath },
    {
      baseOptions: { modelAssetPath: modelPath, delegate: 'GPU' },
      runningMode: 'VIDEO',
      numFaces: 1,
      // The matrix tells how the head is turned. readFace() below needs it.
      outputFacialTransformationMatrixes: true,
    },
  ).catch(error => {
    // Forget the failed attempt, so the next start tries again.
    loadingLandmarker = null;
    throw error;
  });
  return loadingLandmarker;
}

/**
 * Starts to track the face in a playing <video>. Returns the function that stops the tracking.
 * Run one tracking at a time: all of them share one model, and it follows one face.
 *
 * `onFace` gets a measurement for each new camera picture, or null when no face is in view.
 * `onError` is called once if the tracking cannot start, for example when the model file does not load.
 *
 * This does not start or stop the camera or the video. Whoever owns them must do that.
 */
export function startFaceTracking(video: HTMLVideoElement, onFace: (face: FaceReading | null) => void, onError: () => void): () => void {
  let stopped = false;
  let stopPictures = () => {};

  loadLandmarker().then(landmarker => {
    // The user may have closed the camera while the model was loading.
    if (stopped) return;

    stopPictures = forEachCameraPicture(video, () => {
      // This call blocks the page for a few milliseconds while the model runs.
      const result = landmarker.detectForVideo(video, performance.now());
      onFace(readFace(result, video.videoWidth, video.videoHeight));
    });
  }).catch(error => {
    if (stopped) return;
    console.error('Face tracking could not start', error);
    onError();
  });

  return () => {
    stopped = true;
    stopPictures();
  };
}

/** Turns MediaPipe's answer for one camera picture into our measurement. Null when it found no face. */
function readFace(result: FaceLandmarkerResult, pictureWidth: number, pictureHeight: number): FaceReading | null {
  const points = result.faceLandmarks[0];
  const headMatrix = result.facialTransformationMatrixes[0];
  if (!points || !headMatrix) return null;

  // The box around all points of the face. MediaPipe gives each point as a share of the picture:
  // x goes from 0 at the left edge to 1 at the right edge, y from 0 at the top to 1 at the bottom.
  let left = 1;
  let right = 0;
  let top = 1;
  let bottom = 0;
  for (const point of points) {
    left = Math.min(left, point.x);
    right = Math.max(right, point.x);
    top = Math.min(top, point.y);
    bottom = Math.max(bottom, point.y);
  }
  // Measure against the shorter side, so the numbers mean the same for wide and for upright camera pictures.
  const shorterSide = Math.min(pictureWidth, pictureHeight);

  // The matrix describes where the head is and how it is rotated, as seen from the camera. It has 4 x 4 numbers,
  // stored column after column. The third column (numbers 8, 9 and 10) is the direction the face points to:
  // its x part goes to the right of the picture, its y part goes up, and its z part goes toward the camera.
  const [towardRight, towardTop, towardCamera] = headMatrix.data.slice(8, 11);

  return {
    // A user who turns to their own left points their nose at the right side of the camera picture.
    turnDegrees: toDegrees(Math.atan2(towardRight, towardCamera)),
    pitchDegrees: toDegrees(Math.atan2(towardTop, Math.hypot(towardRight, towardCamera))),
    size: (bottom - top) * pictureHeight / shorterSide,
    offsetX: ((left + right) / 2 - 0.5) * pictureWidth / shorterSide,
    offsetY: ((top + bottom) / 2 - 0.5) * pictureHeight / shorterSide,
  };
}

function toDegrees(radians: number): number {
  return radians * 180 / Math.PI;
}
