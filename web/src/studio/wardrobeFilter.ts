// The wardrobe filter: which garments the rail shows for the chosen category and the chosen tags.
// The category is chosen with the tabs above the rail (All, Tops, …). The tags are chosen in TagFilterSheet.tsx.

import { TAG_GROUPS, type GarmentTag } from '../../../shared/garmentVocabulary';
import type { Filter, Garment } from '../types';

/** One row of the tag filter: a heading and the tags under it. */
export interface TagChoiceGroup {
  key: string;
  /** The heading, for example "Colour". */
  label: string;
  tags: GarmentTag[];
}

/**
 * The tags to offer for a wardrobe, in the groups and the order of shared/garmentVocabulary.ts.
 * Only tags that a garment really has are offered, so every choice leads somewhere. A selected tag is always
 * offered too. That way the user can still turn it off after its last garment was removed.
 */
export function tagChoicesFor(garments: Garment[], selected: GarmentTag[]): TagChoiceGroup[] {
  const offered = new Set<GarmentTag>([...garments.flatMap(garment => garment.tags ?? []), ...selected]);
  return TAG_GROUPS
    .map(group => ({ key: group.key, label: group.label, tags: group.tags.filter((tag: GarmentTag) => offered.has(tag)) }))
    .filter(group => group.tags.length > 0);
}

/**
 * true when a garment has the selected tags.
 * Tags of one group widen the choice: with "blue" and "black" selected, a garment needs one of the two.
 * Groups narrow it: with "blue" and "casual" selected, a garment needs both.
 */
function hasSelectedTags(garment: Garment, selected: GarmentTag[]): boolean {
  const garmentTags = garment.tags ?? [];
  return TAG_GROUPS.every(group => {
    const selectedInGroup = group.tags.filter((tag: GarmentTag) => selected.includes(tag));
    return selectedInGroup.length === 0 || selectedInGroup.some(tag => garmentTags.includes(tag));
  });
}

/** The garments of the chosen category that have the selected tags. With 'all' and no tags, that is every garment. */
export function filterGarments(garments: Garment[], category: Filter, selectedTags: GarmentTag[]): Garment[] {
  return garments.filter(garment => (category === 'all' || garment.category === category) && hasSelectedTags(garment, selectedTags));
}
