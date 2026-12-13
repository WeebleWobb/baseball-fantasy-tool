import { cleanName, NAME_SUFFIX, splitName } from '@/lib/name-utils';
import type { PlayerWithRank } from './yahoo-fantasy';

/**
 * Minimal player info stored in localStorage for draft list persistence
 */
export interface StoredDraftPlayer {
  player_key: string;
  name: string;
  team: string;
  position: string;
  originalRank: number;
}

/**
 * Draft list state structure for localStorage
 */
export interface DraftListState {
  players: StoredDraftPlayer[];
  version: number;
}

/**
 * Convert a full PlayerWithRank to StoredDraftPlayer for localStorage
 */
export function toStoredPlayer(player: PlayerWithRank): StoredDraftPlayer {
  return {
    player_key: player.player_key,
    name: player.name.full,
    team: player.editorial_team_abbr,
    position: player.display_position,
    originalRank: player.originalRank,
  };
}

/**
 * Convert a StoredDraftPlayer back to a PlayerWithRank, without stats
 */
export function fromStoredPlayer(player: StoredDraftPlayer): PlayerWithRank {
  const cleaned = cleanName(player.name);
  // Keep "Jr." with the last name, or CSV matching would treat "Jr." as the last name
  const suffix = NAME_SUFFIX.exec(cleaned)?.[0] ?? '';
  const { firstName, lastName } = splitName(cleaned.replace(NAME_SUFFIX, ''));
  return {
    player_key: player.player_key,
    name: { full: player.name, first: firstName, last: `${lastName}${suffix}` },
    editorial_team_abbr: player.team,
    display_position: player.position,
    originalRank: player.originalRank,
    globalRank: player.originalRank,
  };
}
