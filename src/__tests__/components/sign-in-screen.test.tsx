import { render, screen, fireEvent } from '@testing-library/react'
import { signIn } from 'next-auth/react'
import { SignInScreen } from '@/components/sign-in-screen'

jest.mock('next-auth/react', () => ({
  signIn: jest.fn(),
}))

describe('SignInScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('should render the sign-in prompt without an error', () => {
    render(<SignInScreen />)

    expect(screen.getByText('Please sign in with your Yahoo account to get started.')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('should start Yahoo sign-in from client JS when the button is clicked', () => {
    render(<SignInScreen />)

    fireEvent.click(screen.getByRole('button', { name: 'Sign In With Yahoo' }))

    expect(signIn).toHaveBeenCalledWith('yahoo', { callbackUrl: '/' })
  })

  it('should return to the given callback path after sign-in', () => {
    render(<SignInScreen callbackUrl="/draft-list" />)

    fireEvent.click(screen.getByRole('button', { name: 'Sign In With Yahoo' }))

    expect(signIn).toHaveBeenCalledWith('yahoo', { callbackUrl: '/draft-list' })
  })

  it.each(['toString', 'constructor', '__proto__', 'hasOwnProperty'])(
    'should show the generic message for the Object.prototype key %s',
    (error) => {
      render(<SignInScreen error={error} />)

      expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong while signing in. Try again.')
    }
  )

  it.each([
    ['OAuthSignin', "We couldn't start Yahoo sign-in. Try again."],
    ['OAuthCallback', "Yahoo sign-in was canceled or didn't finish. Try again."],
    ['Callback', "Yahoo sign-in was canceled or didn't finish. Try again."],
    ['SessionRequired', 'Sign in to continue.'],
  ])('should explain the %s error', (error, message) => {
    render(<SignInScreen error={error} />)

    expect(screen.getByRole('alert')).toHaveTextContent(message)
  })

  it('should show a generic message for an unknown error code without echoing it', () => {
    render(<SignInScreen error="<script>alert(1)</script>" />)

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong while signing in. Try again.')
    expect(alert).not.toHaveTextContent('script')
  })
})
