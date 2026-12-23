import * as React from 'react';
import type { IconName } from './Icon';

/** Circular icon-only button. Always pass a label; it becomes the accessible name and tooltip. */
export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Lucide icon name. */
  icon?: IconName;
  /** Accessible name and hover title. Required. */
  label: string;
  /** outline (ring in the surface's ink), chrome (black disc, for use on any paper), ghost, solid (the surface's ink colour), accent (acid). Default 'outline'. */
  variant?: 'outline' | 'chrome' | 'ghost' | 'solid' | 'accent';
  /** xs 24px, sm 34px, md 44px, lg 52px. Default 'md'. */
  size?: 'xs' | 'sm' | 'md' | 'lg';
}
export declare function IconButton(props: IconButtonProps): JSX.Element;
