import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button } from '../components/core/Button';
import { Icon } from '../components/core/Icon';
import { IconButton } from '../components/core/IconButton';
import { Dock } from '../components/wardrobe/Dock';
import { FilterTabs } from '../components/wardrobe/FilterTabs';
import { GarmentRail } from '../components/wardrobe/GarmentRail';
import { BUILD_STAGE_LABELS } from '../components/wardrobe/BuildProgressRing';
import { GarmentTile } from '../components/wardrobe/GarmentTile';
import type { Filter, Garment, GarmentTag, Layout, Outfit } from '../types';
import { GarmentHint, HINT_MAX_WIDTH } from './GarmentHint';
import { filterGarments } from './wardrobeFilter';

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'tops', label: 'Tops' },
  { value: 'outerwear', label: 'Outerwear' },
  { value: 'bottoms', label: 'Bottoms' },
];

/** The garment whose hint shows, and the point the hint sits above, in px from the wardrobe's top-left corner. */
interface HintTarget {
  garmentId: string;
  left: number;
  top: number;
}

interface WardrobeDockProps {
  layout: Layout;
  garments: Garment[];
  outfit: Outfit;
  /** The chosen category tab. */
  filter: Filter;
  onFilter: (filter: Filter) => void;
  /** The tags that are switched on in the tag filter. */
  tagFilter: GarmentTag[];
  /** Opens the sheet where the user chooses the tags. */
  onOpenTagFilter: () => void;
  onToggle: (garment: Garment) => void;
  onRemove: (garment: Garment) => void;
  onAddFiles: (files: File[]) => void;
  /** Opens the sheet where the user chooses between an upload and the webcam (AddClothesSheet.tsx). */
  onOpenAddSheet: () => void;
  /** Live movement is on. */
  live: boolean;
  onToggleLive: () => void;
}

/**
 * The studio shows a three-column wardrobe. Small screens use the lower rail
 * or a narrow side column with a dedicated live movement icon.
 */
