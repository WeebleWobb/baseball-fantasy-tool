'use client';

import { signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { APP_NAME } from "@/lib/constants";

// NextAuth sends these codes to `pages.signIn` when the Yahoo round trip fails.
const SIGN_IN_ERROR_MESSAGES: Record<string, string> = {
  OAuthSignin: "We couldn't start Yahoo sign-in. Try again.",
  OAuthCallback: "Yahoo sign-in was canceled or didn't finish. Try again.",
  Callback: "Yahoo sign-in was canceled or didn't finish. Try again.",
  SessionRequired: "Sign in to continue.",
};

const DEFAULT_SIGN_IN_ERROR = "Something went wrong while signing in. Try again.";

interface SignInScreenProps {
  /** NextAuth error code from the `error` query parameter. */
  error?: string | null;
}

export function SignInScreen({ error }: SignInScreenProps) {
  const errorMessage = error ? SIGN_IN_ERROR_MESSAGES[error] ?? DEFAULT_SIGN_IN_ERROR : null;

  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="text-center">
        <h1 className="text-2xl font-bold mb-4">{APP_NAME}</h1>
        <p className="mb-4">Please sign in with your Yahoo account to get started.</p>
        {errorMessage && (
          <p role="alert" className="mb-4 text-red-600">
            {errorMessage}
          </p>
        )}
        <Button
          className="cursor-pointer w-full bg-[#7d2eff] py-3"
          onClick={() => signIn('yahoo', { callbackUrl: '/' })}
        >
          Sign in with Yahoo
        </Button>
      </div>
    </div>
  );
}
