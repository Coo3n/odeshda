import type { ReactNode } from 'react';

interface DockProps {
  /** horizontal: along the lower edge. vertical: a narrow column on the right edge. */
  orientation: 'horizontal' | 'vertical';
  /** Quiet row above the rail, for example the category filters. */
  header?: ReactNode;
  /** Centred row under the rail. */
  footer?: ReactNode;
  /** Main row: the Add clothes button, a divider, then the garment rail. */
  children: ReactNode;
}

/** The floating black dock that holds the wardrobe. */
export function Dock({ orientation, header, footer, children }: DockProps) {
  return (
    <div className={'sg-dock' + (orientation === 'vertical' ? ' sg-dock--vertical' : '')}>
      {header ? <div className="sg-dock__head">{header}</div> : null}
      <div className="sg-dock__row">{children}</div>
      {footer ? <div className="sg-dock__foot">{footer}</div> : null}
    </div>
  );
}
