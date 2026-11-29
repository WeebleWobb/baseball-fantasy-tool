import { render, screen } from '@testing-library/react'
import NotFound from '@/app/not-found'

describe('not-found page', () => {
  it('should show Page Not Found with a link back to Players', () => {
    render(<NotFound />)

    expect(screen.getByRole('heading', { name: 'Page Not Found' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Players' })).toHaveAttribute('href', '/')
  })
})
