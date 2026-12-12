import { render, screen, fireEvent } from '@testing-library/react'
import { useSession, signIn } from 'next-auth/react'
import { useRouter, useSearchParams } from 'next/navigation'
import SignInPage from '@/app/auth/signin/page'

jest.mock('next-auth/react', () => ({
  useSession: jest.fn(),
  signIn: jest.fn(),
}))

jest.mock('next/navigation', () => ({
  useRouter: jest.fn(),
  useSearchParams: jest.fn(),
}))

const mockReplace = jest.fn()
const mockUseSession = useSession as jest.MockedFunction<typeof useSession>
const mockUseRouter = useRouter as jest.MockedFunction<typeof useRouter>
const mockUseSearchParams = useSearchParams as jest.MockedFunction<typeof useSearchParams>

describe('SignInPage', () => {
  const setup = ({ status = 'unauthenticated', query = '' }: { status?: string; query?: string } = {}) => {
    mockUseSession.mockReturnValue({ data: null, status, update: jest.fn() } as unknown as ReturnType<typeof useSession>)
    mockUseRouter.mockReturnValue({ replace: mockReplace } as unknown as ReturnType<typeof useRouter>)
    mockUseSearchParams.mockReturnValue(new URLSearchParams(query) as unknown as ReturnType<typeof useSearchParams>)
    render(<SignInPage />)
  }

  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('should render the sign-in button', () => {
    setup()

    expect(screen.getByRole('button', { name: 'Sign In With Yahoo' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('should show the error NextAuth passes in the query string', () => {
    setup({ query: 'error=OAuthCallback&callbackUrl=%2F' })

    expect(screen.getByRole('alert')).toHaveTextContent("Yahoo sign-in was canceled or didn't finish. Try again.")
  })

  it.each(['loading', 'authenticated'])('should hide the sign-in button while the session is %s', (status) => {
    setup({ status })

    expect(screen.getByText('Loading...')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign In With Yahoo' })).not.toBeInTheDocument()
  })

  it('should send a signed-in user to the home page without a callback URL', () => {
    setup({ status: 'authenticated' })

    expect(mockReplace).toHaveBeenCalledWith('/')
  })

  it('should send a signed-in user to a same-origin callback URL', () => {
    setup({ status: 'authenticated', query: 'callbackUrl=%2Fdraft-list' })

    expect(mockReplace).toHaveBeenCalledWith('/draft-list')
  })

  it('should send a signed-in user home when the callback URL is on another origin', () => {
    setup({ status: 'authenticated', query: 'callbackUrl=https%3A%2F%2Fevil.example%2Fphish' })

    expect(mockReplace).toHaveBeenCalledWith('/')
  })

  it('should pass the same-origin callback path to sign-in', () => {
    setup({ query: `callbackUrl=${encodeURIComponent(`${window.location.origin}/draft-list`)}` })

    fireEvent.click(screen.getByRole('button', { name: 'Sign In With Yahoo' }))

    expect(signIn).toHaveBeenCalledWith('yahoo', { callbackUrl: '/draft-list' })
  })

  it('should not redirect while signed out', () => {
    setup()

    expect(mockReplace).not.toHaveBeenCalled()
  })
})
