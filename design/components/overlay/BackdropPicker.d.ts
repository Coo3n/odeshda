import * as React from 'react';

export type Mood = 'street' | 'club' | 'gala';

/** Picks the studio paper behind the avatar. Shown large during registration and as a small capsule on the mirror afterwards. */
export interface BackdropPickerProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'onChange'> {
  /** Selected set. */
  value?: Mood;
  /** Called with the picked set. */
  onChange?: (mood: Mood) => void;
  /** 'xs' is a black capsule of three dots that floats on the mirror; 'sm' is a row of swatches for sheets; 'lg' is tall paper cards for the registration step. Default 'sm'. */
  size?: 'xs' | 'sm' | 'lg';
  /** Override the sets on offer. Each value must have a matching data-mood token scope. */
  options?: { value: Mood; label: string }[];
}
export declare function BackdropPicker(props: BackdropPickerProps): JSX.Element;
