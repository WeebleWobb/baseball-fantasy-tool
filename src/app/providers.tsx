'use client';

import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { SessionProvider, useSession } from 'next-auth/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useEffect, useRef, useState } from 'react';
import { YahooApiError } from '@/lib/yahoo-fantasy';

/** Drops every cached query once signed out so the next account never sees the previous one's data */
function ClearQueryCacheOnSignOut() {
  const { status } = useSession();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (status === 'unauthenticated') {
      queryClient.clear();
    }
  }, [status, queryClient]);

  return null;
}

/**
 * When the proxy reports a dead Yahoo session, reloads the client session so
 * AuthGuard sees the refresh error and signs out, without waiting for window focus
 */
function SyncExpiredSession() {
  const { update } = useSession();
  const queryClient = useQueryClient();
  // Once only: if the reload doesn't help, the load error stays up instead of looping
  const synced = useRef(false);

  useEffect(() => {
    return queryClient.getQueryCache().subscribe(({ query }) => {
      const { error } = query.state;
      if (synced.current || !(error instanceof YahooApiError) || error.code !== 'session_expired') return;
      synced.current = true;
      void update();
    });
  }, [queryClient, update]);

  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000, // 1 minute
        refetchOnWindowFocus: false,
      },
    },
  }));

  return (
    <SessionProvider>
      <QueryClientProvider client={queryClient}>
        <ClearQueryCacheOnSignOut />
        <SyncExpiredSession />
        <TooltipProvider>
          {children}
        </TooltipProvider>
      </QueryClientProvider>
    </SessionProvider>
  );
}
