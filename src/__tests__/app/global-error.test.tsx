import { render, screen, fireEvent } from '@testing-library/react'
import GlobalError from '@/app/global-error'

describe('global-error page', () => {
  it('should show the error heading and retry on Try Again', () => {
    const retry = jest.fn()
    // global-error renders its own <html>, so it mounts on the document itself
    render(<GlobalError error={new Error('boom')} retry={retry} />, { container: document })

    expect(screen.getByRole('heading', { name: 'Something Went Wrong' })).toBeInTheDocument()
    expect(screen.getByText(/unexpected error stopped this page/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))

    expect(retry).toHaveBeenCalledTimes(1)
  })
})
