import type { ReactNode } from 'react';

interface StatusCaptionProps {
  /** Sweep a highlight through the text while work is in progress. */
  shimmer?: boolean;
  /** Ink of the current surface: secondary (default) or primary. */
  tone?: 'secondary' | 'primary';
  /** Small picture before the text, such as a check or a Spinner. Hidden from screen readers: the text says it all. */
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Calm one-line status such as "Fitting…". The app uses these instead of modals and loaders. */
export function StatusCaption({ shimmer = false, tone = 'secondary', icon, className = '', children }: StatusCaptionProps) {
  const classes = ['sg-status', shimmer && 'sg-status--shimmer', tone === 'primary' && 'sg-status--primary', className].filter(Boolean).join(' ');
  return (
    <span role="status" className={classes}>
      {icon ? <span className="sg-status__icon" aria-hidden="true">{icon}</span> : null}
      <span className="sg-status__text">{children}</span>
    </span>
  );
}
