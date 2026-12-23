import { Button } from '../components/core/Button';
import { Eyebrow } from '../components/core/Eyebrow';
import { TextButton } from '../components/core/TextButton';
import { Sheet } from '../components/overlay/Sheet';
import type { Filter, Garment, GarmentTag } from '../types';
import { filterGarments, tagChoicesFor } from './wardrobeFilter';

interface TagFilterSheetProps {
  /** The whole wardrobe. It decides which tags are offered. */
  garments: Garment[];
  /** The category tab that is chosen above the rail. Only used to count the garments that will show. */
  category: Filter;
  /** The tags that are switched on. */
  selected: GarmentTag[];
  onChange: (selected: GarmentTag[]) => void;
  onClose: () => void;
}

/**
 * Sheet to filter the wardrobe by tags such as "blue", "hoodie" or "casual". Every change applies at once;
 * the button at the bottom only closes the sheet. wardrobeFilter.ts holds the rules.
 */
export function TagFilterSheet({ garments, category, selected, onChange, onClose }: TagFilterSheetProps) {
  const groups = tagChoicesFor(garments, selected);
  const matchCount = filterGarments(garments, category, selected).length;
  const toggle = (tag: GarmentTag) => onChange(selected.includes(tag) ? selected.filter(other => other !== tag) : [...selected, tag]);

  return (
    <Sheet
      title="Filter clothes" description="Show only the clothes with these tags." onClose={onClose}
      footer={
        <>
          <Button size="lg" block disabled={matchCount === 0} onClick={onClose}>
            {matchCount === 0 ? 'Nothing matches' : matchCount === 1 ? 'Show 1 garment' : `Show ${matchCount} garments`}
          </Button>
          {/* Always drawn, so the sheet keeps its height when the first tag is switched on. */}
          <TextButton tone="quiet" disabled={selected.length === 0} onClick={() => onChange([])}>Clear filter</TextButton>
        </>
      }
    >
      <div className="kit-tagfilter">
        {groups.map(group => (
          <div key={group.key} role="group" aria-label={group.label} className="kit-tagfilter__group">
            <Eyebrow as="h3">{group.label}</Eyebrow>
            <div className="kit-tagfilter__tags">
              {group.tags.map(tag => (
                <Button key={tag} size="sm" variant={selected.includes(tag) ? 'solid' : 'outline'} aria-pressed={selected.includes(tag)} onClick={() => toggle(tag)}>
                  {tag}
                </Button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Sheet>
  );
}
