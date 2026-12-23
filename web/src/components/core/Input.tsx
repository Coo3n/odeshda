import { useId, type InputHTMLAttributes } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Label above the field. */
  label: string;
  /** Helper text under the field. */
  hint?: string;
  /** Error message. It replaces the hint and turns the underline red. */
  error?: string;
}

/** Text field with a small label above it. No box: one line under the text. */
export function Input({ label, hint, error, id, ...rest }: InputProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  return (
    <div className={'sg-field' + (error ? ' sg-field--error' : '')}>
      <label className="sg-field__label" htmlFor={fieldId}>{label}</label>
      <input id={fieldId} className="sg-input" aria-invalid={error ? true : undefined} {...rest} />
      {error || hint ? <span className="sg-field__hint">{error || hint}</span> : null}
    </div>
  );
}
