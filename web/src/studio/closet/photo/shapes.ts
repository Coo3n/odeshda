import type { Slot } from '../closetTypes';
import type { Shape } from './texture';

/** Выкройки, которые можно выбрать для своей вещи. */
export const SHAPES: { id: Shape; label: string; slot: Slot }[] = [
  { id: 'tee', label: 'футболка', slot: 'tops' },
  { id: 'longsleeve', label: 'лонгслив', slot: 'tops' },
  { id: 'hoodie', label: 'худи', slot: 'tops' },
  { id: 'tank', label: 'майка', slot: 'tops' },
  { id: 'jacket', label: 'куртка', slot: 'outerwear' },
  { id: 'trousers', label: 'штаны', slot: 'bottoms' },
  { id: 'shorts', label: 'шорты', slot: 'bottoms' },
  { id: 'skirt', label: 'юбка', slot: 'bottoms' },
];
