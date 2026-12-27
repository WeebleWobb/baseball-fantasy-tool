import { render, screen, fireEvent } from '@testing-library/react'
import '@testing-library/jest-dom'
import { DataTable } from '@/components/players-table/data-table'
import { columns } from '@/components/players-table/columns'
import { 
  mockPlayersWithRank,
  mockMalformedPlayer,
  mockNoAtBatsPlayer
} from '@/__tests__/utils/test-fixtures'

describe('DataTable Integration', () => {
  const setup = (data = mockPlayersWithRank, props = {}) => {
    return render(<DataTable columns={columns} data={data} {...props} />)
  }

  it('should display player data correctly', () => {
    setup()

    // Check key player information is displayed
    expect(screen.getByText('Mike Trout')).toBeInTheDocument()
    expect(screen.getByText('Mookie Betts')).toBeInTheDocument()
    expect(screen.getByText('LAA')).toBeInTheDocument()
    expect(screen.getByText('LAD')).toBeInTheDocument()
    expect(screen.getByText('OF')).toBeInTheDocument()

    // Check stats are displayed
    expect(screen.getByText('150')).toBeInTheDocument() // Hits
    expect(screen.getByText('35')).toBeInTheDocument()  // Home Runs
    expect(screen.getByText('100')).toBeInTheDocument() // RBI
    
    // Check H/AB format (hits/at-bats with slash)
    const slashes = screen.getAllByText('/')
    expect(slashes.length).toBeGreaterThan(0)
  })

  it('should handle sorting interaction', () => {
    setup()

    // Verify sorting functionality works (user can click headers)
    const nameHeader = screen.getByText('Name')
    expect(nameHeader.closest('button')).toBeInTheDocument()
    
    // Test actual sorting behavior
    fireEvent.click(nameHeader)
    
    // Basic verification that sorting occurred (table still renders)
    expect(screen.getByText('Mike Trout')).toBeInTheDocument()
  })

  it('should handle empty data gracefully', () => {
    setup([])

    expect(screen.getByText('Name')).toBeInTheDocument() // Headers still show
    expect(screen.getByText('No results.')).toBeInTheDocument() // Empty state
    expect(screen.queryByText(/Search covers/)).not.toBeInTheDocument()
  })

  it('should explain the player limit when a search finds nobody', () => {
    setup([], { searchTerm: 'Deep Bench' })

    expect(screen.getByText('Search covers the top 500 batters and 400 pitchers.')).toBeInTheDocument()
  })

  describe('error state', () => {
    it('should show the load error with a Try Again button instead of No results', () => {
      const onRetry = jest.fn()
      setup([], { error: new Error('Forbidden'), onRetry })

      expect(screen.getByText("Couldn't load players from Yahoo.")).toBeInTheDocument()
      expect(screen.queryByText('No results.')).not.toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))

      expect(onRetry).toHaveBeenCalledTimes(1)
    })

    it('should explain being offline without a retry button', () => {
      setup([], { isOffline: true, onRetry: jest.fn() })

      expect(screen.getByRole('alert')).toHaveTextContent("You're offline. Players will load when you reconnect.")
      expect(screen.queryByText('No results.')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Try Again' })).not.toBeInTheDocument()
    })

    it('should show the loading skeleton rather than the error while retrying', () => {
      setup([], { error: new Error('Forbidden'), onRetry: jest.fn(), isLoading: true })

      expect(screen.queryByText("Couldn't load players from Yahoo.")).not.toBeInTheDocument()
    })
  })

  it('should handle malformed and missing data', () => {
    setup([mockMalformedPlayer, mockNoAtBatsPlayer])

    // Should display players even with bad data
    expect(screen.getByText('Bad Player')).toBeInTheDocument()
    expect(screen.getByText('Zero AB')).toBeInTheDocument()
    
    // Should handle missing stats by showing zeros
    const zeros = screen.getAllByText('0')
    expect(zeros.length).toBeGreaterThan(0)
    
    // Should handle division by zero (10/0)
    expect(screen.getByText('10')).toBeInTheDocument()
  })

  it('should handle search input interactions', () => {
    const mockOnSearchChange = jest.fn()
    
    setup(mockPlayersWithRank, {
      searchTerm: "",
      onSearchChange: mockOnSearchChange
    })

    // Find the search input
    const searchInput = screen.getByRole('textbox', { name: 'Search Player' })
    expect(searchInput).toHaveAttribute('name', 'player-search')
    expect(searchInput).toHaveValue("")

    // Test search input interaction with player name
    fireEvent.change(searchInput, { target: { value: 'Mike' } })
    expect(mockOnSearchChange).toHaveBeenCalledWith('Mike')

    // Test search with last name
    fireEvent.change(searchInput, { target: { value: 'Trout' } })
    expect(mockOnSearchChange).toHaveBeenCalledWith('Trout')

    // Verify the callback was called correctly
    expect(mockOnSearchChange).toHaveBeenCalledTimes(2)
  })

}) 