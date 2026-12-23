import * as React from 'react';

/** Horizontally scrolling row of GarmentTile children; vertical wheel scrolls it sideways. */
export interface GarmentRailProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Scroll direction. Match the Dock. Default 'horizontal'. */
  orientation?: 'horizontal' | 'vertical';
  /** Shown when there are no tiles. */
  emptyLabel?: string;
  /** GarmentTile elements. */
  children?: React.ReactNode;
}
export declare function GarmentRail(props: GarmentRailProps): JSX.Element;
