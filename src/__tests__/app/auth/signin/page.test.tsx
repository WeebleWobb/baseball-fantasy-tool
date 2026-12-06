import { render, screen } from '@testing-library/react'
import { useSession } from 'next-auth/react'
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

    expect(screen.getByRole('button', { name: 'Sign in with Yahoo' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('should show the error NextAuth passes in the query string', () => {
    setup({ query: 'error=OAuthCallback&callbackUrl=%2F' })

    expect(screen.getByRole('alert')).toHaveTextContent("Yahoo sign-in was canceled or didn't finish. Try again.")
  })

  it('should send a signed-in user to the home page', () => {
    setup({ status: 'authenticated' })

    expect(mockReplace).toHaveBeenCalledWith('/')
  })

  it('should not redirect while signed out', () => {
    setup()

    expect(mockReplace).not.toHaveBeenCalled()
  })
})
