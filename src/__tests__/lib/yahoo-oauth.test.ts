/**
 * @jest-environment node
 */
import {
  isAccessTokenFresh,
  refreshYahooAccessToken,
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

  const respondWith = (body: unknown) =>
    mockFetch.mockResolvedValue({ json: () => Promise.resolve(body) })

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

    it('should throw the Yahoo error description', async () => {
      respondWith({ error: 'invalid_grant', error_description: 'Refresh token revoked' })
      await expect(refreshYahooAccessToken('old-refresh')).rejects.toThrow('Refresh token revoked')
    })

    it('should throw the Yahoo error code when no description is given', async () => {
      respondWith({ error: 'invalid_grant' })
      await expect(refreshYahooAccessToken('old-refresh')).rejects.toThrow('invalid_grant')
    })

    it('should throw on network failure', async () => {
      mockFetch.mockRejectedValue(new Error('Network down'))
      await expect(refreshYahooAccessToken('old-refresh')).rejects.toThrow('Network down')
    })
  })
})
