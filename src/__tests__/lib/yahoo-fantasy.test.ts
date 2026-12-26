import { YahooFantasyAPI, YahooApiError } from '@/lib/yahoo-fantasy'
import { 
  mockGameResponse, 
  mockPlayersResponse, 
  mockUserInfo 
} from '@/__tests__/utils/test-fixtures'
import { 
  createMockPlayersResponse,
  createEmptyPlayersResponse, 
  createMockPlayerData,
  createFetchResponse
} from '@/__tests__/utils/test-helpers'
import { BATTING_STAT_IDS } from '@/lib/constants'
import { getSession } from 'next-auth/react'

jest.mock('next-auth/react', () => ({ getSession: jest.fn() }))

const mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>()

/** The proxy URL for a Yahoo endpoint, as the client requests it */
const proxyUrl = (endpoint: string) => `/api/yahoo?${new URLSearchParams({ endpoint })}`

/** The Yahoo endpoints the client sent to the proxy, in call order */
const requestedEndpoints = () =>
  mockFetch.mock.calls.map(([url]) => new URL(String(url), 'https://localhost').searchParams.get('endpoint') ?? '')

const proxyError = (status: number, error = 'yahoo_error') => createFetchResponse({ error }, status)

describe('YahooFantasyAPI', () => {
  let api: YahooFantasyAPI
  const originalFetch = global.fetch

  beforeAll(() => {
    global.fetch = mockFetch
  })

  afterAll(() => {
    global.fetch = originalFetch
  })

  beforeEach(() => {
    api = new YahooFantasyAPI()
    jest.clearAllMocks()
  })

  describe('getUserInfo', () => {
    it('should fetch user information successfully', async () => {
      mockFetch.mockResolvedValue(createFetchResponse(mockUserInfo))

      const userInfo = await api.getUserInfo()

      expect(mockFetch).toHaveBeenCalledWith(proxyUrl('/users;use_login=1/profile'))
      expect(userInfo).toEqual(mockUserInfo)
    })

    it('should not send an Authorization header to the proxy', async () => {
      mockFetch.mockResolvedValue(createFetchResponse(mockUserInfo))

      await api.getUserInfo()

      const [, init] = mockFetch.mock.calls[0]
      expect(init?.headers).toBeUndefined()
    })
  })

  describe('getCurrentMLBSeason', () => {
    const currentGame = (season: string, gameKey: string) =>
      createFetchResponse({ fantasy_content: { game: [{ game_key: gameKey, season }] } })

    afterEach(() => {
      jest.useRealTimers()
    })

    it.each([
      ['before Yahoo adds the new season', '2026', '469'],
      ['after Yahoo adds the new season', '2027', '480'],
    ])('should use the season Yahoo returns in January, %s', async (_label, season, gameKey) => {
      jest.useFakeTimers({ now: new Date(2027, 0, 2) })
      mockFetch.mockResolvedValue(currentGame(season, gameKey))

      await expect(api.getCurrentMLBSeason()).resolves.toBe(Number(season))
      expect(requestedEndpoints()).toEqual(['/game/mlb'])
    })

    it('should remember the game key so players load without looking it up again', async () => {
      mockFetch.mockResolvedValue(currentGame('2026', '469'))

      const season = await api.getCurrentMLBSeason()

      await expect(api.getMLBGameKey(season)).resolves.toBe('469')
      expect(mockFetch).toHaveBeenCalledTimes(1)
    })

    it.each([
      ['no game', { fantasy_content: { game: [] } }],
      ['a season that is not a year', { fantasy_content: { game: [{ game_key: '469', season: 'current' }] } }],
    ])('should reject a response with %s', async (_label, body) => {
      mockFetch.mockResolvedValue(createFetchResponse(body))

      await expect(api.getCurrentMLBSeason()).rejects.toThrow()
    })
  })

  describe('getMLBGameKey', () => {
    it('should fetch and cache the game key for each season', async () => {
      mockFetch.mockImplementation(async () => createFetchResponse(mockGameResponse))

      await expect(api.getMLBGameKey(2025)).resolves.toBe('431')
      await expect(api.getMLBGameKey(2025)).resolves.toBe('431')
      await api.getMLBGameKey(2024)

      expect(requestedEndpoints()).toEqual([
        '/games;game_codes=mlb;seasons=2025',
        '/games;game_codes=mlb;seasons=2024',
      ])
    })

    it('should throw error when Yahoo has no game for the season', async () => {
      // Empty games collection (object with only count)
      mockFetch.mockResolvedValue(
        createFetchResponse({ fantasy_content: { games: { count: 0 } } })
      )

      await expect(api.getMLBGameKey(2027)).rejects.toThrow('No MLB game found for season 2027')
    })
  })

  describe('getMLBPlayers', () => {
    beforeEach(() => {
      mockFetch
        .mockResolvedValueOnce(createFetchResponse(mockGameResponse)) // Game key request
        .mockResolvedValueOnce(createFetchResponse(mockPlayersResponse)) // Players request
    })

    it('should fetch and transform player data correctly', async () => {
      const players = await api.getMLBPlayers({ season: 2025 })

      expect(players).toHaveLength(2)
      // Check basic player info
      expect(players[0].player_key).toBe('431.p.8967')
      expect(players[0].name).toEqual({
        full: 'Mike Trout',
        first: 'Mike',
        last: 'Trout'
      })
      expect(players[0].editorial_team_abbr).toBe('LAA')
      expect(players[0].display_position).toBe('OF')

      // Check stats are transformed (unwrapped from Yahoo format)
      expect(players[0].player_stats?.stats).toHaveLength(6)
      expect(players[0].player_stats?.stats[0]).toEqual({ stat_id: BATTING_STAT_IDS.HITS, value: 150 })

      // Check byStatId lookup is created
      expect(players[0].player_stats?.byStatId).toBeDefined()
      expect(players[0].player_stats?.byStatId?.[BATTING_STAT_IDS.HITS]).toBe(150)

      expect(players[1].display_position).toBe('2B,OF') // Multiple positions
    })

    it('should handle different player types correctly', async () => {
      const emptyResponse = createEmptyPlayersResponse()

      // Reset mocks and create fresh API instance for this test
      mockFetch.mockReset()
      const freshApi = new YahooFantasyAPI()

      // Test batter types
      mockFetch
        .mockResolvedValueOnce(createFetchResponse(mockGameResponse))
        .mockResolvedValueOnce(createFetchResponse(emptyResponse))
      await freshApi.getMLBPlayers({ season: 2025, playerType: 'ALL_BATTERS' })
      expect(requestedEndpoints().at(-1)).toContain('position=B/stats')

      // Reset for pitcher test with fresh API instance
      mockFetch.mockReset()
      const freshApi2 = new YahooFantasyAPI()
      mockFetch
        .mockResolvedValueOnce(createFetchResponse(mockGameResponse))
        .mockResolvedValueOnce(createFetchResponse(emptyResponse))
      await freshApi2.getMLBPlayers({ season: 2025, playerType: 'ALL_PITCHERS' })
      expect(requestedEndpoints().at(-1)).toContain('position=P/stats')
    })

    it('should handle API failures and empty responses gracefully', async () => {
      // Test API error - getMLBPlayers throws on error 
      mockFetch.mockReset()
      const freshApi = new YahooFantasyAPI()
      mockFetch.mockRejectedValue(new Error('Network Error'))

      await expect(freshApi.getMLBPlayers({ season: 2025 })).rejects.toMatchObject({ code: 'network_error' })

      // Test empty response - should return empty array
      mockFetch.mockReset()
      const freshApi2 = new YahooFantasyAPI()
      mockFetch
        .mockResolvedValueOnce(createFetchResponse(mockGameResponse))
        .mockResolvedValueOnce(createFetchResponse(createEmptyPlayersResponse()))

      const playersEmpty = await freshApi2.getMLBPlayers({ season: 2025 })
      expect(playersEmpty).toEqual([])
    })

    it('should handle missing player stats gracefully', async () => {
      const playerWithoutStats = createMockPlayersResponse(1, [
        createMockPlayerData({
          player_key: '431.p.1234',
          name: { full: 'No Stats Player', first: 'No Stats', last: 'Player' },
          editorial_team_abbr: 'TEST',
          display_position: 'OF'
          // No player_stats object - will use default empty stats
        })
      ])

      mockFetch.mockReset()
      mockFetch
        .mockResolvedValueOnce(createFetchResponse(mockGameResponse))
        .mockResolvedValueOnce(createFetchResponse(playerWithoutStats))

      const players = await api.getMLBPlayers({ season: 2025 })
      
      expect(players).toHaveLength(1)
      expect(players[0].player_stats?.stats).toEqual([])
    })
  })

  describe('request errors', () => {
    it('should throw YahooApiError with the proxy status and code', async () => {
      mockFetch.mockResolvedValue(createFetchResponse({ error: 'yahoo_error' }, 403))

      const error = await api.getUserInfo().catch((e: unknown) => e)

      expect(error).toBeInstanceOf(YahooApiError)
      expect(error).toMatchObject({ status: 403, code: 'yahoo_error' })
    })

    it('should report network_error with status 0 when there is no response', async () => {
      mockFetch.mockRejectedValue(new TypeError('Failed to fetch'))

      await expect(api.getUserInfo()).rejects.toMatchObject({ status: 0, code: 'network_error' })
    })

    it('should report network_error when the connection drops while reading the body', async () => {
      mockFetch.mockResolvedValue({
        ok: true,
        status: 200,
        json: () => Promise.reject(new TypeError('network error')),
      } as unknown as Response)

      await expect(api.getUserInfo()).rejects.toMatchObject({ status: 0, code: 'network_error' })
    })

    it.each([
      ['a non-JSON', 'Bad Gateway'],
      ['a JSON', { message: 'Bad Gateway' }],
    ])('should report yahoo_error when %s error body has no code', async (_label, body) => {
      mockFetch.mockResolvedValue(createFetchResponse(body, 502))

      await expect(api.getUserInfo()).rejects.toMatchObject({ status: 502, code: 'yahoo_error' })
    })
  })

  describe('getMLBPlayerPool', () => {
    const page = (size: number, offset = 0) =>
      createMockPlayersResponse(size, Array.from({ length: size }, (_, i) =>
        createMockPlayerData({
          player_key: `431.p.${offset + i}`,
          name: { full: `Player ${offset + i + 1}`, first: 'Player', last: `${offset + i + 1}` }
        })
      ))

    const playerEndpoints = () =>
      requestedEndpoints().filter((endpoint) => endpoint.includes('/players;'))

    it('should stop at the limit and request only the remainder on the last page', async () => {
      mockFetch
        .mockResolvedValueOnce(createFetchResponse(mockGameResponse))
        .mockResolvedValueOnce(createFetchResponse(page(25)))
        .mockResolvedValueOnce(createFetchResponse(page(25, 25)))
        .mockResolvedValueOnce(createFetchResponse(page(10, 50)))

      const players = await api.getMLBPlayerPool({ season: 2025, limit: 60 })

      expect(players).toHaveLength(60)
      expect(players[59].name.full).toBe('Player 60')
      const endpoints = playerEndpoints()
      expect(endpoints).toHaveLength(3)
      expect(endpoints[0]).toContain('start=0;count=25;sort=AR')
      expect(endpoints[1]).toContain('start=25;count=25;sort=AR')
      expect(endpoints[2]).toContain('start=50;count=10;sort=AR')
    })

    it('should stop on a short page', async () => {
      mockFetch
        .mockResolvedValueOnce(createFetchResponse(mockGameResponse))
        .mockResolvedValueOnce(createFetchResponse(page(25)))
        .mockResolvedValueOnce(createFetchResponse(page(20, 25)))

      const players = await api.getMLBPlayerPool({ season: 2025, limit: 500 })

      expect(players).toHaveLength(45)
      expect(playerEndpoints()).toHaveLength(2)
    })

    it('should stop on an empty page', async () => {
      mockFetch
        .mockResolvedValueOnce(createFetchResponse(mockGameResponse))
        .mockResolvedValueOnce(createFetchResponse(page(25)))
        .mockResolvedValueOnce(createFetchResponse(createEmptyPlayersResponse()))

      const players = await api.getMLBPlayerPool({ season: 2025, limit: 500 })

      expect(players).toHaveLength(25)
      expect(playerEndpoints()).toHaveLength(2)
    })

    it('should pass player type, stat type, and season to each page', async () => {
      mockFetch
        .mockResolvedValueOnce(createFetchResponse(mockGameResponse))
        .mockResolvedValueOnce(createFetchResponse(page(5)))

      await api.getMLBPlayerPool({ playerType: 'ALL_PITCHERS', statType: 'lastweek', season: 2025, limit: 400 })

      expect(mockFetch).toHaveBeenCalledWith(proxyUrl('/games;game_codes=mlb;seasons=2025'))
      expect(playerEndpoints()[0]).toMatch(/position=P\/stats;type=lastweek$/)
    })

    it('should propagate a 403 as YahooApiError without retrying', async () => {
      mockFetch
        .mockResolvedValueOnce(createFetchResponse(mockGameResponse))
        .mockResolvedValueOnce(createFetchResponse({ error: 'yahoo_error' }, 403))

      await expect(api.getMLBPlayerPool({ season: 2025, limit: 500 })).rejects.toMatchObject({
        name: 'YahooApiError',
        status: 403,
        code: 'yahoo_error',
      })
      expect(playerEndpoints()).toHaveLength(1)
    })

    describe('when a page fails with a transient error', () => {
      beforeEach(() => {
        jest.useFakeTimers()
      })

      afterEach(() => {
        jest.useRealTimers()
      })

      it('should retry only that page and keep the pages already loaded', async () => {
        mockFetch
          .mockResolvedValueOnce(createFetchResponse(mockGameResponse))
          .mockResolvedValueOnce(createFetchResponse(page(25)))
          .mockResolvedValueOnce(proxyError(502))
          .mockResolvedValueOnce(createFetchResponse(page(5, 25)))

        const pool = api.getMLBPlayerPool({ season: 2025, limit: 500 })
        await jest.runAllTimersAsync()

        expect(await pool).toHaveLength(30)
        const starts = playerEndpoints().map((endpoint) => endpoint.match(/start=(\d+)/)?.[1])
        expect(starts).toEqual(['0', '25', '25'])
      })

      it('should give up after two retries', async () => {
        mockFetch.mockResolvedValueOnce(createFetchResponse(mockGameResponse))
        for (let i = 0; i < 3; i++) mockFetch.mockResolvedValueOnce(proxyError(502))

        const pool = expect(api.getMLBPlayerPool({ season: 2025, limit: 500 })).rejects.toMatchObject({ status: 502 })
        await jest.runAllTimersAsync()
        await pool

        expect(playerEndpoints()).toHaveLength(3)
      })
    })
  })

  describe('when Yahoo rejects an expired token', () => {
    const mockGetSession = jest.mocked(getSession)

    beforeEach(() => {
      mockFetch.mockReset()
      mockGetSession.mockResolvedValue(null)
    })

    it('should refresh the session and try once more', async () => {
      mockFetch.mockResolvedValueOnce(proxyError(401)).mockResolvedValueOnce(createFetchResponse(mockUserInfo))

      await expect(api.getUserInfo()).resolves.toEqual(mockUserInfo)
      expect(mockGetSession).toHaveBeenCalledTimes(1)
    })

    it('should share one refresh between concurrent requests', async () => {
      mockFetch
        .mockResolvedValueOnce(proxyError(401))
        .mockResolvedValueOnce(proxyError(401))
        .mockResolvedValue(createFetchResponse(mockUserInfo))

      await Promise.all([api.getUserInfo(), api.getUserInfo()])

      expect(mockGetSession).toHaveBeenCalledTimes(1)
    })

    it('should surface the error when the second attempt also fails', async () => {
      mockFetch.mockResolvedValue(proxyError(401))

      await expect(api.getUserInfo()).rejects.toMatchObject({ status: 401 })
      expect(mockFetch).toHaveBeenCalledTimes(2)
    })

    it('should not refresh for a signed-out session', async () => {
      mockFetch.mockResolvedValue(proxyError(401, 'unauthorized'))

      await expect(api.getUserInfo()).rejects.toMatchObject({ code: 'unauthorized' })
      expect(mockGetSession).not.toHaveBeenCalled()
      expect(mockFetch).toHaveBeenCalledTimes(1)
    })
  })
})
