import React from 'react';
import { Spinner } from '../core/Spinner.jsx';

export function StatusCaption({ shimmer = false, dot = false, spinner = false, pill = false, tone = 'secondary', className = '', children, ...rest }) {
  const cls = ['sg-status', shimmer && 'sg-status--shimmer', pill && 'sg-status--pill', tone === 'primary' && 'sg-status--primary', className].filter(Boolean).join(' ');
  return (
    <span role="status" className={cls} {...rest}>
      {dot ? <span className="sg-dot" /> : null}
      {spinner ? <Spinner size={10} /> : null}
      <span className="sg-status__text">{children}</span>
    </span>
  );
}
