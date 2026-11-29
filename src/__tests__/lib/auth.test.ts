/**
 * @jest-environment node
 */
import type { Session } from 'next-auth'
import type { JWT } from 'next-auth/jwt'
import { authOptions } from '@/lib/auth'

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
