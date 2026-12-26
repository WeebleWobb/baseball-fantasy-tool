import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import DraftListPage from '@/app/draft-list/page'
import { TooltipProvider } from '@/components/ui/tooltip'
import { setupAuthenticatedWithData } from '@/__tests__/utils/test-mocks'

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

jest.mock('next/navigation', () => ({
  useRouter: jest.fn(() => ({ push: jest.fn(), replace: jest.fn() })),
  usePathname: jest.fn(() => '/draft-list'),
}))

describe('Draft List Page', () => {
  const setup = () => {
    setupAuthenticatedWithData()
    return render(<DraftListPage />, { wrapper: TooltipProvider })
  }

  beforeEach(() => {
    localStorage.clear()
    jest.clearAllMocks()
  })

  it('should show the heading and subtitle', () => {
    setup()

    expect(screen.getByRole('heading', { name: 'Draft List Builder' })).toBeInTheDocument()
    expect(
      screen.getByText('Build your fantasy baseball draft list by adding players from the available pool')
    ).toBeInTheDocument()
  })

  it('should open the import sheet from the Import CSV button', async () => {
    setup()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Import CSV' }))

    expect(screen.getByRole('dialog', { name: 'Import Draft List' })).toBeInTheDocument()
  })
})
