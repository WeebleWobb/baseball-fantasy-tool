'use client';

import React from 'react';
import { Upload, CheckCircle2, AlertTriangle, FileWarning } from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { PLAYER_POOL_LIMITS } from '@/lib/constants';
import {
  validateFile,
  parseCSV,
  matchPlayers,
  toStoredPlayers,
  markDuplicates,
  IMPORT_OPTIONS,
  type MarkedMatch,
  type MatchResult,
  type ImportLayout,
} from '@/lib/csv-import';
import { createPlayerLookup } from '@/lib/player-identity';
import type { PlayerWithRank } from '@/types/yahoo-fantasy';
import type { StoredDraftPlayer } from '@/types/draft-list';

type ImportMode = 'replace' | 'append';

/** Names can only be matched when player data is 'ready' */
export type PoolStatus = 'ready' | 'loading' | 'offline' | 'error';

interface ImportSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  availablePlayers: PlayerWithRank[];
  currentPlayers: StoredDraftPlayer[];
  onImport: (
    players: StoredDraftPlayer[],
    mode: ImportMode
  ) => { success: boolean; error?: string };
  poolStatus?: PoolStatus;
  onRetryPools?: () => void;
}

interface ImportState {
  step: 'upload' | 'preview';
  mode: ImportMode;
  layout: ImportLayout;
  file: File | null;
  fileContent: string | null;
  matches: MatchResult[];
  /** Player keys chosen for rows that could be more than one player, by row index */
  choices: Record<number, string>;
  error: string | null;
}

/** Choice for leaving a row out of the import */
const SKIP = 'skip';

const initialState: ImportState = {
  step: 'upload',
  mode: 'append',
  layout: 'multi-first-last',
  file: null,
  fileContent: null,
  matches: [],
  choices: {},
  error: null,
};

function getStatusLabel({ matched, duplicate, candidates }: MarkedMatch, choice: string | undefined): string {
  if (duplicate === 'saved') return 'Already in list';
  if (duplicate === 'repeat') return 'Listed more than once';
  if (matched) return 'Matched';
  if (choice === SKIP) return 'Not imported';
  return candidates ? 'Choose a player' : 'Not found';
}

interface PlayerChoiceProps {
  name: string;
  candidates: PlayerWithRank[];
  choice: string | undefined;
  onChoose: (choice: string) => void;
}

/** Dropdown for a row that could be more than one player */
function PlayerChoice({ name, candidates, choice, onChoose }: PlayerChoiceProps) {
  return (
    <Select value={choice ?? ''} onValueChange={onChoose}>
      <SelectTrigger size="sm" className="w-full" aria-label={`Choose player for ${name}`}>
        <SelectValue placeholder={name} />
      </SelectTrigger>
      <SelectContent>
        {candidates.map((player) => (
          <SelectItem key={player.player_key} value={player.player_key}>
            {[player.name.full, player.editorial_team_abbr, player.display_position].filter(Boolean).join(', ')}
          </SelectItem>
        ))}
        <SelectItem value={SKIP}>Don&apos;t import</SelectItem>
      </SelectContent>
    </Select>
  );
}

