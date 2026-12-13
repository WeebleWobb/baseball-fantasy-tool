'use client';

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { useUserInfo } from "@/hooks/use-yahoo-fantasy";
import { LoadingScreen } from "@/components/loading-screen";
import { SignInScreen } from "@/components/sign-in-screen";
import { Button } from "@/components/ui/button";

interface AuthGuardProps {
  children: React.ReactNode;
}

export function AuthGuard({ children }: AuthGuardProps) {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const { isLoading: isLoadingUserInfo } = useUserInfo();
  const refreshFailed = session?.error === 'RefreshAccessTokenError';
  const signingOut = useRef(false);
  const [signOutFailed, setSignOutFailed] = useState(false);

  const endSession = useCallback(async () => {
    if (signingOut.current) return;
    signingOut.current = true;
    try {
      await signOut({ callbackUrl: '/' });
    } catch {
      // Network failure: let the user retry instead of leaving them on the loading screen
      signingOut.current = false;
      setSignOutFailed(true);
    }
  }, []);

  // The refresh token is dead: sign out once, from an effect rather than during render
  useEffect(() => {
    if (refreshFailed) void endSession();
  }, [refreshFailed, endSession]);

  const handleRetrySignOut = () => {
    setSignOutFailed(false);
    void endSession();
  };

  if (refreshFailed && signOutFailed) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div role="alert" className="text-center">
          <p className="mb-4">Your session expired and we couldn&apos;t sign you out. Check your connection and try again.</p>
          <Button onClick={handleRetrySignOut}>Try Again</Button>
        </div>
      </div>
    );
  }

  if (status === "loading" || isLoadingUserInfo || refreshFailed) {
    return <LoadingScreen />;
  }

  if (!session) {
    return <SignInScreen callbackUrl={pathname} />;
  }

  return <>{children}</>;
}
