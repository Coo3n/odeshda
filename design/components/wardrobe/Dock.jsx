import React from 'react';

export function Dock({ header, footer, orientation = 'horizontal', className = '', children, ...rest }) {
  const cls = ['sg-dock', orientation === 'vertical' && 'sg-dock--vertical', className].filter(Boolean).join(' ');
  return (
    <div className={cls} {...rest}>
      {header ? <div className="sg-dock__head">{header}</div> : null}
      <div className="sg-dock__row">{children}</div>
      {footer ? <div className="sg-dock__foot">{footer}</div> : null}
    </div>
  );
}
