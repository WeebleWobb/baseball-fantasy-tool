'use client';

import { useState, useCallback, useMemo, useEffect } from 'react';
import type { PlayerWithRank, YahooPlayerStats } from '@/types/yahoo-fantasy';
import type { StoredDraftPlayer } from '@/types/draft-list';
import { toStoredPlayer } from '@/types/draft-list';
import { getStoredDraftList, saveDraftList } from '@/lib/draft-list-storage';
import { createPlayerFinder, createPlayerLookup } from '@/lib/player-identity';

/**
 * Update saved players with Yahoo's current key, name, team and position. Order and rank stay the same,
 * players Yahoo's list doesn't have are kept as they are, and the same array comes back if nothing changed.
 */
function refreshSavedPlayers(saved: StoredDraftPlayer[], yahooPlayers: YahooPlayerStats[]): StoredDraftPlayer[] {
  const findYahooPlayer = createPlayerFinder(yahooPlayers);
  const usedKeys = new Set(saved.map((player) => player.player_key));
  let changed = false;

  const refreshed = saved.map((player) => {
    const current = findYahooPlayer(player);
    if (!current) return player;

    // An older list can hold one player under two seasons' keys. Keys must stay unique, so leave the older entry.
    const keyChanged = current.player_key !== player.player_key;
    if (keyChanged && usedKeys.has(current.player_key)) return player;

    const updated: StoredDraftPlayer = {
      ...player,
      player_key: current.player_key,
      name: current.name.full || player.name,
      team: current.editorial_team_abbr || player.team,
      position: current.display_position || player.position,
    };
    if (
      !keyChanged &&
      updated.name === player.name &&
      updated.team === player.team &&
      updated.position === player.position
    ) {
      return player;
    }
    usedKeys.add(current.player_key);
    changed = true;
    return updated;
  });

  return changed ? refreshed : saved;
}

export function useDraftList() {
  const [draftList, setDraftList] = useState<StoredDraftPlayer[]>([]);
  const [isInitialized, setIsInitialized] = useState(false);

  // Initialize from localStorage on mount
  useEffect(() => {
    setDraftList(getStoredDraftList());
    setIsInitialized(true);
  }, []);

  // Add a player to the draft list
  const addPlayer = useCallback((player: PlayerWithRank) => {
    setDraftList((prev) => {
      if (createPlayerLookup(prev)(player)) {
        return prev; // Already in list
      }
      const updated = [...prev, toStoredPlayer(player)];
      saveDraftList(updated);
      return updated;
    });
  }, []);

  // Bring saved players up to date with Yahoo's list. This runs on its own when the list loads, so it
  // doesn't save: that could overwrite edits made in another tab. The next edit saves the new details.
  const refreshPlayers = useCallback((yahooPlayers: YahooPlayerStats[]) => {
    setDraftList((prev) => refreshSavedPlayers(prev, yahooPlayers));
  }, []);

  // Remove a player from the draft list
  const removePlayer = useCallback((playerKey: string) => {
    setDraftList((prev) => {
      const updated = prev.filter((p) => p.player_key !== playerKey);
      saveDraftList(updated);
      return updated;
    });
  }, []);

  // Move a player up or down in the draft list
  const movePlayer = useCallback(
    (playerKey: string, direction: 'up' | 'down') => {
      setDraftList((prev) => {
        const index = prev.findIndex((p) => p.player_key === playerKey);
        if (index === -1) return prev;

        const newIndex = direction === 'up' ? index - 1 : index + 1;
        if (newIndex < 0 || newIndex >= prev.length) return prev;

        const updated = [...prev];
        [updated[index], updated[newIndex]] = [updated[newIndex], updated[index]];
        saveDraftList(updated);
        return updated;
      });
    },
    []
  );

  // Reorder a player to a new position (for drag-and-drop)
  const reorderPlayer = useCallback(
    (playerKey: string, newIndex: number) => {
      setDraftList((prev) => {
        const oldIndex = prev.findIndex((p) => p.player_key === playerKey);
        if (oldIndex === -1) return prev;
        if (newIndex < 0 || newIndex >= prev.length) return prev;
        if (oldIndex === newIndex) return prev;

        const updated = [...prev];
        const [removed] = updated.splice(oldIndex, 1);
        updated.splice(newIndex, 0, removed);
        saveDraftList(updated);
        return updated;
      });
    },
    []
  );

  // Check if a player is in the draft list
  const isPlayerDrafted = useMemo(() => createPlayerLookup(draftList), [draftList]);

  // Clear the entire draft list
  const clearAll = useCallback(() => {
    setDraftList([]);
    saveDraftList([]);
  }, []);

  // Import players from CSV
  const importPlayers = useCallback(
    (
      players: StoredDraftPlayer[],
      mode: 'replace' | 'append'
    ): { success: boolean; error?: string } => {
      try {
        setDraftList((prev) => {
          let updated: StoredDraftPlayer[];

          if (mode === 'replace') {
            updated = players;
          } else {
            // Append: filter out duplicates
            const isExisting = createPlayerLookup(prev);
            const newPlayers = players.filter((p) => !isExisting(p));
            updated = [...prev, ...newPlayers];
          }

          saveDraftList(updated);
          return updated;
        });
        return { success: true };
      } catch (error) {
        // Handle localStorage quota exceeded
        if (error instanceof DOMException && error.name === 'QuotaExceededError') {
          return {
            success: false,
            error: 'Unable to save - storage full. Try removing some players first.',
          };
        }
        return { success: false, error: 'Failed to import players' };
      }
    },
    []
  );

  return {
    draftList,
    draftListCount: draftList.length,
    isInitialized,
    addPlayer,
    refreshPlayers,
    removePlayer,
    movePlayer,
    reorderPlayer,
    isPlayerDrafted,
    clearAll,
    importPlayers,
  };
}
