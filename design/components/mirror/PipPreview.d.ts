import * as React from 'react';

/** Small rounded picture-in-picture webcam preview shown bottom-left while Live movement is on. */
export interface PipPreviewProps {
  /** Camera stream from getUserMedia. */
  stream?: MediaStream | null;
  /** Corner label next to the acid dot. Pass '' to hide. Default 'Live'. */
  label?: string;
  /** Text shown while there is no stream. */
  message?: string;
  /** Adds a close button that stops live movement. */
  onClose?: () => void;
  /** Width in px; height follows 3:4. Default 96. */
  width?: number;
  /** Flip horizontally like a mirror. Default true. */
  mirrored?: boolean;
  className?: string;
  style?: React.CSSProperties;
  /** Custom media instead of the built-in video element. */
  children?: React.ReactNode;
}
export declare function PipPreview(props: PipPreviewProps): JSX.Element;
