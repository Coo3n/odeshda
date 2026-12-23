import type { ReactNode } from 'react';

interface EyebrowProps {
  /** The HTML element to render. Use 'h3' when the label is the heading of a section. */
  as?: 'span' | 'h3';
  className?: string;
  children: ReactNode;
}

/** Small bold label that names a section, for example "Face" and "Body". */
export function Eyebrow({ as: Tag = 'span', className = '', children }: EyebrowProps) {
  return <Tag className={('sg-eyebrow ' + className).trim()}>{children}</Tag>;
}
