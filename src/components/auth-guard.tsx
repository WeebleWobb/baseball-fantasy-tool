'use client';

import { useSession } from "next-auth/react";
import { useYahooFantasy } from "@/hooks/use-yahoo-fantasy";
import { SignInScreen } from "@/components/sign-in-screen";

interface AuthGuardProps {
  children: React.ReactNode;
}

export function AuthGuard({ children }: AuthGuardProps) {
  const { data: session, status } = useSession();
  const { useUserInfo } = useYahooFantasy();
  const { isLoading: isLoadingUserInfo } = useUserInfo();

  if (status === "loading" || isLoadingUserInfo) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="animate-pulse">Loading...</div>
      </div>
    );
  }

  if (!session) {
    return <SignInScreen />;
  }

  return <>{children}</>;
}
