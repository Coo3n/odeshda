import * as React from 'react';

/** Tiny hairline spinner for corner-of-tile and in-button progress. */
export interface SpinnerProps {
  /** Diameter in px. Default 14. */
  size?: number;
  /** 'inverse' for use on ivory surfaces. */
  tone?: 'default' | 'inverse';
  /** Accessible label. Default 'Loading'. */
  label?: string;
  className?: string;
  style?: React.CSSProperties;
}
export declare function Spinner(props: SpinnerProps): JSX.Element;
