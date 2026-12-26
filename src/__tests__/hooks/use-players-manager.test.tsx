import { renderHook, act, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ReactNode } from 'react'
import { usePlayersManager } from '@/hooks/use-players-manager'
import { useCurrentSeason, usePlayerPool } from '@/hooks/use-yahoo-fantasy'
import { createMockCurrentSeasonResult, createMockPlayerPoolResult } from '@/__tests__/utils/test-mocks'
import { getStoredFilter, saveFilter } from '@/lib/filter-state'
import {
  getStoredSeason,
  saveSeason,
  getStoredTimePeriod,
  saveTimePeriod
} from '@/lib/season-state'

// Mock dependencies
jest.mock('@/hooks/use-yahoo-fantasy')
jest.mock('@/lib/filter-state')
jest.mock('@/lib/season-state')
jest.mock('@/components/players-table/columns', () => ({
  getColumns: jest.fn(() => [{ id: 'name', header: 'Name' }])
}))

const mockUsePlayerPool = usePlayerPool as jest.MockedFunction<typeof usePlayerPool>
const mockUseCurrentSeason = useCurrentSeason as jest.MockedFunction<typeof useCurrentSeason>
// Fixtures here are partial players; cast once instead of per test
type SeasonOverrides = Parameters<typeof createMockCurrentSeasonResult>[0]
type PoolOverrides = Parameters<typeof createMockPlayerPoolResult>[0]
const mockGetStoredFilter = getStoredFilter as jest.MockedFunction<typeof getStoredFilter>
const mockSaveFilter = saveFilter as jest.MockedFunction<typeof saveFilter>
const mockGetStoredSeason = getStoredSeason as jest.MockedFunction<typeof getStoredSeason>
const mockSaveSeason = saveSeason as jest.MockedFunction<typeof saveSeason>
const mockGetStoredTimePeriod = getStoredTimePeriod as jest.MockedFunction<typeof getStoredTimePeriod>
const mockSaveTimePeriod = saveTimePeriod as jest.MockedFunction<typeof saveTimePeriod>

