// Shared data shapes of the fitting mirror.

import type { Category, GarmentTag } from '../../shared/garmentVocabulary';
import type { Mood } from '../../shared/moods';

// The backdrops, the categories and the tags are fixed lists that the server uses too. They live in the shared/ folder.
// The code calls a backdrop a "mood": the studio paper behind the avatar. The CSS switches colours through the
// `data-mood` attribute.
export type { Category, GarmentTag, Mood };

export type Filter = 'all' | Category;

/** Where the wardrobe dock sits. See useStageLayout in studio/layout.ts. */
export type Layout = 'studio' | 'portrait' | 'landscape' | 'side';

/** What the build of an uploaded garment is doing right now. See Garment.build. */
export interface GarmentBuild {
  /**
   * - waiting: the upload waits behind the builds of other uploads.
   * - normalizing: the server turns the raw photo into the normalized clothing, a clean cutout.
   * - shaping: the server builds the 3D garment from the cutout. For a signed-in user, an OpenAI model names the
   *   garment at the same time.
   */
  stage: 'waiting' | 'normalizing' | 'shaping';
  /** When this stage began, as Date.now() gave it. The progress ring on the tile counts from it. */
  stageStartedAt: number;
}

export interface Garment {
  /** Optional account labels are still loading, but the garment can already be worn. */
  labeling?: boolean;
  id: string;
  /** Shown under the tile and read by screen readers. */
  name: string;
  /**
   * The garment in plain words: colour and type, for example "blue jeans". Voice control finds the garment the user
   * asks for by this text (src/voice/outfitQuestions.ts). Without it, voice control only has the name.
   * The wardrobe also shows it when the pointer is over the tile.
   */
  description?: string;
  /**
   * Fixed words for the garment, for example "blue", "hoodie" and "casual". The wardrobe filter and voice control
   * use them. A garment without tags does not show while a tag filter is on.
   */
  tags?: GarmentTag[];
  category: Category;
  /** 'processing' from the upload of a photo until its 3D garment is built and named. Such a garment cannot be worn yet. */
  status: 'ready' | 'processing';
  /**
   * How far the build of an upload is. Only set while status is 'processing'. The tile shows it as a progress ring
   * (components/wardrobe/BuildProgressRing.tsx), and the text under the tile names the stage (studio/WardrobeDock.tsx).
   */
  build?: GarmentBuild;
  /**
   * The picture on the tile. For an upload this is the raw photo at first. As soon as the server has normalized
   * the photo, it is the normalized clothing: a clean cutout of the garment. That happens while the garment is
   * still processing. Without a picture the tile shows a chip in the fabric colour.
   */
  src?: string;
  /** Fabric colour (any CSS colour). */
  color?: string;
  /** Fitted 3D mesh from the backend. Not used until the real avatar viewer exists. */
  meshUrl?: string;
  /** Cloth for a mesh that comes without its own texture (public/garment-templates). */
  textureUrl?: string;
  // Shape hints for the placeholder mannequin only (avatar/mannequinRig.ts).
  sleeve?: 'long' | 'short' | 'none';
  length?: 'long' | 'short';
  cut?: 'trouser' | 'short' | 'skirt';
}

/** The id of the worn garment per category, or null when nothing is worn there. */
export type Outfit = Record<Category, string | null>;

/**
 * A direction in the avatar's space, as a vector of length 1. x: to the right of the screen. y: up. z: toward the viewer.
 * This is for the avatar as it faces the viewer. When the user turns the avatar on the screen, the directions turn with it.
 */
export interface Direction {
  x: number;
  y: number;
  z: number;
}

/** Where the two parts of one arm or leg point. Straight down is { x: 0, y: -1, z: 0 }. */
export interface LimbPose {
  /** The upper arm, or the thigh. */
  upper: Direction;
  /** The forearm, or the shin. */
  lower: Direction;
}

/** Strengths from 0 (rest) to 1 (fully closed or smiling). Left and right are the avatar's own sides. */
export interface FaceExpression {
  blinkLeft: number;
  blinkRight: number;
  smile: number;
}

/**
 * One frame of body tracking while Live movement is on. src/pose/ measures it from the webcam, and the avatar applies it.
 *
 * The avatar is the user's mirror image and faces the viewer. So the avatar's left arm is on the right side of
 * the screen, and it follows the user's right arm.
 */
export interface LivePose {
  /** The upper body tilts sideways. An angle in radians. Positive: toward the left side of the screen. */
  lean: number;
  /** The upper body turns. An angle in radians. Positive: toward the right side of the screen. */
  twist: number;
  // The head. Its three angles are in radians and come on top of the lean and the twist of the upper body.
  // With three zeros the head looks straight ahead.
  /** The head tilts sideways: one ear moves toward its shoulder. Positive: toward the left side of the screen. */
  headTilt: number;
  /** The head turns, as when it shakes for "no". Positive: toward the right side of the screen. */
  headTurn: number;
  /** The head nods, as for "yes". Positive: up. */
  headNod: number;
  /** Absent when the face is out of view or only body tracking is available. */
  face?: FaceExpression;
  // The arms and legs. "Left" and "right" are the avatar's own sides.
  // null: the camera does not see this limb, so the avatar moves it to its rest position.
  leftArm: LimbPose | null;
  rightArm: LimbPose | null;
  leftLeg: LimbPose | null;
  rightLeg: LimbPose | null;
}

/** A picked or captured photo: the file to upload and a local URL to preview it. */
export interface Photo {
  file: File;
  url: string;
}

export type FaceAngle = 'front' | 'left' | 'right';

/** The face photos picked so far. A missing angle is simply not in the object. */
export type FacePhotos = Partial<Record<FaceAngle, Photo>>;

/** A new face needs all three angles. Body measurements are independent. */
export interface AvatarFiles {
  face?: Record<FaceAngle, File>;
  body?: File;
}
