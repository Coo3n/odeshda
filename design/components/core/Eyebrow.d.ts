import * as React from 'react';

/** Small bold label that names a section inside sheets and docks. Sentence case. */
export interface EyebrowProps extends React.HTMLAttributes<HTMLElement> {
  /** Element to render. Default 'span'. */
  as?: keyof JSX.IntrinsicElements;
  /** Secondary or primary ink for the current surface. */
  tone?: 'secondary' | 'primary';
}
export declare function Eyebrow(props: EyebrowProps): JSX.Element;
