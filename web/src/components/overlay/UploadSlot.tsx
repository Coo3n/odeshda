import { useRef, useState } from 'react';
import type { Photo } from '../../types';
import { Icon, type IconName } from '../core/Icon';
import { IconButton } from '../core/IconButton';

interface UploadSlotProps {
  /** Name of the slot, for example 'Front' or 'Full-body photo'. */
  label: string;
  /** One short instruction, shown while the slot is empty. */
  hint?: string;
  /** Icon shown while the slot is empty. */
  icon: IconName;
  /** The current photo, or null when the slot is empty. */
  photo: Photo | null;
  /** Receives the picked photo, or null when the user clears the slot. */
  onChange: (photo: Photo | null) => void;
  /** portrait: 3:4. wide: fills the row. */
  shape?: 'portrait' | 'wide';
}

/** Dashed photo slot. Click it or drop an image on it to fill it. A filled slot shows the photo and a clear button. */
export function UploadSlot({ label, hint, icon, photo, onChange, shape = 'portrait' }: UploadSlotProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const pick = (file: File | undefined) => {
    if (file) onChange({ file, url: URL.createObjectURL(file) });
  };
  const openFilePicker = () => inputRef.current?.click();

  const classes = ['sg-slot', shape === 'wide' && 'sg-slot--wide', photo && 'sg-slot--filled', dragOver && 'sg-slot--drag'].filter(Boolean).join(' ');
  return (
    <div
      role="button" tabIndex={0} aria-label={label} className={classes}
      onClick={openFilePicker}
      onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openFilePicker(); } }}
      // stopPropagation keeps the photo out of the mirror's own drop area, which adds clothes.
      onDragOver={event => { event.preventDefault(); event.stopPropagation(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={event => { event.preventDefault(); event.stopPropagation(); setDragOver(false); pick(event.dataTransfer.files[0]); }}
    >
      {/* Resetting the value lets the user pick the same file again after clearing the slot. */}
      <input ref={inputRef} type="file" accept="image/*" hidden onChange={event => { pick(event.target.files?.[0]); event.target.value = ''; }} />
      {photo ? <img className="sg-slot__img" src={photo.url} alt="" /> : <Icon name={icon} size={18} />}
      <span className={'sg-slot__label' + (photo ? ' sg-slot__label--over' : '')}>{label}</span>
      {!photo && hint ? <span className="sg-slot__hint">{hint}</span> : null}
      {photo ? (
        <IconButton
          icon="x" label={'Remove ' + label} variant="chrome" size="xs" className="sg-slot__clear"
          onClick={event => { event.stopPropagation(); onChange(null); }}
        />
      ) : null}
    </div>
  );
}
