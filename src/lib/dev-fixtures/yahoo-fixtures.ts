/**
 * Generated Yahoo Fantasy responses for local development (fixture mode).
 *
 * Every name, team, and stat here is made up and deterministic, so no real
 * Yahoo data is committed and runs are repeatable. Response shapes match the
 * real API (see src/__tests__/fixtures/yahoo-responses.json) closely enough to
 * pass the client's Zod schemas. Only /api/yahoo uses this, and only in
 * development with YAHOO_FIXTURES=1.
 */
import { BATTING_STAT_IDS, PITCHING_STAT_IDS } from '@/lib/constants';

export const FIXTURE_BATTER_COUNT = 600;
export const FIXTURE_PITCHER_COUNT = 450;

// Made-up keys for any year, built around Yahoo's real 2026 (469) and 2025 (458) keys
const KEY_ANCHOR = { season: 2026, gameKey: 469, step: 11 } as const;

// Batter rank 1, pitcher rank 1, and the last batter (outside plan 03's 500 cap)
export const FIXED_NAMES = {
  topBatter: 'Fixture Slugger',
  topPitcher: 'Fixture Ace',
  lastBatter: 'Deep Bench',
} as const;

const FIRST_NAMES = [
  'Alden', 'Bram', 'Cass', 'Dario', 'Emmett', 'Fennel', 'Gus', 'Hollis', 'Ivo', 'Jory',
  'Kip', 'Lars', 'Milo', 'Nils', 'Otto', 'Pell', 'Quin', 'Rafe', 'Silas', 'Tobin',
  'Ulric', 'Vance', 'Wade', 'Xan', 'Yates', 'Zeke', 'Arlo', 'Boone', 'Cyrus', 'Dex',
  'Ezra', 'Flint', 'Griff', 'Hux', 'Ike',
];

// Invented surnames so generated players never collide with real ones
const LAST_NAMES = [
  'Ashgrove', 'Brambleton', 'Cobblewick', 'Dunmoor', 'Elderquist', 'Fernhollow', 'Glimmerby', 'Hartwhistle',
  'Ironvale', 'Juniperton', 'Kettlebrook', 'Larkspurr', 'Mossborough', 'Nettlecombe', 'Oakhurstly', 'Pebblestone',
  'Quillfeather', 'Rookhaven', 'Saltmarsh', 'Thistledown', 'Umberfield', 'Vexmoor', 'Willowmere', 'Yarrowby',
  'Zephyrine', 'Applethwaite', 'Birchenshaw', 'Cindervale', 'Driftmoor', 'Emberlane', 'Foxenby', 'Gorsewood',
];

const TEAMS = ['ANV', 'BRM', 'CDR', 'DUN', 'ELM', 'FRN', 'GLN', 'HVN', 'IRN', 'JNP', 'KST', 'LNX', 'MRS', 'NWT', 'ORC', 'PNE'];

// Weighted so every batter filter (C, 1B, 2B, SS, 3B, OF, Util) has players
const BATTER_POSITIONS = [
  'C', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'OF',
  '1B,OF', '2B,SS', '3B,SS', '1B,3B', 'C,1B', '2B,OF', 'Util',
];
const PITCHER_POSITIONS = ['SP', 'SP', 'SP', 'RP', 'RP', 'SP,RP'];

// Shorter windows show proportionally smaller counting stats
const STAT_TYPE_SCALE: Record<string, number> = { season: 1, lastmonth: 0.18, lastweek: 0.045 };
// Earlier seasons' numbers differ a little so switching seasons is visible
const EARLIER_SEASON_SCALE = 0.92;

type StatType = 'season' | 'lastmonth' | 'lastweek';

interface FixturePlayer {
  id: number;
  first: string;
  last: string;
  team: string;
  position: string;
  type: 'B' | 'P';
  // Season counting stats before scaling, keyed by stat ID
  base: Record<number, number>;
}

/** mulberry32: small seeded PRNG, good enough for fake stats */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function between(random: () => number, min: number, max: number): number {
  return Math.round(min + random() * (max - min));
}

function pick<T>(random: () => number, items: readonly T[]): T {
  return items[Math.floor(random() * items.length)];
}

function batterBase(random: () => number, quality: number): Record<number, number> {
  const atBats = between(random, 250, 400) + Math.round(quality * 250);
  const hits = Math.round(atBats * (0.21 + random() * 0.05 + quality * 0.06));
  const doubles = Math.round(hits * (0.15 + random() * 0.1));
  const triples = between(random, 0, 6);
  const homeRuns = Math.round(hits * (0.05 + random() * 0.08 + quality * 0.08));
  return {
    [BATTING_STAT_IDS.AT_BATS]: atBats,
    [BATTING_STAT_IDS.HITS]: hits,
    [BATTING_STAT_IDS.DOUBLES]: doubles,
    [BATTING_STAT_IDS.TRIPLES]: triples,
    [BATTING_STAT_IDS.HOME_RUNS]: homeRuns,
    [BATTING_STAT_IDS.SINGLES]: Math.max(hits - doubles - triples - homeRuns, 0),
    [BATTING_STAT_IDS.RUNS]: Math.round(hits * (0.45 + random() * 0.2)),
    [BATTING_STAT_IDS.RBI]: Math.round(hits * (0.4 + random() * 0.2) + homeRuns),
    [BATTING_STAT_IDS.STOLEN_BASES]: between(random, 0, 12) + Math.round(random() * quality * 30),
    [BATTING_STAT_IDS.WALKS]: Math.round(atBats * (0.06 + random() * 0.07)),
    [BATTING_STAT_IDS.HIT_BY_PITCH]: between(random, 0, 12),
  };
}

