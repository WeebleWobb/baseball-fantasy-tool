import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ReactNode } from 'react'
import { useCurrentSeason, useUserInfo, usePlayerPool, shouldRetry } from '@/hooks/use-yahoo-fantasy'
import { YahooFantasyAPI, YahooApiError } from '@/lib/yahoo-fantasy'
import { PLAYER_POOL_LIMITS } from '@/lib/constants'
import { mockUserInfo, mockPlayersSimple } from '@/__tests__/utils/test-fixtures'
import {
  mockUseSession,
  createMockSessionAuthenticated,
  createMockSessionLoading,
  createMockSessionUnauthenticated,
} from '@/__tests__/utils/test-mocks'

jest.mock('next-auth/react', () => ({
  useSession: jest.fn(),
  signIn: jest.fn(),
  signOut: jest.fn(),
}))

// The hook creates one API instance at module load; hand it a shared mock
// and keep the real YahooApiError so the retry predicate can check it
jest.mock('@/lib/yahoo-fantasy', () => {
  const actual = jest.requireActual('@/lib/yahoo-fantasy')
  const api = { getUserInfo: jest.fn(), getCurrentMLBSeason: jest.fn(), getMLBPlayerPool: jest.fn() }
  return { ...actual, YahooFantasyAPI: jest.fn(() => api) }
})

const mockApi = new YahooFantasyAPI() as unknown as jest.Mocked<Pick<YahooFantasyAPI, 'getUserInfo' | 'getCurrentMLBSeason' | 'getMLBPlayerPool'>>

const sessionWithRefreshError = () => ({
  ...createMockSessionAuthenticated(),
  data: { user: { name: 'Test User' }, expires: '2024-12-31', error: 'RefreshAccessTokenError' as const },
})

describe('use-yahoo-fantasy hooks', () => {
  let queryClient: QueryClient

  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )

  const renderPool = (options: Partial<Parameters<typeof usePlayerPool>[0]> = {}) =>
    renderHook(() => usePlayerPool({ playerType: 'ALL_BATTERS', statType: 'season', season: 2026, ...options }), { wrapper })

  beforeEach(() => {
    queryClient = new QueryClient()
    jest.clearAllMocks()
    mockUseSession.mockReturnValue(createMockSessionAuthenticated())
  })

  afterEach(() => {
    queryClient.clear()
  })

  describe.each([
    ['loading', createMockSessionLoading],
    ['unauthenticated', createMockSessionUnauthenticated],
    ['refresh error', sessionWithRefreshError],
  ])('when the session is %s', (_, session) => {
    it('should not fetch user info, the season, or players', () => {
      mockUseSession.mockReturnValue(session())

      const userInfo = renderHook(() => useUserInfo(), { wrapper })
      const season = renderHook(() => useCurrentSeason(), { wrapper })
      const pool = renderPool()

      expect(userInfo.result.current.fetchStatus).toBe('idle')
      expect(season.result.current.fetchStatus).toBe('idle')
      expect(pool.result.current.fetchStatus).toBe('idle')
      expect(mockApi.getUserInfo).not.toHaveBeenCalled()
      expect(mockApi.getCurrentMLBSeason).not.toHaveBeenCalled()
      expect(mockApi.getMLBPlayerPool).not.toHaveBeenCalled()
    })
  })

  describe('useUserInfo', () => {
    it('should fetch user info under the user-info key', async () => {
      mockApi.getUserInfo.mockResolvedValue(mockUserInfo)

      const { result } = renderHook(() => useUserInfo(), { wrapper })

      await waitFor(() => expect(result.current.data).toEqual(mockUserInfo))
      expect(queryClient.getQueryData(['user-info'])).toEqual(mockUserInfo)
    })
  })

  describe('useCurrentSeason', () => {
    it('should fetch the season Yahoo has', async () => {
      mockApi.getCurrentMLBSeason.mockResolvedValue(2026)

      const { result } = renderHook(() => useCurrentSeason(), { wrapper })

      await waitFor(() => expect(result.current.data).toBe(2026))
    })

    it('should not fetch when disabled', () => {
      const { result } = renderHook(() => useCurrentSeason({ enabled: false }), { wrapper })

      expect(result.current.fetchStatus).toBe('idle')
      expect(mockApi.getCurrentMLBSeason).not.toHaveBeenCalled()
    })
  })

  describe('usePlayerPool', () => {
    it('should wait until the season is known', () => {
      const { result } = renderPool({ season: undefined })

      expect(result.current.fetchStatus).toBe('idle')
      expect(mockApi.getMLBPlayerPool).not.toHaveBeenCalled()
    })

    it('should fetch the capped pool under the player-pool key', async () => {
      mockApi.getMLBPlayerPool.mockResolvedValue(mockPlayersSimple)

      const { result } = renderPool({ playerType: 'ALL_PITCHERS', statType: 'lastweek', season: 2025 })

      await waitFor(() => expect(result.current.data).toEqual(mockPlayersSimple))
      expect(mockApi.getMLBPlayerPool).toHaveBeenCalledWith({
        playerType: 'ALL_PITCHERS',
        statType: 'lastweek',
        season: 2025,
        limit: PLAYER_POOL_LIMITS.ALL_PITCHERS,
      })
      expect(queryClient.getQueryData(['player-pool', 'ALL_PITCHERS', 'lastweek', 2025])).toEqual(mockPlayersSimple)
    })

    it('should not fetch when disabled', () => {
      const { result } = renderPool({ enabled: false })

      expect(result.current.fetchStatus).toBe('idle')
      expect(mockApi.getMLBPlayerPool).not.toHaveBeenCalled()
    })

    it('should surface a 4xx error without retrying', async () => {
      const forbidden = new YahooApiError(403, 'yahoo_error')
      mockApi.getMLBPlayerPool.mockRejectedValue(forbidden)

      const { result } = renderPool()

      await waitFor(() => expect(result.current.error).toBe(forbidden))
      expect(mockApi.getMLBPlayerPool).toHaveBeenCalledTimes(1)
    })
  })

  it('should leave pool retries to the API so pages already loaded are kept', async () => {
    mockApi.getMLBPlayerPool.mockRejectedValue(new YahooApiError(502, 'yahoo_error'))

    const { result } = renderPool()

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(mockApi.getMLBPlayerPool).toHaveBeenCalledTimes(1)
  })

  describe('retry policy', () => {
    it('should retry server and network errors at most twice', () => {
      const serverError = new YahooApiError(502, 'yahoo_error')

      expect(shouldRetry(0, serverError)).toBe(true)
      expect(shouldRetry(1, serverError)).toBe(true)
      expect(shouldRetry(2, serverError)).toBe(false)
    })

    it.each([
      ['a 401', new YahooApiError(401, 'session_expired')],
      ['a 429', new YahooApiError(429, 'yahoo_error')],
      ['a validation error', new Error('parse failed')],
    ])('should never retry %s', (_, error) => {
      expect(shouldRetry(0, error)).toBe(false)
    })
  })
})
