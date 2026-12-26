import { NextResponse, type NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { getEnv } from '@/lib/schemas/env';
import { logResponse } from '@/lib/dev-logger';
import { toAllowedYahooPath } from '@/lib/yahoo-endpoints';

const YAHOO_FANTASY_BASE_URL = 'https://fantasysports.yahooapis.com/fantasy/v2';

// Covers the whole response, body included; a stalled request becomes a 502 the client retries
const YAHOO_TIMEOUT_MS = 10_000;

// Upstream statuses passed through as-is; anything else becomes 502
const PASSTHROUGH_STATUSES = new Set([401, 403, 404, 429]);

// Responses carry the user's Yahoo data; keep them out of shared and browser caches
const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' };

type ProxyErrorCode = 'unauthorized' | 'session_expired' | 'endpoint_not_allowed' | 'yahoo_error';

function errorResponse(error: ProxyErrorCode, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE_HEADERS });
}

function upstreamErrorResponse(upstreamStatus: number | undefined) {
  const status = upstreamStatus && PASSTHROUGH_STATUSES.has(upstreamStatus) ? upstreamStatus : 502;
  return errorResponse('yahoo_error', status);
}

// Local development only: answer from generated data instead of Yahoo (see src/app/api/CLAUDE.md)
function isFixtureMode() {
  return process.env.NODE_ENV === 'development' && process.env.YAHOO_FIXTURES === '1';
}

// YAHOO_FIXTURES_SEASON recreates the weeks after January 1, before Yahoo adds the new season
function newestFixtureSeason() {
  const season = process.env.YAHOO_FIXTURES_SEASON ?? '';
  return /^20\d{2}$/.test(season) ? Number(season) : new Date().getFullYear();
}

async function fixtureResponse(path: string) {
  const simulatedStatus = Number(process.env.YAHOO_FIXTURES_STATUS);
  if (Number.isInteger(simulatedStatus) && simulatedStatus > 0) {
    return upstreamErrorResponse(simulatedStatus);
  }

  // Loaded only in fixture mode so production code paths never import it
  const { getFixtureResponse } = await import('@/lib/dev-fixtures/yahoo-fixtures');
  const data = getFixtureResponse(path, newestFixtureSeason());

  return data ? NextResponse.json(data, { headers: NO_STORE_HEADERS }) : errorResponse('yahoo_error', 404);
}

export async function GET(request: NextRequest) {
  const token = await getToken({ req: request, secret: getEnv().NEXTAUTH_SECRET });

  if (!token?.accessToken) {
    return errorResponse('unauthorized', 401);
  }

  if (token.error) {
    return errorResponse('session_expired', 401);
  }

  const endpoint = new URL(request.url).searchParams.get('endpoint');
  const path = endpoint ? toAllowedYahooPath(endpoint) : null;

  if (!path) {
    return errorResponse('endpoint_not_allowed', 400);
  }

  if (isFixtureMode()) {
    return fixtureResponse(path);
  }

  let response: Response;
  try {
    response = await fetch(`${YAHOO_FANTASY_BASE_URL}${path}?format=json`, {
      headers: {
        'Authorization': `Bearer ${token.accessToken}`,
        'Accept': 'application/json',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(YAHOO_TIMEOUT_MS),
    });
  } catch {
    return errorResponse('yahoo_error', 502);
  }

  if (!response.ok) {
    // An unread body can hold its connection open. Not awaited, so it can't delay or change the reply.
    response.body?.cancel().catch(() => undefined);
    return upstreamErrorResponse(response.status);
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return errorResponse('yahoo_error', 502);
  }

  // Log response in development for schema building
  logResponse(path, data);

  return NextResponse.json(data, { headers: NO_STORE_HEADERS });
}
