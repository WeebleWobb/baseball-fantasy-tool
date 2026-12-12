'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { LoadingScreen } from '@/components/loading-screen';
import { SignInScreen } from '@/components/sign-in-screen';
import { toSameOriginPath } from '@/lib/callback-url';

/**
 * NextAuth's sign-in page (`pages.signIn`). It replaces the built-in
 * `/api/auth/signin` form, which the CSP's `form-action 'self'` would block on
 * its redirect to Yahoo. NextAuth also sends OAuth errors here as `?error=`.
 */
function SignInContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { status } = useSession();
  // The server render only ever shows LoadingScreen (status is 'loading'), so `/` there is never used
  const origin = typeof window === 'undefined' ? null : window.location.origin;
  const callbackUrl = origin ? toSameOriginPath(searchParams.get('callbackUrl'), origin) : '/';

  useEffect(() => {
    if (status === 'authenticated') router.replace(callbackUrl);
  }, [status, router, callbackUrl]);

  // Hide the button until the session resolves, so a signed-in user can't start a second sign-in
  if (status !== 'unauthenticated') return <LoadingScreen />;

  return <SignInScreen error={searchParams.get('error')} callbackUrl={callbackUrl} />;
}

export default function SignInPage() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <SignInContent />
    </Suspense>
  );
}
