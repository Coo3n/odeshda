import * as React from 'react';

/** Black sheet over a dimmed, blurred mirror. Secondary flows open here so the user never leaves the mirror. */
export interface SheetProps {
  /** Render the sheet. Default true. */
  open?: boolean;
  /** Called on close button, scrim click and Escape. Omit to make the sheet non-dismissable. */
  onClose?: () => void;
  /** Sheet heading. */
  title?: React.ReactNode;
  /** One short supporting line under the title. */
  description?: React.ReactNode;
  /** 'center' is a compact modal, 'drawer' slides over from the right edge. Default 'center'. */
  variant?: 'center' | 'drawer';
  /** Footer slot, usually one primary Button and an optional quiet TextButton. */
  footer?: React.ReactNode;
  /** Position against the window instead of the nearest positioned ancestor (the mirror). */
  fixed?: boolean;
  /** Max width in px. Default 380. */
  width?: number;
  /** Accessible label for the close button. */
  closeLabel?: string;
  className?: string;
  children?: React.ReactNode;
}
export declare function Sheet(props: SheetProps): JSX.Element | null;
