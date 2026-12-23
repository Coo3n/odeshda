import React from 'react';

export function Input({ label, hint, error, id, className = '', style, ...rest }) {
  const auto = React.useId();
  const fid = id || auto;
  return (
    <div className={['sg-field', error && 'sg-field--error', className].filter(Boolean).join(' ')} style={style}>
      {label ? <label className="sg-field__label" htmlFor={fid}>{label}</label> : null}
      <input id={fid} className="sg-input" aria-invalid={error ? true : undefined} {...rest} />
      {error || hint ? <span className="sg-field__hint">{error || hint}</span> : null}
    </div>
  );
}
