'use client';

import "./globals.css";
import { ErrorFallback } from "@/components/error-fallback";
import { APP_NAME } from "@/lib/constants";

// Replaces the root layout when it fails, so it brings its own document
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body>
        <title>{`Something Went Wrong | ${APP_NAME}`}</title>
        <ErrorFallback onRetry={retry} />
      </body>
    </html>
  );
}
