/**
 * Fixture-mode generator: responses must pass the same Zod schemas the client uses
 */

import {
  FIXED_NAMES,
  FIXTURE_BATTER_COUNT,
  FIXTURE_PITCHER_COUNT,
  getFixtureResponse as getResponse,
} from '@/lib/dev-fixtures/yahoo-fixtures'
import { currentGameResponseSchema, gamesResponseSchema, playersResponseSchema, usersResponseSchema } from '@/lib/schemas'
import { BATTING_STAT_IDS, PITCHING_STAT_IDS } from '@/lib/constants'
import { playerMatchesFilter } from '@/lib/utils'
import type { PlayerFilterType } from '@/types/hooks'

type Position = 'B' | 'P'

const getFixtureResponse = (path: string, newestSeason = 2026) => getResponse(path, newestSeason)

const playersPath = (start: number, count: number, position: Position, suffix = '', gameKey = '469') =>
  `/game/${gameKey}/players;start=${start};count=${count};sort=AR;status=A;position=${position}/stats${suffix}`

interface ParsedPlayer {
  full: string
  position: string
  stats: Record<string, string>
}

// Read the fields the client reads, after the same schema parse
const parsePage = (path: string): ParsedPlayer[] => {
  const response = playersResponseSchema.parse(getFixtureResponse(path))
  const players = response.fantasy_content.game[1].players
  const parsed: ParsedPlayer[] = []

  for (const key of Object.keys(players)) {
    const entry = players[key]
    if (key === 'count' || typeof entry === 'number') continue

    const meta = Object.assign({}, ...entry.player[0].filter((item) => !Array.isArray(item))) as {
      name: { full: string }
      display_position: string
    }
    const stats: Record<string, string> = {}
    for (const { stat } of entry.player[1].player_stats?.stats ?? []) {
      stats[stat.stat_id] = String(stat.value)
    }
    parsed.push({ full: meta.name.full, position: meta.display_position, stats })
  }

  return parsed
}

const fullPool = (position: Position, total: number): ParsedPlayer[] => {
  const players: ParsedPlayer[] = []
  for (let start = 0; start < total; start += 25) {
    players.push(...parsePage(playersPath(start, 25, position)))
  }
  return players
}

