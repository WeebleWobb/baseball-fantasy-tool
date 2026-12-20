import { render, screen, fireEvent } from '@testing-library/react'
import { signOut } from 'next-auth/react'
import { AppHeader } from '@/components/app-header'

jest.mock('next-auth/react', () => ({
  signOut: jest.fn(),
}))

const mockPush = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: jest.fn(() => ({ push: mockPush })),
  usePathname: jest.fn(() => '/'),
}))

describe('AppHeader', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  describe('navigation', () => {
    it.each([
      ['Players', '/'],
      ['Draft List', '/draft-list'],
    ])('should go to %s', (label, path) => {
      render(<AppHeader userProfile={{}} />)

      fireEvent.click(screen.getByRole('button', { name: label }))

      expect(mockPush).toHaveBeenCalledWith(path)
    })

    it('should sign out and return home', () => {
      render(<AppHeader userProfile={{}} />)

      fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }))

      expect(signOut).toHaveBeenCalledWith({ redirect: true, callbackUrl: '/' })
    })
  })

  describe('Profile button', () => {
    it('should link to the Yahoo profile in a new tab', () => {
      render(<AppHeader userProfile={{ displayName: 'Test User', profileUrl: 'https://baseball.fantasysports.yahoo.com/profile' }} />)

      const link = screen.getByRole('link', { name: 'Profile' })
      expect(link).toHaveAttribute('href', 'https://baseball.fantasysports.yahoo.com/profile')
      expect(link).toHaveAttribute('target', '_blank')
    })

    it.each([
      ['missing', undefined],
      ['empty', ''],
      ['not a URL', 'not a url'],
      ['relative', '/profile'],
      ['http', 'http://profiles.sports.yahoo.com/user/X'],
      ['a data URL', 'data:text/html,<b>x</b>'],
      ['a javascript URL', 'javascript:alert(1)'],
    ])('should be hidden when the profile link is %s', (_, profileUrl) => {
      render(<AppHeader userProfile={{ displayName: 'Test User', profileUrl }} />)

      expect(screen.queryByRole('link', { name: 'Profile' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Profile' })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Sign Out' })).toBeInTheDocument()
    })
  })

  describe('avatar fallback', () => {
    it.each([
      ['a letter', 'test user', 'T'],
      ['an emoji', '🔥 Hot Corner', '🔥'],
      ['a flag', '🇺🇸 Team USA', '🇺🇸'],
      ['a joined emoji', '👩‍💻 Coder', '👩‍💻'],
    ])('should show the whole first character when the name starts with %s', (_, displayName, expected) => {
      render(<AppHeader userProfile={{ displayName }} />)

      expect(screen.getByText(expected)).toBeInTheDocument()
    })

    describe('without Intl.Segmenter', () => {
      const originalSegmenter = Intl.Segmenter

      beforeEach(() => {
        // Firefox before 125
        Object.defineProperty(Intl, 'Segmenter', { value: undefined, configurable: true, writable: true })
      })

      afterEach(() => {
        Object.defineProperty(Intl, 'Segmenter', { value: originalSegmenter, configurable: true, writable: true })
      })

      it.each([
        ['a letter', 'test user', 'T'],
        ['an emoji', '🔥 Hot Corner', '🔥'],
      ])('should still render and show the first character when the name starts with %s', (_, displayName, expected) => {
        render(<AppHeader userProfile={{ displayName }} />)

        expect(screen.getByText(expected)).toBeInTheDocument()
        expect(screen.getByText(`Welcome, ${displayName}`)).toBeInTheDocument()
      })
    })

    it('should show "U" without a display name', () => {
      render(<AppHeader userProfile={{}} />)

      expect(screen.getByText('U')).toBeInTheDocument()
      expect(screen.getByText('Welcome, User')).toBeInTheDocument()
    })
  })
})
