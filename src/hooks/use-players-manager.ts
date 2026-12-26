import React from "react";
import { useCurrentSeason, usePlayerPool, type PlayerPoolType } from "@/hooks/use-yahoo-fantasy";
import { getColumns } from "@/components/players-table/columns";
import { getStoredFilter, saveFilter } from "@/lib/filter-state";
import {
  getStoredSeason,
  saveSeason,
  getStoredTimePeriod,
  saveTimePeriod,
  deriveStatType
} from "@/lib/season-state";
import type { PlayerFilterType, SeasonType, TimePeriodType } from "@/types/hooks";
import { playerMatchesFilter } from "@/lib/utils";
import type { ProcessedPlayersData } from "@/types/player-data";

import type { PlayerWithRank, YahooPlayerStats } from "@/types/yahoo-fantasy";

function processPlayersData(
  fullDataset: YahooPlayerStats[] | null | undefined,
  activeFilter: PlayerFilterType,
  searchTerm: string,
  renderedCount: number,
  isLoadingFullDataset: boolean
): ProcessedPlayersData {
  if (!fullDataset || fullDataset.length === 0) {
    return {
      filteredPlayers: [],
      totalFilteredCount: 0,
      totalMatchingPlayers: 0,
      isLoading: isLoadingFullDataset
    };
  }

  // First, preserve original Yahoo ranking (sort=AR order) before any filtering
  const dataWithOriginalRank: PlayerWithRank[] = fullDataset.map((player, index) => ({
    ...player,
    originalRank: index + 1, // Yahoo's sort=AR performance ranking order
    globalRank: index + 1 // Initialize globalRank, will be updated after filtering
  }));

  // Apply position-based filtering to the entire dataset
  const positionFiltered = dataWithOriginalRank.filter((player) => {
    return playerMatchesFilter(player.display_position, activeFilter);
  });

  // Apply search filtering across the entire dataset
  const searchFiltered = positionFiltered.filter((player) => {
    if (!searchTerm.trim()) return true; // No search term, show all

    const searchLower = searchTerm.toLowerCase();
    return (
      player.name.full?.toLowerCase().includes(searchLower) ||
      player.name.first?.toLowerCase().includes(searchLower) ||
      player.name.last?.toLowerCase().includes(searchLower)
    );
  });

  // Get progressive data for infinite scroll (slice from 0 to renderedCount)
  const displayedData = searchFiltered.slice(0, renderedCount);

  // Add current global rank based on search-filtered dataset position while preserving originalRank
  const playersWithRank = displayedData.map((player, index) => ({
    ...player,
    globalRank: index + 1 // Current position in filtered/searched results
  }));

  return {
    filteredPlayers: playersWithRank,
    totalFilteredCount: searchFiltered.length,
    totalMatchingPlayers: searchFiltered.length,
    isLoading: isLoadingFullDataset
  };
}

interface UsePlayersManagerOptions {
  /** Always use this season's full stats, ignoring the stored season and time period */
  fixedSeason?: number;
}

export function usePlayersManager(options: UsePlayersManagerOptions = {}) {
  const { fixedSeason } = options;
  const [renderedCount, setRenderedCount] = React.useState(25);
  const [searchTerm, setSearchTerm] = React.useState("");
  const [activeFilter, setActiveFilter] = React.useState<PlayerFilterType>(() => {
    return getStoredFilter();
  });
  const [season, setSeason] = React.useState<SeasonType>(() => getStoredSeason());
  const [timePeriod, setTimePeriod] = React.useState<TimePeriodType>(() => getStoredTimePeriod());

  // "Current" is the newest season Yahoo has, so its year isn't known until this loads
  const currentSeason = useCurrentSeason({ enabled: fixedSeason === undefined });
  const selectedSeason = currentSeason.data && (season === 'last' ? currentSeason.data - 1 : currentSeason.data);
  const seasonYear = fixedSeason ?? selectedSeason;

  const isPitcherFilter = ["ALL_PITCHERS", "SP", "RP"].includes(activeFilter);
  const playerTypeForApi: PlayerPoolType = isPitcherFilter ? "ALL_PITCHERS" : "ALL_BATTERS";

  // Derive Yahoo API stat type from UI state
  const statType = fixedSeason === undefined ? deriveStatType(season, timePeriod) : 'season';

  const pool = usePlayerPool({ playerType: playerTypeForApi, statType, season: seasonYear });
  const fullDataset = pool.data;

  // Until the season is known the pool can't load, so report on and retry the season request
  const { isLoading: isLoadingQuery, isFetching, isPaused, error: queryError, refetch } =
    seasonYear === undefined ? currentSeason : pool;

  // React Query pauses requests while offline: no fetch is active and nothing has failed
  const isOffline = !fullDataset && isPaused;

  // A failed background refetch keeps the cached players, so only report an error without them
  const error = fullDataset || isOffline ? null : queryError;

  // Show the loading state while "Try Again" refetches after an error
  const isLoadingFullDataset = isLoadingQuery || (error !== null && isFetching);

  const { filteredPlayers, totalFilteredCount, totalMatchingPlayers, isLoading } = React.useMemo(() =>
    processPlayersData(fullDataset, activeFilter, searchTerm, renderedCount, isLoadingFullDataset),
    [fullDataset, activeFilter, searchTerm, renderedCount, isLoadingFullDataset]
  );

  const columns = React.useMemo(() => {
    return getColumns(activeFilter);
  }, [activeFilter]);

  const loadMorePlayers = React.useCallback(() => {
    setRenderedCount(prevCount =>
      Math.min(prevCount + 25, totalMatchingPlayers)
    );
  }, [totalMatchingPlayers]);

  const hasMore = renderedCount < totalMatchingPlayers;

  // Reset renderedCount when filter, search, or season changes
  React.useEffect(() => {
    setRenderedCount(25);
  }, [activeFilter, searchTerm, statType, seasonYear]);

  const handleFilterChange = React.useCallback((newFilter: PlayerFilterType) => {
    setActiveFilter(newFilter);
    // Reset search when filter changes to avoid empty pages
    setSearchTerm("");
    // Persist filter change to localStorage
    saveFilter(newFilter);
  }, []);

  const handleSearchChange = React.useCallback((newSearchTerm: string) => {
    setSearchTerm(newSearchTerm);
  }, []);

  const handleSeasonChange = React.useCallback((newSeason: SeasonType) => {
    setSeason(newSeason);
    saveSeason(newSeason);
    // Reset time period to 'full' when changing away from current season
    if (newSeason !== 'current') {
      setTimePeriod('full');
      saveTimePeriod('full');
    }
  }, []);

  const handleTimePeriodChange = React.useCallback((newPeriod: TimePeriodType) => {
    setTimePeriod(newPeriod);
    saveTimePeriod(newPeriod);
  }, []);

  const retry = React.useCallback(() => {
    void refetch();
  }, [refetch]);

  return {
    filteredPlayers,
    columns,
    isLoading,
    isOffline,
    error,
    refetch: retry,
    totalFilteredCount,
    totalMatchingPlayers,
    hasMore,
    activeFilter,
    searchTerm,
    season,
    seasonYear,
    timePeriod,
    loadMorePlayers,
    onFilterChange: handleFilterChange,
    onSearchChange: handleSearchChange,
    onSeasonChange: handleSeasonChange,
    onTimePeriodChange: handleTimePeriodChange,
  };
}
