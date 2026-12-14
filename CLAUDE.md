# Fantasy Baseball Tool

Read-only Yahoo Fantasy MLB research and draft-list tool. Operated by Barba Con Bigote LLC; free, small audience, hosted on Vercel.

This file holds only what can't be learned from the code: commands, gotchas, and decisions made outside the repo. Before adding a line, apply the test in the [Claude Code best practices](https://code.claude.com/docs/en/best-practices#keep-claudemd-short): could Claude find it by reading the code, and would it look? If both, leave it out. Rules that must never be broken belong in a hook or deny rule in `.claude/settings.json`, not here.

## Commands

- Dev: `npm run dev` (Next's built-in HTTPS; Yahoo OAuth requires `localhost-key.pem` and `localhost.pem` in the root)
- Check work: `npm run lint` · `npm run type-check` · `npm test` · `npm run build`
- One test file: `npm test -- src/__tests__/path/to/file.test.tsx`. Run Jest through the npm scripts, not bare `npx jest`: they enable Node's VM modules so Jest can load ESM-only packages (TanStack Table, marked).
- Coverage: `npm run test:coverage`. Codecov requires 85% patch coverage, so new code ships with tests.

## Gotchas

- **Yahoo Fantasy API access is gated.** Every Fantasy endpoint returns 403 until Yahoo approves the app; that's not a code bug. Status, terms, and the pre-release checklist are in `plans/future-enhancements/yahoo-api-compliance.md`.
- **`plans/` is gitignored and local only.** Specs, task lists, and future enhancements live there.
- **Feature folders' `index.tsx` is the main component, not a barrel.** Don't add barrel files.
- **Fixed-height layouts are coupled to `100vh` calcs**: the players table (`data-table.tsx`, scroll area and empty-state cell) and the draft list panels (`panel-card.tsx`). Changing header, padding, or footer height means adjusting them.
- **`overrides` in `package.json` are security pins** for dev-only `minimatch` and `glob`. To check if they're still needed, remove them in a scratch copy, run `npm install`, and confirm `npm ls minimatch glob` shows only patched versions. If a new alert names either package, check the pin first: it can hold back the fix.
- **Next.js docs for the installed version** are in `node_modules/next/dist/docs/`. Check them before using a Next API: it may have changed since your training data.

## Browser testing

- Local: `https://localhost:3000` (`npm run dev`)
- PR previews: Vercel, behind Vercel Authentication (needs `VERCEL_AUTOMATION_BYPASS_SECRET`)
- Production: the domain is in `CLAUDE.local.md` (gitignored; the app isn't publicly released). Never run browser test plans against it. If `CLAUDE.local.md` is missing, ask for the production domain before running any plan.
- While Yahoo API access is pending, run signed-in plans with `YAHOO_FIXTURES=1` in `.env.local` (generated players instead of Yahoo's 403); `YAHOO_FIXTURES_STATUS=403` simulates Yahoo errors.
- Anything behind Yahoo sign-in runs locally only: Yahoo OAuth accepts registered redirect URLs, and per-PR preview domains aren't registered. Signed-out pages (`/privacy`, `/terms`, the sign-in screen) can run on previews.

## Decisions

- Yahoo calls go through `YahooFantasyAPI` and the `/api/yahoo` proxy, never straight to `fantasysports.yahooapis.com` from the client.
- Verify any Yahoo endpoint in the official docs before using it: https://developer.yahoo.com/fantasysports/guide/. If the docs don't confirm it, say so.
- Yahoo compliance: never show complete stats for every player in a league or team on one screen (keep tables paginated and position-filtered); keep the footer attribution; never share Yahoo GUIDs; no paid features, ads, or affiliate revenue without Yahoo's written approval.
- Zod only at external boundaries (Yahoo responses, OAuth tokens, env vars), always `.loose()`. TypeScript interfaces everywhere else.
- Stat IDs come from `src/lib/constants.ts`, never hardcoded.
- The privacy policy and terms are written in `legal/*.md`, the single source the `/privacy` and `/terms` pages render at build time; edit the Markdown, not the pages. They are drafts pending lawyer review. Don't change legal wording without asking. Any change to what the app stores, tracks, or sends to third parties must update `/privacy` in the same PR.
- UI copy: Title Case titles and buttons, sentence case descriptions, uppercase stat abbreviations, "you", no exclamation marks or emoji.
