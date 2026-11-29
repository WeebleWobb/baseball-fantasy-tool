import { getSession } from 'next-auth/react';

import type { PlayerFilterType, StatType } from '@/types/hooks';
import type { YahooPlayerStats } from '@/types/yahoo-fantasy';
import {
  gamesResponseSchema,
  usersResponseSchema,
  playersResponseSchema,
  type UsersResponse,
  type PlayersResponse
} from '@/lib/schemas';

/** Players per Yahoo request; the proxy allowlist caps `count` at 25 */
const PLAYERS_PAGE_SIZE = 25;

/** Extra attempts for a pool page that failed with a transient error */
const PAGE_RETRIES = 2;
const PAGE_RETRY_DELAY_MS = 1000;

/** A failed /api/yahoo call: HTTP status (0 for network failures) and the proxy's error code */
export class YahooApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string) {
    super(`Yahoo request failed: ${code} (${status})`);
    this.name = 'YahooApiError';
    this.status = status;
    this.code = code;
  }
}

/** Network failures and 5xx can recover; 4xx (including 429) and validation errors won't */
export function isTransientError(error: unknown): boolean {
  return error instanceof YahooApiError && (error.status === 0 || error.status >= 500);
}

/** The proxy's `{ error: code }` body, or 'yahoo_error' when the body has no code */
async function readErrorCode(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (body && typeof body === 'object' && 'error' in body && typeof body.error === 'string') {
      return body.error;
    }
  } catch {
    // Non-JSON error body
  }
  return 'yahoo_error';
}

export class YahooFantasyAPI {
  private readonly gameKeys: Map<string, string> = new Map();
  private sessionRefresh: Promise<unknown> | null = null;

  /**
   * Fetching the session is what refreshes an expired Yahoo token in the cookie.
   * Concurrent requests share one refresh.
   */
  private refreshSession(): Promise<unknown> {
    this.sessionRefresh ??= getSession().finally(() => {
      this.sessionRefresh = null;
    });
    return this.sessionRefresh;
  }

  private async request<T>(endpoint: string): Promise<T> {
    try {
      return await this.send<T>(endpoint);
    } catch (error) {
      // Yahoo rejected the token (it expires while a tab stays focused): refresh it and try once more
      if (error instanceof YahooApiError && error.status === 401 && error.code === 'yahoo_error') {
        await this.refreshSession();
        return this.send<T>(endpoint);
      }
      throw error;
    }
  }

  // No token here: /api/yahoo reads it from the session cookie server-side
  private async send<T>(endpoint: string): Promise<T> {
    let response: Response;
    try {
      response = await fetch(`/api/yahoo?${new URLSearchParams({ endpoint })}`);
    } catch {
      throw new YahooApiError(0, 'network_error');
    }

    if (!response.ok) {
      throw new YahooApiError(response.status, await readErrorCode(response));
    }

    try {
      return (await response.json()) as T;
    } catch {
      // The connection dropped partway through the body
      throw new YahooApiError(0, 'network_error');
    }
  }

  private async requestWithValidation<T>(
    endpoint: string,
    schema: { parse: (data: unknown) => T }
  ): Promise<T> {
    const data = await this.request<unknown>(endpoint);
    return schema.parse(data);
  }

  async getUserInfo(): Promise<UsersResponse> {
    return this.requestWithValidation(
      '/users;use_login=1/profile',
      usersResponseSchema
    );
  }

  async getMLBGameKey(seasonYear: 'current' | 'last' = 'current'): Promise<string> {
    const currentYear = new Date().getFullYear();
    const targetYear = seasonYear === 'last' ? currentYear - 1 : currentYear;
    const targetSeason = targetYear.toString();

    const cachedKey = this.gameKeys.get(targetSeason);
    if (cachedKey) return cachedKey;

    const response = await this.requestWithValidation(
      `/games;game_codes=mlb;seasons=${targetSeason}`,
      gamesResponseSchema
    );

    // Games is object with numeric keys, not array
    const gamesObj = response.fantasy_content.games;
    const firstGame = gamesObj['0'];

    if (!firstGame || typeof firstGame === 'number') {
      throw new Error(`No MLB game found for season ${targetSeason}`);
    }

    const gameKey = firstGame.game[0].game_key;
    this.gameKeys.set(targetSeason, gameKey);
    return gameKey;
  }

