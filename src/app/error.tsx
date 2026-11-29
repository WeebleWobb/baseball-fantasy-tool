'use client';

import { ErrorFallback } from "@/components/error-fallback";

// Renders inside the root layout, so the footer attribution stays visible
export default function Error({ retry }: { error: unknown; retry: () => void }) {
  return <ErrorFallback onRetry={retry} />;
}
