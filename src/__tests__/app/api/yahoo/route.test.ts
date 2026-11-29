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

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'unauthorized' }, { status: 401 })
      expect(mockFetch).not.toHaveBeenCalled()
    })

    it('should return 401 unauthorized when the session has no access token', async () => {
      await setup(PROFILE, { sub: 'user' })

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'unauthorized' }, { status: 401 })
    })

    it('should return 401 session_expired when the refresh failed', async () => {
      await setup(PROFILE, { accessToken: 'old', error: 'RefreshAccessTokenError' })

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'session_expired' }, { status: 401 })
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

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'endpoint_not_allowed' }, { status: 400 })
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
        expect(mockNextResponseJson).toHaveBeenCalledWith(data)
      }
    )
  })

  describe('upstream errors', () => {
    it.each([401, 403, 404, 429])('should keep upstream %i without the Yahoo body', async (status) => {
      mockFetch.mockResolvedValue(createFetchResponse({ error: { description: 'secret detail' } }, status))

      await setup()

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'yahoo_error' }, { status })
    })

    it('should map other upstream statuses to 502', async () => {
      mockFetch.mockResolvedValue(createFetchResponse('boom', 500))

      await setup()

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'yahoo_error' }, { status: 502 })
    })

    it('should map network failures to 502', async () => {
      mockFetch.mockRejectedValue(new TypeError('fetch failed'))

      await setup()

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'yahoo_error' }, { status: 502 })
    })

    it('should map unexpected errors to 502', async () => {
      mockFetch.mockRejectedValue(new Error('Unexpected'))

      await setup()

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'yahoo_error' }, { status: 502 })
    })

    it('should map an unreadable success body to 502', async () => {
      mockFetch.mockResolvedValue(createFetchResponse('<html>', 200))

      await setup()

      expect(mockNextResponseJson).toHaveBeenCalledWith({ error: 'yahoo_error' }, { status: 502 })
    })
  })
})
