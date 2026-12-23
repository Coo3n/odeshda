import type { CSSProperties } from 'react';
import type { Garment } from '../../types';
import { Icon } from '../core/Icon';
import { BuildProgressRing } from './BuildProgressRing';

interface GarmentTileProps {
  garment: Garment;
  /** The avatar wears this garment right now. */
  equipped: boolean;
  /** Put the garment on, or take it off. */
  onToggle: () => void;
  /** Remove the garment from the wardrobe. */
  onRemove: () => void;
}

/** One garment in the rail. Click to put it on, click again to take it off. */
export function GarmentTile({ garment, equipped, onToggle, onRemove }: GarmentTileProps) {
  // A garment that is still built from its photo cannot be worn or removed yet.
  const processing = garment.status === 'processing';
  const worn = equipped && !processing;
  const toggle = () => {
    if (!processing) onToggle();
  };
  const classes = ['sg-tile', worn && 'sg-tile--equipped', processing && 'sg-tile--processing'].filter(Boolean).join(' ');
  return (
    <div
      role="option" tabIndex={0} aria-selected={worn} aria-busy={processing || undefined}
      // For screen readers. Sighted users read the same words under the tile and in the hint above it (studio/WardrobeDock.tsx).
      aria-label={garment.name} aria-description={garment.description}
      className={classes} onClick={toggle}
      onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(); } }}
    >
      {garment.src
        ? <img className="sg-tile__img" src={garment.src} alt="" draggable={false} />
        // No cutout yet: show a chip in the fabric colour. The CSS reads the colour from --sw.
        : <span className="sg-tile__ph" style={{ '--sw': garment.color } as CSSProperties} />}
      {processing && garment.build ? <BuildProgressRing build={garment.build} /> : null}
      {worn ? <span className="sg-tile__check"><Icon name="check" size={10} strokeWidth={2.5} /></span> : null}
      {processing ? null : (
        <button type="button" className="sg-tile__remove" aria-label={'Remove ' + garment.name} onClick={event => { event.stopPropagation(); onRemove(); }}>
          <Icon name="x" size={9} strokeWidth={2.5} />
        </button>
      )}
    </div>
  );
}
