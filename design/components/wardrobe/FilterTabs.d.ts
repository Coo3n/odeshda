import * as React from 'react';

export type FilterOption = string | { value: string; label: string };

/** Very quiet row of text filters tucked above the garment rail. */
export interface FilterTabsProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'onChange'> {
  /** Options as strings or { value, label }. */
  options: FilterOption[];
  /** Selected value. */
  value?: string;
  /** Called with the picked value. */
  onChange?: (value: string) => void;
}
export declare function FilterTabs(props: FilterTabsProps): JSX.Element;
