import * as React from 'react';

/** Floating black dock anchored to the lower edge of the mirror; holds the Add clothes anchor and the garment rail. */
export interface DockProps extends React.HTMLAttributes<HTMLDivElement> {
  /** 'horizontal' sits along the lower edge; 'vertical' is a narrow column for the side edge on short landscape screens. Default 'horizontal'. */
  orientation?: 'horizontal' | 'vertical';
  /** Quiet row above the rail, e.g. FilterTabs. Omit when the wardrobe has one item or none. */
  header?: React.ReactNode;
  /** Centered row under the rail. */
  footer?: React.ReactNode;
  /** Main row: the left anchor, an optional sg-dock__divider span, then a GarmentRail. */
  children?: React.ReactNode;
}
export declare function Dock(props: DockProps): JSX.Element;
