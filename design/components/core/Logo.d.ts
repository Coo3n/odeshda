import * as React from 'react';

/** The Supergeil logo: heavy caps resting on their own reflection. Inherits currentColor. */
export interface LogoProps {
  /** 'full' is the SUPERGEIL wordmark, 'mark' is the S alone, 'icon' is the S on a rounded tile (app icon, favicon). Default 'full'. */
  variant?: 'full' | 'mark' | 'icon';
  /** Rendered height in px, reflection included (the letters take roughly the top half). Default 40. */
  height?: number;
  /** Draw the reflection. Turn off only below 16px letter height. Default true. */
  reflection?: boolean;
  /** Icon variant only: tile colour. Black tile carries a white S; white and acid tiles carry a black S. Default 'black'. */
  tile?: 'black' | 'white' | 'acid';
  /** Accessible name. Default 'Supergeil'. */
  title?: string;
  className?: string;
  style?: React.CSSProperties;
}
export declare function Logo(props: LogoProps): JSX.Element;
