import { Children, type ReactNode, type Ref, type WheelEvent } from 'react';

interface GarmentRailProps {
  /** Scroll direction. Use the same value as the Dock. */
  orientation: 'horizontal' | 'vertical';
  /** Shown when there are no tiles. */
  emptyLabel: string;
  /** The scrolling element, for a parent that needs to move the scroll position. */
  ref?: Ref<HTMLDivElement>;
  /** GarmentTile elements. */
  children: ReactNode;
}

/** Scrolling row of garment tiles. */
export function GarmentRail({ orientation, emptyLabel, ref, children }: GarmentRailProps) {
  const vertical = orientation === 'vertical';
  // A normal mouse wheel only scrolls up and down. Turn that into sideways scrolling for the horizontal rail.
  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (!vertical && Math.abs(event.deltaY) > Math.abs(event.deltaX)) event.currentTarget.scrollLeft += event.deltaY;
  };
  const empty = Children.toArray(children).length === 0;
  return (
    <div ref={ref} role="listbox" aria-orientation={orientation} aria-multiselectable="true" className={'sg-rail' + (vertical ? ' sg-rail--vertical' : '')} onWheel={onWheel}>
      {empty ? <span className="sg-rail__empty">{emptyLabel}</span> : children}
    </div>
  );
}
