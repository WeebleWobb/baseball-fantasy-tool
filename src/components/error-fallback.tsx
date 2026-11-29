import { Button } from "@/components/ui/button";

interface ErrorFallbackProps {
  onRetry: () => void;
}

/** Shared body for the route and global error boundaries */
export function ErrorFallback({ onRetry }: ErrorFallbackProps) {
  return (
    <main className="flex min-h-[60vh] items-center justify-center p-6">
      <div className="max-w-md text-center">
        <h1 className="text-2xl font-bold mb-2">Something Went Wrong</h1>
        <p className="mb-6 text-muted-foreground">
          An unexpected error stopped this page from loading. Try again, or come back in a few minutes.
        </p>
        <Button onClick={onRetry}>Try Again</Button>
      </div>
    </main>
  );
}
