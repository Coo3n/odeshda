import React from 'react';
import { Icon } from './Icon.jsx';

const ICON_PX = { xs: 12, sm: 14, md: 16, lg: 20 };

export function IconButton({ icon, label, variant = 'outline', size = 'md', type = 'button', className = '', children, ...rest }) {
  const cls = ['sg-iconbtn', 'sg-iconbtn--' + variant, size !== 'md' && 'sg-iconbtn--' + size, className].filter(Boolean).join(' ');
  return (
    <button type={type} className={cls} aria-label={label} title={label} {...rest}>
      {children || <Icon name={icon} size={ICON_PX[size] || 16} />}
    </button>
  );
}
