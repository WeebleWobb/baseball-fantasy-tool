import { Button } from "@/components/ui/button";

interface PlayersLoadErrorProps {
  onRetry?: () => void;
}

/** Shown in place of table rows when no player data could be loaded */
export function PlayersLoadError({ onRetry }: PlayersLoadErrorProps) {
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
