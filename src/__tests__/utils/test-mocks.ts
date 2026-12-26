import { useSession, signIn, signOut } from 'next-auth/react'
import { useCurrentSeason, useUserInfo, usePlayerPool } from '@/hooks/use-yahoo-fantasy'
import { useDraftList } from '@/hooks/use-draft-list'
import { createPlayerLookup } from '@/lib/player-identity'
import { usePlayersManager } from '@/hooks/use-players-manager'
import { useInfiniteScroll } from '@/hooks/use-infinite-scroll'
import { mockUserInfo, mockPlayersWithRank } from './test-fixtures'
import type { StoredDraftPlayer } from '@/types/draft-list'
import type { PlayerWithRank } from '@/types/yahoo-fantasy'

// =============================================================================
// JEST MOCK DECLARATIONS - Call these in test files or jest.setup
// =============================================================================
// Note: jest.mock() calls must be in the test file itself, not here.
// Import this file after your jest.mock() calls to get typed references.

// =============================================================================
// TYPED MOCK REFERENCES
// =============================================================================
export const mockUseSession = useSession as jest.MockedFunction<typeof useSession>
export const mockUseUserInfo = useUserInfo as jest.MockedFunction<typeof useUserInfo>
export const mockUseCurrentSeason = useCurrentSeason as jest.MockedFunction<typeof useCurrentSeason>
export const mockUsePlayerPool = usePlayerPool as jest.MockedFunction<typeof usePlayerPool>
export const mockSignIn = signIn as jest.MockedFunction<typeof signIn>
export const mockSignOut = signOut as jest.MockedFunction<typeof signOut>
export const mockUseDraftList = useDraftList as jest.MockedFunction<typeof useDraftList>
export const mockUsePlayersManager = usePlayersManager as jest.MockedFunction<typeof usePlayersManager>
export const mockUseInfiniteScroll = useInfiniteScroll as jest.MockedFunction<typeof useInfiniteScroll>

// =============================================================================
// MOCK IMPLEMENTATIONS - Default mock behaviors
// =============================================================================

type UserInfoResult = ReturnType<typeof useUserInfo>
type CurrentSeasonResult = ReturnType<typeof useCurrentSeason>
type PlayerPoolResult = ReturnType<typeof usePlayerPool>

/**
 * useUserInfo result; override data, isLoading, or error
 */
export const createMockUserInfoResult = (overrides: Partial<UserInfoResult> = {}) => ({
  data: mockUserInfo,
  isLoading: false,
  error: null,
  ...overrides,
}) as unknown as UserInfoResult

/**
 * useCurrentSeason result; override data, isLoading, error, isFetching, or refetch
 */
export const createMockCurrentSeasonResult = (overrides: Partial<CurrentSeasonResult> = {}) => ({
  data: 2026,
  isLoading: false,
  isFetching: false,
  isPaused: false,
  error: null,
  refetch: jest.fn(),
  ...overrides,
}) as unknown as CurrentSeasonResult

/**
 * usePlayerPool result; override data, isLoading, error, isFetching, or refetch
 */
export const createMockPlayerPoolResult = (overrides: Partial<PlayerPoolResult> = {}) => ({
  data: mockPlayersWithRank,
  isLoading: false,
  isFetching: false,
  isPaused: false,
  error: null,
  refetch: jest.fn(),
  ...overrides,
}) as unknown as PlayerPoolResult

/**
 * Default mock implementation for useSession hook - Authenticated state
 */
export const createMockSessionAuthenticated = () => ({
  data: {
    user: { name: 'Test User' },
    expires: '2024-12-31'
  },
  status: 'authenticated' as const,
  update: jest.fn()
})

/**
 * Loading state mock for useSession
 */
export const createMockSessionLoading = () => ({
  data: null,
  status: 'loading' as const,
  update: jest.fn()
})

/**
 * Unauthenticated state mock for useSession
 */
export const createMockSessionUnauthenticated = () => ({
  data: null,
  status: 'unauthenticated' as const,
  update: jest.fn()
})

// =============================================================================
// SETUP UTILITIES - Reusable mock setup functions
// =============================================================================

/**
 * Setup mocks for authenticated state with data loaded
 */
export const setupAuthenticatedWithData = () => {
  mockUseSession.mockReturnValue(createMockSessionAuthenticated())
  mockUseUserInfo.mockReturnValue(createMockUserInfoResult())
  mockUseCurrentSeason.mockReturnValue(createMockCurrentSeasonResult())
  mockUsePlayerPool.mockReturnValue(createMockPlayerPoolResult())
}

/**
 * Setup mocks for loading state
 */
