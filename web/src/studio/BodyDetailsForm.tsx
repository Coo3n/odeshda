import { useState } from 'react';
import { Button } from '../components/core/Button';
import { Eyebrow } from '../components/core/Eyebrow';
import { Input } from '../components/core/Input';
import { GENDERS, HEIGHT_CM, WEIGHT_KG, type BodyProfile, type Gender } from '../services/bodyProfile';

const GENDER_LABELS: Record<Gender, string> = { female: 'Female', male: 'Male' };

/** What the user has entered so far. Height and weight are text, because a field can be empty or half typed. */
export interface BodyDetailsDraft {
  gender: Gender | null;
  heightCm: string;
  weightKg: string;
}

export const EMPTY_BODY_DETAILS: BodyDetailsDraft = { gender: null, heightCm: '', weightKg: '' };

/** Turns saved body details back into form values so the form can open pre-filled. */
export function toBodyDetailsDraft(profile: BodyProfile | null): BodyDetailsDraft {
  if (!profile) return EMPTY_BODY_DETAILS;
  return { gender: profile.gender, heightCm: String(profile.heightCm), weightKg: String(profile.weightKg) };
}

type Limits = { min: number; max: number };

const isInRange = (text: string, limits: Limits) => text !== '' && Number(text) >= limits.min && Number(text) <= limits.max;

/** The finished body details, or null while something is missing or out of range. */
export function toBodyProfile(draft: BodyDetailsDraft): BodyProfile | null {
  if (!draft.gender || !isInRange(draft.heightCm, HEIGHT_CM) || !isInRange(draft.weightKg, WEIGHT_KG)) return null;
  return { gender: draft.gender, heightCm: Number(draft.heightCm), weightKg: Number(draft.weightKg) };
}

interface WholeNumberFieldProps {
  label: string;
  limits: Limits;
  value: string;
  onChange: (value: string) => void;
}

/** A field that takes digits only and shows the allowed range under it. */
function WholeNumberField({ label, limits, value, onChange }: WholeNumberFieldProps) {
  // The range turns red only after the user leaves the field. Otherwise it would flash red while they type "1", "17", "175".
  const [wasLeft, setWasLeft] = useState(false);
  const range = `${limits.min} to ${limits.max}`;
  const isWrong = wasLeft && value !== '' && !isInRange(value, limits);
  return (
    <Input
      label={label} hint={range} error={isWrong ? range : undefined}
      // Not type="number": that adds arrow buttons and accepts letters such as "e".
      inputMode="numeric" autoComplete="off" value={value}
      onChange={event => onChange(event.target.value.replace(/\D/g, '').slice(0, 3))}
      onBlur={() => setWasLeft(true)}
    />
  );
}

interface BodyDetailsFormProps {
  value: BodyDetailsDraft;
  onChange: (value: BodyDetailsDraft) => void;
}

/** Asks for gender, height and weight. The parent owns the values; use toBodyProfile to read the result. */
export function BodyDetailsForm({ value, onChange }: BodyDetailsFormProps) {
  return (
    <div className="kit-body-form">
      <section className="kit-section">
        <div className="kit-section__head"><Eyebrow as="h3">Gender</Eyebrow></div>
        <div role="radiogroup" aria-label="Gender" className="kit-body-form__pair">
          {GENDERS.map(gender => {
            const selected = value.gender === gender;
            return (
              <Button
                key={gender} role="radio" aria-checked={selected} variant={selected ? 'solid' : 'outline'}
                onClick={() => onChange({ ...value, gender })}
              >
                {GENDER_LABELS[gender]}
              </Button>
            );
          })}
        </div>
      </section>
      <div className="kit-body-form__pair">
        <WholeNumberField label="Height in cm" limits={HEIGHT_CM} value={value.heightCm} onChange={heightCm => onChange({ ...value, heightCm })} />
        <WholeNumberField label="Weight in kg" limits={WEIGHT_KG} value={value.weightKg} onChange={weightKg => onChange({ ...value, weightKg })} />
      </div>
    </div>
  );
}
