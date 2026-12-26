import { render, screen, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import Home from '@/app/page'
import { getStoredSeason, getStoredTimePeriod } from '@/lib/season-state'
import { YahooApiError } from '@/lib/yahoo-fantasy'
import {
  createMockCurrentSeasonResult,
  mockUseCurrentSeason,
  mockUseUserInfo,
  mockSignIn,
  mockSignOut,
  setupAuthenticatedWithData,
  setupLoadingState,
  setupUnauthenticatedState,
  setupEmptyDataState,
  setupErrorState,
  createMockUserInfoResult,
} from '@/__tests__/utils/test-mocks'

// Alias for clearer test readability
const setupAuthenticatedMocks = setupAuthenticatedWithData

jest.mock('next-auth/react', () => ({
  useSession: jest.fn(),
  signIn: jest.fn(),
  signOut: jest.fn(),
}))

jest.mock('@/hooks/use-yahoo-fantasy', () => ({
  useUserInfo: jest.fn(),
  useCurrentSeason: jest.fn(),
  usePlayerPool: jest.fn(),
}))

jest.mock('@/lib/season-state', () => ({
  getStoredSeason: jest.fn(() => 'current'),
  saveSeason: jest.fn(),
  getStoredTimePeriod: jest.fn(() => 'full'),
  saveTimePeriod: jest.fn(),
  deriveStatType: jest.fn(() => 'season'),
}))

const mockPush = jest.fn()
jest.mock('next/navigation', () => ({
  useRouter: jest.fn(() => ({ push: mockPush, replace: jest.fn() })),
  usePathname: jest.fn(() => '/'),
}))

describe('Home Page', () => {
  let queryClient: QueryClient

  const renderWithProviders = () => {
    return render(
      <QueryClientProvider client={queryClient}>
        <Home />
      </QueryClientProvider>
    )
  }

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
        },
      },
    })
    jest.clearAllMocks()
  })

  it('should display loading state when not authenticated', () => {
    setupLoadingState()

    renderWithProviders()

    expect(screen.getByText('Loading...')).toBeInTheDocument()
  })

  it('should display user interface when authenticated and data is loaded', () => {
    setupAuthenticatedMocks()

    renderWithProviders()

    expect(screen.getByText(/Test User/)).toBeInTheDocument()
    expect(screen.getByText('Sign Out')).toBeInTheDocument()
    expect(screen.getByText('Mike Trout')).toBeInTheDocument()
    expect(screen.getByText('T')).toBeInTheDocument() // Avatar fallback
  })

  it('should render the app while user info is still loading, then show the name', () => {
    setupAuthenticatedMocks()
    mockUseUserInfo.mockReturnValue(createMockUserInfoResult({ data: undefined, isLoading: true }))

    const { rerender } = renderWithProviders()

    expect(screen.queryByText('Loading...')).not.toBeInTheDocument()
    expect(screen.getByText('Welcome, User')).toBeInTheDocument()
    expect(screen.getByText('Mike Trout')).toBeInTheDocument()

    mockUseUserInfo.mockReturnValue(createMockUserInfoResult())
    rerender(
      <QueryClientProvider client={queryClient}>
        <Home />
      </QueryClientProvider>
    )

    expect(screen.getByText('Welcome, Test User')).toBeInTheDocument()
  })

  it('should render the app when user info fails with a 4xx', () => {
    setupAuthenticatedMocks()
    mockUseUserInfo.mockReturnValue(createMockUserInfoResult({
      data: undefined,
      error: new YahooApiError(403, 'yahoo_error'),
    }))

    renderWithProviders()

    expect(screen.queryByText('Loading...')).not.toBeInTheDocument()
    expect(screen.getByText('Welcome, User')).toBeInTheDocument()
    expect(screen.getByText('Mike Trout')).toBeInTheDocument()
  })

  describe('season title', () => {
    const heading = () => screen.getByRole('heading', { level: 1, name: /Season/ })

    beforeEach(() => {
      setupAuthenticatedMocks()
    })

    afterEach(() => {
      jest.useRealTimers()
      jest.mocked(getStoredSeason).mockReturnValue('current')
      jest.mocked(getStoredTimePeriod).mockReturnValue('full')
    })

    it('should name the season Yahoo has, not the calendar year', () => {
      jest.useFakeTimers({ now: new Date(2027, 0, 2) })

      renderWithProviders()

      expect(heading()).toHaveTextContent(/^2026 Season$/)
    })

    it.each([
      ['last', 'full', '2025 Season'],
      ['current', 'lastmonth', '2026 Season (Last 30 Days)'],
      ['current', 'lastweek', '2026 Season (Last 7 Days)'],
    ] as const)('should show the %s season for the %s period as "%s"', (season, period, title) => {
      jest.mocked(getStoredSeason).mockReturnValue(season)
      jest.mocked(getStoredTimePeriod).mockReturnValue(period)

      renderWithProviders()

      expect(heading().textContent).toBe(title)
    })

    it.each([
      ['current', 'Current Season'],
      ['last', 'Last Season'],
    ] as const)('should not guess a year for the %s season before Yahoo answers', (season, title) => {
      jest.mocked(getStoredSeason).mockReturnValue(season)
      mockUseCurrentSeason.mockReturnValue(createMockCurrentSeasonResult({ data: undefined, isLoading: true } as Parameters<typeof createMockCurrentSeasonResult>[0]))

      renderWithProviders()

      expect(heading().textContent).toBe(title)
    })
  })

  it('should handle empty players data', () => {
    setupEmptyDataState()

    renderWithProviders()

    expect(screen.getByText('No results.')).toBeInTheDocument()
    expect(screen.queryByText("Couldn't load players from Yahoo.")).not.toBeInTheDocument()
  })

  it('should show the error state with a working retry when players fail to load', () => {
    const { refetch } = setupErrorState()

    renderWithProviders()

    expect(screen.getByText("Couldn't load players from Yahoo.")).toBeInTheDocument()
    expect(screen.queryByText('No results.')).not.toBeInTheDocument()
    expect(screen.queryByText(/Showing 0 players/)).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))

    expect(refetch).toHaveBeenCalled()
  })

  it('should handle missing user data with fallbacks', () => {
    setupEmptyDataState()
    mockUseUserInfo.mockReturnValue(createMockUserInfoResult({
      data: {
        fantasy_content: {
          users: [{
            user: [{}, { profile: {} }]
          }]
        }
      } as unknown as ReturnType<typeof createMockUserInfoResult>['data'],
    }))

    renderWithProviders()

    expect(screen.getByText('Welcome, User')).toBeInTheDocument()
    expect(screen.getByText('U')).toBeInTheDocument()
  })

  it('should handle sign-in button click when not authenticated', () => {
    setupUnauthenticatedState()

    renderWithProviders()

    const signInButton = screen.getByRole('button', { name: 'Sign In With Yahoo' })
    fireEvent.click(signInButton)

    expect(mockSignIn).toHaveBeenCalledWith('yahoo', { callbackUrl: '/' })
  })

  it('should handle sign-out button click when authenticated', () => {
    setupAuthenticatedMocks()

    renderWithProviders()

    const signOutButton = screen.getByRole('button', { name: /sign out/i })
    fireEvent.click(signOutButton)

    expect(mockSignOut).toHaveBeenCalledWith({ redirect: true, callbackUrl: "/" })
  })

  it('should navigate to home when Players button clicked', () => {
    setupAuthenticatedMocks()

    renderWithProviders()

    const playersButton = screen.getByRole('button', { name: /players/i })
    fireEvent.click(playersButton)

    expect(mockPush).toHaveBeenCalledWith('/')
  })

  it('should display filter buttons for user interaction', () => {
    setupAuthenticatedMocks()

    renderWithProviders()

    expect(screen.getByRole('radio', { name: 'Filter by All Batters' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Filter by All Pitchers' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Filter by C' })).toBeInTheDocument()
  })
}) 