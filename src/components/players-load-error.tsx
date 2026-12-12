import { Button } from "@/components/ui/button";

interface PlayersLoadErrorProps {
  onRetry?: () => void;
  /** The request is paused until the browser reconnects, then resumes on its own */
  offline?: boolean;
}

/** Shown in place of table rows when no player data could be loaded */
export function PlayersLoadError({ onRetry, offline = false }: PlayersLoadErrorProps) {
  if (offline) {
    return <p role="alert">You&apos;re offline. Players will load when you reconnect.</p>;
  }

  return (
    <div role="alert" className="flex flex-col items-center gap-3">
      <p>Couldn&apos;t load players from Yahoo.</p>
      {onRetry && (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try Again
        </Button>
      )}
    </div>
  );
}
