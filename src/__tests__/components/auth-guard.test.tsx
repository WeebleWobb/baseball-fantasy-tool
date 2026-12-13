import { render, screen, fireEvent } from '@testing-library/react'
import { usePathname } from 'next/navigation'
import { AuthGuard } from '@/components/auth-guard'
import {
  mockUseSession,
  mockUseUserInfo,
  mockSignIn,
  mockSignOut,
  createMockSessionAuthenticated,
  createMockUserInfoResult,
  setupUnauthenticatedState,
} from '@/__tests__/utils/test-mocks'

jest.mock('next-auth/react', () => ({
  useSession: jest.fn(),
  signIn: jest.fn(),
  signOut: jest.fn(),
}))

jest.mock('@/hooks/use-yahoo-fantasy', () => ({
  useUserInfo: jest.fn(),
  usePlayerPool: jest.fn(),
}))

jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
}))

describe('AuthGuard', () => {
  const setup = (session = createMockSessionAuthenticated()) => {
    mockUseSession.mockReturnValue(session)
    mockUseUserInfo.mockReturnValue(createMockUserInfoResult())
    return render(
      <AuthGuard>
        <p>Protected content</p>
      </AuthGuard>
    )
  }

  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(usePathname).mockReturnValue('/draft-list')
  })

  it('should render children for a healthy session', () => {
    setup()

    expect(screen.getByText('Protected content')).toBeInTheDocument()
    expect(mockSignOut).not.toHaveBeenCalled()
  })

  it('should return signed-out users to the page they opened after sign-in', () => {
    setupUnauthenticatedState()

    render(<AuthGuard>Protected content</AuthGuard>)
    fireEvent.click(screen.getByRole('button', { name: 'Sign In With Yahoo' }))

    expect(mockSignIn).toHaveBeenCalledWith('yahoo', { callbackUrl: '/draft-list' })
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument()
  })

  describe('when the token refresh failed', () => {
    const refreshErrorSession = () => ({
      ...createMockSessionAuthenticated(),
      data: { user: { name: 'Test User' }, expires: '2024-12-31', error: 'RefreshAccessTokenError' as const },
    })

    it('should sign out once from an effect and hide children', () => {
      const { rerender } = setup(refreshErrorSession())

      rerender(
        <AuthGuard>
          <p>Protected content</p>
        </AuthGuard>
      )

      expect(mockSignOut).toHaveBeenCalledTimes(1)
      expect(mockSignOut).toHaveBeenCalledWith({ callbackUrl: '/' })
      expect(screen.queryByText('Protected content')).not.toBeInTheDocument()
      expect(screen.getByText('Loading...')).toBeInTheDocument()
    })

    it('should not start a second sign-out while one is running', () => {
      mockSignOut.mockReturnValueOnce(new Promise<never>(() => {}))
      const tree = () => <AuthGuard><p>Protected content</p></AuthGuard>
      const { rerender } = setup(refreshErrorSession())

      // The session recovers, then fails again before the first sign-out finishes
      mockUseSession.mockReturnValue(createMockSessionAuthenticated())
      rerender(tree())
      mockUseSession.mockReturnValue(refreshErrorSession())
      rerender(tree())

      expect(mockSignOut).toHaveBeenCalledTimes(1)
    })

    it('should offer a retry when signing out fails', async () => {
      mockSignOut.mockRejectedValueOnce(new TypeError('Failed to fetch'))
      setup(refreshErrorSession())

      expect(await screen.findByRole('alert')).toHaveTextContent("we couldn't sign you out")
      expect(screen.queryByText('Protected content')).not.toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))

      expect(mockSignOut).toHaveBeenCalledTimes(2)
      expect(screen.getByText('Loading...')).toBeInTheDocument()
    })
  })
})
