import { render, waitFor } from '@testing-library/react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { Providers } from '@/app/providers'
import { YahooApiError } from '@/lib/yahoo-fantasy'
import {
  mockUseSession,
  createMockSessionAuthenticated,
  createMockSessionUnauthenticated,
} from '@/__tests__/utils/test-mocks'

jest.mock('next-auth/react', () => ({
  SessionProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useSession: jest.fn(),
  signIn: jest.fn(),
  signOut: jest.fn(),
}))

describe('Providers', () => {
  const setup = () => {
    let client: QueryClient | undefined
    function CaptureClient() {
      client = useQueryClient()
      return null
    }
    // A fresh element each render so Providers re-reads the session
    const tree = () => (
      <Providers>
        <CaptureClient />
      </Providers>
    )
    const { rerender } = render(tree())
    return { getClient: () => client!, rerender: () => rerender(tree()) }
  }

  it('should keep cached queries while signed in', () => {
    mockUseSession.mockReturnValue(createMockSessionAuthenticated())
    const { getClient, rerender } = setup()

    getClient().setQueryData(['user-info'], 'Previous User')
    rerender()

    expect(getClient().getQueryData(['user-info'])).toBe('Previous User')
  })

  it('should clear cached queries when the session signs out', () => {
    mockUseSession.mockReturnValue(createMockSessionAuthenticated())
    const { getClient, rerender } = setup()
    getClient().setQueryData(['user-info'], 'Previous User')

    mockUseSession.mockReturnValue(createMockSessionUnauthenticated())
    rerender()

    expect(getClient().getQueryData(['user-info'])).toBeUndefined()
  })

  describe('when a query fails', () => {
    const failQuery = (client: QueryClient, key: string, error: Error) =>
      client.fetchQuery({ queryKey: [key], queryFn: () => Promise.reject(error), retry: false }).catch(() => undefined)

    it('should reload the session once when the Yahoo session has expired', async () => {
      const session = createMockSessionAuthenticated()
      mockUseSession.mockReturnValue(session)
      const { getClient } = setup()

      await failQuery(getClient(), 'batters', new YahooApiError(401, 'session_expired'))
      await failQuery(getClient(), 'pitchers', new YahooApiError(401, 'session_expired'))

      await waitFor(() => expect(session.update).toHaveBeenCalledTimes(1))
    })

    it('should leave the session alone for other errors', async () => {
      const session = createMockSessionAuthenticated()
      mockUseSession.mockReturnValue(session)
      const { getClient } = setup()

      await failQuery(getClient(), 'batters', new YahooApiError(403, 'yahoo_error'))

      expect(session.update).not.toHaveBeenCalled()
    })
  })
})
