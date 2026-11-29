'use client';

import { useEffect, useRef } from "react";
import { useSession, signIn, signOut } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { useUserInfo } from "@/hooks/use-yahoo-fantasy";
import { APP_NAME } from "@/lib/constants";

interface AuthGuardProps {
  children: React.ReactNode;
}

export function AuthGuard({ children }: AuthGuardProps) {
  const { data: session, status } = useSession();
  const { isLoading: isLoadingUserInfo } = useUserInfo();
  const refreshFailed = session?.error === 'RefreshAccessTokenError';
  const signingOut = useRef(false);

  // The refresh token is dead: sign out once, from an effect rather than during render
  useEffect(() => {
    if (refreshFailed && !signingOut.current) {
      signingOut.current = true;
      void signOut({ callbackUrl: '/' });
    }
  }, [refreshFailed]);

  const handleSignIn = () => {
    signIn('yahoo', { callbackUrl: '/' });
  };

  if (status === "loading" || isLoadingUserInfo || refreshFailed) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="animate-pulse">Loading...</div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">{APP_NAME}</h1>
          <p className="mb-4">Please sign in with your Yahoo account to get started.</p>
          <Button 
            className="cursor-pointer w-full bg-[#7d2eff] py-3"
            onClick={handleSignIn}
          >
            Sign in with Yahoo
          </Button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
} 