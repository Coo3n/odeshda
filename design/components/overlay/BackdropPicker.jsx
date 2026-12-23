import React from 'react';
import { Icon } from '../core/Icon.jsx';

const SETS = [
  { value: 'street', label: 'Street' },
  { value: 'club', label: 'Club' },
  { value: 'gala', label: 'Gala' },
];

export function BackdropPicker({ value, onChange, size = 'sm', options = SETS, className = '', ...rest }) {
  return (
    <div role="radiogroup" aria-label="Backdrop" className={['sg-backdrops', 'sg-backdrops--' + size, className].filter(Boolean).join(' ')} {...rest}>
      {options.map(o => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} aria-label={o.label} title={o.label} className="sg-backdrop" onClick={() => { if (onChange) onChange(o.value); }}>
            <span className="sg-backdrop__paper" data-mood={o.value}>
              {on && size !== 'xs' ? <span className="sg-backdrop__check"><Icon name="check" size={size === 'lg' ? 12 : 10} strokeWidth={3} /></span> : null}
            </span>
            <span className="sg-backdrop__name">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
