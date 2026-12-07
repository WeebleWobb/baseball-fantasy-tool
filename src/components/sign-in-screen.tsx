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

function getErrorMessage(error: string | null | undefined): string | null {
  if (!error) return null;
  // Own keys only: `?error=toString` must not resolve to Object.prototype members
  return Object.hasOwn(SIGN_IN_ERROR_MESSAGES, error) ? SIGN_IN_ERROR_MESSAGES[error] : DEFAULT_SIGN_IN_ERROR;
}

interface SignInScreenProps {
  /** NextAuth error code from the `error` query parameter. */
  error?: string | null;
  /** Same-origin path to return to after sign-in. */
  callbackUrl?: string;
}

export function SignInScreen({ error, callbackUrl = '/' }: SignInScreenProps) {
  const errorMessage = getErrorMessage(error);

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
          onClick={() => signIn('yahoo', { callbackUrl })}
        >
          Sign in with Yahoo
        </Button>
      </div>
    </div>
  );
}
