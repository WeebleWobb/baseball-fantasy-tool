import { readLegalDoc, renderLegalDoc, type LegalDoc } from '@/lib/legal-docs'
import { LEGAL_CONTACT_EMAIL, LEGAL_ENTITY } from '@/lib/constants'

const docs: LegalDoc[] = ['privacy-policy', 'terms-of-service']

describe('legal docs', () => {
  it.each(docs)('%s names the operator and contact email from constants', (doc) => {
    const markdown = readLegalDoc(doc)

    expect(markdown).toContain(LEGAL_ENTITY)
    expect(markdown).toContain(`[${LEGAL_CONTACT_EMAIL}](mailto:${LEGAL_CONTACT_EMAIL})`)
  })

  it('keeps cross-links as relative .md paths so they work on GitHub', () => {
    expect(readLegalDoc('privacy-policy')).toContain('](terms-of-service.md)')
    expect(readLegalDoc('terms-of-service')).toContain('](privacy-policy.md)')
  })

  it('points cross-links at the app routes when rendered', () => {
    expect(renderLegalDoc('privacy-policy')).toContain('href="/terms"')
    expect(renderLegalDoc('terms-of-service')).toContain('href="/privacy"')
    expect(renderLegalDoc('privacy-policy')).not.toContain('.md"')
  })
})
