import React from 'react';
import { Icon } from '../core/Icon.jsx';
import { IconButton } from '../core/IconButton.jsx';

export function UploadSlot({ label, hint, icon = 'image-plus', value, onChange, accept = 'image/*', shape = 'portrait', disabled = false, className = '', style }) {
  const input = React.useRef(null);
  const [drag, setDrag] = React.useState(false);
  const pick = file => { if (file && onChange) onChange(file, URL.createObjectURL(file)); };
  const open = () => { if (input.current) input.current.click(); };
  const cls = ['sg-slot', shape === 'wide' && 'sg-slot--wide', value && 'sg-slot--filled', drag && 'sg-slot--drag', disabled && 'sg-slot--disabled', className].filter(Boolean).join(' ');
  return (
    <div
      role="button" tabIndex={disabled ? -1 : 0} aria-label={label} className={cls} style={style}
      onClick={open}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } }}
      onDragOver={e => { e.preventDefault(); e.stopPropagation(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={e => { e.preventDefault(); e.stopPropagation(); setDrag(false); pick(e.dataTransfer.files[0]); }}
    >
      <input ref={input} type="file" accept={accept} hidden onChange={e => { pick(e.target.files[0]); e.target.value = ''; }} />
      {value ? <img className="sg-slot__img" src={value} alt="" /> : <Icon name={icon} size={18} />}
      <span className={'sg-slot__label' + (value ? ' sg-slot__label--over' : '')}>{label}</span>
      {!value && hint ? <span className="sg-slot__hint">{hint}</span> : null}
      {value && onChange ? (
        <IconButton icon="x" label={'Remove ' + label} variant="chrome" size="xs" className="sg-slot__clear" onClick={e => { e.stopPropagation(); onChange(null, null); }} />
      ) : null}
    </div>
  );
}
