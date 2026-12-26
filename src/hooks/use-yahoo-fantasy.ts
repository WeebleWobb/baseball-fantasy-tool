import { skipToken, useQuery } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { YahooFantasyAPI, isTransientError } from '@/lib/yahoo-fantasy';
import { PLAYER_POOL_LIMITS } from '@/lib/constants';
import type { StatType } from '@/types/hooks';
import type { YahooPlayerStats } from '@/types/yahoo-fantasy';
import type { UsersResponse } from '@/lib/schemas';

// Cache duration constants in milliseconds
const CACHE_DURATIONS = {
  MINUTE: 60 * 1000,
  HOUR: 60 * 60 * 1000,
  DAY: 24 * 60 * 60 * 1000,
} as const;

// One instance for the app so the game-key cache survives re-renders.
// Holds no user data: tokens stay server-side behind /api/yahoo.
const api = new YahooFantasyAPI();

/** React Query retry predicate: at most two retries, only for errors that can recover */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  return failureCount < 2 && isTransientError(error);
}

const retryDelay = (attemptIndex: number) => Math.min(1000 * 2 ** attemptIndex, 30000);

function useCanQuery(): boolean {
  const { data: session, status } = useSession();
  return status === 'authenticated' && !session?.error;
}

export function useUserInfo() {
  const canQuery = useCanQuery();

  return useQuery<UsersResponse>({
    queryKey: ['user-info'],
    queryFn: () => api.getUserInfo(),
    enabled: canQuery,
    // User info rarely changes
    gcTime: CACHE_DURATIONS.DAY,
    staleTime: CACHE_DURATIONS.HOUR,
    retry: shouldRetry,
    retryDelay,
  });
}

/** The newest MLB season Yahoo has, which the calendar year can run ahead of */
export function useCurrentSeason({ enabled = true }: { enabled?: boolean } = {}) {
  const canQuery = useCanQuery();

  return useQuery<number>({
    queryKey: ['current-season'],
    queryFn: () => api.getCurrentMLBSeason(),
    enabled: canQuery && enabled,
    gcTime: CACHE_DURATIONS.DAY,
    staleTime: CACHE_DURATIONS.HOUR * 4,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: shouldRetry,
    retryDelay,
  });
}

export type PlayerPoolType = keyof typeof PLAYER_POOL_LIMITS;

export interface UsePlayerPoolOptions {
  playerType: PlayerPoolType;
  statType: StatType;
  /** Year of the season; nothing is fetched while it's undefined */
  season: number | undefined;
  enabled?: boolean;
}

/** The top players by Yahoo actual rank for one player type, capped by PLAYER_POOL_LIMITS */
export function usePlayerPool({ playerType, statType, season, enabled = true }: UsePlayerPoolOptions) {
  const canQuery = useCanQuery();

  return useQuery<YahooPlayerStats[]>({
    queryKey: ['player-pool', playerType, statType, season],
    queryFn: season === undefined ? skipToken : () => api.getMLBPlayerPool({
      playerType,
      statType,
      season,
      limit: PLAYER_POOL_LIMITS[playerType],
    }),
    enabled: canQuery && enabled,
    gcTime: CACHE_DURATIONS.DAY,
    staleTime: CACHE_DURATIONS.HOUR * 4,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    // getMLBPlayerPool retries failed pages itself; retrying here would restart the pool
    retry: false,
  });
}
