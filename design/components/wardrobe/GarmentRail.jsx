import React from 'react';

export function GarmentRail({ orientation = 'horizontal', emptyLabel = 'Your wardrobe is empty', className = '', children, ...rest }) {
  const vertical = orientation === 'vertical';
  const onWheel = e => { if (!vertical && Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY; };
  const empty = React.Children.toArray(children).length === 0;
  const cls = ['sg-rail', vertical && 'sg-rail--vertical', className].filter(Boolean).join(' ');
  return (
    <div role="listbox" aria-orientation={orientation} aria-multiselectable="true" className={cls} onWheel={onWheel} {...rest}>
      {empty ? <span className="sg-rail__empty">{emptyLabel}</span> : children}
    </div>
  );
}