describe('usePlayersManager', () => {
  let queryClient: QueryClient

  const createWrapper = () => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    })

    const TestWrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>
        {children}
      </QueryClientProvider>
    )
    TestWrapper.displayName = 'TestWrapper'
    return TestWrapper
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockGetStoredFilter.mockReturnValue('ALL_BATTERS')
    mockGetStoredSeason.mockReturnValue('current')
    mockGetStoredTimePeriod.mockReturnValue('full')

    mockUseCurrentSeason.mockReturnValue(createMockCurrentSeasonResult())

    // Simple default mock
    const mockUsePlayersComprehensive = jest.fn().mockReturnValue(createMockPlayerPoolResult({
      data: [
        {
          name: { full: 'Test Player' },
          display_position: 'OF',
          player_key: '1'
        }
      ],
      isLoading: false
    } as PoolOverrides))
    
    mockUsePlayerPool.mockImplementation(mockUsePlayersComprehensive)
  })

  const setup = (options?: Parameters<typeof usePlayersManager>[0]) => {
    const wrapper = createWrapper()
    return renderHook(() => usePlayersManager(options), { wrapper })
  }

  it('should initialize with default states', () => {
    const { result } = setup()

    expect(result.current.searchTerm).toBe('')
    expect(result.current.activeFilter).toBe('ALL_BATTERS')
    expect(result.current.season).toBe('current')
    expect(result.current.timePeriod).toBe('full')
    expect(result.current.hasMore).toBe(false) // Single player, rendered count is 25
    expect(result.current.totalMatchingPlayers).toBe(1)
  })

  it('should handle empty dataset', () => {
    const mockEmpty = jest.fn().mockReturnValue(createMockPlayerPoolResult({
      data: undefined,
      isLoading: false
    } as PoolOverrides))
    
    mockUsePlayerPool.mockImplementation(mockEmpty)

    const { result } = setup()

    expect(result.current.filteredPlayers).toEqual([])
    expect(result.current.totalFilteredCount).toBe(0)
    expect(result.current.totalMatchingPlayers).toBe(0)
    expect(result.current.hasMore).toBe(false)
  })

  it('should handle loading state', () => {
    const mockLoading = jest.fn().mockReturnValue(createMockPlayerPoolResult({
      data: undefined,
      isLoading: true
    } as PoolOverrides))
    
    mockUsePlayerPool.mockImplementation(mockLoading)

    const { result } = setup()

    expect(result.current.isLoading).toBe(true)
  })

  describe('pool errors', () => {
    it('should expose the pool error and retry through refetch', () => {
      const error = new Error('Forbidden')
      const refetch = jest.fn()
      mockUsePlayerPool.mockReturnValue(createMockPlayerPoolResult({ data: undefined, error, refetch } as PoolOverrides))

      const { result } = setup()

      expect(result.current.error).toBe(error)
      expect(result.current.isLoading).toBe(false)

      act(() => {
        result.current.refetch()
      })

      expect(refetch).toHaveBeenCalled()
    })

    it('should report being offline when the request is paused without players', () => {
      mockUsePlayerPool.mockReturnValue(createMockPlayerPoolResult({
        data: undefined,
        error: new Error('Network error'),
        isPaused: true,
      } as PoolOverrides))

      const { result } = setup()

      expect(result.current.isOffline).toBe(true)
      expect(result.current.error).toBeNull()
    })

    it('should keep showing cached players while offline', () => {
      mockUsePlayerPool.mockReturnValue(createMockPlayerPoolResult({ isPaused: true } as PoolOverrides))

      const { result } = setup()

      expect(result.current.isOffline).toBe(false)
      expect(result.current.filteredPlayers.length).toBeGreaterThan(0)
    })

    it('should keep showing cached players when a background refetch fails', () => {
      mockUsePlayerPool.mockReturnValue(createMockPlayerPoolResult({
        error: new Error('Too many requests'),
        isFetching: true,
      } as PoolOverrides))

      const { result } = setup()

      expect(result.current.error).toBeNull()
      expect(result.current.isLoading).toBe(false)
      expect(result.current.filteredPlayers.length).toBeGreaterThan(0)
    })

    it('should report loading while retrying after an error', () => {
      mockUsePlayerPool.mockReturnValue(createMockPlayerPoolResult({
        data: undefined,
        error: new Error('Forbidden'),
        isFetching: true,
      } as PoolOverrides))

      const { result } = setup()

      expect(result.current.isLoading).toBe(true)
    })
  })

  it('should request the pitcher pool for pitcher filters', async () => {
    const { result } = setup()

    await act(async () => {
      result.current.onFilterChange('SP')
    })

    expect(mockUsePlayerPool).toHaveBeenLastCalledWith(
      expect.objectContaining({ playerType: 'ALL_PITCHERS', season: 2026 })
    )
  })

  it('should handle filter changes and save to localStorage', async () => {
    const { result } = setup()

    await act(async () => {
      result.current.onFilterChange('ALL_PITCHERS')
    })

    await waitFor(() => {
      expect(result.current.activeFilter).toBe('ALL_PITCHERS')
      expect(result.current.searchTerm).toBe('') // Should reset search
      expect(mockSaveFilter).toHaveBeenCalledWith('ALL_PITCHERS')
    })
  })

  it('should handle search changes', async () => {
    const { result } = setup()

    await act(async () => {
      result.current.onSearchChange('test')
    })

    await waitFor(() => {
      expect(result.current.searchTerm).toBe('test')
    })
  })

  it('should handle load more functionality', async () => {
    // Setup with many players to test infinite scroll
    const manyPlayers = Array.from({ length: 50 }, (_, i) => ({
      name: { full: `Player ${i + 1}` },
      display_position: 'OF',
      player_key: `${i + 1}`
    }))

    const mockManyPlayers = jest.fn().mockReturnValue(createMockPlayerPoolResult({
      data: manyPlayers,
      isLoading: false
    } as PoolOverrides))
    
    mockUsePlayerPool.mockImplementation(mockManyPlayers)

    const { result } = setup()

    // Initially should show 25 players with hasMore true
    expect(result.current.filteredPlayers).toHaveLength(25)
    expect(result.current.hasMore).toBe(true)
    expect(result.current.totalMatchingPlayers).toBe(50)

    await act(async () => {
      result.current.loadMorePlayers()
    })

    await waitFor(() => {
      expect(result.current.filteredPlayers).toHaveLength(50)
      expect(result.current.hasMore).toBe(false)
    })
  })

  it('should generate columns', () => {
    const { result } = setup()

    expect(result.current.columns).toBeDefined()
    expect(Array.isArray(result.current.columns)).toBe(true)
  })

  it('should add global rank to players', () => {
    const { result } = setup()

    if (result.current.filteredPlayers.length > 0) {
      expect(result.current.filteredPlayers[0]).toHaveProperty('globalRank', 1)
    }
  })

  describe('Ranking Preservation', () => {
    beforeEach(() => {
      // Mock comprehensive player data with multiple players for ranking tests
      const mockPlayersData = [
        { name: { full: 'Mike Trout' }, display_position: 'OF', player_key: '1' },      // Yahoo rank #1 
        { name: { full: 'Ronald Acuna Jr.' }, display_position: 'OF', player_key: '2' }, // Yahoo rank #2
        { name: { full: 'Mookie Betts' }, display_position: 'OF', player_key: '3' },    // Yahoo rank #3
        { name: { full: 'Fernando Tatis Jr.' }, display_position: 'SS', player_key: '4' }, // Yahoo rank #4
        { name: { full: 'Juan Soto' }, display_position: 'OF', player_key: '5' },       // Yahoo rank #5
      ]

      const mockUsePlayersComprehensive = jest.fn().mockReturnValue(createMockPlayerPoolResult({
        data: mockPlayersData,
        isLoading: false
      } as PoolOverrides))
      
      mockUsePlayerPool.mockImplementation(mockUsePlayersComprehensive)
    })

    it('should preserve Yahoo original rankings (sort=AR order)', () => {
      const { result } = setup()
      
      const players = result.current.filteredPlayers
      expect(players).toHaveLength(5)
      
      // Verify original rankings are preserved from Yahoo's sort=AR order
      expect(players[0]).toHaveProperty('originalRank', 1) // Mike Trout
      expect(players[1]).toHaveProperty('originalRank', 2) // Ronald Acuna Jr.
      expect(players[2]).toHaveProperty('originalRank', 3) // Mookie Betts
      expect(players[3]).toHaveProperty('originalRank', 4) // Fernando Tatis Jr.
      expect(players[4]).toHaveProperty('originalRank', 5) // Juan Soto
    })

    it('should maintain original rankings through position filtering', () => {
      const { result } = setup()
      
      // Filter to only outfielders (OF)
      act(() => {
        result.current.onFilterChange('OF')
      })
      
      const filteredPlayers = result.current.filteredPlayers
      
      // Should have 3 outfielders: Trout (#1), Acuna (#2), Betts (#3), Soto (#5)
      expect(filteredPlayers).toHaveLength(4)
      
      // Original rankings should be preserved despite filtering
      expect(filteredPlayers[0]).toHaveProperty('originalRank', 1) // Trout still #1
      expect(filteredPlayers[1]).toHaveProperty('originalRank', 2) // Acuna still #2  
      expect(filteredPlayers[2]).toHaveProperty('originalRank', 3) // Betts still #3
      expect(filteredPlayers[3]).toHaveProperty('originalRank', 5) // Soto still #5
      
      // But globalRank should reflect filtered positions
      expect(filteredPlayers[0]).toHaveProperty('globalRank', 1) // 1st in filtered list
      expect(filteredPlayers[1]).toHaveProperty('globalRank', 2) // 2nd in filtered list
      expect(filteredPlayers[2]).toHaveProperty('globalRank', 3) // 3rd in filtered list
      expect(filteredPlayers[3]).toHaveProperty('globalRank', 4) // 4th in filtered list
    })

    it('should maintain original rankings through search filtering', () => {
      const { result } = setup()
      
      // Search for "Soto" - should return only Juan Soto
      act(() => {
        result.current.onSearchChange('Soto')
      })
      
      const searchResults = result.current.filteredPlayers
      
      expect(searchResults).toHaveLength(1)
      expect(searchResults[0].name.full).toBe('Juan Soto')
      
      // Original Yahoo ranking should be preserved
      expect(searchResults[0]).toHaveProperty('originalRank', 5) // Still Yahoo's #5 player
      
      // But globalRank should be 1 since it's the only result
      expect(searchResults[0]).toHaveProperty('globalRank', 1) // 1st in search results
    })

    it('should maintain original rankings with combined filters and search', () => {
      const { result } = setup()
      
      // Apply both position filter and search
      act(() => {
        result.current.onFilterChange('OF')
      })
      
      act(() => {
        result.current.onSearchChange('Mookie')
      })
      
      const results = result.current.filteredPlayers
      
      expect(results).toHaveLength(1)
      expect(results[0].name.full).toBe('Mookie Betts')
      
      // Should preserve original Yahoo ranking despite complex filtering
      expect(results[0]).toHaveProperty('originalRank', 3) // Still Yahoo's #3 player
      expect(results[0]).toHaveProperty('globalRank', 1) // 1st in combined filter results
    })

    it('should handle empty search results while preserving rankings', () => {
      const { result } = setup()

      // Search for non-existent player
      act(() => {
        result.current.onSearchChange('NonExistentPlayer')
      })

      const results = result.current.filteredPlayers

      expect(results).toHaveLength(0)
      expect(result.current.totalMatchingPlayers).toBe(0)
    })
  })

  describe('season year', () => {
    const requestedSeason = () => mockUsePlayerPool.mock.lastCall?.[0].season
    const seasonIs = (overrides: Record<string, unknown>) =>
      mockUseCurrentSeason.mockReturnValue(createMockCurrentSeasonResult(overrides as SeasonOverrides))
    const noPool = () =>
      mockUsePlayerPool.mockReturnValue(createMockPlayerPoolResult({ data: undefined } as PoolOverrides))

    afterEach(() => {
      jest.useRealTimers()
    })

    it.each([
      ['current', 'before', 2026, 2026],
      ['last', 'before', 2026, 2025],
      ['current', 'after', 2027, 2027],
      ['last', 'after', 2027, 2026],
    ] as const)('should load the %s season in January %s Yahoo adds the new one', (season, _when, newest, expected) => {
      jest.useFakeTimers({ now: new Date(2027, 0, 2) })
      mockGetStoredSeason.mockReturnValue(season)
      seasonIs({ data: newest })

      const { result } = setup()

      expect(requestedSeason()).toBe(expected)
      expect(result.current.seasonYear).toBe(expected)
    })

    it('should use a fixed season without asking Yahoo for the current one', () => {
      mockGetStoredTimePeriod.mockReturnValue('lastweek')

      setup({ fixedSeason: 2024 })

      expect(mockUseCurrentSeason).toHaveBeenLastCalledWith({ enabled: false })
      expect(mockUsePlayerPool).toHaveBeenLastCalledWith({ playerType: 'ALL_BATTERS', statType: 'season', season: 2024 })
    })

    it('should report loading until the season is known', () => {
      seasonIs({ data: undefined, isLoading: true, isFetching: true })
      noPool()

      const { result } = setup()

      expect(requestedSeason()).toBeUndefined()
      expect(result.current.seasonYear).toBeUndefined()
      expect(result.current.isLoading).toBe(true)
    })

    it('should show a season error and retry the season request', () => {
      const error = new Error('Forbidden')
      const refetch = jest.fn()
      seasonIs({ data: undefined, error, refetch })
      noPool()

      const { result } = setup()

      expect(result.current.error).toBe(error)

      act(() => {
        result.current.refetch()
      })

      expect(refetch).toHaveBeenCalled()
    })

    it('should report being offline when the season request is paused', () => {
      seasonIs({ data: undefined, isPaused: true })
      noPool()

      const { result } = setup()

      expect(result.current.isOffline).toBe(true)
      expect(result.current.error).toBeNull()
    })

    it('should keep showing players when refreshing the season fails', () => {
      seasonIs({ data: 2026, error: new Error('Too many requests') })

      const { result } = setup()

      expect(result.current.error).toBeNull()
      expect(result.current.filteredPlayers.length).toBeGreaterThan(0)
    })
  })

  describe('Season and Time Period Selection', () => {
    it('should initialize with stored season and time period', () => {
      mockGetStoredSeason.mockReturnValue('last')
      mockGetStoredTimePeriod.mockReturnValue('lastmonth')

      const { result } = setup()

      expect(result.current.season).toBe('last')
      expect(result.current.timePeriod).toBe('lastmonth')
    })

    it('should handle season changes and save to localStorage', async () => {
      const { result } = setup()

      await act(async () => {
        result.current.onSeasonChange('last')
      })

      await waitFor(() => {
        expect(result.current.season).toBe('last')
        expect(mockSaveSeason).toHaveBeenCalledWith('last')
      })
    })

    it('should reset time period to full when changing away from current season', async () => {
      mockGetStoredTimePeriod.mockReturnValue('lastmonth')

      const { result } = setup()

      await act(async () => {
        result.current.onSeasonChange('last')
      })

      await waitFor(() => {
        expect(result.current.season).toBe('last')
        expect(result.current.timePeriod).toBe('full')
        expect(mockSaveTimePeriod).toHaveBeenCalledWith('full')
      })
    })

    it('should not reset time period when changing to current season', async () => {
      mockGetStoredSeason.mockReturnValue('last')
      mockGetStoredTimePeriod.mockReturnValue('full')

      const { result } = setup()

      await act(async () => {
        result.current.onSeasonChange('current')
      })

      await waitFor(() => {
        expect(result.current.season).toBe('current')
        // saveTimePeriod should not be called when switching to current
        expect(mockSaveTimePeriod).not.toHaveBeenCalled()
      })
    })

    it('should handle time period changes and save to localStorage', async () => {
      const { result } = setup()

      await act(async () => {
        result.current.onTimePeriodChange('lastweek')
      })

      await waitFor(() => {
        expect(result.current.timePeriod).toBe('lastweek')
        expect(mockSaveTimePeriod).toHaveBeenCalledWith('lastweek')
      })
    })
  })
}) 