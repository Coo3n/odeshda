import React from 'react';
import { Icon } from '../core/Icon.jsx';
import { Spinner } from '../core/Spinner.jsx';

export function GarmentTile({ src, name, swatch, state = 'ready', equipped = false, onToggle, onRemove, size, className = '', style }) {
  const processing = state === 'processing';
  const cls = ['sg-tile', equipped && !processing && 'sg-tile--equipped', processing && 'sg-tile--processing', className].filter(Boolean).join(' ');
  const act = () => { if (!processing && onToggle) onToggle(); };
  return (
    <div
      role="option" tabIndex={0} aria-selected={equipped && !processing} aria-busy={processing || undefined} aria-label={name} title={name}
      className={cls} style={size ? { width: size, height: size, ...style } : style}
      onClick={act}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } }}
    >
      {src ? <img className="sg-tile__img" src={src} alt="" draggable={false} /> : <span className="sg-tile__ph" style={{ '--sw': swatch }} />}
      {processing ? <Spinner size={10} className="sg-tile__spin" label="Processing" /> : null}
      {equipped && !processing ? <span className="sg-tile__check"><Icon name="check" size={10} strokeWidth={2.5} /></span> : null}
      {onRemove && !processing ? (
        <button type="button" className="sg-tile__remove" aria-label={'Remove ' + (name || 'garment')} onClick={e => { e.stopPropagation(); onRemove(); }}>
          <Icon name="x" size={9} strokeWidth={2.5} />
        </button>
      ) : null}
    </div>
  );
}
