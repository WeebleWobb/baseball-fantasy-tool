'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { SignInScreen } from '@/components/sign-in-screen';

/**
 * NextAuth's sign-in page (`pages.signIn`). It replaces the built-in
 * `/api/auth/signin` form, which the CSP's `form-action 'self'` would block on
 * its redirect to Yahoo. NextAuth also sends OAuth errors here as `?error=`.
 */
function SignInContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { status } = useSession();

  useEffect(() => {
    if (status === 'authenticated') router.replace('/');
  }, [status, router]);

  return <SignInScreen error={searchParams.get('error')} />;
}

export default function SignInPage() {
  return (
    <Suspense fallback={<SignInScreen />}>
      <SignInContent />
    </Suspense>
  );
}