export const setupLoadingState = () => {
  mockUseSession.mockReturnValue(createMockSessionLoading())
  mockUseUserInfo.mockReturnValue(createMockUserInfoResult({ data: undefined, isLoading: true }))
  mockUseCurrentSeason.mockReturnValue(createMockCurrentSeasonResult())
  mockUsePlayerPool.mockReturnValue(createMockPlayerPoolResult({ data: undefined, isLoading: true }))
}

/**
 * Setup mocks for unauthenticated state
 */
export const setupUnauthenticatedState = () => {
  mockUseSession.mockReturnValue(createMockSessionUnauthenticated())
  mockUseUserInfo.mockReturnValue(createMockUserInfoResult())
  mockUseCurrentSeason.mockReturnValue(createMockCurrentSeasonResult())
  mockUsePlayerPool.mockReturnValue(createMockPlayerPoolResult())
}

/**
 * Setup mocks for empty data state
 */
export const setupEmptyDataState = () => {
  mockUseSession.mockReturnValue(createMockSessionAuthenticated())
  mockUseUserInfo.mockReturnValue(createMockUserInfoResult())
  mockUseCurrentSeason.mockReturnValue(createMockCurrentSeasonResult())
  mockUsePlayerPool.mockReturnValue(createMockPlayerPoolResult({ data: [] }))
}

/**
 * Setup mocks for a failed player pool (e.g. Yahoo 403)
 */
export const setupErrorState = (error = new Error('Test error')) => {
  mockUseSession.mockReturnValue(createMockSessionAuthenticated())
  mockUseUserInfo.mockReturnValue(createMockUserInfoResult())
  const refetch = jest.fn()
  mockUseCurrentSeason.mockReturnValue(createMockCurrentSeasonResult())
  mockUsePlayerPool.mockReturnValue(createMockPlayerPoolResult({ data: undefined, error, refetch } as Partial<PlayerPoolResult>))
  return { refetch }
}

// =============================================================================
// RESET UTILITIES - Clean up functions
// =============================================================================

/**
 * Reset all mocks to their default state
 */
export const resetAllMocks = () => {
  jest.clearAllMocks()
  
  // Reset to default authenticated state
  setupAuthenticatedWithData()
}

/**
 * Clear all mock calls and instances
 */
export const clearAllMocks = () => {
  jest.clearAllMocks()
}

// =============================================================================
// DRAFT LIST BUILDER MOCKS - Combined setup functions
// =============================================================================

/**
 * Setup useDraftList mock with sensible defaults
 * Returns the mock functions for assertions
 */
export const setupDraftListMock = (
  draftList: StoredDraftPlayer[] = [],
  overrides: Partial<ReturnType<typeof useDraftList>> = {}
) => {
  const mockFns = {
    addPlayer: jest.fn(),
    refreshPlayers: jest.fn(),
    removePlayer: jest.fn(),
    movePlayer: jest.fn(),
    reorderPlayer: jest.fn(),
    clearAll: jest.fn(),
    importPlayers: jest.fn(() => ({ success: true })),
  }

  mockUseDraftList.mockReturnValue({
    draftList,
    draftListCount: draftList.length,
    isInitialized: true,
    isPlayerDrafted: createPlayerLookup(draftList),
    ...mockFns,
    ...overrides,
  })

  return mockFns
}

/**
 * Setup usePlayersManager mock with sensible defaults
 * Returns the mock functions for assertions
 */
export const setupPlayersManagerMock = (
  players: PlayerWithRank[] = [],
  overrides: Partial<ReturnType<typeof usePlayersManager>> = {}
) => {
  const mockFns = {
    loadMorePlayers: jest.fn(),
    onFilterChange: jest.fn(),
    onSearchChange: jest.fn(),
    onSeasonChange: jest.fn(),
    onTimePeriodChange: jest.fn(),
  }

  mockUsePlayersManager.mockReturnValue({
    filteredPlayers: players,
    columns: [],
    isLoading: false,
    isOffline: false,
    error: null,
    refetch: jest.fn(),
    totalFilteredCount: players.length,
    totalMatchingPlayers: players.length,
    hasMore: false,
    activeFilter: 'ALL_PLAYERS' as const,
    searchTerm: '',
    season: 'current' as const,
    seasonYear: 2026,
    timePeriod: 'full' as const,
    ...mockFns,
    ...overrides,
  })

  return mockFns
}

/**
 * Setup useInfiniteScroll mock with sensible defaults
 */
export const setupInfiniteScrollMock = (
  overrides: Partial<ReturnType<typeof useInfiniteScroll>> = {}
) => {
  mockUseInfiniteScroll.mockReturnValue({
    isNearBottom: false,
    loadingMore: false,
    ...overrides,
  })
} 