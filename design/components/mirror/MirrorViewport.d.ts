import * as React from 'react';

/** A garment currently worn by the avatar. Extra fields pass straight through to renderAvatar. */
export interface EquippedGarment {
  id: string;
  category?: 'tops' | 'outerwear' | 'bottoms' | string;
  /** Fitted mesh for the 3D viewer, when the backend has produced one. */
  meshUrl?: string;
  [key: string]: unknown;
}

/** Live pose from webcam tracking. Shape is owned by the pose backend; the viewport only forwards it. */
export type LivePose = Record<string, unknown> | null;

/** What renderAvatar receives on every render. */
export interface AvatarRenderContext {
  baseAvatarUrl?: string;
  equippedGarments: EquippedGarment[];
  isFitting: boolean;
  livePose: LivePose;
  /** Accumulated horizontal drag, in degrees. Unbounded; apply modulo 360. */
  rotation: number;
  /** Current zoom, 1 to maxZoom. The viewport already scales the avatar layer; use this to raise render resolution. */
  zoom: number;
}

/**
 * The vertical fitting-mirror stage: studio backdrop, spotlight, avatar layer, drag-to-rotate, scroll or pinch to zoom,
 * file drop, and calm fitting and building feedback. Overlays (top bar, dock, sheets) are passed as children.
 */
export interface MirrorViewportProps {
  /** URL of the user's base avatar (.glb for a 3D viewer via renderAvatar, or an image to show directly). */
  baseAvatarUrl?: string;
  /** Garments currently on the avatar, bottom layer first. */
  equippedGarments?: EquippedGarment[];
  /** A garment is being fitted: shows a soft sheen and the inline "Fitting…" caption. */
  isFitting?: boolean;
  /** Live pose to mirror; null when live movement is off. */
  livePose?: LivePose;
  /** The avatar is being rebuilt: hides it and pulses the studio light with status lines. */
  isBuilding?: boolean;
  /** Status lines shown while building. Default ['Reconstructing face', 'Calibrating body']. */
  buildStatus?: string[];
  /** Index of the status line in progress. */
  buildStep?: number;
  /** Small eyebrow under the status lines. Default '<60s'. */
  buildEta?: string;
  /** Backdrop set: violet paper (street), black concrete (club) or bone (gala). Sets data-mood, which also switches the ink of everything on the glass. Default 'street'. */
  mood?: 'street' | 'club' | 'gala';
  /** Mount point for a Three.js / React Three Fiber viewer. Receives rotation, zoom and the props above. */
  renderAvatar?: (ctx: AvatarRenderContext) => React.ReactNode;
  /** Enables dropping image files anywhere on the mirror. */
  onDropFiles?: (files: File[]) => void;
  /** Text of the drop overlay. */
  dropLabel?: string;
  /** Text of the fitting caption. Default 'Fitting…'. */
  fittingLabel?: string;
  /** Zoom range. Default 1 to 3. */
  minZoom?: number;
  maxZoom?: number;
  /** Bottom vignette that grounds the dock. Default true. */
  vignette?: boolean;
  className?: string;
  /** Set --mirror-inset-bottom (px or %) to the height of whatever overlays the lower edge, and --mirror-inset-right (px) when a side dock is used. */
  style?: React.CSSProperties;
  /** Overlays: top bar, dock, PiP, sheets. Position them absolutely. */
  children?: React.ReactNode;
}
export declare function MirrorViewport(props: MirrorViewportProps): JSX.Element;
