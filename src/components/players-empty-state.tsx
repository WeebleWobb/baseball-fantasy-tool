import { PLAYER_POOL_LIMITS } from "@/lib/constants";

interface PlayersEmptyStateProps {
  message: string;
  searchTerm?: string;
}

/** Empty table body; after a search, explains that lower-ranked players aren't loaded */
export function PlayersEmptyState({ message, searchTerm }: PlayersEmptyStateProps) {
  return (
    <>
      <p>{message}</p>
      {searchTerm?.trim() && (
        <p className="mt-1 text-sm text-muted-foreground">
          Search covers the top {PLAYER_POOL_LIMITS.ALL_BATTERS} batters and {PLAYER_POOL_LIMITS.ALL_PITCHERS} pitchers.
        </p>
      )}
    </>
  );
}
