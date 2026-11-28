# Fantasy Baseball Tool

Read-only Yahoo Fantasy MLB research and draft-list tool. Operated by Barba Con Bigote LLC; free, small audience, hosted on Vercel.

## Commands

- Dev: `npm run dev` (HTTPS via `server.js`; Yahoo OAuth requires `localhost-key.pem` and `localhost.pem` in the root)
- Check work: `npm run lint` · `npm run type-check` · `npm test` · `npm run build`
- One test file: `npx jest src/__tests__/path/to/file.test.tsx`
- Coverage: `npm run test:coverage`. Codecov requires 85% patch coverage, so new code ships with tests.

## Gotchas

- **Yahoo Fantasy API access is gated.** Every Fantasy endpoint returns 403 until Yahoo approves the app; that's not a code bug. Status, terms, and the pre-release checklist are in `plans/future-enhancements/yahoo-api-compliance.md`.
- **`plans/` is gitignored and local only.** Specs, task lists, and future enhancements live there.
- **Feature folders' `index.tsx` is the main component, not a barrel.** Don't add barrel files.
- **Fixed-height layouts are coupled to `100vh` calcs**: the players table (`data-table.tsx`, scroll area and empty-state cell) and the draft list panels (`panel-card.tsx`). Changing header, padding, or footer height means adjusting them.

## Decisions

- Yahoo calls go through `YahooFantasyAPI` and the `/api/yahoo` proxy, never straight to `fantasysports.yahooapis.com` from the client.
- Verify any Yahoo endpoint in the official docs before using it: https://developer.yahoo.com/fantasysports/guide/. If the docs don't confirm it, say so.
- Yahoo compliance: never show complete stats for every player in a league or team on one screen (keep tables paginated and position-filtered); keep the footer attribution; never share Yahoo GUIDs; no paid features, ads, or affiliate revenue without Yahoo's written approval.
- Zod only at external boundaries (Yahoo responses, OAuth tokens, env vars), always `.loose()`. TypeScript interfaces everywhere else.
- Stat IDs come from `src/lib/constants.ts`, never hardcoded.
- UI copy: Title Case titles and buttons, sentence case descriptions, uppercase stat abbreviations, "you", no exclamation marks or emoji.

## Commits

- Summary ≤50 characters, imperative, capitalized, no period, no `type(scope):` prefix
- Blank line, then `-` bullets listing concrete changes
- One logical change per commit, each passing lint, types, and tests on its own
- No issue numbers, no AI attribution
- Branch from fresh `main`

## Pull requests

Sections: **Overview** (what and why), **Key Changes** (bullets, bold key terms), **Before and After** when behavior changes. No emojis, file lists, test or coverage metrics, or "ready for review" closings.
