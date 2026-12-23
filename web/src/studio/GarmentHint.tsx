import type { Garment } from '../types';

/** The widest the hint can get, in px. WardrobeDock.tsx needs the number to keep the hint inside the wardrobe. */
export const HINT_MAX_WIDTH = 220;

interface GarmentHintProps {
  garment: Garment;
  /** The point the hint sits above: the middle of the tile's top edge, in px from the wardrobe's top-left corner. */
  left: number;
  top: number;
}

/**
 * Small label above a garment tile with the garment's full name and its description.
 * The name under a tile is cut after two lines, so this is where a long name can be read in full.
 */
export function GarmentHint({ garment, left, top }: GarmentHintProps) {
  return (
    // aria-hidden: a screen reader gets the same words from the tile itself.
    <div className="kit-garment-hint" aria-hidden="true" style={{ left, top, maxWidth: HINT_MAX_WIDTH }}>
      <span className="kit-garment-hint__name">{garment.name}</span>
      {garment.description ? <span>{garment.description}</span> : null}
    </div>
  );
}
