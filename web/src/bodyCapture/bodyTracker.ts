// Guided body photo: finds the user's body in the webcam picture and measures where it is in the photo.
//
// MediaPipe Pose Landmarker (a body tracking model from Google) does the finding. pose/poseLandmarker.ts loads it.
// captureGuide.ts decides from these measurements what the user must do next.

import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { forEachCameraPicture } from '../cameraPictures';
import { photoAreaOfVideo } from '../photoFromVideo';
import { loadPoseLandmarker } from '../pose/poseLandmarker';

/**
 * One measurement of the body in one camera picture.
 *
 * All positions are places in the photo, not in the whole camera picture. The photo is the middle part of the
 * camera picture (see photoAreaOfVideo). Up and down: 0 is the top edge of the photo and 1 is the bottom edge.
 * Left and right: 0 is the left edge and 1 is the right edge. A number below 0 or above 1 is outside the photo.
 */
export interface BodyReading {
  /** The top of the head, up and down. It is an estimate: the model has no point on top of the head. */
  headTop: number;
  /** The lowest point of the two feet, up and down. */
  feetBottom: number;
  /** False when the camera does not see both feet. The model then only guesses where they are. */
  feetVisible: boolean;
  /** The middle of the upper body, left and right. */
  centerX: number;
  /** True when both hands are lower than their elbows. */
  armsDown: boolean;
}

// Where the points we use sit in MediaPipe's list of 33 body points. "Left" and "right" are the user's own sides.
// Full list: https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker#pose_landmarker_model
const POINT = {
  nose: 0,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftHip: 23,
  rightHip: 24,
  leftAnkle: 27,
  rightAnkle: 28,
  leftHeel: 29,
  rightHeel: 30,
  leftToes: 31,
  rightToes: 32,
} as const;

// MediaPipe says how sure it is that the camera sees a point, from 0 to 1. Below this value we do not trust the point.
const MIN_VISIBILITY = 0.5;

/**
 * Starts to track the body in a playing <video>. Returns the function that stops the tracking.
 *
 * `onBody` gets a measurement for each new camera picture, or null when no person is in view.
 * `onError` is called once if the tracking cannot start, for example when the model file does not load.
 *
 * This does not start or stop the camera or the video. Whoever owns them must do that.
 */
export function startBodyTracking(video: HTMLVideoElement, onBody: (body: BodyReading | null) => void, onError: () => void): () => void {
  let stopped = false;
  let stopPictures = () => {};

  loadPoseLandmarker().then(landmarker => {
    // The user may have closed the camera while the model was loading.
    if (stopped) return;

    stopPictures = forEachCameraPicture(video, () => {
      // This call blocks the page for a few milliseconds while the model runs.
      const result = landmarker.detectForVideo(video, performance.now());
      // The model looks for one person. Without a person the list is empty.
      const person = result.landmarks[0];
      onBody(person ? readBody(person, video) : null);
    });
  }).catch(error => {
    if (stopped) return;
    console.error('Body tracking could not start', error);
    onError();
  });

  return () => {
    stopped = true;
    stopPictures();
  };
}

/** Turns the body points of one camera picture into our measurement. Null when the camera does not see both shoulders. */
function readBody(points: NormalizedLandmark[], video: HTMLVideoElement): BodyReading | null {
  const photoArea = photoAreaOfVideo(video);

  /**
   * The body point with this name, as a place in the photo. MediaPipe gives each point as a share of the whole
   * camera picture. So the point is first turned into camera pixels and then measured from the edges of the photo.
   */
  const user = (name: keyof typeof POINT) => {
    const point = points[POINT[name]];
    return {
      x: (point.x * video.videoWidth - photoArea.left) / photoArea.width,
      y: (point.y * video.videoHeight - photoArea.top) / photoArea.height,
      visible: point.visibility >= MIN_VISIBILITY,
    };
  };

  const leftShoulder = user('leftShoulder');
  const rightShoulder = user('rightShoulder');
  // Without the shoulders nothing below can be trusted: the person is mostly out of view.
  if (!leftShoulder.visible || !rightShoulder.visible) return null;

  const nose = user('nose');
  const shoulderHeight = (leftShoulder.y + rightShoulder.y) / 2;

  return {
    // On a standing person, the top of the head is about as far above the nose as the shoulders are below it.
    headTop: nose.y - (shoulderHeight - nose.y),
    feetBottom: Math.max(user('leftHeel').y, user('rightHeel').y, user('leftToes').y, user('rightToes').y),
    // The ankles decide. The model is less sure about heels and toes, even when the camera sees them well.
    feetVisible: user('leftAnkle').visible && user('rightAnkle').visible,
    centerX: (leftShoulder.x + rightShoulder.x + user('leftHip').x + user('rightHip').x) / 4,
    armsDown: user('leftWrist').y > user('leftElbow').y && user('rightWrist').y > user('rightElbow').y,
  };
}