export function ImportSheet({
  open,
  onOpenChange,
  availablePlayers,
  currentPlayers,
  onImport,
  poolStatus = 'ready',
  onRetryPools,
}: ImportSheetProps) {
  const poolUnavailable = poolStatus !== 'ready';
  const [state, setState] = React.useState<ImportState>(initialState);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  // Reset state when sheet closes
  React.useEffect(() => {
    if (!open) {
      setState(initialState);
    }
  }, [open]);

  const processFile = React.useCallback(
    (content: string, layout: ImportLayout) => {
      const parseResult = parseCSV(content, layout, availablePlayers);
      return parseResult.success
        ? { error: null, choices: {}, matches: matchPlayers(parseResult.rows, availablePlayers) }
        : { error: parseResult.error, choices: {}, matches: [] };
    },
    [availablePlayers]
  );

  const handleFileSelect = React.useCallback(
    async (file: File) => {
      if (poolUnavailable) return;

      // Validate file
      const validation = validateFile(file);
      if (!validation.valid) {
        setState((prev) => ({ ...prev, error: validation.error || 'Invalid file' }));
        return;
      }

      // Read file content
      const content = await file.text();
      const result = processFile(content, state.layout);

      setState((prev) => ({
        ...prev,
        step: 'preview',
        file,
        fileContent: content,
        ...result,
      }));
    },
    [processFile, state.layout, poolUnavailable]
  );

  const handleModeChange = React.useCallback((mode: ImportMode) => {
    // A failed import may work in the other mode. With no matches, the error is about the file, so it stays.
    setState((prev) => ({ ...prev, mode, error: prev.matches.length > 0 ? null : prev.error }));
  }, []);

  const handleChoose = React.useCallback((index: number, choice: string) => {
    setState((prev) => ({ ...prev, choices: { ...prev.choices, [index]: choice }, error: null }));
  }, []);

  const handleLayoutChange = React.useCallback(
    (layout: ImportLayout) => {
      setState((prev) => {
        // If we have file content, re-process with new layout
        if (prev.fileContent) {
          const result = processFile(prev.fileContent, layout);
          return { ...prev, layout, ...result };
        }
        return { ...prev, layout };
      });
    },
    [processFile]
  );

  const handleDrop = React.useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (file) {
        handleFileSelect(file);
      }
    },
    [handleFileSelect]
  );

  const handleDragOver = React.useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  }, []);

  const handleFileInputChange = React.useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) {
        handleFileSelect(file);
      }
    },
    [handleFileSelect]
  );

  // Rows with the user's choices applied. Only Append checks the current list, since Replace drops it.
  const { matches, choices, mode } = state;
  const rows = React.useMemo(() => {
    const chosen = matches.map((match, index) => {
      const player = match.candidates?.find((candidate) => candidate.player_key === choices[index]);
      return player ? { ...match, matched: player } : match;
    });
    return markDuplicates(chosen, mode === 'append' ? currentPlayers : []);
  }, [matches, choices, mode, currentPlayers]);

  const importedRows = rows.filter((row) => row.matched && !row.duplicate);
  const matchedCount = importedRows.length;
  const unmatchedCount = rows.filter((row) => !row.matched && !row.candidates).length;
  const choiceCount = rows.filter((row) => row.candidates).length;
  const savedCount = rows.filter((row) => row.duplicate === 'saved').length;
  const repeatCount = rows.filter((row) => row.duplicate === 'repeat').length;
  const totalCount = rows.length;

  const handleImport = () => {
    if (poolUnavailable || matchedCount === 0) return;

    const result = onImport(toStoredPlayers(importedRows), mode);

    if (result.success) {
      onOpenChange(false);
    } else {
      setState((prev) => ({ ...prev, error: result.error || 'Import failed' }));
    }
  };

  // A one-column file read as two columns puts the team in the name, so nobody matches
  const suggestSingleColumn =
    state.layout !== 'single' &&
    unmatchedCount > 0 &&
    unmatchedCount === totalCount &&
    state.matches.every(({ parsed }) => parsed.rawRow.length === 1 && parsed.rawRow[0].includes(','));

  // Replace drops every current player the file doesn't match
  const isMatched = createPlayerLookup(rows.flatMap((row) => row.matched ?? []));
  const removedCount =
    state.mode === 'replace' && matchedCount > 0
      ? currentPlayers.filter((player) => !isMatched(player)).length
      : 0;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-2xl flex flex-col">
        <SheetHeader>
          <SheetTitle>Import Draft List</SheetTitle>
          <SheetDescription asChild>
            <div>
              <p className="mb-1">Import player rankings from a CSV.</p>
              <p>For best results, structure your CSV in one of the following formats:</p>
              <ul className="list-disc list-inside mt-1 pl-3">
                <li>Single column: &quot;Mike Trout, LAA&quot;</li>
                <li>Two columns: &quot;Mike Trout&quot; | &quot;LAA&quot; or &quot;Trout, Mike&quot; | &quot;LAA&quot;</li>
              </ul>
            </div>
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto py-4">
          {/* Import Mode Selection */}
          <div className="mb-6">
            <Label className="text-sm font-medium mb-3 block">Import mode</Label>
            <RadioGroup
              value={state.mode}
              onValueChange={(value) => handleModeChange(value as ImportMode)}
              className="flex flex-col gap-2"
            >
              <div className="flex items-center gap-2">
                <RadioGroupItem value="append" id="append" />
                <Label htmlFor="append" className="cursor-pointer">
                  Append to list
                </Label>
              </div>
              <div className="flex items-center gap-2">
                <RadioGroupItem value="replace" id="replace" />
                <Label htmlFor="replace" className="cursor-pointer">
                  Replace existing list
                </Label>
              </div>
            </RadioGroup>
          </div>

          {/* CSV Format Selection */}
          <div className="mb-6">
            <Label className="text-sm font-medium mb-3 block">CSV format</Label>
            <RadioGroup
              value={state.layout}
              onValueChange={(value) => handleLayoutChange(value as ImportLayout)}
              className="flex flex-col"
            >
              {IMPORT_OPTIONS.map((option) => (
                <div key={option.value} className="flex items-start gap-2">
                  <RadioGroupItem value={option.value} id={option.value} />
                  <Label htmlFor={option.value} className="flex flex-col cursor-pointer">
                    <span className="font-medium">{option.label}</span>
                    <span className="text-xs text-muted-foreground">{option.description}</span>
                  </Label>
                </div>
              ))}
            </RadioGroup>
          </div>

          {poolStatus === 'error' && (
            <div
              role="alert"
              className="mb-4 p-3 bg-destructive/10 border border-destructive/20 rounded-md flex items-center gap-2 text-destructive text-sm"
            >
              <FileWarning className="h-4 w-4 flex-shrink-0" />
              Player data couldn&apos;t load from Yahoo, so imported names can&apos;t be matched yet.
              {onRetryPools && (
                <Button type="button" variant="outline" size="sm" className="ml-auto" onClick={onRetryPools}>
                  Try Again
                </Button>
              )}
            </div>
          )}

          {poolStatus === 'offline' && (
            <p role="alert" className="mb-4 text-sm text-destructive">
              You&apos;re offline. You can import players when you reconnect.
            </p>
          )}

          {poolStatus === 'loading' && (
            <p role="status" className="mb-4 text-sm text-muted-foreground">
              Loading players. You can choose a file when they&apos;re ready.
            </p>
          )}

          {/* Error Display */}
          {state.error && (
            <div className="mb-4 p-3 bg-destructive/10 border border-destructive/20 rounded-md flex items-center gap-2 text-destructive text-sm">
              <FileWarning className="h-4 w-4 flex-shrink-0" />
              {state.error}
            </div>
          )}

          {/* Upload Area */}
          {state.step === 'upload' && (
            <div
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              className={cn(
                'border-2 border-dashed rounded-lg p-8 text-center transition-colors',
                'hover:border-primary hover:bg-primary/5'
              )}
            >
              <Upload className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
              <p className="text-sm font-medium">Drag & drop CSV file here</p>
              <p className="text-xs text-muted-foreground mt-1 mb-3">or</p>
              {/* A real button so keyboard and screen reader users can open the picker;
                  the file input stays hidden and the zone only handles drag and drop. */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={poolUnavailable}
                onClick={() => fileInputRef.current?.click()}
              >
                Choose CSV File
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.txt"
                onChange={handleFileInputChange}
                className="hidden"
                tabIndex={-1}
                aria-hidden="true"
              />
            </div>
          )}

          {/* Preview Table */}
          {state.step === 'preview' && (
            <>
              <div className="mb-3 text-sm text-muted-foreground">
                {matchedCount} of {totalCount} players matched
                {savedCount > 0 && (
                  <span className="text-amber-600">
                    {' '}({savedCount} already in list)
                  </span>
                )}
                {repeatCount > 0 && (
                  <span className="text-amber-600">
                    {' '}({repeatCount} listed more than once)
                  </span>
                )}
              </div>

              <div className="border rounded-md max-h-[400px] overflow-y-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-8"></TableHead>
                      <TableHead>Name</TableHead>
                      <TableHead>Team</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((row, index) => {
                      const { parsed, matched, candidates, duplicate } = row;
                      // The summary counts players already in the list. A row with a choice stays so it can be changed.
                      if (duplicate === 'saved' && !candidates) return null;
                      const isImported = matched !== null && !duplicate;

                      return (
                        <TableRow key={index} className={cn(!isImported && 'bg-amber-50 dark:bg-amber-950/20')}>
                          <TableCell>
                            {isImported ? (
                              <CheckCircle2 className="h-4 w-4 text-green-600" />
                            ) : (
                              <AlertTriangle className="h-4 w-4 text-amber-500" />
                            )}
                          </TableCell>
                          <TableCell>
                            {candidates ? (
                              <PlayerChoice
                                name={parsed.name}
                                candidates={candidates}
                                choice={choices[index]}
                                onChoose={(choice) => handleChoose(index, choice)}
                              />
                            ) : (
                              matched?.name.full || parsed.name
                            )}
                          </TableCell>
                          <TableCell>{matched?.editorial_team_abbr || parsed.team || '-'}</TableCell>
                          <TableCell>
                            <span className={cn('text-xs', isImported ? 'text-green-600' : 'text-amber-600')}>
                              {getStatusLabel(row, choices[index])}
                            </span>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {suggestSingleColumn && (
                <p role="status" className="mt-3 flex items-center gap-2 text-sm text-amber-600">
                  <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                  No players matched. If your rows look like &quot;Mike Trout, LAA&quot;, choose the Single Column format.
                </p>
              )}

              {choiceCount > 0 && (
                <p className="mt-3 text-xs text-muted-foreground">
                  {choiceCount} row{choiceCount !== 1 ? 's' : ''} could be more than one player. Rows without a choice
                  will not be imported.
                </p>
              )}

              {unmatchedCount > 0 && !suggestSingleColumn && (
                <p className="mt-3 text-xs text-muted-foreground">
                  Unmatched players will not be imported. Only players on your draft list and the
                  top {PLAYER_POOL_LIMITS.ALL_BATTERS} batters and {PLAYER_POOL_LIMITS.ALL_PITCHERS} pitchers from last season can be matched.
                </p>
              )}

              {removedCount > 0 && (
                <p role="alert" className="mt-3 flex items-center gap-2 text-sm text-amber-600">
                  <AlertTriangle className="h-4 w-4 flex-shrink-0" />
                  Importing will remove {removedCount} player{removedCount !== 1 ? 's' : ''} from your current draft list.
                </p>
              )}
            </>
          )}
        </div>

        <SheetFooter className="flex-row gap-2 sm:justify-end">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          {state.step === 'preview' && (
            <Button onClick={handleImport} disabled={poolUnavailable || matchedCount === 0}>
              Import {matchedCount} Player{matchedCount !== 1 ? 's' : ''}
            </Button>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
