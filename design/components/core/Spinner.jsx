import React from 'react';

export function Spinner({ size = 14, tone = 'default', label = 'Loading', className = '', style }) {
  const cls = ['sg-spinner', tone === 'inverse' && 'sg-spinner--inverse', className].filter(Boolean).join(' ');
  return <span role="status" aria-label={label} className={cls} style={{ width: size, height: size, ...style }} />;
}
