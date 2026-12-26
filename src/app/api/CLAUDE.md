# API routes

## `/api/yahoo` proxy contract

- **Yahoo tokens never leave the server.** The route reads them from the encrypted NextAuth cookie with `getToken`. Never put tokens on the session (`authOptions.callbacks.session`), in a response body, or in a client request header.
- **Every Yahoo path must pass `toAllowedYahooPath`** (`src/lib/yahoo-endpoints.ts`), which rebuilds the path from validated parts; the proxy forwards only that rebuilt path. Adding a Yahoo call means adding its exact shape and a test in `src/__tests__/lib/yahoo-endpoints.test.ts`. Keep `count` capped at 25.
- **Every response sends `Cache-Control: private, no-store`.** Auth is cookie-based, so shared caches would otherwise be allowed to store user data.
- **Errors are `{ error: code }` only**: `unauthorized` (401), `session_expired` (401), `endpoint_not_allowed` (400), `yahoo_error` (upstream 401/403/404/429 keep their status, anything else is 502). Never return Yahoo's error body or message.
- The Yahoo compliance rules in the root `CLAUDE.md` apply to anything this proxy enables.
- **Fixture mode** (development only): with `NODE_ENV=development` and `YAHOO_FIXTURES=1`, the proxy answers from `src/lib/dev-fixtures/yahoo-fixtures.ts` instead of Yahoo, after the session and allowlist checks. `YAHOO_FIXTURES_STATUS=<code>` fails every request with that status through the normal error mapping. `YAHOO_FIXTURES_SEASON=<year>` sets the newest season Yahoo has (default: the current year); last year's value recreates January, before Yahoo adds the new season. Fixture data is generated with made-up names; never commit recorded Yahoo responses or real player names.

## `/api/dev/*`

Development only: handlers return 403 unless `NODE_ENV` is `development`.
