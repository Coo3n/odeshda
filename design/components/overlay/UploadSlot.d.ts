import * as React from 'react';
import type { IconName } from '../core/Icon';

/** Dashed photo slot: click or drop to fill, shows the photo with a label chip once filled. */
export interface UploadSlotProps {
  /** Slot name, e.g. 'Front', 'Left 3/4', 'Full-body photo'. */
  label: string;
  /** One short instruction shown while empty. */
  hint?: string;
  /** Lucide icon shown while empty. Default 'image-plus'. */
  icon?: IconName;
  /** URL of the current photo; when set the slot is filled. */
  value?: string | null;
  /** Receives the picked file and an object URL for preview; (null, null) when cleared. */
  onChange?: (file: File | null, previewUrl: string | null) => void;
  /** File input accept string. Default 'image/*'. */
  accept?: string;
  /** 'portrait' is 3:4, 'wide' fills the row at a fixed minimum height. Default 'portrait'. */
  shape?: 'portrait' | 'wide';
  disabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
}
export declare function UploadSlot(props: UploadSlotProps): JSX.Element;
