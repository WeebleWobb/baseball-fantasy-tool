/**
 * The only Yahoo Fantasy paths /api/yahoo will forward. Adding a Yahoo call
 * means adding its exact shape here, with a test.
 *
 * The returned path is rebuilt from numbers and fixed strings, never from the
 * caller's raw input, so nothing the client sends reaches the upstream URL as-is.
 */
const PROFILE_PATH = '/users;use_login=1/profile';
/** Yahoo resolves the game code to its current season */
const CURRENT_GAME_PATH = '/game/mlb';
const GAMES_PATTERN = /^\/games;game_codes=mlb;seasons=(\d{4})$/;
const PLAYERS_PATTERN =
  /^\/game\/(\d{1,6})\/players;start=(\d{1,4});count=([1-9]|1\d|2[0-5]);sort=AR;status=A;position=(B|P)\/stats(?:;type=(season|lastweek|lastmonth))?$/;

const STAT_TYPE_SUFFIXES: Record<string, string> = {
  season: ';type=season',
  lastweek: ';type=lastweek',
  lastmonth: ';type=lastmonth',
};

/** The canonical Yahoo path for an allowed endpoint, or null when it isn't allowed. */
export function toAllowedYahooPath(endpoint: string): string | null {
  if (endpoint === PROFILE_PATH) {
    return PROFILE_PATH;
  }

  if (endpoint === CURRENT_GAME_PATH) {
    return CURRENT_GAME_PATH;
  }

  const games = GAMES_PATTERN.exec(endpoint);
  if (games) {
    return `/games;game_codes=mlb;seasons=${Number(games[1])}`;
  }

  const players = PLAYERS_PATTERN.exec(endpoint);
  if (players) {
    const [, gameKey, start, count, position, statType] = players;
    const positionCode = position === 'P' ? 'P' : 'B';
    const typeSuffix = statType ? STAT_TYPE_SUFFIXES[statType] : '';
    return `/game/${Number(gameKey)}/players;start=${Number(start)};count=${Number(count)};sort=AR;status=A;position=${positionCode}/stats${typeSuffix}`;
  }

  return null;
}
