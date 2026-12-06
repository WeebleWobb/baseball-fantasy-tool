import { z } from 'zod';

/**
 * The app's only `zod` import; schemas import `z` from here (ESLint enforces it).
 *
 * `jitless` stops Zod from probing `new Function('')` while building object
 * schemas. The production CSP has no `'unsafe-eval'`, so the probe would report
 * a CSP violation in the browser even though Zod catches the error. It has to
 * run before any schema is constructed, which importing `z` from here ensures.
 */
z.config({ jitless: true });

export { z };
