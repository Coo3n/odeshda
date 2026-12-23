import * as React from 'react';

/** Bold lowercase product wordmark with a full stop, e.g. "studio." in the mirror's top-left corner. */
export interface WordmarkProps extends React.HTMLAttributes<HTMLElement> {
  /** Text of the wordmark. Lowercase, ends with a full stop. Default 'studio.'. */
  children?: React.ReactNode;
  /** Font size in px. Default 24. */
  size?: number;
  /** Element to render. Default 'span'. */
  as?: keyof JSX.IntrinsicElements;
}
export declare function Wordmark(props: WordmarkProps): JSX.Element;
