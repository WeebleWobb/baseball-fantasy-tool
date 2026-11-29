/**
 * The only Yahoo Fantasy paths /api/yahoo will forward. Adding a Yahoo call
 * means adding its exact shape here, with a test.
 */
const ALLOWED_YAHOO_ENDPOINTS: readonly RegExp[] = [
  /^\/users;use_login=1\/profile$/,
  /^\/games;game_codes=mlb;seasons=\d{4}$/,
  /^\/game\/\d+\/players;start=\d+;count=([1-9]|1\d|2[0-5]);sort=AR;status=A;position=(B|P)\/stats(;type=(season|lastweek|lastmonth))?$/,
];

export function isAllowedYahooEndpoint(endpoint: string): boolean {
  return ALLOWED_YAHOO_ENDPOINTS.some((pattern) => pattern.test(endpoint));
}
