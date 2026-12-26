/**
 * Yahoo API Route Tests
 * Session check, endpoint allowlist, upstream forwarding, and normalized errors
 */

import { GET } from '@/app/api/yahoo/route'
import { NextResponse, type NextRequest } from 'next/server'
import { getToken } from 'next-auth/jwt'
import { createFetchResponse } from '@/__tests__/utils/test-helpers'

jest.mock('next/server', () => ({
  NextResponse: {
    json: jest.fn(),
  },
}))

jest.mock('next-auth/jwt', () => ({
  getToken: jest.fn(),
}))

jest.mock('@/lib/schemas/env', () => ({
  getEnv: () => ({ NEXTAUTH_SECRET: 'test-secret' }),
}))

const mockNextResponseJson = NextResponse.json as jest.Mock
const mockGetToken = getToken as jest.MockedFunction<typeof getToken>
const mockFetch = jest.fn<Promise<Response>, Parameters<typeof fetch>>()

const NO_STORE = { 'Cache-Control': 'private, no-store' }

const PROFILE = '/users;use_login=1/profile'
const GAMES = '/games;game_codes=mlb;seasons=2026'
const PLAYERS = '/game/469/players;start=0;count=25;sort=AR;status=A;position=B/stats'
const PLAYERS_LAST_WEEK = '/game/469/players;start=25;count=25;sort=AR;status=A;position=P/stats;type=lastweek'

const setup = (endpoint: string | null = PROFILE, token: Record<string, unknown> | null = { accessToken: 'server-token' }) => {
  mockGetToken.mockResolvedValue(token)
  const query = endpoint === null ? '' : `?endpoint=${encodeURIComponent(endpoint)}`
  const request = new Request(`https://localhost:3000/api/yahoo${query}`) as unknown as NextRequest
  return GET(request)
}

