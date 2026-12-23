import * as React from 'react';

/** One garment in the rail: an isolated cutout on a light tile. Click to put it on, click again to take it off. */
export interface GarmentTileProps {
  /** Cutout image URL (transparent packshot). */
  src?: string;
  /** Garment name; used for the tooltip and accessible name only, never drawn on the tile. */
  name?: string;
  /** Fabric colour for the placeholder chip shown when there is no src. */
  swatch?: string;
  /** 'processing' shows the breathing shimmer and corner spinner while an upload is normalised. Default 'ready'. */
  state?: 'ready' | 'processing';
  /** Currently worn: acid ring plus an acid check badge top-right. */
  equipped?: boolean;
  /** Toggle on or off the avatar. */
  onToggle?: () => void;
  /** Remove from the wardrobe; reveals a discreet x on hover. */
  onRemove?: () => void;
  /** Square size in px. Default 64 (--size-tile). */
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}
export declare function GarmentTile(props: GarmentTileProps): JSX.Element;
