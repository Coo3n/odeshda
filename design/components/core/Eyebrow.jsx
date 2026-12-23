import React from 'react';

export function Eyebrow({ as: Tag = 'span', tone = 'secondary', className = '', children, ...rest }) {
  const cls = ['sg-eyebrow', tone === 'primary' && 'sg-eyebrow--primary', className].filter(Boolean).join(' ');
  return <Tag className={cls} {...rest}>{children}</Tag>;
}
