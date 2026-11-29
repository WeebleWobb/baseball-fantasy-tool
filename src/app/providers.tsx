'use client';

import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { SessionProvider, useSession } from 'next-auth/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useEffect, useState } from 'react';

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
        <TooltipProvider>
          {children}
        </TooltipProvider>
      </QueryClientProvider>
    </SessionProvider>
  );
}
