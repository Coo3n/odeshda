// Both models and the matching MediaPipe WebAssembly engine come from this site.
// The guided body photo uses the page's copy. Live movement normally runs in its own worker.
import { FaceLandmarker, PoseLandmarker } from '@mediapipe/tasks-vision';
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import workerLoader from '@mediapipe/tasks-vision/vision_wasm_module_internal.js?url';
import workerBinary from '@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url';
import faceModelPath from '../assets/face/face_landmarker.task?url';
import modelPath from '../assets/pose/pose_landmarker_full.task?url';

let loaderId = 0;
function engine() {
  if (typeof document !== 'undefined') return { wasmLoaderPath, wasmBinaryPath };
  // MediaPipe consumes and removes ModuleFactory on each load. Give each import its own
  // module identity so the loader runs again for the second model and any CPU retries.
  return { wasmLoaderPath: workerLoader + '#' + ++loaderId, wasmBinaryPath: workerBinary };
}

async function loadDetector<T>(create: (delegate: 'GPU' | 'CPU') => Promise<T>) {
  // Off the main thread, use CPU inference so the mirror and both detectors
  // don't compete for the same graphics queue. This also handles software WebGL.
  // On the main page prefer hardware acceleration to keep inputs responsive.
  const worker = typeof document === 'undefined';
  try {
    return await create(worker ? 'CPU' : 'GPU');
  } catch {
    return create(worker ? 'GPU' : 'CPU');
  }
}

let loadingLandmarker: Promise<PoseLandmarker> | null = null;
let loadingFaceLandmarker: Promise<FaceLandmarker> | null = null;

export function loadPoseLandmarker(): Promise<PoseLandmarker> {
  loadingLandmarker ??= loadDetector(delegate => PoseLandmarker.createFromOptions(
    engine(),
    { baseOptions: { modelAssetPath: modelPath, delegate }, runningMode: 'VIDEO' },
  )).catch(error => {
    loadingLandmarker = null;
    throw error;
  });
  return loadingLandmarker;
}

/** Separate from guided face capture, which has its own video timestamps. */
export function loadHeadFaceLandmarker(): Promise<FaceLandmarker> {
  loadingFaceLandmarker ??= loadDetector(delegate => FaceLandmarker.createFromOptions(
    engine(),
    {
      baseOptions: { modelAssetPath: faceModelPath, delegate },
      runningMode: 'VIDEO',
      numFaces: 1,
      minFaceDetectionConfidence: 0.4,
      minFacePresenceConfidence: 0.4,
      minTrackingConfidence: 0.4,
      outputFacialTransformationMatrixes: true,
      outputFaceBlendshapes: true,
    },
  )).catch(error => {
    loadingFaceLandmarker = null;
    throw error;
  });
  return loadingFaceLandmarker;
}
