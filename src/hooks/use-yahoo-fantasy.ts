import { useQuery } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { YahooApiError, YahooFantasyAPI } from '@/lib/yahoo-fantasy';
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

/** 4xx from the proxy (unauthorized, not allowed, Yahoo 403/404/429): retrying won't help */
export function isClientError(error: unknown): boolean {
  return error instanceof YahooApiError && error.status >= 400 && error.status < 500;
}

/** React Query retry predicate: at most two retries, none for client errors */
export function shouldRetry(failureCount: number, error: unknown): boolean {
  return failureCount < 2 && !isClientError(error);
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

export type PlayerPoolType = keyof typeof PLAYER_POOL_LIMITS;

export interface UsePlayerPoolOptions {
  playerType: PlayerPoolType;
  statType: StatType;
  seasonYear: 'current' | 'last';
  enabled?: boolean;
}

/** The top players by Yahoo actual rank for one player type, capped by PLAYER_POOL_LIMITS */
export function usePlayerPool({ playerType, statType, seasonYear, enabled = true }: UsePlayerPoolOptions) {
  const canQuery = useCanQuery();

  return useQuery<YahooPlayerStats[]>({
    queryKey: ['player-pool', playerType, statType, seasonYear],
    queryFn: () => api.getMLBPlayerPool({
      playerType,
      statType,
      seasonYear,
      limit: PLAYER_POOL_LIMITS[playerType],
    }),
    enabled: canQuery && enabled,
    gcTime: CACHE_DURATIONS.DAY,
    staleTime: CACHE_DURATIONS.HOUR * 4,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    retry: shouldRetry,
    retryDelay,
  });
}
