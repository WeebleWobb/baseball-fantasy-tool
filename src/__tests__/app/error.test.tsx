import { render, screen, fireEvent } from '@testing-library/react'
import ErrorPage from '@/app/error'

describe('error page', () => {
  it('should show the error heading and retry on Try Again', () => {
    const retry = jest.fn()
    render(<ErrorPage error={new Error('boom')} retry={retry} />)

    expect(screen.getByRole('heading', { name: 'Something Went Wrong' })).toBeInTheDocument()
    expect(screen.getByText(/unexpected error stopped this page/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Try Again' }))

    expect(retry).toHaveBeenCalledTimes(1)
  })
})
