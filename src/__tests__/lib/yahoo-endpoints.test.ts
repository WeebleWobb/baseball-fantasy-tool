import { toAllowedYahooPath } from '@/lib/yahoo-endpoints'

describe('toAllowedYahooPath', () => {
  it.each([
    '/users;use_login=1/profile',
    '/game/mlb',
    '/games;game_codes=mlb;seasons=2026',
    '/game/469/players;start=0;count=25;sort=AR;status=A;position=B/stats',
    '/game/469/players;start=50;count=1;sort=AR;status=A;position=P/stats;type=season',
    '/game/469/players;start=0;count=19;sort=AR;status=A;position=B/stats;type=lastweek',
    '/game/469/players;start=0;count=25;sort=AR;status=A;position=P/stats;type=lastmonth',
  ])('should allow %s unchanged', (endpoint) => {
    expect(toAllowedYahooPath(endpoint)).toBe(endpoint)
  })

  it('should rebuild numbers in canonical form', () => {
    expect(toAllowedYahooPath('/game/0469/players;start=025;count=5;sort=AR;status=A;position=B/stats')).toBe(
      '/game/469/players;start=25;count=5;sort=AR;status=A;position=B/stats'
    )
  })

  it.each([
    '',
    '/league/123/teams',
    '/users;use_login=1/profile/../x',
    '/users;use_login=1/games',
    '/game/nfl',
    '/game/mlb/',
    '/game/mlb/leagues',
    '/game/mlb;out=players',
    '/games;game_codes=nfl;seasons=2026',
    '/games;game_codes=mlb;seasons=26',
    '/game/mlb/players;start=0;count=25;sort=AR;status=A;position=B/stats',
    '/game/1234567/players;start=0;count=25;sort=AR;status=A;position=B/stats',
    '/game/469/players;start=12345;count=25;sort=AR;status=A;position=B/stats',
    '/game/469/players;start=0;count=26;sort=AR;status=A;position=B/stats',
    '/game/469/players;start=0;count=0;sort=AR;status=A;position=B/stats',
    '/game/469/players;start=0;count=25;sort=AR;status=A;position=C/stats',
    '/game/469/players;start=0;count=25;sort=AR;status=A;position=B/stats;type=date',
    '/game/469/players;start=0;count=25;sort=AR;status=A;position=B/stats?x=1',
  ])('should reject %s', (endpoint) => {
    expect(toAllowedYahooPath(endpoint)).toBeNull()
  })
})
