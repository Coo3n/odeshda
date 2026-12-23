interface SpinnerProps {
  /** Diameter in px. */
  size?: number;
  /** 'inverse' is for light surfaces such as the acid button. */
  tone?: 'default' | 'inverse';
  /** Read by screen readers. */
  label?: string;
  className?: string;
}

/** Small spinner for in-button and corner-of-tile progress. */
export function Spinner({ size = 14, tone = 'default', label = 'Loading', className = '' }: SpinnerProps) {
  const classes = ['sg-spinner', tone === 'inverse' && 'sg-spinner--inverse', className].filter(Boolean).join(' ');
  return <span role="status" aria-label={label} className={classes} style={{ width: size, height: size }} />;
}