describe('getFixtureResponse', () => {
  describe('profile', () => {
    it('should return a profile that passes usersResponseSchema with a fixture name', () => {
      const response = usersResponseSchema.parse(getFixtureResponse('/users;use_login=1/profile'))

      expect(JSON.stringify(response)).toContain('Fixture User')
    })
  })

  describe('games', () => {
    it.each([
      ['2026', '469'],
      ['2025', '458'],
    ])('should return game key for season %s', (season, gameKey) => {
      const response = gamesResponseSchema.parse(getFixtureResponse(`/games;game_codes=mlb;seasons=${season}`))
      const first = response.fantasy_content.games['0']

      expect(typeof first === 'object' && first.game[0].game_key).toBe(gameKey)
    })

    it('should return an empty games list for a season Yahoo has not added', () => {
      const response = gamesResponseSchema.parse(getFixtureResponse('/games;game_codes=mlb;seasons=2027'))

      expect(response.fantasy_content.games).toEqual({ count: 0 })
    })

    it.each([2025, 2026, 2030])('should serve players for the current game when the newest season is %i', (newestSeason) => {
      const response = currentGameResponseSchema.parse(getFixtureResponse('/game/mlb', newestSeason))
      const { season, game_key: gameKey } = response.fantasy_content.game[0]

      expect(season).toBe(String(newestSeason))
      expect(getFixtureResponse(playersPath(0, 25, 'B', '', gameKey), newestSeason)).not.toBeNull()
      expect(getFixtureResponse(playersPath(0, 25, 'B', '', gameKey), newestSeason - 1)).toBeNull()
    })
  })

  describe('players', () => {
    it('should return a page that passes playersResponseSchema', () => {
      expect(() => playersResponseSchema.parse(getFixtureResponse(playersPath(0, 25, 'B')))).not.toThrow()
      expect(() => playersResponseSchema.parse(getFixtureResponse(playersPath(0, 25, 'P')))).not.toThrow()
    })

    it('should be deterministic', () => {
      expect(getFixtureResponse(playersPath(50, 25, 'B'))).toEqual(getFixtureResponse(playersPath(50, 25, 'B')))
    })

    it('should slice [start, start + count)', () => {
      const firstPage = parsePage(playersPath(0, 25, 'B'))
      const overlap = parsePage(playersPath(20, 10, 'B'))

      expect(firstPage).toHaveLength(25)
      expect(overlap).toHaveLength(10)
      expect(overlap[0].full).toBe(firstPage[20].full)
    })

    it('should return a short last page and an empty page past the end', () => {
      expect(parsePage(playersPath(FIXTURE_BATTER_COUNT - 5, 25, 'B'))).toHaveLength(5)
      expect(parsePage(playersPath(FIXTURE_BATTER_COUNT, 25, 'B'))).toHaveLength(0)
    })

    it('should have the planned pool sizes with unique names', () => {
      const batters = fullPool('B', FIXTURE_BATTER_COUNT)
      const pitchers = fullPool('P', FIXTURE_PITCHER_COUNT)

      expect(batters).toHaveLength(FIXTURE_BATTER_COUNT)
      expect(pitchers).toHaveLength(FIXTURE_PITCHER_COUNT)
      expect(new Set([...batters, ...pitchers].map((p) => p.full)).size).toBe(FIXTURE_BATTER_COUNT + FIXTURE_PITCHER_COUNT)
    })

    it('should put the fixed names at their ranks', () => {
      const batters = fullPool('B', FIXTURE_BATTER_COUNT)

      expect(batters[0].full).toBe(FIXED_NAMES.topBatter)
      expect(batters[FIXTURE_BATTER_COUNT - 1].full).toBe(FIXED_NAMES.lastBatter)
      expect(parsePage(playersPath(0, 1, 'P'))[0].full).toBe(FIXED_NAMES.topPitcher)
    })

    it.each<[PlayerFilterType, Position]>([
      ['C', 'B'], ['1B', 'B'], ['2B', 'B'], ['SS', 'B'], ['3B', 'B'], ['OF', 'B'], ['Util', 'B'],
      ['SP', 'P'], ['RP', 'P'],
    ])('should have at least 10 players for the %s filter', (filter, position) => {
      const pool = fullPool(position, position === 'B' ? FIXTURE_BATTER_COUNT : FIXTURE_PITCHER_COUNT)

      expect(pool.filter((p) => playerMatchesFilter(p.position, filter)).length).toBeGreaterThanOrEqual(10)
    })

    it('should include every stat the tables read', () => {
      const [batter] = parsePage(playersPath(0, 1, 'B'))
      const [pitcher] = parsePage(playersPath(0, 1, 'P'))

      for (const id of Object.values(BATTING_STAT_IDS)) {
        expect(batter.stats[String(id)]).toMatch(/^\d+$/)
      }
      for (const id of Object.values(PITCHING_STAT_IDS)) {
        expect(pitcher.stats[String(id)]).toBeDefined()
      }
      expect(pitcher.stats[String(PITCHING_STAT_IDS.INNINGS_PITCHED)]).toMatch(/^\d+\.[0-2]$/)
      expect(pitcher.stats[String(PITCHING_STAT_IDS.ERA)]).toMatch(/^\d+\.\d{2}$/)
    })

    it('should scale counting stats down for shorter stat types', () => {
      const atBats = String(BATTING_STAT_IDS.AT_BATS)
      const season = Number(parsePage(playersPath(0, 1, 'B'))[0].stats[atBats])
      const explicitSeason = Number(parsePage(playersPath(0, 1, 'B', ';type=season'))[0].stats[atBats])
      const lastMonth = Number(parsePage(playersPath(0, 1, 'B', ';type=lastmonth'))[0].stats[atBats])
      const lastWeek = Number(parsePage(playersPath(0, 1, 'B', ';type=lastweek'))[0].stats[atBats])

      expect(explicitSeason).toBe(season)
      expect(lastMonth).toBeLessThan(season)
      expect(lastWeek).toBeLessThan(lastMonth)
    })

    it('should give last season different numbers', () => {
      const hits = String(BATTING_STAT_IDS.HITS)
      const current = parsePage(playersPath(0, 1, 'B'))[0]
      const last = parsePage(playersPath(0, 1, 'B', '', '458'))[0]

      expect(last.full).toBe(current.full)
      expect(last.stats[hits]).not.toBe(current.stats[hits])
    })

    it('should return null for an unknown game key', () => {
      expect(getFixtureResponse(playersPath(0, 25, 'B', '', '123'))).toBeNull()
    })
  })

  it('should return null for a path with no fixture', () => {
    expect(getFixtureResponse('/league/469.l.1/teams')).toBeNull()
  })
})
