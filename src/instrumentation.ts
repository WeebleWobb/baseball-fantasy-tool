/**
 * Runs once when the Next.js server starts. Validates env so a missing
 * secret fails at startup instead of at first sign-in.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    (await import('@/lib/schemas')).getEnv();
  }
}
