import type { ButtonHTMLAttributes } from 'react';
import { Icon, type IconName } from './Icon';

interface TextButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** 'quiet' uses the secondary ink until hover. */
  tone?: 'default' | 'quiet';
  /** Icon before the label. */
  icon?: IconName;
}

/** Underlined text action for quiet controls such as "Edit avatar". */
export function TextButton({ tone = 'default', icon, className = '', children, ...rest }: TextButtonProps) {
  const classes = ['sg-textbtn', tone === 'quiet' && 'sg-textbtn--quiet', className].filter(Boolean).join(' ');
  return (
    <button type="button" className={classes} {...rest}>
      {icon ? <Icon name={icon} size={14} /> : null}
      <span className="sg-textbtn__label">{children}</span>
    </button>
  );
}
