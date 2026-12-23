interface FilterTabsProps<Value extends string> {
  options: { value: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
}

/** Quiet row of text filters above the garment rail. */
export function FilterTabs<Value extends string>({ options, value, onChange }: FilterTabsProps<Value>) {
  return (
    <div role="tablist" className="sg-filters">
      {options.map(option => (
        <button key={option.value} type="button" role="tab" aria-selected={option.value === value} className="sg-filter" onClick={() => onChange(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}
