import React from 'react';
import { Icon } from './Icon.jsx';

export function TextButton({ tone = 'default', icon, type = 'button', className = '', children, ...rest }) {
  const cls = ['sg-textbtn', tone === 'quiet' && 'sg-textbtn--quiet', className].filter(Boolean).join(' ');
  return (
    <button type={type} className={cls} {...rest}>
      {icon ? <Icon name={icon} size={14} /> : null}
      <span className="sg-textbtn__label">{children}</span>
    </button>
  );
}