export function WardrobeDock({
  layout, garments, outfit, filter, onFilter, tagFilter, onOpenTagFilter, onToggle, onRemove, onAddFiles, onOpenAddSheet, live, onToggleLive,
}: WardrobeDockProps) {
  const wardrobeRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const side = layout === 'side';
  const studio = layout === 'studio';
  const orientation = side ? 'vertical' : 'horizontal';
  // The side layout has no filter buttons, so it always shows everything.
  const shown = side ? garments : filterGarments(garments, filter, tagFilter);

  // New uploads are added at the start of the rail. On its own the browser keeps the old tiles in view when that
  // happens (scroll snapping holds on to the tile it was at), so the new ones would be hidden. Whenever the first
  // tile changes, go back to the start. This also covers a change of filter.
  const railRef = useRef<HTMLDivElement>(null);
  const firstShownId = shown[0]?.id;
  useLayoutEffect(() => {
    railRef.current?.scrollTo({ left: 0, top: 0 });
  }, [firstShownId]);

  // --- Add clothes ---
  // On a phone or a tablet, the device's own file picker already offers "take a photo". So the button opens that
  // picker. The file picker of a computer only shows files. There the button opens the sheet, which also offers
  // the webcam.
  const startAddingClothes = () => {
    // "pointer: coarse" is true when the main way to point is a finger. It is false for a mouse or a trackpad.
    const isPhoneOrTablet = window.matchMedia('(pointer: coarse)').matches;
    if (isPhoneOrTablet) fileInputRef.current?.click();
    else onOpenAddSheet();
  };

  // --- Hint ---
  // The full name and the description of a garment show above its tile while the mouse pointer is over it, or while
  // it has the keyboard focus. The hint is drawn outside the rail, because the rail cuts off everything that sticks out.
  const [hintTarget, setHintTarget] = useState<HintTarget | null>(null);
  // The garment is looked up again on every render. So the hint shows a new name at once, and it goes away when its
  // garment is removed or filtered out.
  const hintGarment = hintTarget ? shown.find(garment => garment.id === hintTarget.garmentId) : undefined;

  const showHint = (garment: Garment, garmentBox: HTMLElement) => {
    const wardrobe = wardrobeRef.current;
    // The side layout is a narrow column at the edge of the screen. A hint has no room there.
    if (!wardrobe || side || studio) return;
    const tile = garmentBox.getBoundingClientRect();
    const frame = wardrobe.getBoundingClientRect();
    const tileCentre = tile.left + tile.width / 2 - frame.left;
    setHintTarget({
      garmentId: garment.id,
      // The hint is centred on this point. Near the ends of the rail the point moves inward, so the hint stays inside the wardrobe.
      left: Math.min(Math.max(tileCentre, HINT_MAX_WIDTH / 2), frame.width - HINT_MAX_WIDTH / 2),
      top: tile.top - frame.top,
    });
  };
  const hideHint = () => setHintTarget(null);

  // When the rail scrolls, the tiles move away from under the hint.
  useEffect(() => {
    const rail = railRef.current;
    const hide = () => setHintTarget(null);
    rail?.addEventListener('scroll', hide);
    return () => rail?.removeEventListener('scroll', hide);
  }, []);

  return (
    <div className="kit-wardrobe" ref={wardrobeRef}>
      {studio && (
        <div className="closet-title">
          <h1>Wardrobe <span>{garments.length}</span></h1>
          <Button size="sm" icon="plus" onClick={startAddingClothes} aria-label="Add clothes">Add clothes</Button>
        </div>
      )}
      <Dock
        orientation={orientation}
        // Filters only help when there is more than one garment to choose from.
        header={!side && garments.length > 1 ? (
          <>
            <FilterTabs options={FILTERS} value={filter} onChange={onFilter} />
            <button
              type="button" aria-haspopup="dialog" onClick={onOpenTagFilter}
              className={'sg-filter kit-tagfilter-open' + (tagFilter.length ? ' kit-tagfilter-open--on' : '')}
            >
              <Icon name="sliders-horizontal" size={12} />
              {tagFilter.length ? `Filter (${tagFilter.length})` : 'Filter'}
            </button>
          </>
        ) : null}
        footer={side ? <IconButton icon="video" label="Live movement" size="sm" variant={live ? 'solid' : 'ghost'} aria-pressed={live} onClick={onToggleLive} /> : null}
      >
        {/* The button has no text under it, because the text takes the room of a garment on a phone. The shirt with
            the plus stands for "add clothes". The words are still there for screen readers (aria-label) and for a
            mouse that rests on the button (title). */}
        {!studio && <button type="button" className="kit-add" aria-label="Add clothes" title="Add clothes" onClick={startAddingClothes}>
          <span className="kit-add__ring">
            <Icon name="shirt" size={20} />
            <span className="kit-add__plus"><Icon name="plus" size={10} strokeWidth={3} /></span>
          </span>
        </button>}
        {/* Resetting the value lets the user pick the same files again. AddClothesSheet.tsx has the same input for computers. */}
        <input
          ref={fileInputRef} type="file" accept="image/*" multiple hidden
          onChange={event => { onAddFiles(Array.from(event.target.files ?? [])); event.target.value = ''; }}
        />
        {!studio && <span className="sg-dock__divider" />}
        <GarmentRail
          ref={railRef} orientation={studio ? 'vertical' : orientation}
          emptyLabel={!garments.length ? 'Nothing here yet. Add some clothes.' : tagFilter.length ? 'Nothing matches the filter' : 'Nothing in this one yet'}
        >
          {shown.map(garment => {
            const equipped = outfit[garment.category] === garment.id;
            return (
              // The box holds the tile and the name below it. role="presentation" hides the box itself from screen
              // readers, so the tile stays an option of the rail's list.
              <div
                key={garment.id} role="presentation" className={'kit-garment' + (equipped ? ' kit-garment--worn' : '')}
                // Only for a mouse: a finger has no "over", and on a touch screen the hint would stay after a tap.
                onPointerEnter={event => { if (event.pointerType === 'mouse') showHint(garment, event.currentTarget); }}
                onPointerLeave={hideHint}
                // :focus-visible is true when the focus came from the keyboard, not from a click or a tap.
                onFocus={event => { if (event.target.matches(':focus-visible')) showHint(garment, event.currentTarget); }}
                onBlur={hideHint}
              >
                <GarmentTile garment={garment} equipped={equipped} onToggle={() => onToggle(garment)} onRemove={() => onRemove(garment)} />
                {/* While the garment is built, the text says what the build is doing right now. After that it is the name.
                    aria-hidden: the tile already tells screen readers the name, and the progress ring tells them the stage. */}
                <span className="kit-garment__name" aria-hidden="true">
                  {garment.build ? BUILD_STAGE_LABELS[garment.build.stage] : garment.name}
                </span>
              </div>
            );
          })}
        </GarmentRail>
      </Dock>
      {side || studio ? null : <Button variant="quiet" size="sm" icon="video" aria-pressed={live} onClick={onToggleLive}>Live movement</Button>}
      {hintTarget && hintGarment ? <GarmentHint garment={hintGarment} left={hintTarget.left} top={hintTarget.top} /> : null}
    </div>
  );
}
