import * as React from 'react';

/** Calm inline status line such as "Fitting…" or "Reconstructing face". Replaces modals and loaders. */
export interface StatusCaptionProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Sweep a highlight through the text while work is in progress. */
  shimmer?: boolean;
  /** Leading acid dot for live states. */
  dot?: boolean;
  /** Leading 10px spinner. */
  spinner?: boolean;
  /** Wrap in a black pill so it reads on any paper. */
  pill?: boolean;
  /** Secondary or primary ink for the current surface. */
  tone?: 'secondary' | 'primary';
}
export declare function StatusCaption(props: StatusCaptionProps): JSX.Element;
