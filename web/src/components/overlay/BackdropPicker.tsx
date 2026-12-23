import type { Mood } from '../../types';
import { Icon } from '../core/Icon';

const BACKDROPS: { value: Mood; label: string }[] = [
  { value: 'street', label: 'Street' },
  { value: 'club', label: 'Club' },
  { value: 'gala', label: 'Gala' },
];

interface BackdropPickerProps {
  value: Mood;
  onChange: (mood: Mood) => void;
  /** xs: black capsule of three dots that floats on the mirror. lg: tall paper cards for the setup wizard. */
  size: 'xs' | 'lg';
}

/** Picks the studio paper behind the avatar. */
export function BackdropPicker({ value, onChange, size }: BackdropPickerProps) {
  return (
    <div role="radiogroup" aria-label="Backdrop" className={'sg-backdrops sg-backdrops--' + size}>
      {BACKDROPS.map(backdrop => {
        const selected = backdrop.value === value;
        return (
          <button
            key={backdrop.value} type="button" role="radio" aria-checked={selected} aria-label={backdrop.label}
            className="sg-backdrop" onClick={() => onChange(backdrop.value)}
          >
            {/* data-mood gives this swatch the colours of its own paper. */}
            <span className="sg-backdrop__paper" data-mood={backdrop.value}>
              {selected && size === 'lg' ? <span className="sg-backdrop__check"><Icon name="check" size={12} strokeWidth={3} /></span> : null}
            </span>
            {/* The cards show this name. The capsule hides it (overlay.css), so its dots get a tooltip instead. */}
            <span className="sg-backdrop__name">{backdrop.label}</span>
            {size === 'xs' ? <span className="sg-backdrop__tip" aria-hidden>{backdrop.label}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
