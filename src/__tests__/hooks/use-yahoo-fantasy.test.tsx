import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ReactNode } from 'react'
import { useUserInfo, usePlayerPool, isClientError, shouldRetry } from '@/hooks/use-yahoo-fantasy'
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
  const api = { getUserInfo: jest.fn(), getMLBPlayerPool: jest.fn() }
  return { YahooApiError: actual.YahooApiError, YahooFantasyAPI: jest.fn(() => api) }
})

const mockApi = new YahooFantasyAPI() as unknown as jest.Mocked<Pick<YahooFantasyAPI, 'getUserInfo' | 'getMLBPlayerPool'>>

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
    renderHook(() => usePlayerPool({ playerType: 'ALL_BATTERS', statType: 'season', seasonYear: 'current', ...options }), { wrapper })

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
    it('should not fetch user info or players', () => {
      mockUseSession.mockReturnValue(session())

      const userInfo = renderHook(() => useUserInfo(), { wrapper })
      const pool = renderPool()

      expect(userInfo.result.current.fetchStatus).toBe('idle')
      expect(pool.result.current.fetchStatus).toBe('idle')
      expect(mockApi.getUserInfo).not.toHaveBeenCalled()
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

  describe('usePlayerPool', () => {
    it('should fetch the capped pool under the player-pool key', async () => {
      mockApi.getMLBPlayerPool.mockResolvedValue(mockPlayersSimple)

      const { result } = renderPool({ playerType: 'ALL_PITCHERS', statType: 'lastweek', seasonYear: 'last' })

      await waitFor(() => expect(result.current.data).toEqual(mockPlayersSimple))
      expect(mockApi.getMLBPlayerPool).toHaveBeenCalledWith({
        playerType: 'ALL_PITCHERS',
        statType: 'lastweek',
        seasonYear: 'last',
        limit: PLAYER_POOL_LIMITS.ALL_PITCHERS,
      })
      expect(queryClient.getQueryData(['player-pool', 'ALL_PITCHERS', 'lastweek', 'last'])).toEqual(mockPlayersSimple)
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

  describe('retry policy', () => {
    it('should treat only 4xx YahooApiErrors as client errors', () => {
      expect(isClientError(new YahooApiError(403, 'yahoo_error'))).toBe(true)
      expect(isClientError(new YahooApiError(429, 'yahoo_error'))).toBe(true)
      expect(isClientError(new YahooApiError(502, 'yahoo_error'))).toBe(false)
      expect(isClientError(new YahooApiError(0, 'network_error'))).toBe(false)
      expect(isClientError(new Error('parse failed'))).toBe(false)
    })

    it('should retry server and network errors at most twice', () => {
      const serverError = new YahooApiError(502, 'yahoo_error')

      expect(shouldRetry(0, serverError)).toBe(true)
      expect(shouldRetry(1, serverError)).toBe(true)
      expect(shouldRetry(2, serverError)).toBe(false)
    })

    it('should never retry client errors', () => {
      expect(shouldRetry(0, new YahooApiError(401, 'session_expired'))).toBe(false)
    })
  })
})
