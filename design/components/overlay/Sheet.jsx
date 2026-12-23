import React from 'react';
import { IconButton } from '../core/IconButton.jsx';

export function Sheet({ open = true, onClose, title, description, variant = 'center', footer, fixed = false, width, closeLabel = 'Close', className = '', children }) {
  React.useEffect(() => {
    if (!open || !onClose) return undefined;
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  const drawer = variant === 'drawer';
  return (
    <div
      className={['sg-scrim', drawer && 'sg-scrim--drawer', fixed && 'sg-scrim--fixed'].filter(Boolean).join(' ')}
      onMouseDown={e => { if (e.target === e.currentTarget && onClose) onClose(); }}
    >
      <section
        role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}
        className={['sg-sheet', drawer && 'sg-sheet--drawer', className].filter(Boolean).join(' ')}
        style={width ? { maxWidth: width } : undefined}
      >
        {title || onClose ? (
          <header className="sg-sheet__head">
            <div>
              {title ? <h2 className="sg-sheet__title">{title}</h2> : null}
              {description ? <p className="sg-sheet__desc">{description}</p> : null}
            </div>
            {onClose ? <IconButton icon="x" label={closeLabel} variant="ghost" size="sm" className="sg-sheet__close" onClick={onClose} /> : null}
          </header>
        ) : null}
        {children}
        {footer ? <footer className="sg-sheet__foot">{footer}</footer> : null}
      </section>
    </div>
  );
}
