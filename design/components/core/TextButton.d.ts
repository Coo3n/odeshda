import * as React from 'react';
import type { IconName } from './Icon';

/** Underlined text action for whisper-quiet controls such as "Edit avatar". */
export interface TextButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** 'default' is primary ink, 'quiet' is secondary ink until hover. */
  tone?: 'default' | 'quiet';
  /** Optional Lucide icon before the label (not underlined). */
  icon?: IconName;
}
export declare function TextButton(props: TextButtonProps): JSX.Element;
