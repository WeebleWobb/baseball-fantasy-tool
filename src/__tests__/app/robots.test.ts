import robots from '@/app/robots'

describe('robots', () => {
  it('disallows all crawling before public release', () => {
    expect(robots()).toEqual({ rules: { userAgent: '*', disallow: '/' } })
  })
})
