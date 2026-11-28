import { render, screen } from '@testing-library/react'
import TermsOfServicePage, { metadata } from '@/app/terms/page'
import { APP_NAME, LEGAL_CONTACT_EMAIL, LEGAL_ENTITY } from '@/lib/constants'

describe('Terms of Service Page', () => {
  beforeEach(() => {
    render(<TermsOfServicePage />)
  })

  it('sets the page title', () => {
    expect(metadata.title).toBe(`Terms of Service | ${APP_NAME}`)
  })

  it('renders the title, last updated date, and operator', () => {
    expect(screen.getByRole('heading', { level: 1, name: 'Terms of Service' })).toBeInTheDocument()
    expect(screen.getByText(/^Last updated /)).toBeInTheDocument()
    expect(screen.getAllByText(new RegExp(LEGAL_ENTITY)).length).toBeGreaterThan(0)
  })

  it('renders every section', () => {
    const sections = [
      'What the app is',
      'Not affiliated with Yahoo',
      'Your account',
      'Acceptable use',
      'Availability',
      'No warranties',
      'Limitation of liability',
      'Indemnity',
      'Ending your use',
      'Governing law',
      'Changes to these terms',
      'Contact',
    ]

    sections.forEach((name) => {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument()
    })
  })

  it('links the contact email, the privacy policy, and back home', () => {
    expect(screen.getByRole('link', { name: LEGAL_CONTACT_EMAIL })).toHaveAttribute(
      'href',
      `mailto:${LEGAL_CONTACT_EMAIL}`
    )
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', '/privacy')
    expect(screen.getByRole('link', { name: new RegExp(`Back to ${APP_NAME}`) })).toHaveAttribute('href', '/')
  })
})
