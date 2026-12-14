# Tests

- Tests mirror `src/`: `src/__tests__/lib/yahoo-fantasy.test.ts` tests `src/lib/yahoo-fantasy.ts`. Extend the existing file before starting a new one.
- Reuse the shared data and mocks in `utils/`: `test-fixtures.ts` (players, users, draft lists), `test-mocks.ts` (typed mock references and ready-made hook states), `test-helpers.ts` (Yahoo response and `fetch` response factories). Add new shared data there, not inline.
- `jest.mock()` calls stay in the test file (Jest hoists them); import `test-mocks` after them.
- Run one file with `npm test -- <path>`. Use the npm scripts, not bare `npx jest`: they set the Node flags Jest needs for ESM-only packages.
- Mock external boundaries: NextAuth, `fetch` (`global.fetch = jest.fn()`), `next/navigation`, browser storage, timers. Of the repo's own modules, mock only the ones that wrap a boundary: data hooks, storage helpers, the Yahoo clients, and `getEnv`. Don't mock components or pure utilities.
- Codecov requires 85% patch coverage; check the files you changed in `npm run test:coverage`, not just the global total.
