# Fantasy Baseball Tool

[![CI/CD Pipeline](https://github.com/WeebleWobb/baseball-fantasy-tool/actions/workflows/ci.yml/badge.svg)](https://github.com/WeebleWobb/baseball-fantasy-tool/actions/workflows/ci.yml)
[![codecov](https://codecov.io/gh/WeebleWobb/baseball-fantasy-tool/branch/main/graph/badge.svg)](https://codecov.io/gh/WeebleWobb/baseball-fantasy-tool)

A free, read-only web app for Yahoo Fantasy Baseball players to research MLB players and prepare for their drafts. Users sign in with their Yahoo account, compare player statistics by position and time period, and build a ranked draft list.

**Live:** [baseball-fantasy-app.vercel.app](https://baseball-fantasy-app.vercel.app) · Operated by Barba Con Bigote LLC

<!-- Screenshots of the Players and Draft List pages go here once player data is available. -->

## Status

In active development. An application for Yahoo Fantasy Sports API access has been submitted and is awaiting approval; until access is granted, player data does not load.

## What it does

**Players.** Browse MLB players with their fantasy-relevant statistics, filtered by position (C, 1B, 2B, SS, 3B, OF, Util, SP, RP), searched by name, and sorted by any stat. Switch between the current and last season, and between full-season, last-month, and last-week splits.

**Draft List Builder.** Add players from the available pool to a personal ranked list, reorder it by dragging or by jumping a player to a specific rank, filter it by position, and import or export it as CSV.

### Planned

- **Tiers in the draft list.** Group ranked players into tiers with editable headers, insert a tier break anywhere, and drag to reorder while tier counts update.
- **Your rank vs. consensus.** A sortable column showing the gap between a player's average draft position (ADP) and the user's own rank, to spot value picks and reaches.
- **Side-by-side compare.** Select two to four players and compare their stats in one view, with the best value in each stat highlighted.
- **League-aware views** for a user's own Yahoo leagues: roster analysis, free-agent suggestions, and matchup views.

All planned features use the same read-only access described below.

## How the app uses Yahoo data

| Data | Endpoint | Used for |
|---|---|---|
| Signed-in user's profile | `/users;use_login=1/profile` | Greeting and avatar |
| MLB game for a season | `/games;game_codes=mlb;seasons={year}` | Resolving the game key for player requests |
| Player info and stats | `/game/{game_key}/players;start={n};count=25;sort=AR;status=A;position={pos}/stats`, plus `;type=lastmonth` or `;type=lastweek` for splits | The players table and draft list pool |

- **Read-only.** The app requests the `openid` and `fspt-r` scopes only. It never writes to a user's Yahoo account or leagues.
- **Paged and filtered.** Player statistics are requested 25 at a time and always filtered by position. The app does not show complete statistics for every player in a league or on a team on a single screen.
- **Server-side proxy.** Every Fantasy API request goes through the app's own server route with the user's token; the browser never calls Yahoo directly and the client secret never leaves the server. Responses are validated against a schema before they're used.
- **Rate limits.** Requests are cached in the browser (minutes for current stats, longer for profile data) to avoid repeat calls, and the app does not work around Yahoo's limits.
- **Attribution.** Every page carries a footer crediting Yahoo Fantasy with the official logo and a link to Yahoo Fantasy.
- **No monetization.** The app is free, with no ads, paid features, or affiliate links. Any change would wait for Yahoo's written approval.

## Data handling

- Sign-in uses Yahoo OAuth. The app never sees a user's Yahoo password.
- There is no database. Nothing from Yahoo is stored on the server.
- Yahoo access and refresh tokens are kept in an encrypted session cookie that expires after 30 days. Signing out deletes it and revokes the access token with Yahoo.
- Player data is cached in the browser's memory for up to a day and cleared on reload. The draft list and filter choices are saved in the browser's local storage and hold player names and IDs only.
- Yahoo user identifiers are never shared with third parties. There are no analytics, trackers, or third-party scripts.
- The app is hosted on Vercel, which keeps standard request logs.

Full details: [Privacy Policy](https://baseball-fantasy-app.vercel.app/privacy) · [Terms of Service](https://baseball-fantasy-app.vercel.app/terms)

## Engineering

Built with Next.js, React, TypeScript, and Tailwind CSS. Every pull request runs lint (including accessibility rules), type checks, the test suite, and a production build, and must meet an 85% test coverage gate on changed code.

## Contact

Barba Con Bigote LLC · [bolanosjd@gmail.com](mailto:bolanosjd@gmail.com)

Fantasy Baseball Tool is an independent product and is not affiliated with, endorsed by, or sponsored by Yahoo. Fantasy data provided by Yahoo Fantasy.

## License

[MIT](LICENSE)
