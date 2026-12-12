'use client';

import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { useYahooFantasy } from "@/hooks/use-yahoo-fantasy";
import { LoadingScreen } from "@/components/loading-screen";
import { SignInScreen } from "@/components/sign-in-screen";

interface AuthGuardProps {
  children: React.ReactNode;
}

export function AuthGuard({ children }: AuthGuardProps) {
  const pathname = usePathname();
  const { data: session, status } = useSession();
  const { useUserInfo } = useYahooFantasy();
  const { isLoading: isLoadingUserInfo } = useUserInfo();

  if (status === "loading" || isLoadingUserInfo) {
    return <LoadingScreen />;
  }

  if (!session) {
    return <SignInScreen callbackUrl={pathname} />;
  }

  return <>{children}</>;
}
