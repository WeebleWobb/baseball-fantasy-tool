import { normalizeName } from './name-utils';

/** A saved draft list player or one from Yahoo */
interface IdentifiablePlayer {
  player_key: string;
  name: string | { full: string };
}

/**
 * Key that stays the same when the season changes: the id without the season ("458.p.1" -> "1")
 * plus the name, because Yahoo's docs don't confirm that ids stay the same across seasons.
 */
export function getSeasonlessKey(player: IdentifiablePlayer): string {
  const id = player.player_key.split('.p.').pop();
  const name = typeof player.name === 'string' ? player.name : player.name.full;
  return `${id}|${normalizeName(name)}`;
}

/**
 * Returns a function that finds a player's entry in `players`, even if saved in another season.
 * An equal player_key is enough on its own, since Yahoo can respell a name during a season.
 */
export function createPlayerFinder<T extends IdentifiablePlayer>(
  players: T[]
): (player: IdentifiablePlayer) => T | undefined {
  const byPlayerKey = new Map(players.map((player) => [player.player_key, player]));
  const bySeasonlessKey = new Map(players.map((player) => [getSeasonlessKey(player), player]));
  return (player) => byPlayerKey.get(player.player_key) ?? bySeasonlessKey.get(getSeasonlessKey(player));
}

/** Returns a check for whether a player is one of `players`, by the same rules as createPlayerFinder */
export function createPlayerLookup(players: IdentifiablePlayer[]): (player: IdentifiablePlayer) => boolean {
  const findPlayer = createPlayerFinder(players);
  return (player) => findPlayer(player) !== undefined;
}
