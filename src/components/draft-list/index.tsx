'use client';

import React from 'react';
import { AvailablePlayersPanel } from './available-players-panel';
import { DraftListPanel } from './draft-list-panel';
import { ImportSheet, type PoolStatus } from './import-sheet';
import { useDraftList } from '@/hooks/use-draft-list';
import { usePlayerPool } from '@/hooks/use-yahoo-fantasy';
import { getDraftListSeason } from '@/lib/season-state';
import { fromStoredPlayer } from '@/types/draft-list';
import type { PlayerWithRank } from '@/types/yahoo-fantasy';

interface DraftListBuilderProps {
  importSheetOpen: boolean;
  onImportSheetOpenChange: (open: boolean) => void;
}

/** Status of the pools that have no data; import needs every pool loaded */
function getPoolStatus(missingPools: ReturnType<typeof usePlayerPool>[]): PoolStatus {
  if (missingPools.length === 0) return 'ready';
  const fetching = missingPools.some((pool) => pool.isFetching);
  if (!fetching && missingPools.some((pool) => pool.isPaused)) return 'offline';
  if (!fetching && missingPools.some((pool) => pool.error)) return 'error';
  return 'loading';
}

export function DraftListBuilder({
  importSheetOpen,
  onImportSheetOpenChange,
}: DraftListBuilderProps) {
  const {
    draftList,
    isInitialized,
    addPlayer,
    refreshPlayers,
    removePlayer,
    movePlayer,
    reorderPlayer,
    isPlayerDrafted,
    importPlayers,
  } = useDraftList();

  // Pools for import matching, from the season Available Players shows
  const season = getDraftListSeason();
  const batterPool = usePlayerPool({
    playerType: 'ALL_BATTERS',
    statType: 'season',
    season,
  });

  const pitcherPool = usePlayerPool({
    playerType: 'ALL_PITCHERS',
    statType: 'season',
    season,
  });

  const batters = batterPool.data;
  const pitchers = pitcherPool.data;

  // Saved players keep the details they were saved with, so update them when Yahoo's lists load
  React.useEffect(() => {
    if (!isInitialized || (!batters && !pitchers)) return;
    refreshPlayers([...(batters ?? []), ...(pitchers ?? [])]);
  }, [isInitialized, batters, pitchers, refreshPlayers]);

  // Matching needs both pools. A pool that has data stays usable even if a refetch fails.
  const missingPools = [batterPool, pitcherPool].filter((pool) => !pool.data);
  const poolStatus = getPoolStatus(missingPools);

  const handleRetryPools = () => {
    missingPools.forEach((pool) => void pool.refetch());
  };

  // Players import can match: the current draft list plus both pools, with rank info
  const availablePlayers = React.useMemo<PlayerWithRank[]>(() => {
    const poolKeys = new Set([...(batters ?? []), ...(pitchers ?? [])].map((player) => player.player_key));

    // Draft list players outside the capped pools, so re-importing the list keeps them.
    // They go first because later players win a name match.
    const allPlayers: PlayerWithRank[] = draftList
      .filter((player) => !poolKeys.has(player.player_key))
      .map(fromStoredPlayer);

    if (batters) {
      batters.forEach((player, index) => {
        allPlayers.push({
          ...player,
          originalRank: index + 1,
          globalRank: index + 1,
        });
      });
    }

    if (pitchers) {
      const offset = batters?.length ?? 0;
      pitchers.forEach((player, index) => {
        allPlayers.push({
          ...player,
          originalRank: offset + index + 1,
          globalRank: offset + index + 1,
        });
      });
    }

    return allPlayers;
  }, [batters, pitchers, draftList]);

  return (
    <>
      <div className="flex flex-col gap-6 lg:flex-row">
        {/* Left Column - Available Players */}
        <div className="flex-1 min-w-0">
          <AvailablePlayersPanel
            isPlayerDrafted={isPlayerDrafted}
            draftedCount={draftList.length}
            onAddPlayer={addPlayer}
          />
        </div>

        {/* Right Column - Draft List */}
        <div className="flex-1 min-w-0">
          <DraftListPanel
            draftList={draftList}
            onRemovePlayer={removePlayer}
            onMovePlayer={movePlayer}
            onReorderPlayer={reorderPlayer}
          />
        </div>
      </div>

      <ImportSheet
        open={importSheetOpen}
        onOpenChange={onImportSheetOpenChange}
        availablePlayers={availablePlayers}
        currentPlayers={draftList}
        onImport={importPlayers}
        poolStatus={poolStatus}
        onRetryPools={handleRetryPools}
      />
    </>
  );
}
