import { toSameOriginPath } from '@/lib/callback-url'

const ORIGIN = 'https://localhost:3000'

describe('toSameOriginPath', () => {
  it.each([
    [null, '/'],
    ['', '/'],
    ['/draft-list', '/draft-list'],
    ['/draft-list?tab=2#top', '/draft-list?tab=2#top'],
    [`${ORIGIN}`, '/'],
    [`${ORIGIN}/draft-list`, '/draft-list'],
  ])('should keep same-origin callback %p as %p', (callbackUrl, expected) => {
    expect(toSameOriginPath(callbackUrl, ORIGIN)).toBe(expected)
  })

  it.each([
    'https://evil.example/phish',
    '//evil.example/phish',
    'http://localhost:3000/draft-list',
    'javascript:alert(1)',
    'https://localhost:3000.evil.example/',
    `${ORIGIN}//evil.example/phish`,
    `${ORIGIN}/\\evil.example/phish`,
  ])('should reject %p', (callbackUrl) => {
    expect(toSameOriginPath(callbackUrl, ORIGIN)).toBe('/')
  })

  it('should fall back to / when the URL cannot be parsed', () => {
    expect(toSameOriginPath('/draft-list', 'not an origin')).toBe('/')
  })
})
