/**
 * @jest-environment node
 */
import type { Session } from 'next-auth'
import type { JWT } from 'next-auth/jwt'
import { authOptions } from '@/lib/auth'
import { isAccessTokenFresh, refreshYahooAccessToken, YahooRefreshError } from '@/lib/yahoo-oauth'

describe('authOptions pages', () => {
  it('should replace the built-in sign-in form with the app page', () => {
    expect(authOptions.pages).toEqual({ signIn: '/auth/signin', error: '/auth/error' })
  })
})

describe('authOptions session callback', () => {
  const token: JWT = {
    accessToken: 'secret-access',
    refreshToken: 'secret-refresh',
    expiresAt: 1_700_000_000,
  }

  const runSessionCallback = (jwt: JWT) => {
    const session: Session = { user: { name: 'Test User' }, expires: '2099-01-01' }
    const callback = authOptions.callbacks?.session as unknown as (params: {
      session: Session
      token: JWT
    }) => Promise<Session>
    return callback({ session, token: jwt })
  }

  it('should not expose Yahoo tokens to the client', async () => {
    const session = await runSessionCallback(token)

    expect(session).not.toHaveProperty('accessToken')
    expect(session).not.toHaveProperty('refreshToken')
    expect(session).not.toHaveProperty('expiresAt')
    expect(session.user?.name).toBe('Test User')
  })

  it('should pass the refresh error through', async () => {
    const session = await runSessionCallback({ ...token, error: 'RefreshAccessTokenError' })

    expect(session.error).toBe('RefreshAccessTokenError')
  })
})

jest.mock('@/lib/yahoo-oauth', () => ({
  ...jest.requireActual('@/lib/yahoo-oauth'),
  isAccessTokenFresh: jest.fn(),
  refreshYahooAccessToken: jest.fn(),
}))

describe('authOptions jwt callback', () => {
  const mockIsFresh = isAccessTokenFresh as jest.MockedFunction<typeof isAccessTokenFresh>
  const mockRefresh = refreshYahooAccessToken as jest.MockedFunction<typeof refreshYahooAccessToken>

  const staleToken: JWT = {
    accessToken: 'old-access',
    refreshToken: 'old-refresh',
    expiresAt: 1_700_000_000,
  }

  const runJwtCallback = (token: JWT) => {
    const callback = authOptions.callbacks?.jwt as unknown as (params: { token: JWT }) => Promise<JWT>
    return callback({ token })
  }

  beforeEach(() => {
    jest.clearAllMocks()
    mockIsFresh.mockReturnValue(false)
  })

  it('should return a fresh token unchanged', async () => {
    mockIsFresh.mockReturnValue(true)

    await expect(runJwtCallback(staleToken)).resolves.toBe(staleToken)
    expect(mockRefresh).not.toHaveBeenCalled()
  })

  it('should replace tokens and clear an earlier error after a successful refresh', async () => {
    mockRefresh.mockResolvedValue({ accessToken: 'new-access', refreshToken: 'new-refresh', expiresAt: 1_700_003_600 })

    const result = await runJwtCallback({ ...staleToken, error: 'RefreshAccessTokenError' })

    expect(result).toMatchObject({ accessToken: 'new-access', refreshToken: 'new-refresh', expiresAt: 1_700_003_600 })
    expect(result.error).toBeUndefined()
  })

  it('should keep the refresh token when Yahoo does not rotate it', async () => {
    mockRefresh.mockResolvedValue({ accessToken: 'new-access', expiresAt: 1_700_003_600 })

    const result = await runJwtCallback(staleToken)

    expect(result.refreshToken).toBe('old-refresh')
  })

  it('should mark the session for sign-out when Yahoo rejects the refresh token', async () => {
    mockRefresh.mockRejectedValue(new YahooRefreshError('Refresh token revoked', true))

    const result = await runJwtCallback(staleToken)

    expect(result).toEqual({ ...staleToken, error: 'RefreshAccessTokenError' })
  })

  it('should keep the current tokens without an error on a transient failure', async () => {
    mockRefresh.mockRejectedValue(new YahooRefreshError('Network down', false))

    const result = await runJwtCallback(staleToken)

    expect(result).toEqual(staleToken)
    expect(result.error).toBeUndefined()
  })

  it('should return the token as-is when there is no refresh token', async () => {
    const token: JWT = { accessToken: 'old-access', expiresAt: 1_700_000_000 }

    await expect(runJwtCallback(token)).resolves.toBe(token)
    expect(mockRefresh).not.toHaveBeenCalled()
  })
})
