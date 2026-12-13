import { YahooFantasyAPI, YahooApiError } from '@/lib/yahoo-fantasy'
import { 
  mockGameResponse, 
  mockPlayersResponse, 
  mockUserInfo 
} from '@/__tests__/utils/test-fixtures'
import { 
  createMockPlayersResponse,
  createEmptyPlayersResponse, 
  createMockPlayerData 
} from '@/__tests__/utils/test-helpers'
import { BATTING_STAT_IDS } from '@/lib/constants'
import axios, { AxiosError, type AxiosResponse } from 'axios'
import { getSession } from 'next-auth/react'

jest.mock('next-auth/react', () => ({ getSession: jest.fn() }))

// Mock axios.get only; keep the real AxiosError for instanceof checks
jest.mock('axios', () => {
  const actual = jest.requireActual('axios')
  return { __esModule: true, ...actual, default: { ...actual.default, get: jest.fn() } }
})
const mockedAxios = axios as jest.Mocked<typeof axios>

const proxyError = (status: number, error = 'yahoo_error') =>
  new AxiosError('Request failed', undefined, undefined, undefined, { status, data: { error } } as AxiosResponse)

describe('YahooFantasyAPI', () => {
  let api: YahooFantasyAPI

  beforeEach(() => {
    api = new YahooFantasyAPI()
    jest.clearAllMocks()
  })

  describe('getUserInfo', () => {
    it('should fetch user information successfully', async () => {
      mockedAxios.get.mockResolvedValue({ data: mockUserInfo })

      const userInfo = await api.getUserInfo()

      expect(mockedAxios.get).toHaveBeenCalledWith('/api/yahoo', {
        params: { endpoint: '/users;use_login=1/profile' }
      })
      expect(userInfo).toEqual(mockUserInfo)
    })

    it('should not send an Authorization header to the proxy', async () => {
      mockedAxios.get.mockResolvedValue({ data: mockUserInfo })

      await api.getUserInfo()

      const [, config] = mockedAxios.get.mock.calls[0]
      expect(config).not.toHaveProperty('headers')
    })
  })

  describe('getMLBGameKey', () => {
    beforeEach(() => {
      mockedAxios.get.mockResolvedValue({ data: mockGameResponse })
    })

    it('should fetch and cache game keys for current year', async () => {
      const gameKey1 = await api.getMLBGameKey()
      const gameKey2 = await api.getMLBGameKey() // Should use cache
      
      expect(gameKey1).toBe('431')
      expect(gameKey2).toBe('431')
      expect(mockedAxios.get).toHaveBeenCalledTimes(1) // Cached on second call
    })

    it('should use current year automatically', async () => {
      const currentYear = new Date().getFullYear().toString()
      
      const gameKey = await api.getMLBGameKey()
      
      expect(mockedAxios.get).toHaveBeenCalledWith('/api/yahoo', {
        params: { endpoint: `/games;game_codes=mlb;seasons=${currentYear}` }
      })
      expect(gameKey).toBe('431')
    })

    it('should throw error when no games found for current year', async () => {
      const currentYear = new Date().getFullYear().toString()
      // Empty games collection (object with only count)
      mockedAxios.get.mockResolvedValue({
        data: { fantasy_content: { games: { count: 0 } } }
      })

      await expect(api.getMLBGameKey()).rejects.toThrow(`No MLB game found for season ${currentYear}`)
    })
  })

  describe('getMLBPlayers', () => {
    beforeEach(() => {
      mockedAxios.get
        .mockResolvedValueOnce({ data: mockGameResponse }) // Game key request
        .mockResolvedValueOnce({ data: mockPlayersResponse }) // Players request
    })

    it('should fetch and transform player data correctly', async () => {
      const players = await api.getMLBPlayers()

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
      mockedAxios.get.mockReset()
      const freshApi = new YahooFantasyAPI()

      // Test batter types
      mockedAxios.get
        .mockResolvedValueOnce({ data: mockGameResponse })
        .mockResolvedValueOnce({ data: emptyResponse })
      await freshApi.getMLBPlayers({ playerType: 'ALL_BATTERS' })
      expect(mockedAxios.get).toHaveBeenLastCalledWith('/api/yahoo', {
        params: expect.objectContaining({
          endpoint: expect.stringContaining('position=B/stats')
        })
      })

      // Reset for pitcher test with fresh API instance
      mockedAxios.get.mockReset()
      const freshApi2 = new YahooFantasyAPI()
      mockedAxios.get
        .mockResolvedValueOnce({ data: mockGameResponse })
        .mockResolvedValueOnce({ data: emptyResponse })
      await freshApi2.getMLBPlayers({ playerType: 'ALL_PITCHERS' })
      expect(mockedAxios.get).toHaveBeenLastCalledWith('/api/yahoo', {
        params: expect.objectContaining({
          endpoint: expect.stringContaining('position=P/stats')
        })
      })
    })

    it('should handle API failures and empty responses gracefully', async () => {
      // Test API error - getMLBPlayers throws on error 
      mockedAxios.get.mockReset()
      const freshApi = new YahooFantasyAPI()
      mockedAxios.get.mockRejectedValue(new Error('Network Error'))

      await expect(freshApi.getMLBPlayers()).rejects.toMatchObject({ code: 'network_error' })

      // Test empty response - should return empty array
      mockedAxios.get.mockReset()
      const freshApi2 = new YahooFantasyAPI()
      mockedAxios.get
        .mockResolvedValueOnce({ data: mockGameResponse })
        .mockResolvedValueOnce({ data: createEmptyPlayersResponse() })

      const playersEmpty = await freshApi2.getMLBPlayers()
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

      mockedAxios.get.mockReset()
      mockedAxios.get
        .mockResolvedValueOnce({ data: mockGameResponse })
        .mockResolvedValueOnce({ data: playerWithoutStats })

      const players = await api.getMLBPlayers()
      
      expect(players).toHaveLength(1)
      expect(players[0].player_stats?.stats).toEqual([])
    })
  })

  describe('request errors', () => {
    const axiosError = (status: number, data: unknown) =>
      new AxiosError('Request failed', 'ERR_BAD_RESPONSE', undefined, undefined, {
        status,
        data,
      } as AxiosResponse)

    it('should throw YahooApiError with the proxy status and code', async () => {
      mockedAxios.get.mockRejectedValue(axiosError(403, { error: 'yahoo_error' }))

      const error = await api.getUserInfo().catch((e: unknown) => e)

      expect(error).toBeInstanceOf(YahooApiError)
      expect(error).toMatchObject({ status: 403, code: 'yahoo_error' })
    })

    it('should report network_error with status 0 when there is no response', async () => {
      mockedAxios.get.mockRejectedValue(new AxiosError('Network Error', 'ERR_NETWORK'))

      await expect(api.getUserInfo()).rejects.toMatchObject({ status: 0, code: 'network_error' })
    })

    it('should report network_error when the error body has no code', async () => {
      mockedAxios.get.mockRejectedValue(axiosError(502, 'Bad Gateway'))

      await expect(api.getUserInfo()).rejects.toMatchObject({ status: 502, code: 'network_error' })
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
      mockedAxios.get.mock.calls
        .map(([, config]) => (config as { params: { endpoint: string } }).params.endpoint)
        .filter((endpoint) => endpoint.includes('/players;'))

    it('should stop at the limit and request only the remainder on the last page', async () => {
      mockedAxios.get
        .mockResolvedValueOnce({ data: mockGameResponse })
        .mockResolvedValueOnce({ data: page(25) })
        .mockResolvedValueOnce({ data: page(25, 25) })
        .mockResolvedValueOnce({ data: page(10, 50) })

      const players = await api.getMLBPlayerPool({ limit: 60 })

      expect(players).toHaveLength(60)
      expect(players[59].name.full).toBe('Player 60')
      const endpoints = playerEndpoints()
      expect(endpoints).toHaveLength(3)
      expect(endpoints[0]).toContain('start=0;count=25;sort=AR')
      expect(endpoints[1]).toContain('start=25;count=25;sort=AR')
      expect(endpoints[2]).toContain('start=50;count=10;sort=AR')
    })

    it('should stop on a short page', async () => {
      mockedAxios.get
        .mockResolvedValueOnce({ data: mockGameResponse })
        .mockResolvedValueOnce({ data: page(25) })
        .mockResolvedValueOnce({ data: page(20, 25) })

      const players = await api.getMLBPlayerPool({ limit: 500 })

      expect(players).toHaveLength(45)
      expect(playerEndpoints()).toHaveLength(2)
    })

    it('should stop on an empty page', async () => {
      mockedAxios.get
        .mockResolvedValueOnce({ data: mockGameResponse })
        .mockResolvedValueOnce({ data: page(25) })
        .mockResolvedValueOnce({ data: createEmptyPlayersResponse() })

      const players = await api.getMLBPlayerPool({ limit: 500 })

      expect(players).toHaveLength(25)
      expect(playerEndpoints()).toHaveLength(2)
    })

    it('should pass player type, stat type, and season to each page', async () => {
      mockedAxios.get
        .mockResolvedValueOnce({ data: mockGameResponse })
        .mockResolvedValueOnce({ data: page(5) })

      await api.getMLBPlayerPool({ playerType: 'ALL_PITCHERS', statType: 'lastweek', seasonYear: 'last', limit: 400 })

      const lastYear = (new Date().getFullYear() - 1).toString()
      expect(mockedAxios.get).toHaveBeenCalledWith('/api/yahoo', {
        params: { endpoint: `/games;game_codes=mlb;seasons=${lastYear}` }
      })
      expect(playerEndpoints()[0]).toMatch(/position=P\/stats;type=lastweek$/)
    })

    it('should propagate a 403 as YahooApiError without retrying', async () => {
      mockedAxios.get
        .mockResolvedValueOnce({ data: mockGameResponse })
        .mockRejectedValueOnce(
          new AxiosError('Forbidden', 'ERR_BAD_REQUEST', undefined, undefined, {
            status: 403,
            data: { error: 'yahoo_error' },
          } as AxiosResponse)
        )

      await expect(api.getMLBPlayerPool({ limit: 500 })).rejects.toMatchObject({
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
        mockedAxios.get
          .mockResolvedValueOnce({ data: mockGameResponse })
          .mockResolvedValueOnce({ data: page(25) })
          .mockRejectedValueOnce(proxyError(502))
          .mockResolvedValueOnce({ data: page(5, 25) })

        const pool = api.getMLBPlayerPool({ limit: 500 })
        await jest.runAllTimersAsync()

        expect(await pool).toHaveLength(30)
        const starts = playerEndpoints().map((endpoint) => endpoint.match(/start=(\d+)/)?.[1])
        expect(starts).toEqual(['0', '25', '25'])
      })

      it('should give up after two retries', async () => {
        mockedAxios.get.mockResolvedValueOnce({ data: mockGameResponse })
        for (let i = 0; i < 3; i++) mockedAxios.get.mockRejectedValueOnce(proxyError(502))

        const pool = expect(api.getMLBPlayerPool({ limit: 500 })).rejects.toMatchObject({ status: 502 })
        await jest.runAllTimersAsync()
        await pool

        expect(playerEndpoints()).toHaveLength(3)
      })
    })
  })

  describe('when Yahoo rejects an expired token', () => {
    const mockGetSession = jest.mocked(getSession)

    beforeEach(() => {
      mockedAxios.get.mockReset()
      mockGetSession.mockResolvedValue(null)
    })

    it('should refresh the session and try once more', async () => {
      mockedAxios.get.mockRejectedValueOnce(proxyError(401)).mockResolvedValueOnce({ data: mockUserInfo })

      await expect(api.getUserInfo()).resolves.toEqual(mockUserInfo)
      expect(mockGetSession).toHaveBeenCalledTimes(1)
    })

    it('should share one refresh between concurrent requests', async () => {
      mockedAxios.get
        .mockRejectedValueOnce(proxyError(401))
        .mockRejectedValueOnce(proxyError(401))
        .mockResolvedValue({ data: mockUserInfo })

      await Promise.all([api.getUserInfo(), api.getUserInfo()])

      expect(mockGetSession).toHaveBeenCalledTimes(1)
    })

    it('should surface the error when the second attempt also fails', async () => {
      mockedAxios.get.mockRejectedValue(proxyError(401))

      await expect(api.getUserInfo()).rejects.toMatchObject({ status: 401 })
      expect(mockedAxios.get).toHaveBeenCalledTimes(2)
    })

    it('should not refresh for a signed-out session', async () => {
      mockedAxios.get.mockRejectedValue(proxyError(401, 'unauthorized'))

      await expect(api.getUserInfo()).rejects.toMatchObject({ code: 'unauthorized' })
      expect(mockGetSession).not.toHaveBeenCalled()
      expect(mockedAxios.get).toHaveBeenCalledTimes(1)
    })
  })
})
