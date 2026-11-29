import { NextResponse, type NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';
import axios, { AxiosError } from 'axios';
import { getEnv } from '@/lib/schemas/env';
import { logResponse } from '@/lib/schemas/dev-logger';
import { toAllowedYahooPath } from '@/lib/yahoo-endpoints';

const YAHOO_FANTASY_BASE_URL = 'https://fantasysports.yahooapis.com/fantasy/v2';

// Upstream statuses passed through as-is; anything else becomes 502
const PASSTHROUGH_STATUSES = new Set([401, 403, 404, 429]);

// Responses carry the user's Yahoo data; keep them out of shared and browser caches
const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store' };

type ProxyErrorCode = 'unauthorized' | 'session_expired' | 'endpoint_not_allowed' | 'yahoo_error';

function errorResponse(error: ProxyErrorCode, status: number) {
  return NextResponse.json({ error }, { status, headers: NO_STORE_HEADERS });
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

  try {
    const response = await axios.get(`${YAHOO_FANTASY_BASE_URL}${path}`, {
      headers: {
        'Authorization': `Bearer ${token.accessToken}`,
        'Accept': 'application/json',
        'Content-Type': 'application/json',
      },
      params: {
        format: 'json'
      }
    });

    // Log response in development for schema building
    logResponse(path, response.data);

    return NextResponse.json(response.data, { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    const upstreamStatus = error instanceof AxiosError ? error.response?.status : undefined;
    const status = upstreamStatus && PASSTHROUGH_STATUSES.has(upstreamStatus) ? upstreamStatus : 502;
    return errorResponse('yahoo_error', status);
  }
}
