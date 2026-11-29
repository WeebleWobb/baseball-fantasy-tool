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

/** Exchange a refresh token for a new access token. Throws on any failure. */
export async function refreshYahooAccessToken(refreshToken: string): Promise<RefreshedYahooTokens> {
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

  const data = await response.json();
  const result = parseYahooTokenResponse(data);

  if (!result.success) {
    throw new Error(result.error.error_description || result.error.error);
  }

  return {
    accessToken: result.tokens.access_token,
    refreshToken: result.tokens.refresh_token,
    expiresAt: Math.floor(Date.now() / 1000 + result.tokens.expires_in),
  };
}
