import type { ButtonHTMLAttributes } from 'react';
import { Icon, type IconName } from './Icon';
import { Spinner } from './Spinner';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** primary: acid with black ink, one per view. solid: the ink colour of the surface. outline and quiet: everything else. */
  variant?: 'primary' | 'solid' | 'outline' | 'quiet';
  /** Height: sm 34px, md 44px, lg 52px. */
  size?: 'sm' | 'md' | 'lg';
  /** Icon before the label. */
  icon?: IconName;
  /** Shows a spinner instead of the icon and blocks clicks. */
  loading?: boolean;
  /** Stretch to the width of the container. */
  block?: boolean;
}

const ICON_SIZE = { sm: 14, md: 16, lg: 18 };

/** Pill button with a text label. */
export function Button({ variant = 'primary', size = 'md', icon, loading = false, block = false, disabled, className = '', children, ...rest }: ButtonProps) {
  const classes = ['sg-btn', 'sg-btn--' + variant, size !== 'md' && 'sg-btn--' + size, block && 'sg-btn--block', className].filter(Boolean).join(' ');
  const iconSize = ICON_SIZE[size];
  return (
    <button type="button" className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <Spinner size={iconSize - 2} tone={variant === 'primary' ? 'inverse' : 'default'} /> : icon ? <Icon name={icon} size={iconSize} /> : null}
      <span>{children}</span>
    </button>
  );
}
