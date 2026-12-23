import * as React from 'react';

export type IconName =
  | 'plus' | 'x' | 'check' | 'user-round' | 'camera' | 'video' | 'eraser' | 'upload' | 'image-plus' | 'scan-face'
  | 'person-standing' | 'webcam' | 'arrow-right' | 'rotate-3d' | 'zoom-in' | 'shirt' | 'log-out' | 'trash-2'
  | 'chevron-right' | 'mail' | 'lock' | 'move-horizontal';

/** Lucide glyph drawn at a 2px stroke in currentColor. */
export interface IconProps extends Omit<React.SVGAttributes<SVGSVGElement>, 'name'> {
  /** Glyph name from the bundled Lucide subset. */
  name: IconName;
  /** Pixel size (width and height). Default 16. */
  size?: number;
  /** Stroke width on the 24px grid. Default 2. */
  strokeWidth?: number;
  /** Accessible title; omit for decorative icons. */
  title?: string;
}
export declare function Icon(props: IconProps): JSX.Element | null;
export declare const ICON_NAMES: IconName[];
