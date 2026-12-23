import * as React from 'react';

/** Underlined text field with a small label above. */
export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  /** Label above the field. */
  label?: string;
  /** Helper text under the field. */
  hint?: string;
  /** Error message; replaces the hint and turns the underline red. */
  error?: string;
}
export declare function Input(props: InputProps): JSX.Element;
