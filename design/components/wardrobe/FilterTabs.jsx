import React from 'react';

export function FilterTabs({ options = [], value, onChange, className = '', ...rest }) {
  return (
    <div role="tablist" className={('sg-filters ' + className).trim()} {...rest}>
      {options.map(o => {
        const v = typeof o === 'string' ? o : o.value;
        const label = typeof o === 'string' ? o : o.label;
        return (
          <button key={v} type="button" role="tab" aria-selected={v === value} className="sg-filter" onClick={() => { if (onChange) onChange(v); }}>
            {label}
          </button>
        );
      })}
    </div>
  );
}