describe('Yahoo API Route', () => {
  const originalFetch = global.fetch

  beforeAll(() => {
    global.fetch = mockFetch
  })

  afterAll(() => {
    global.fetch = originalFetch
  })

  beforeEach(() => {
    jest.clearAllMocks()
    mockNextResponseJson.mockImplementation((data, init) => ({
      json: () => Promise.resolve(data),
      status: init?.status || 200,
    }))
  })

  describe('session', () => {
    it('should read the token from the session cookie with the NextAuth secret', async () => {
      mockFetch.mockResolvedValue(createFetchResponse({}))
      await setup()

      expect(mockGetToken).toHaveBeenCalledWith(expect.objectContaining({ secret: 'test-secret' }))
    })

    it('should return 401 unauthorized without a session', async () => {
      await setup(PROFILE, null)

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'unauthorized' }, { status: 401, headers: NO_STORE })
      expect(mockFetch).not.toHaveBeenCalled()
    })

    it('should return 401 unauthorized when the session has no access token', async () => {
      await setup(PROFILE, { sub: 'user' })

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'unauthorized' }, { status: 401, headers: NO_STORE })
    })

    it('should return 401 session_expired when the refresh failed', async () => {
      await setup(PROFILE, { accessToken: 'old', error: 'RefreshAccessTokenError' })

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'session_expired' }, { status: 401, headers: NO_STORE })
      expect(mockFetch).not.toHaveBeenCalled()
    })
  })

  describe('endpoint allowlist', () => {
    it.each([
      ['missing', null],
      ['another resource', '/league/123/teams'],
      ['count over 25', '/game/469/players;start=0;count=26;sort=AR;status=A;position=B/stats'],
      ['a specific position', '/game/469/players;start=0;count=25;sort=AR;status=A;position=C/stats'],
      ['path traversal', '/users;use_login=1/profile/../x'],
    ])('should return 400 endpoint_not_allowed for %s', async (_label, endpoint) => {
      await setup(endpoint)

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'endpoint_not_allowed' }, { status: 400, headers: NO_STORE })
      expect(mockFetch).not.toHaveBeenCalled()
    })
  })

  describe('forwarding', () => {
    it.each([PROFILE, GAMES, PLAYERS, PLAYERS_LAST_WEEK])(
      'should forward %s with the server-side token',
      async (endpoint) => {
        const data = { fantasy_content: {} }
        mockFetch.mockResolvedValue(createFetchResponse(data))

        await setup(endpoint)

        expect(mockFetch).toHaveBeenCalledWith(
          `https://fantasysports.yahooapis.com/fantasy/v2${endpoint}?format=json`,
          expect.objectContaining({
            headers: expect.objectContaining({ Authorization: 'Bearer server-token' }),
          })
        )
        expect(mockNextResponseJson).toHaveBeenCalledWith(data, { headers: NO_STORE })
      }
    )
  })

  describe('upstream errors', () => {
    it.each([401, 403, 404, 429])('should keep upstream %i without the Yahoo body', async (status) => {
      mockFetch.mockResolvedValue(createFetchResponse({ error: { description: 'secret detail' } }, status))

      await setup()

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'yahoo_error' }, { status, headers: NO_STORE })
    })

    it('should cancel the unread error body and reply even if cancelling fails', async () => {
      const cancel = jest.fn().mockRejectedValue(new Error('already closed'))
      mockFetch.mockResolvedValue({ ok: false, status: 403, body: { cancel } } as unknown as Response)

      await setup()

      expect(cancel).toHaveBeenCalledTimes(1)
      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'yahoo_error' }, { status: 403, headers: NO_STORE })
    })

    it('should map other upstream statuses to 502', async () => {
      mockFetch.mockResolvedValue(createFetchResponse('boom', 500))

      await setup()

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'yahoo_error' }, { status: 502, headers: NO_STORE })
    })

    it('should map network failures to 502', async () => {
      mockFetch.mockRejectedValue(new TypeError('fetch failed'))

      await setup()

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'yahoo_error' }, { status: 502, headers: NO_STORE })
    })

    it('should give up on a stalled Yahoo request after 10 seconds and return 502', async () => {
      const controller = new AbortController()
      const timeoutSpy = jest.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal)
      mockFetch.mockImplementation((_url, init) => new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('timed out')))
        controller.abort()
      }))

      await setup()

      expect(timeoutSpy).toHaveBeenCalledWith(10_000)
      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'yahoo_error' }, { status: 502, headers: NO_STORE })
      timeoutSpy.mockRestore()
    })

    it('should map unexpected errors to 502', async () => {
      mockFetch.mockRejectedValue(new Error('Unexpected'))

      await setup()

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'yahoo_error' }, { status: 502, headers: NO_STORE })
    })

    it('should map an unreadable success body to 502', async () => {
      mockFetch.mockResolvedValue(createFetchResponse('<html>', 200))

      await setup()

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'yahoo_error' }, { status: 502, headers: NO_STORE })
    })
  })

  describe('fixture mode', () => {
    const fixtureEnv = (overrides: Record<string, string>) => {
      jest.replaceProperty(process, 'env', { ...process.env, NODE_ENV: 'development', YAHOO_FIXTURES: '1', YAHOO_FIXTURES_SEASON: '2026', ...overrides })
    }

    afterEach(() => {
      jest.restoreAllMocks()
    })

    it('should serve generated data without calling Yahoo', async () => {
      fixtureEnv({})

      await setup(PLAYERS)

      expect(mockFetch).not.toHaveBeenCalled()
      const [data, init] = mockNextResponseJson.mock.calls[0]
      expect(JSON.stringify(data)).toContain('Fixture Slugger')
      expect(init).toEqual({ headers: NO_STORE })
    })

    it('should still return 401 without a session', async () => {
      fixtureEnv({})

      await setup(PROFILE, null)

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'unauthorized' }, { status: 401, headers: NO_STORE })
    })

    it('should still return 400 for disallowed endpoints', async () => {
      fixtureEnv({})

      await setup('/league/469.l.1/teams')

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'endpoint_not_allowed' }, { status: 400, headers: NO_STORE })
    })

    it('should return 404 yahoo_error when there is no fixture for the path', async () => {
      fixtureEnv({})

      await setup('/game/123/players;start=0;count=25;sort=AR;status=A;position=B/stats')

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'yahoo_error' }, { status: 404, headers: NO_STORE })
      expect(mockFetch).not.toHaveBeenCalled()
    })

    it.each([
      ['403', 403],
      ['429', 429],
      ['500', 502],
    ])('should simulate YAHOO_FIXTURES_STATUS=%s as %i yahoo_error', async (simulated, status) => {
      fixtureEnv({ YAHOO_FIXTURES_STATUS: simulated })

      await setup(GAMES)

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'yahoo_error' }, { status, headers: NO_STORE })
      expect(mockFetch).not.toHaveBeenCalled()
    })

    it.each([
      ['YAHOO_FIXTURES_SEASON', '2025', '2025'],
      ['the current year when YAHOO_FIXTURES_SEASON is not a year', 'soon', String(new Date().getFullYear())],
      ['the current year when YAHOO_FIXTURES_SEASON is before 2000', '0999', String(new Date().getFullYear())],
    ])('should use %s as the newest season', async (_label, value, season) => {
      fixtureEnv({ YAHOO_FIXTURES_SEASON: value })

      await setup('/game/mlb')

      const [data] = mockNextResponseJson.mock.calls[0]
      expect(data).toMatchObject({ fantasy_content: { game: [{ season }] } })
    })

    it('should ignore a non-numeric YAHOO_FIXTURES_STATUS', async () => {
      fixtureEnv({ YAHOO_FIXTURES_STATUS: 'off' })

      await setup(PROFILE)

      const [data] = mockNextResponseJson.mock.calls[0]
      expect(JSON.stringify(data)).toContain('Fixture User')
    })

    it.each(['production', 'test'])('should call Yahoo when NODE_ENV is %s', async (nodeEnv) => {
      fixtureEnv({ NODE_ENV: nodeEnv, YAHOO_FIXTURES_STATUS: '403' })
      mockFetch.mockResolvedValue(createFetchResponse({ fantasy_content: {} }))

      await setup(PROFILE)

      expect(mockFetch).toHaveBeenCalled()
      expect(mockNextResponseJson).toHaveBeenCalledWith({ fantasy_content: {} }, { headers: NO_STORE })
    })

    it('should call Yahoo when YAHOO_FIXTURES is not 1', async () => {
      fixtureEnv({ YAHOO_FIXTURES: 'true' })
      mockFetch.mockResolvedValue(createFetchResponse({}))

      await setup(PROFILE)

      expect(mockFetch).toHaveBeenCalled()
    })
  })
})
