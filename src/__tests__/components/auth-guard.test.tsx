import { render, screen } from '@testing-library/react'
import { AuthGuard } from '@/components/auth-guard'
import {
  mockUseSession,
  mockUseUserInfo,
  mockSignOut,
  createMockSessionAuthenticated,
  createMockUserInfoResult,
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
  })

  it('should render children for a healthy session', () => {
    setup()

    expect(screen.getByText('Protected content')).toBeInTheDocument()
    expect(mockSignOut).not.toHaveBeenCalled()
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
  })
})