function pitcherBase(random: () => number, quality: number, position: string): Record<number, number> {
  const starter = position.startsWith('SP');
  const outs = starter ? between(random, 240, 420) + Math.round(quality * 180) : between(random, 120, 220);
  const innings = outs / 3;
  const era = 5.4 - quality * 2.4 - random() * 0.8;
  return {
    [PITCHING_STAT_IDS.OUTS]: outs,
    [PITCHING_STAT_IDS.EARNED_RUNS]: Math.round((era * innings) / 9),
    [PITCHING_STAT_IDS.HITS_ALLOWED]: Math.round(innings * (0.75 + random() * 0.3)),
    [PITCHING_STAT_IDS.WALKS_ALLOWED]: Math.round(innings * (0.25 + random() * 0.15)),
    [PITCHING_STAT_IDS.HIT_BY_PITCH_ALLOWED]: between(random, 0, 10),
    [PITCHING_STAT_IDS.STRIKEOUTS]: Math.round(innings * (0.8 + random() * 0.4 + quality * 0.3)),
    [PITCHING_STAT_IDS.WINS]: starter ? between(random, 3, 10) + Math.round(quality * 8) : between(random, 0, 6),
    [PITCHING_STAT_IDS.SAVES]: starter ? 0 : Math.round(random() * random() * 40),
    [PITCHING_STAT_IDS.BLOWN_SAVES]: starter ? 0 : between(random, 0, 6),
  };
}

function buildPool(): { batters: FixturePlayer[]; pitchers: FixturePlayer[] } {
  const random = createRandom(2026);

  // Every first/last pairing once, shuffled, so names are unique
  const names: Array<[string, string]> = [];
  for (const first of FIRST_NAMES) {
    for (const last of LAST_NAMES) {
      names.push([first, last]);
    }
  }
  for (let i = names.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [names[i], names[j]] = [names[j], names[i]];
  }

  const make = (index: number, type: 'B' | 'P', count: number, idBase: number): FixturePlayer => {
    // Higher-ranked players get better stats, with noise
    const quality = 1 - index / count;
    const [first, last] = names[idBase - 90000];
    const position = pick(random, type === 'B' ? BATTER_POSITIONS : PITCHER_POSITIONS);
    return {
      id: idBase,
      first,
      last,
      team: pick(random, TEAMS),
      position,
      type,
      base: type === 'B' ? batterBase(random, quality) : pitcherBase(random, quality, position),
    };
  };

  const batters = Array.from({ length: FIXTURE_BATTER_COUNT }, (_, i) => make(i, 'B', FIXTURE_BATTER_COUNT, 90000 + i));
  const pitchers = Array.from({ length: FIXTURE_PITCHER_COUNT }, (_, i) =>
    make(i, 'P', FIXTURE_PITCHER_COUNT, 90000 + FIXTURE_BATTER_COUNT + i)
  );

  const rename = (player: FixturePlayer, full: string) => {
    const [first, last] = full.split(' ');
    player.first = first;
    player.last = last;
  };
  rename(batters[0], FIXED_NAMES.topBatter);
  rename(pitchers[0], FIXED_NAMES.topPitcher);
  rename(batters[FIXTURE_BATTER_COUNT - 1], FIXED_NAMES.lastBatter);

  return { batters, pitchers };
}

let pool: ReturnType<typeof buildPool> | null = null;

function getPool() {
  pool ??= buildPool();
  return pool;
}

function formatInnings(outs: number): string {
  return `${Math.floor(outs / 3)}.${outs % 3}`;
}

function statsFor(player: FixturePlayer, scale: number): Array<{ stat: { stat_id: string; value: string } }> {
  const scaled: Record<number, number> = {};
  const values: Record<number, string> = {};
  for (const [id, value] of Object.entries(player.base)) {
    scaled[Number(id)] = Math.round(value * scale);
    values[Number(id)] = String(scaled[Number(id)]);
  }

  // Innings and rate stats derive from the scaled counts so they stay consistent.
  // The smallest pool (120 outs) still scales to 5 outs for lastweek, so innings > 0.
  if (player.type === 'P') {
    const outs = scaled[PITCHING_STAT_IDS.OUTS];
    const innings = outs / 3;
    const rate = (total: number) => (total / innings).toFixed(2);
    values[PITCHING_STAT_IDS.INNINGS_PITCHED] = formatInnings(outs);
    values[PITCHING_STAT_IDS.ERA] = rate(scaled[PITCHING_STAT_IDS.EARNED_RUNS] * 9);
    values[PITCHING_STAT_IDS.WHIP] = rate(scaled[PITCHING_STAT_IDS.HITS_ALLOWED] + scaled[PITCHING_STAT_IDS.WALKS_ALLOWED]);
  }

  return Object.entries(values).map(([id, value]) => ({ stat: { stat_id: id, value } }));
}

