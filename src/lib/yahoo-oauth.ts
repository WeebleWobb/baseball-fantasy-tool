import { getEnv } from '@/lib/schemas/env';
import { parseYahooTokenResponse } from '@/lib/schemas/auth';

export const YAHOO_TOKEN_URL = 'https://api.login.yahoo.com/oauth2/get_token';

/** Refresh the access token this many seconds before Yahoo expires it. */
export const REFRESH_BUFFER_SECONDS = 60;

export interface RefreshedYahooTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
}

/** HTTP Basic header Yahoo's OAuth endpoints expect, built from validated env. */
export function yahooBasicAuthHeader(): string {
  const { YAHOO_CLIENT_ID, YAHOO_CLIENT_SECRET } = getEnv();
  return `Basic ${Buffer.from(`${YAHOO_CLIENT_ID}:${YAHOO_CLIENT_SECRET}`).toString('base64')}`;
}

/** True while the access token has more than the refresh buffer left. */
export function isAccessTokenFresh(expiresAt: number | undefined, nowMs = Date.now()): boolean {
  return !!expiresAt && nowMs < (expiresAt - REFRESH_BUFFER_SECONDS) * 1000;
}

/**
 * A failed refresh. `terminal` means Yahoo rejected the refresh token or client
 * (a 4xx other than 429), so retrying can't help and the user must sign in again.
 * Network errors, 429, 5xx, and unreadable responses are not terminal.
 */
export class YahooRefreshError extends Error {
  constructor(message: string, readonly terminal: boolean) {
    super(message);
    this.name = 'YahooRefreshError';
  }
}

function isTerminalStatus(status: number): boolean {
  return status >= 400 && status < 500 && status !== 429;
}

/** Exchange a refresh token for a new access token. Throws YahooRefreshError on any failure. */
export async function refreshYahooAccessToken(refreshToken: string): Promise<RefreshedYahooTokens> {
  try {
    return await requestRefresh(refreshToken);
  } catch (error) {
    if (error instanceof YahooRefreshError) {
      throw error;
    }
    throw new YahooRefreshError(error instanceof Error ? error.message : 'Token refresh failed', false);
  }
}

async function requestRefresh(refreshToken: string): Promise<RefreshedYahooTokens> {
  const response = await fetch(YAHOO_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: yahooBasicAuthHeader(),
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }),
  });

  if (!response.ok) {
    const data: unknown = await response.json().catch(() => null);
    const parsed = parseYahooTokenResponse(data);
    const message = parsed.success ? `HTTP ${response.status}` : parsed.error.error_description || parsed.error.error;
    throw new YahooRefreshError(message, isTerminalStatus(response.status));
  }

  const data = await response.json();
  const result = parseYahooTokenResponse(data);

  if (!result.success) {
    throw new YahooRefreshError(result.error.error_description || result.error.error, false);
  }

  return {
    accessToken: result.tokens.access_token,
    refreshToken: result.tokens.refresh_token,
    expiresAt: Math.floor(Date.now() / 1000 + result.tokens.expires_in),
  };
}
