'use client';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { BATTER_FILTER_BUTTONS, FILTER_LABELS, FILTER_TYPES, PITCHER_FILTER_BUTTONS } from '@/lib/constants';
import type { PlayerFilterType } from '@/types/hooks';

interface FilterSelectProps {
  /** Names the select for screen readers */
  label: string;
  activeFilter: PlayerFilterType;
  onFilterChange: (filter: PlayerFilterType) => void;
  disabled?: boolean;
}

export function FilterSelect({
  label,
  activeFilter,
  onFilterChange,
  disabled = false,
}: FilterSelectProps) {
  const renderItem = ({ value, label }: { value: string; label: string }) => (
    <SelectItem key={value} value={value}>
      {label}
    </SelectItem>
  );

  return (
    <Select
      value={activeFilter}
      onValueChange={(value) => onFilterChange(value as PlayerFilterType)}
      disabled={disabled}
    >
      <SelectTrigger
        size="sm"
        aria-label={label}
        className="bg-background px-2 text-base font-semibold data-[size=sm]:h-7"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align="start">
        {renderItem({ value: FILTER_TYPES.ALL_PLAYERS, label: FILTER_LABELS[FILTER_TYPES.ALL_PLAYERS] })}
        <SelectSeparator />
        {BATTER_FILTER_BUTTONS.map(renderItem)}
        <SelectSeparator />
        {PITCHER_FILTER_BUTTONS.map(renderItem)}
      </SelectContent>
    </Select>
  );
}