function playerEntry(player: FixturePlayer, gameKey: string, season: string, statType: StatType, isNewest: boolean) {
  const positions = player.position.split(',');
  const eligible = player.type === 'B' && !positions.includes('Util') ? [...positions, 'Util'] : positions;
  const scale = STAT_TYPE_SCALE[statType] * (isNewest ? 1 : EARLIER_SEASON_SCALE);

  return {
    player: [
      [
        { player_key: `${gameKey}.p.${player.id}` },
        { player_id: String(player.id) },
        {
          name: {
            full: `${player.first} ${player.last}`,
            first: player.first,
            last: player.last,
            ascii_first: player.first,
            ascii_last: player.last,
          },
        },
        { editorial_team_abbr: player.team },
        { display_position: player.position },
        { position_type: player.type },
        [],
        { eligible_positions: eligible.map((position) => ({ position })) },
      ],
      {
        player_stats: {
          '0': { coverage_type: statType, season },
          stats: statsFor(player, scale),
        },
      },
    ],
  };
}

function gameInfo(gameKey: string, season: string) {
  return {
    game_key: gameKey,
    game_id: gameKey,
    name: 'Baseball',
    code: 'mlb',
    type: 'full',
    url: '',
    season,
    is_registration_over: 0,
    is_game_over: 0,
    is_offseason: 0,
  };
}

function gameKeyForSeason(season: number): string {
  return String(KEY_ANCHOR.gameKey + (season - KEY_ANCHOR.season) * KEY_ANCHOR.step);
}

function seasonForGameKey(gameKey: string): number | undefined {
  const season = KEY_ANCHOR.season + (Number(gameKey) - KEY_ANCHOR.gameKey) / KEY_ANCHOR.step;
  return Number.isInteger(season) ? season : undefined;
}

function currentGameResponse(newestSeason: number) {
  return { fantasy_content: { game: [gameInfo(gameKeyForSeason(newestSeason), String(newestSeason))] } };
}

function profileResponse() {
  return {
    fantasy_content: {
      users: {
        '0': {
          user: [
            { guid: 'fixture-user' },
            { profile: { display_name: 'Fixture User', fantasy_profile_url: '', image_url: '' } },
          ],
        },
        count: 1,
      },
    },
  };
}

function gamesResponse(season: string, newestSeason: number) {
  const exists = Number(season) <= newestSeason;
  const games = exists ? { '0': { game: [gameInfo(gameKeyForSeason(Number(season)), season)] }, count: 1 } : { count: 0 };
  return { fantasy_content: { games } };
}

function playersResponse(gameKey: string, start: number, count: number, position: 'B' | 'P', statType: StatType, newestSeason: number) {
  const seasonYear = seasonForGameKey(gameKey);
  if (seasonYear === undefined || seasonYear > newestSeason) return null;
  const season = String(seasonYear);

  const { batters, pitchers } = getPool();
  const page = (position === 'P' ? pitchers : batters).slice(start, start + count);

  const players: Record<string, unknown> = { count: page.length };
  page.forEach((player, index) => {
    players[String(index)] = playerEntry(player, gameKey, season, statType, seasonYear === newestSeason);
  });

  return { fantasy_content: { game: [gameInfo(gameKey, season), { players }] } };
}

const GAMES_PATH = /^\/games;game_codes=mlb;seasons=(\d{4})$/;
const PLAYERS_PATH =
  /^\/game\/(\d+)\/players;start=(\d+);count=(\d+);sort=AR;status=A;position=(B|P)\/stats(?:;type=(season|lastweek|lastmonth))?$/;

/**
 * A generated response for a canonical path from toAllowedYahooPath, or null
 * when there is no fixture for it (an unknown game key, say). `newestSeason` is
 * the newest one Yahoo has; later seasons don't exist.
 */
export function getFixtureResponse(path: string, newestSeason: number): unknown {
  if (path === '/users;use_login=1/profile') {
    return profileResponse();
  }

  if (path === '/game/mlb') {
    return currentGameResponse(newestSeason);
  }

  const games = GAMES_PATH.exec(path);
  if (games) {
    return gamesResponse(games[1], newestSeason);
  }

  const players = PLAYERS_PATH.exec(path);
  if (players) {
    const [, gameKey, start, count, position, statType] = players;
    return playersResponse(gameKey, Number(start), Number(count), position as 'B' | 'P', (statType ?? 'season') as StatType, newestSeason);
  }

  return null;
}
