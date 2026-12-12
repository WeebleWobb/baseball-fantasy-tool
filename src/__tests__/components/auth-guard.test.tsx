import { render, screen, fireEvent } from '@testing-library/react'
import { usePathname } from 'next/navigation'
import { AuthGuard } from '@/components/auth-guard'
import {
  mockSignIn,
  setupAuthenticatedWithData,
  setupUnauthenticatedState,
} from '@/__tests__/utils/test-mocks'

jest.mock('next-auth/react', () => ({
  useSession: jest.fn(),
  signIn: jest.fn(),
  signOut: jest.fn(),
}))

jest.mock('@/hooks/use-yahoo-fantasy', () => ({
  useYahooFantasy: jest.fn(),
}))

jest.mock('next/navigation', () => ({
  usePathname: jest.fn(),
}))

describe('AuthGuard', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(usePathname).mockReturnValue('/draft-list')
  })

  it('should return signed-out users to the page they opened after sign-in', () => {
    setupUnauthenticatedState()

    render(<AuthGuard>Draft List</AuthGuard>)
    fireEvent.click(screen.getByRole('button', { name: 'Sign In With Yahoo' }))

    expect(mockSignIn).toHaveBeenCalledWith('yahoo', { callbackUrl: '/draft-list' })
    expect(screen.queryByText('Draft List')).not.toBeInTheDocument()
  })

  it('should render children when signed in', () => {
    setupAuthenticatedWithData()

    render(<AuthGuard>Draft List</AuthGuard>)

    expect(screen.getByText('Draft List')).toBeInTheDocument()
  })
})
