import { render, screen } from '@testing-library/react'
import PrivacyPolicyPage, { metadata } from '@/app/privacy/page'
import { APP_NAME, LEGAL_CONTACT_EMAIL, LEGAL_ENTITY } from '@/lib/constants'

describe('Privacy Policy Page', () => {
  beforeEach(() => {
    render(<PrivacyPolicyPage />)
  })

  it('sets the page title', () => {
    expect(metadata.title).toBe(`Privacy Policy | ${APP_NAME}`)
  })

  it('renders the title, last updated date, and operator', () => {
    expect(screen.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeInTheDocument()
    expect(screen.getByText(/^Last updated /)).toBeInTheDocument()
    expect(screen.getAllByText(new RegExp(LEGAL_ENTITY)).length).toBeGreaterThan(0)
  })

  it('renders every section', () => {
    const sections = [
      'Signing in with Yahoo',
      'Information we handle',
      'Where it is stored and for how long',
      'Sharing',
      'Cookies',
      'Your choices',
      'Children',
      'Changes to this policy',
      'Contact',
    ]

    sections.forEach((name) => {
      expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument()
    })
  })

  it('links the contact email, the terms, and back home', () => {
    expect(screen.getByRole('link', { name: LEGAL_CONTACT_EMAIL })).toHaveAttribute(
      'href',
      `mailto:${LEGAL_CONTACT_EMAIL}`
    )
    expect(screen.getByRole('link', { name: 'Terms of Service' })).toHaveAttribute('href', '/terms')
    expect(screen.getByRole('link', { name: new RegExp(`Back to ${APP_NAME}`) })).toHaveAttribute('href', '/')
  })
})
