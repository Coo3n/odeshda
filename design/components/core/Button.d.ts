import * as React from 'react';
import type { IconName } from './Icon';

/** Pill button. One primary (acid) per view; solid, outline and quiet for everything else. */
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary is acid with black ink; solid is the surface's ink colour (black on paper, white on chrome). Default 'primary'. */
  variant?: 'primary' | 'solid' | 'outline' | 'quiet';
  /** Control height: sm 34px, md 44px, lg 52px. Default 'md'. */
  size?: 'sm' | 'md' | 'lg';
  /** Lucide icon shown before the label. */
  icon?: IconName;
  /** Lucide icon shown after the label. */
  iconRight?: IconName;
  /** Swaps the leading icon for a spinner and blocks clicks. */
  loading?: boolean;
  /** Stretch to the container width. */
  block?: boolean;
}
export declare function Button(props: ButtonProps): JSX.Element;
