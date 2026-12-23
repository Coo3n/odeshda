import React from 'react';
import { Icon } from './Icon.jsx';
import { Spinner } from './Spinner.jsx';

export function Button({ variant = 'primary', size = 'md', icon, iconRight, loading = false, block = false, disabled, type = 'button', className = '', children, ...rest }) {
  const cls = ['sg-btn', 'sg-btn--' + variant, size !== 'md' && 'sg-btn--' + size, block && 'sg-btn--block', className].filter(Boolean).join(' ');
  const px = size === 'lg' ? 18 : size === 'sm' ? 14 : 16;
  return (
    <button type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <Spinner size={px - 2} tone={variant === 'primary' ? 'inverse' : 'default'} /> : icon ? <Icon name={icon} size={px} /> : null}
      {children != null && <span>{children}</span>}
      {iconRight && !loading ? <Icon name={iconRight} size={px} /> : null}
    </button>
  );
}
