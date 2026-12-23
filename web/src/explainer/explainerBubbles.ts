// The texts of the explainer bubbles.
//
// An explainer bubble is a small black speech bubble with an arrow. It tells the audience of the demo what the app
// is doing right now, and with which model or tool. Bubbles come and go by themselves: see useExplainer.ts.
//
// This file is the only place for these texts. Every text must say what the code really does today.
// When a step changes (another model, another technique), change its text here in the same commit.
// The comment above each group says where its facts come from.

/**
 * Where a bubble appears. The CSS does the placing: see "Explainer bubbles" in styles/product.css.
 * - build: above the status lines that show in the middle of the mirror while an avatar is built.
 * - avatar: beside the avatar's head.
 * - wardrobe: above the wardrobe dock.
 */
export type BubblePlace = 'build' | 'avatar' | 'wardrobe';

export interface ExplainerBubbleText {
  /** A few words in bold: what is happening, or what is ready. */
  title: string;
  /** One to three short sentences: which model or tool does the work, and how. */
  text: string;
  place: BubblePlace;
  /**
   * step: the work is still running. The bubble stays until the next bubble replaces it.
   * result: the work is done. The bubble leaves by itself after a while.
   */
  kind: 'step' | 'result';
}

export const EXPLAINER_BUBBLES = {
  headNormalize: {
    title: 'Reading your photos',
    text: 'Checking your face and the direction you turned in each photo.',
    place: 'build',
    kind: 'step',
  },
  headShape: {
    title: 'Shaping your head',
    text: 'FLAME fits one 3D head to the features in all three photos.',
    place: 'build',
    kind: 'step',
  },
  fluxFace: {
    title: 'Creating three views',
    text: 'Local FLUX matches the hair in your photos and blends the face edges. This can take several minutes.',
    place: 'build',
    kind: 'step',
  },
  fluxHair: {
    title: 'Refining the sides and back',
    text: 'FLUX estimates the sides and back. The worker checks that the front stays the same.',
    place: 'build',
    kind: 'step',
  },
  headReady: {
    title: 'Head ready',
    text: 'Drag to turn. Pinch or scroll to get closer.',
    place: 'avatar',
    kind: 'result',
  },
  bodySized: {
    title: 'Body updated',
    text: 'Using your profile. Add a full-body photo to refine the proportions.',
    place: 'avatar',
    kind: 'result',
  },
  bodyCalibrated: {
    title: 'Proportions updated',
    text: 'The mirror used your photo to estimate your shape. Actual clothing sizes may vary.',
    place: 'avatar',
    kind: 'result',
  },
  clothesNormalizing: {
    title: 'Finding the garment',
    text: 'Separating each piece from its background.',
    place: 'wardrobe',
    kind: 'step',
  },
  clothesShapingAndNaming: {
    title: 'Fitting the pattern',
    text: 'Building the 3D garment and finding its name and tags.',
    place: 'wardrobe',
    kind: 'step',
  },
  clothesShapingOnly: {
    title: 'Fitting the pattern',
    text: 'Using the outline and print to build a wearable 3D piece.',
    place: 'wardrobe',
    kind: 'step',
  },
  clothesReady: {
    title: 'Ready to try',
    text: 'Pick a piece to wear it. The cut and back are estimates.',
    place: 'wardrobe',
    kind: 'result',
  },
  // Shown in place of "3D clothes ready" when a build of the upload failed, for example because the local server
  // or its worker does not run. Such a garment is a simple shape (batchUploadClothes in services/api.ts).
  clothesBuildFailed: {
    title: '3D build failed',
    text: 'The local server could not build a 3D garment from a photo. That garment is a simple shape in the colour of the photo. Check that the server and its worker run, then upload the photo again.',
    place: 'wardrobe',
    kind: 'result',
  },
} satisfies Record<string, ExplainerBubbleText>;

export type BubbleId = keyof typeof EXPLAINER_BUBBLES;

/**
 * The bubbles of the head build, in the order of the step numbers that the head worker reports
 * (head_worker/service.py). The status lines on the mirror use the same numbers: BUILD_STATUS_LINES in
 * components/mirror/MirrorViewport.tsx. A new step in the worker needs a new entry here and there.
 */
const HEAD_BUILD_STEP_BUBBLES: BubbleId[] = ['headNormalize', 'headShape', 'fluxFace', 'fluxHair'];

/** The bubble that explains the given step of the head build. Null for a step number this file does not know. */
export function bubbleForHeadBuildStep(step: number): BubbleId | null {
  return HEAD_BUILD_STEP_BUBBLES[step] ?? null;
}
