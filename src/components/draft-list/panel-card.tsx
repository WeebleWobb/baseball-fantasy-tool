'use client';

import React from 'react';
import { Search } from 'lucide-react';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
  CardAction,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { FilterSelect } from './filter-select';
import type { PlayerFilterType } from '@/types/hooks';

interface PanelCardProps {
  /** Text before the filter select, which completes the title: "Viewing: [All Batters]" */
  titlePrefix: string;
  description: string;
  /** Tells the two panels' controls apart for screen readers */
  panelName: string;
  activeFilter: PlayerFilterType;
  onFilterChange: (filter: PlayerFilterType) => void;
  filterDisabled?: boolean;
  searchName: string;
  searchTerm: string;
  onSearchChange: (value: string) => void;
  searchDisabled?: boolean;
  headerActions?: React.ReactNode;
  children: React.ReactNode;
}

export function PanelCard({
  titlePrefix,
  description,
  panelName,
  activeFilter,
  onFilterChange,
  filterDisabled,
  searchName,
  searchTerm,
  onSearchChange,
  searchDisabled,
  headerActions,
  children,
}: PanelCardProps) {
  const [searchOpen, setSearchOpen] = React.useState(false);
  const searchDrawerId = React.useId();
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const searchButtonRef = React.useRef<HTMLButtonElement>(null);

  // Runs after the drawer stops being inert, since inert inputs can't take focus
  React.useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus({ preventScroll: true });
  }, [searchOpen]);

  const closeSearch = () => {
    setSearchOpen(false);
    // A hidden search must not keep filtering the table
    onSearchChange('');
  };

  const handleSearchKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    closeSearch();
    searchButtonRef.current?.focus();
  };

  return (
    <Card className="py-0 gap-0 shadow-none h-[calc(100vh-205px)]">
      <CardHeader className="bg-muted border-0 border-b border-solid py-4 [.border-b]:pb-4 rounded-t-xl sticky">
        <CardTitle className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>{titlePrefix}</span>
          <FilterSelect
            label={`Filter Players: ${panelName}`}
            activeFilter={activeFilter}
            onFilterChange={onFilterChange}
            disabled={filterDisabled}
          />
        </CardTitle>
        <CardDescription>{description}</CardDescription>
        {/* Too narrow for the title and actions side by side (phones): actions get their own row */}
        <CardAction className="flex gap-2 @max-[400px]/card-header:col-span-full @max-[400px]/card-header:col-start-1 @max-[400px]/card-header:row-span-1 @max-[400px]/card-header:row-start-3 @max-[400px]/card-header:w-full @max-[400px]/card-header:justify-between">
          {headerActions}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                ref={searchButtonRef}
                variant="outline"
                size="icon"
                className={cn('size-8', searchOpen && 'bg-accent')}
                aria-label={`Search Players: ${panelName}`}
                aria-expanded={searchOpen}
                aria-controls={searchDrawerId}
                onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
                // Stays enabled while open, so the drawer can always be closed
                disabled={searchDisabled && !searchOpen}
              >
                <Search className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>{searchOpen ? 'Close Search' : 'Search Players'}</TooltipContent>
          </Tooltip>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col p-0 overflow-hidden flex-1 min-h-0">
        {/* Animating the grid row from 0fr to 1fr slides the drawer without a fixed height */}
        <div
          id={searchDrawerId}
          inert={!searchOpen}
          className={cn(
            'grid shrink-0 transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none',
            searchOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
          )}
        >
          <div className="overflow-hidden min-h-0">
            <div className="border-b border-solid px-6 py-4">
              <Input
                ref={searchInputRef}
                name={searchName}
                aria-label={`Search Player: ${panelName}`}
                placeholder="Search Player"
                value={searchTerm}
                onChange={(e) => onSearchChange(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                disabled={searchDisabled}
              />
            </div>
          </div>
        </div>
        <div
          className="overscroll-none overflow-auto flex-1 min-h-0"
          data-slot="table-container"
        >
          {children}
        </div>
      </CardContent>
    </Card>
  );
}
