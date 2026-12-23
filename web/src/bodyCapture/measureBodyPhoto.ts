import { PoseLandmarker } from '@mediapipe/tasks-vision';
import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url';
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url';
import modelAssetPath from '../assets/pose/pose_landmarker_full.task?url';
import { parseBodyProportions, type BodyProportions } from '../../../shared/bodyProportions';
import { readProportions } from './readProportions';

async function decodePhoto(photo: File) {
  const bitmap = await createImageBitmap(photo);
  try {
    // Limit the size of the full-resolution segmentation mask, particularly on phone photos.
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d');
    if (!context) throw new Error();
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    bitmap.close();
  }
}

/** A separate still-image detector leaves the live video tracker and its timestamps alone. */
export async function measureBodyPhoto(photo: File): Promise<BodyProportions> {
  const image = await decodePhoto(photo).catch(() => {
    throw new Error('Could not open your body photo. Try a JPEG or PNG.');
  });
  const detector = await PoseLandmarker.createFromOptions(
    { wasmLoaderPath, wasmBinaryPath },
    { baseOptions: { modelAssetPath }, runningMode: 'IMAGE', outputSegmentationMasks: true, numPoses: 2 },
  ).catch(() => {
    throw new Error('Could not load the body tracker. Refresh the page and try again.');
  });
  try {
    const result = detector.detect(image);
    try {
      const mask = result.segmentationMasks?.[0];
      if (result.landmarks.length !== 1 || !mask) {
        throw new Error('Use a photo of one person standing in full view, from head to feet.');
      }
      const proportions = parseBodyProportions(readProportions(result.landmarks[0], {
        width: mask.width, height: mask.height, pixels: mask.getAsFloat32Array(),
      }));
      if (!proportions) throw new Error('Stand straight facing the camera. Keep both feet visible and your arms at your sides.');
      return proportions;
    } finally {
      result.close();
    }
  } finally {
    detector.close();
  }
}
