import { isAllowedYahooEndpoint } from '@/lib/yahoo-endpoints'

describe('isAllowedYahooEndpoint', () => {
  it.each([
    '/users;use_login=1/profile',
    '/games;game_codes=mlb;seasons=2026',
    '/game/469/players;start=0;count=25;sort=AR;status=A;position=B/stats',
    '/game/469/players;start=50;count=1;sort=AR;status=A;position=P/stats;type=season',
    '/game/469/players;start=0;count=19;sort=AR;status=A;position=B/stats;type=lastweek',
    '/game/469/players;start=0;count=25;sort=AR;status=A;position=P/stats;type=lastmonth',
  ])('should allow %s', (endpoint) => {
    expect(isAllowedYahooEndpoint(endpoint)).toBe(true)
  })

  it.each([
    '',
    '/league/123/teams',
    '/users;use_login=1/profile/../x',
    '/users;use_login=1/games',
    '/games;game_codes=nfl;seasons=2026',
    '/games;game_codes=mlb;seasons=26',
    '/game/mlb/players;start=0;count=25;sort=AR;status=A;position=B/stats',
    '/game/469/players;start=0;count=26;sort=AR;status=A;position=B/stats',
    '/game/469/players;start=0;count=0;sort=AR;status=A;position=B/stats',
    '/game/469/players;start=0;count=25;sort=AR;status=A;position=C/stats',
    '/game/469/players;start=0;count=25;sort=AR;status=A;position=B/stats;type=date',
    '/game/469/players;start=0;count=25;sort=AR;status=A;position=B/stats?x=1',
  ])('should reject %s', (endpoint) => {
    expect(isAllowedYahooEndpoint(endpoint)).toBe(false)
  })
})
