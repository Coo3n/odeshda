import type { FaceExpression, LivePose } from '../types';
import { readExpression, smoothExpression } from './faceExpression';
import { poseFromLandmarks } from './poseFromLandmarks';
import { loadHeadFaceLandmarker, loadPoseLandmarker } from './poseLandmarker';

// MediaPipe needs increasing timestamps even when the page reuses a model across camera restarts.
let lastTimestamp = 0;

export async function createPoseDetector() {
  // Load in order. Both models use the same global WebAssembly loader.
  const body = await loadPoseLandmarker();
  let face = await loadHeadFaceLandmarker().catch(error => {
    console.warn('Using body landmarks for head movement', error);
    return null;
  });
  let expression: FaceExpression | undefined;

  return (picture: HTMLVideoElement | ImageBitmap, timestamp: number): LivePose | null => {
    const now = Math.max(lastTimestamp + 1, Math.round(timestamp));
    const elapsed = now - lastTimestamp;
    lastTimestamp = now;
    const person = body.detectForVideo(picture, now).worldLandmarks[0];
    if (!person) {
      expression = undefined;
      return null;
    }

    let matrix: number[] | undefined;
    let next: FaceExpression | undefined;
    if (face) {
      try {
        const result = face.detectForVideo(picture, now);
        matrix = result.facialTransformationMatrixes[0]?.data;
        const scores = result.faceBlendshapes[0]?.categories;
        if (scores) next = smoothExpression(expression, readExpression(scores), elapsed);
      } catch {
        // Keep tracking the head with nose and ears if the optional face model fails.
        face = null;
      }
    }
    const pose = poseFromLandmarks(person, matrix);
    expression = next;
    if (pose && next) pose.face = next;
    return pose;
  };
}