  private getYahooPositionParameter(playerType: PlayerFilterType = 'ALL_BATTERS'): string {
    switch (playerType) {
      case 'ALL_PITCHERS':
      case 'SP':
      case 'RP':
        return 'P';
      case 'ALL_BATTERS':
      case 'C':
      case '1B':
      case '2B':
      case 'SS':
      case '3B':
      case 'OF':
      case 'Util':
      default:
        return 'B';
    }
  }

  private transformPlayersResponse(response: PlayersResponse): YahooPlayerStats[] {
    const players: YahooPlayerStats[] = [];
    const playersData = response.fantasy_content.game[1].players;

    for (const key in playersData) {
      if (key === 'count') continue;

      const playerEntry = playersData[key];
      if (typeof playerEntry === 'number') continue;

      const playerMetadata = playerEntry.player[0];
      const playerStatsData = playerEntry.player[1]?.player_stats;

      // Extract player info from metadata array
      let playerKey = '';
      let name = { full: '', first: '', last: '' };
      let editorialTeamAbbr = '';
      let displayPosition = '';

      for (const item of playerMetadata) {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          if ('player_key' in item) playerKey = item.player_key as string;
          if ('name' in item) {
            const nameData = item.name as { full: string; first: string; last: string };
            name = nameData;
          }
          if ('editorial_team_abbr' in item) editorialTeamAbbr = item.editorial_team_abbr as string;
          if ('display_position' in item) displayPosition = item.display_position as string;
        }
      }

      // Build byStatId lookup - stats are wrapped in { stat: { stat_id, value } }
      let playerStats: YahooPlayerStats['player_stats'] = undefined;
      if (playerStatsData?.stats) {
        const byStatId: Record<number, string | number> = {};
        const flatStats: Array<{ stat_id: number; value: string | number }> = [];

        for (const statEntry of playerStatsData.stats) {
          const stat = statEntry.stat;
          const statId = parseInt(stat.stat_id, 10);
          const value = stat.value;
          byStatId[statId] = value;
          flatStats.push({ stat_id: statId, value });
        }

        playerStats = {
          stats: flatStats,
          byStatId
        };
      }

      players.push({
        player_key: playerKey,
        name,
        editorial_team_abbr: editorialTeamAbbr,
        display_position: displayPosition,
        player_stats: playerStats
      });
    }

    return players;
  }

  async getMLBPlayers(options: { start?: number; count?: number; playerType?: PlayerFilterType; statType?: StatType; seasonYear?: 'current' | 'last' } = {}): Promise<YahooPlayerStats[]> {
    const { start = 0, count = 25, playerType = 'ALL_BATTERS', statType = 'season', seasonYear = 'current' } = options;

    const gameKey = await this.getMLBGameKey(seasonYear);
    const positionParam = this.getYahooPositionParameter(playerType);

    // Build endpoint - stat type is parameter on /stats subresource
    let endpoint = `/game/${gameKey}/players;start=${start};count=${count};sort=AR;status=A;position=${positionParam}/stats`;

    // Append stat type to stats subresource (omit if 'season' since it's default)
    if (statType && statType !== 'season') {
      endpoint += `;type=${statType}`;
    }

    const response = await this.requestWithValidation(endpoint, playersResponseSchema);
    return this.transformPlayersResponse(response);
  }

  private async getPlayersPage(options: Parameters<YahooFantasyAPI['getMLBPlayers']>[0]): Promise<YahooPlayerStats[]> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.getMLBPlayers(options);
      } catch (error) {
        if (attempt >= PAGE_RETRIES || !isTransientError(error)) throw error;
        await new Promise((resolve) => setTimeout(resolve, PAGE_RETRY_DELAY_MS * 2 ** attempt));
      }
    }
  }

  /**
   * The top `limit` players by Yahoo actual rank (sort=AR), 25 per request.
   * Transient failures retry only the failed page, so pages already loaded are
   * kept. React Query doesn't retry the pool on top of this.
   */
  async getMLBPlayerPool(options: { playerType?: PlayerFilterType; statType?: StatType; seasonYear?: 'current' | 'last'; limit: number }): Promise<YahooPlayerStats[]> {
    const { playerType = 'ALL_BATTERS', statType = 'season', seasonYear = 'current', limit } = options;
    const players: YahooPlayerStats[] = [];

    while (players.length < limit) {
      const count = Math.min(PLAYERS_PAGE_SIZE, limit - players.length);
      const page = await this.getPlayersPage({
        start: players.length,
        count,
        playerType,
        statType,
        seasonYear
      });

      players.push(...page);
      if (page.length < count) break;
    }

    return players;
  }
}
