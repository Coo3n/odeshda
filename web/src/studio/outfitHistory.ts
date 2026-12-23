import type { Outfit } from '../types';

export interface Looks {
  current: Outfit;
  previous: Outfit | null;
}

type Edit =
  | { type: 'wear'; changes: Partial<Outfit>; fromPrevious: boolean }
  | { type: 'undo' }
  | { type: 'forget'; id: string };

export function editLooks(looks: Looks, edit: Edit): Looks {
  const { current, previous } = looks;
  if (edit.type === 'undo') return previous ? { current: previous, previous: current } : looks;
  if (edit.type === 'forget') {
    // Deletion is permanent. Neither undo nor comparison may bring the piece back.
    const drop = (outfit: Outfit) => ({
      tops: outfit.tops === edit.id ? null : outfit.tops,
      bottoms: outfit.bottoms === edit.id ? null : outfit.bottoms,
      outerwear: outfit.outerwear === edit.id ? null : outfit.outerwear,
    });
    const kept = drop(current);
    const before = previous && drop(previous);
    return { current: kept, previous: before && different(kept, before) ? before : null };
  }
  const base = edit.fromPrevious && previous ? previous : current;
  const next = { ...base, ...edit.changes };
  return different(next, current) ? { current: next, previous: current } : looks;
}

function different(a: Outfit, b: Outfit) {
  return a.tops !== b.tops || a.bottoms !== b.bottoms || a.outerwear !== b.outerwear;
}
