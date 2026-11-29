import { render } from '@testing-library/react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { Providers } from '@/app/providers'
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
})
