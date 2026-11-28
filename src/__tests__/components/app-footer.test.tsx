import { render, screen } from '@testing-library/react'
import { AppFooter } from '@/components/app-footer'

describe('AppFooter', () => {
  beforeEach(() => {
    render(<AppFooter />)
  })

  it('attributes data to Yahoo Fantasy with a link that opens in a new tab', () => {
    const attribution = screen.getByRole('link', { name: /data provided by/i })

    expect(attribution).toHaveAttribute('href', 'https://sports.yahoo.com/fantasy/')
    expect(attribution).toHaveAttribute('target', '_blank')
    expect(attribution).toHaveAttribute('rel', 'noopener noreferrer')
    expect(attribution).toHaveAccessibleName('Data provided by Yahoo Fantasy')
  })

  it('renders the unaltered logo file cropped to the wordmark at a uniform scale', () => {
    const logo = screen.getByAltText('Yahoo Fantasy')
    const window = logo.parentElement as HTMLElement

    expect(logo.getAttribute('src')).toContain('yahoo-fantasy.svg')
    expect(logo).toHaveAttribute('width', logo.getAttribute('height'))
    expect(window).toHaveClass('overflow-hidden')
    expect(window.style.height).toBe('14px')
    expect(parseFloat(logo.style.left)).toBeLessThan(0)
    expect(parseFloat(logo.style.top)).toBeLessThan(0)
  })

  it('links to the privacy policy and terms of service', () => {
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy')
    expect(screen.getByRole('link', { name: 'Terms of Service' })).toHaveAttribute('href', '/terms')
  })
})
