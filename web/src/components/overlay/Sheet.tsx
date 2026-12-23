import { useEffect, type ReactNode } from 'react';
import { IconButton } from '../core/IconButton';

interface SheetProps {
  title: string;
  /** One short line under the title. */
  description: string;
  /** Called by the close button, a click on the dimmed mirror, and the Escape key. */
  onClose: () => void;
  /** Bottom area, usually one Button. */
  footer: ReactNode;
  children?: ReactNode;
}

/** Black sheet over the dimmed, blurred mirror. Secondary flows open here so the user never leaves the mirror. */
export function Sheet({ title, description, onClose, footer, children }: SheetProps) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    // The scrim is the dimmed area around the sheet. Only a press on the scrim itself closes the sheet.
    <div className="sg-scrim" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-label={title} className="sg-sheet">
        <header className="sg-sheet__head">
          <div>
            <h2 className="sg-sheet__title">{title}</h2>
            <p className="sg-sheet__desc">{description}</p>
          </div>
          <IconButton icon="x" label="Close" variant="ghost" size="sm" className="sg-sheet__close" onClick={onClose} />
        </header>
        {children}
        <footer className="sg-sheet__foot">{footer}</footer>
      </section>
    </div>
  );
}
