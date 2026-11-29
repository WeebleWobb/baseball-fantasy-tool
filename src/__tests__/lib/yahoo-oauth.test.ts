/**
 * @jest-environment node
 */
import {
  isAccessTokenFresh,
  refreshYahooAccessToken,
  YahooRefreshError,
  yahooBasicAuthHeader,
  YAHOO_TOKEN_URL,
} from '@/lib/yahoo-oauth'
import { getEnv } from '@/lib/schemas/env'

jest.mock('@/lib/schemas/env', () => ({
  getEnv: jest.fn(),
}))

const mockGetEnv = getEnv as jest.MockedFunction<typeof getEnv>

describe('yahoo-oauth', () => {
  const mockFetch = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    global.fetch = mockFetch as unknown as typeof fetch
    mockGetEnv.mockReturnValue({
      NEXTAUTH_URL: 'https://localhost:3000',
      NEXTAUTH_SECRET: 'secret',
      YAHOO_CLIENT_ID: 'client-id',
      YAHOO_CLIENT_SECRET: 'client-secret',
      NODE_ENV: 'test',
    })
  })

  const respondWith = (body: unknown, status = 200) =>
    mockFetch.mockResolvedValue({ ok: status < 400, status, json: () => Promise.resolve(body) })

  describe('yahooBasicAuthHeader', () => {
    it('should base64-encode client id and secret from env', () => {
      const expected = Buffer.from('client-id:client-secret').toString('base64')
      expect(yahooBasicAuthHeader()).toBe(`Basic ${expected}`)
    })

    it('should throw when env is invalid', () => {
      mockGetEnv.mockImplementation(() => {
        throw new Error('Missing or invalid environment variables')
      })
      expect(() => yahooBasicAuthHeader()).toThrow('Missing or invalid environment variables')
    })
  })

  describe('isAccessTokenFresh', () => {
    const expiresAt = 1_000_000
    const msAt = (secondsLeft: number) => (expiresAt - secondsLeft) * 1000

    it('should be fresh with 61s left', () => {
      expect(isAccessTokenFresh(expiresAt, msAt(61))).toBe(true)
    })

    it('should need refresh with 59s left', () => {
      expect(isAccessTokenFresh(expiresAt, msAt(59))).toBe(false)
    })

    it('should need refresh when expiry is unknown', () => {
      expect(isAccessTokenFresh(undefined)).toBe(false)
    })
  })

  describe('refreshYahooAccessToken', () => {
    beforeEach(() => {
      jest.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000)
    })

    afterEach(() => {
      jest.restoreAllMocks()
    })

    it('should post a refresh grant and return new tokens', async () => {
      respondWith({ access_token: 'new-access', refresh_token: 'new-refresh', expires_in: 3600 })

      const result = await refreshYahooAccessToken('old-refresh')

      expect(result).toEqual({
        accessToken: 'new-access',
        refreshToken: 'new-refresh',
        expiresAt: 1_700_000_000 + 3600,
      })
      const [url, init] = mockFetch.mock.calls[0]
      expect(url).toBe(YAHOO_TOKEN_URL)
      expect(init.method).toBe('POST')
      expect(init.headers.Authorization).toBe(yahooBasicAuthHeader())
      expect(init.body.get('grant_type')).toBe('refresh_token')
      expect(init.body.get('refresh_token')).toBe('old-refresh')
    })

    it('should leave refresh token undefined when Yahoo does not rotate it', async () => {
      respondWith({ access_token: 'new-access', expires_in: 3600 })

      const result = await refreshYahooAccessToken('old-refresh')

      expect(result.accessToken).toBe('new-access')
      expect(result.refreshToken).toBeUndefined()
    })

    const expectRefreshError = async (message: string, terminal: boolean) => {
      const error = await refreshYahooAccessToken('old-refresh').catch((e: unknown) => e)
      expect(error).toBeInstanceOf(YahooRefreshError)
      expect(error).toMatchObject({ message, terminal })
    }

    it('should throw a terminal error with the Yahoo description when the grant is rejected', async () => {
      respondWith({ error: 'invalid_grant', error_description: 'Refresh token revoked' }, 400)
      await expectRefreshError('Refresh token revoked', true)
    })

    it('should throw a terminal error with the Yahoo code when no description is given', async () => {
      respondWith({ error: 'invalid_grant' }, 401)
      await expectRefreshError('invalid_grant', true)
    })

    it('should throw a terminal error for a 4xx with an unreadable body', async () => {
      mockFetch.mockResolvedValue({ ok: false, status: 400, json: () => Promise.reject(new Error('not json')) })
      await expectRefreshError('Unexpected response format from Yahoo OAuth: null', true)
    })

    it('should throw a terminal error with the status for a 4xx without an error body', async () => {
      respondWith({ access_token: 'x', expires_in: 1 }, 403)
      await expectRefreshError('HTTP 403', true)
    })

    it.each([429, 500, 503])('should throw a retryable error for HTTP %i', async (status) => {
      respondWith({ error: 'temporarily_unavailable' }, status)
      await expectRefreshError('temporarily_unavailable', false)
    })

    it('should throw a retryable error when a 200 response has no tokens', async () => {
      respondWith({ unexpected: true })
      await expectRefreshError('Unexpected response format from Yahoo OAuth: {"unexpected":true}', false)
    })

    it('should throw a retryable error on network failure', async () => {
      mockFetch.mockRejectedValue(new Error('Network down'))
      await expectRefreshError('Network down', false)
    })

    it('should throw a retryable error when something other than an Error is thrown', async () => {
      mockFetch.mockRejectedValue('boom')
      await expectRefreshError('Token refresh failed', false)
    })
  })
})
