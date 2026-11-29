'use client';

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import { useUserInfo } from "@/hooks/use-yahoo-fantasy";
import { LoadingScreen } from "@/components/loading-screen";
import { SignInScreen } from "@/components/sign-in-screen";

interface AuthGuardProps {
  children: React.ReactNode;
}

export function AuthGuard({ children }: AuthGuardProps) {
  const pathname = usePathname();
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

  if (status === "loading" || isLoadingUserInfo || refreshFailed) {
    return <LoadingScreen />;
  }

  if (!session) {
    return <SignInScreen callbackUrl={pathname} />;
  }

  return <>{children}</>;
}
