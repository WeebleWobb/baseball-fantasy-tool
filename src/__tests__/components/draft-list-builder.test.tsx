import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TooltipProvider } from '@/components/ui/tooltip';
import { DraftListBuilder } from '@/components/draft-list';
import {
  setupDraftListMock,
  setupPlayersManagerMock,
  setupInfiniteScrollMock,
  mockUsePlayerPool,
  mockUsePlayersManager,
  createMockPlayerPoolResult,
} from '@/__tests__/utils/test-mocks';
import {
  mockMixedPlayersWithRank,
  mockDraftListSingle,
  mockStoredDraftPlayers,
  mockDraftListMultiple,
  mockDraftListWithPitcher,
} from '@/__tests__/utils/test-fixtures';
import { createMockFile } from '@/__tests__/utils/test-helpers';
import { matchPlayers, parseCSV } from '@/lib/csv-import';
import type { usePlayersManager } from '@/hooks/use-players-manager';
import type { PlayerWithRank } from '@/types/yahoo-fantasy';
import { fromStoredPlayer, type StoredDraftPlayer } from '@/types/draft-list';

// Mock hooks
jest.mock('@/hooks/use-draft-list');
jest.mock('@/hooks/use-players-manager');
jest.mock('@/hooks/use-infinite-scroll');
jest.mock('@/hooks/use-yahoo-fantasy');

// Mock dnd-kit (uses browser APIs not available in jsdom)
jest.mock('@dnd-kit/core', () => ({
  DndContext: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  closestCenter: jest.fn(),
  KeyboardSensor: jest.fn(),
  PointerSensor: jest.fn(),
  useSensor: jest.fn(),
  useSensors: jest.fn(() => []),
}));

jest.mock('@dnd-kit/sortable', () => ({
  SortableContext: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  sortableKeyboardCoordinates: jest.fn(),
  useSortable: () => ({
    attributes: {},
    listeners: {},
    setNodeRef: jest.fn(),
    transform: null,
    transition: null,
    isDragging: false,
  }),
  verticalListSortingStrategy: jest.fn(),
}));

jest.mock('@dnd-kit/utilities', () => ({
  CSS: {
    Transform: {
      toString: () => null,
    },
  },
}));

describe('DraftListBuilder', () => {
  // Mock functions returned by setup functions for assertions
  let draftListMocks: ReturnType<typeof setupDraftListMock>;
  let playersManagerMocks: ReturnType<typeof setupPlayersManagerMock>;

  // Setup function that configures mocks and renders the component
  const setup = (options: {
    draftList?: StoredDraftPlayer[];
    players?: PlayerWithRank[];
    playersManagerOverrides?: Partial<ReturnType<typeof usePlayersManager>>;
    importSheetOpen?: boolean;
    poolError?: Error | null;
  } = {}) => {
    const {
      draftList = [],
      players = mockMixedPlayersWithRank,
      playersManagerOverrides = {},
      importSheetOpen = false,
      poolError = null,
    } = options;

    draftListMocks = setupDraftListMock(draftList);
    playersManagerMocks = setupPlayersManagerMock(players, playersManagerOverrides);
    setupInfiniteScrollMock();

    // Player pools for import matching
    mockUsePlayerPool.mockReturnValue(
      createMockPlayerPoolResult(
        poolError ? ({ data: undefined, error: poolError } as Parameters<typeof createMockPlayerPoolResult>[0]) : { data: players }
      )
    );

    const onImportSheetOpenChange = jest.fn();

    return render(
      <DraftListBuilder
        importSheetOpen={importSheetOpen}
        onImportSheetOpenChange={onImportSheetOpenChange}
      />,
      {
        wrapper: ({ children }) => <TooltipProvider>{children}</TooltipProvider>,
      }
    );
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('season', () => {
    afterEach(() => {
      jest.useRealTimers();
    });

    it('should use the previous calendar year everywhere and name it in the stats popup', async () => {
      jest.useFakeTimers({ now: new Date(2027, 0, 2) });
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      setup();

      expect(mockUsePlayersManager).toHaveBeenLastCalledWith({ fixedSeason: 2026 });
      expect(mockUsePlayerPool.mock.calls.length).toBeGreaterThan(0);
      mockUsePlayerPool.mock.calls.forEach(([options]) => expect(options.season).toBe(2026));

      await user.click(screen.getAllByRole('button', { name: /^View Stats: / })[0]);

      expect(await screen.findByText('2026 Season Stats')).toBeInTheDocument();
    });
  });

  describe('rendering', () => {
    it('should render both panels', () => {
      setup();

      expect(screen.getByText('Viewing:')).toBeInTheDocument();
      expect(screen.getByText('Draft List:')).toBeInTheDocument();
    });

    it('should render table headers in available players panel', () => {
      setup();

      expect(screen.getAllByText('Rank').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Name').length).toBeGreaterThan(0);
      expect(screen.getAllByText('Team').length).toBeGreaterThan(0);
    });

    it('should show player count in description', () => {
      setup();

      expect(screen.getByText(/Showing.*of.*3/)).toBeInTheDocument();
    });

    it('should show empty draft list message when no players drafted', () => {
      setup();

      expect(
        screen.getByText('No players in your draft list yet. Add players from the available pool.')
      ).toBeInTheDocument();
    });
  });

  describe('loading state', () => {
    it('should show loading skeleton when loading', () => {
      setup({ players: [], playersManagerOverrides: { isLoading: true } });

      expect(screen.getByText('Loading players...')).toBeInTheDocument();
    });
  });

  describe('adding players', () => {
    it('should add the player named by the add button', async () => {
      const user = userEvent.setup();
      setup();

      await user.click(screen.getByRole('button', { name: 'Add to Draft: Mike Trout' }));

      expect(draftListMocks.addPlayer).toHaveBeenCalledWith(
        expect.objectContaining({ player_key: '431.p.8967' })
      );
    });

    it("should not offer a player saved under last season's key", async () => {
      const user = userEvent.setup();
      setup({ draftList: [{ ...mockStoredDraftPlayers.trout, player_key: '422.p.8967' }] });

      expect(screen.queryByRole('button', { name: 'Add to Draft: Mike Trout' })).not.toBeInTheDocument();

      await user.click(screen.getByRole('switch', { name: /show drafted/i }));
      expect(screen.getByText('Drafted')).toBeInTheDocument();
    });

    it('should show Drafted badge when a player is drafted', () => {
      setup({ draftList: mockDraftListSingle });

      expect(screen.getByText('1 player in your draft list')).toBeInTheDocument();
    });
  });

  describe('draft list panel', () => {
    it('should display drafted players', () => {
      setup({ draftList: mockDraftListSingle });

      expect(screen.getByText('1 player in your draft list')).toBeInTheDocument();
    });

    it('should remove the player named by the remove button', async () => {
      const user = userEvent.setup();
      setup({ draftList: mockDraftListSingle });

      await user.click(screen.getByRole('button', { name: 'Remove from Draft: Mike Trout' }));

      expect(draftListMocks.removePlayer).toHaveBeenCalledWith('431.p.8967');
    });

    it('should move the player named by the move down button', async () => {
      const user = userEvent.setup();
      setup({ draftList: mockDraftListMultiple });

      await user.click(screen.getByRole('button', { name: 'Move Down: Mike Trout' }));

      expect(draftListMocks.movePlayer).toHaveBeenCalledWith('431.p.8967', 'down');
    });

    it('should move the player named by the move up button', async () => {
      const user = userEvent.setup();
      setup({ draftList: mockDraftListMultiple });

      await user.click(screen.getByRole('button', { name: 'Move Up: Mookie Betts' }));

      expect(draftListMocks.movePlayer).toHaveBeenCalledWith('431.p.9988', 'up');
    });

    it('should disable move up for the first player and move down for the last', () => {
      setup({ draftList: mockDraftListSingle });

      expect(screen.getByRole('button', { name: 'Move Up: Mike Trout' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Move Down: Mike Trout' })).toBeDisabled();
    });
  });

  describe('search functionality', () => {
    // Radix Tooltip measures its trigger, which jsdom doesn't support
    beforeAll(() => {
      global.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    });
    afterAll(() => {
      delete (global as Partial<typeof globalThis>).ResizeObserver;
    });

    it.each([
      { panel: 'Available Players', name: 'available-player-search' },
      { panel: 'Draft List', name: 'draft-list-search' },
    ])('should open and focus the $panel search from its button', async ({ panel, name }) => {
      const user = userEvent.setup();
      setup();
      const button = screen.getByRole('button', { name: `Search Players: ${panel}` });
      const input = screen.getByRole('textbox', { name: `Search Player: ${panel}` });

      expect(button).toHaveAttribute('aria-expanded', 'false');
      expect(input.closest('[inert]')).not.toBeNull();

      await user.click(button);

      expect(button).toHaveAttribute('aria-expanded', 'true');
      expect(input.closest('[inert]')).toBeNull();
      expect(input).toHaveFocus();
      expect(input).toHaveAttribute('name', name);
    });

    it('should name the search button in a tooltip', async () => {
      const user = userEvent.setup();
      setup();

      await user.hover(screen.getByRole('button', { name: 'Search Players: Draft List' }));

      expect(await screen.findByRole('tooltip')).toHaveTextContent('Search Players');
    });

    it('should call onSearchChange when typing in available players search', async () => {
      const user = userEvent.setup();
      setup();

      await user.click(screen.getByRole('button', { name: 'Search Players: Available Players' }));
      await user.keyboard('T');

      expect(playersManagerMocks.onSearchChange).toHaveBeenCalledWith('T');
    });

    it.each(['button', 'Escape'])('should clear the search when closed with %s', async (method) => {
      const user = userEvent.setup();
      setup({ draftList: mockDraftListWithPitcher });
      const button = screen.getByRole('button', { name: 'Search Players: Draft List' });
      const input = screen.getByRole('textbox', { name: 'Search Player: Draft List' });

      await user.click(button);
      await user.keyboard('zzz');
      expect(screen.getByText('No players match your search.')).toBeInTheDocument();

      if (method === 'Escape') {
        await user.keyboard('{Escape}');
      } else {
        await user.click(button);
      }

      expect(input).toHaveValue('');
      expect(input.closest('[inert]')).not.toBeNull();
      expect(button).toHaveFocus();
      expect(screen.queryByText('No players match your search.')).not.toBeInTheDocument();
    });
  });

  describe('search while players load', () => {
    const loading = { isLoading: true };

    it('should not open the available players search', () => {
      setup({ players: [], playersManagerOverrides: loading });

      expect(screen.getByRole('button', { name: 'Search Players: Available Players' })).toBeDisabled();
    });

    it('should still close a search that was already open', async () => {
      const user = userEvent.setup();
      const { rerender } = setup();
      const button = screen.getByRole('button', { name: 'Search Players: Available Players' });
      await user.click(button);

      const { onSearchChange } = setupPlayersManagerMock([], loading);
      rerender(<DraftListBuilder importSheetOpen={false} onImportSheetOpenChange={jest.fn()} />);
      expect(screen.getByRole('textbox', { name: 'Search Player: Available Players' })).toBeDisabled();

      await user.click(button);

      expect(button).toHaveAttribute('aria-expanded', 'false');
      expect(onSearchChange).toHaveBeenCalledWith('');
    });
  });

  describe('filter functionality', () => {
    // jsdom lacks these; Radix Select calls them when it opens
    beforeAll(() => {
      Element.prototype.hasPointerCapture = jest.fn(() => false);
      Element.prototype.scrollIntoView = jest.fn();
      global.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    });
    afterAll(() => {
      const prototype = Element.prototype as Partial<Element>;
      delete prototype.hasPointerCapture;
      delete prototype.scrollIntoView;
      delete (global as Partial<typeof globalThis>).ResizeObserver;
    });

    it('should show the active filter in both panel titles', () => {
      setup();

      expect(screen.getByRole('combobox', { name: 'Filter Players: Available Players' })).toHaveTextContent('All Players');
      expect(screen.getByRole('combobox', { name: 'Filter Players: Draft List' })).toHaveTextContent('All Players');
    });

    it('should filter draft list by position', async () => {
      const user = userEvent.setup();
      setup({ draftList: mockDraftListWithPitcher });
      expect(screen.getByRole('button', { name: 'Remove from Draft: Jacob deGrom' })).toBeInTheDocument();

      await user.click(screen.getByRole('combobox', { name: 'Filter Players: Draft List' }));
      await user.click(screen.getByRole('option', { name: 'OF' }));

      expect(screen.getByRole('combobox', { name: 'Filter Players: Draft List' })).toHaveTextContent('OF');
      expect(screen.queryByRole('button', { name: 'Remove from Draft: Jacob deGrom' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Remove from Draft: Mike Trout' })).toBeInTheDocument();
    });
  });

  describe('export functionality', () => {
    afterEach(() => {
      jest.restoreAllMocks();
    });

    // jsdom's Blob has no text()
    const readBlob = (blob: Blob) => new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.readAsText(blob);
    });

    const setupDownloadMocks = () => {
      const mockClick = jest.fn();
      const mockCreateObjectURL = jest.fn().mockReturnValue('blob:test-url');
      globalThis.URL.createObjectURL = mockCreateObjectURL;
      globalThis.URL.revokeObjectURL = jest.fn();

      const originalCreateElement = document.createElement.bind(document);
      jest.spyOn(document, 'createElement').mockImplementation((tag: string) => {
        if (tag === 'a') {
          const anchor = originalCreateElement('a');
          anchor.click = mockClick;
          return anchor;
        }
        return originalCreateElement(tag);
      });

      return { mockClick, mockCreateObjectURL };
    };

    it('should render export button', () => {
      setup({ draftList: mockDraftListSingle });

      expect(screen.getByRole('button', { name: /export/i })).toBeInTheDocument();
    });

    it('should disable export when draft list is empty', () => {
      setup();

      const exportButton = screen.getByRole('button', { name: /export/i });
      expect(exportButton).toBeDisabled();
    });

    it('should open export popover with layout options', async () => {
      const user = userEvent.setup();
      setup({ draftList: mockDraftListSingle });

      const exportButton = screen.getByRole('button', { name: /export/i });
      await user.click(exportButton);

      expect(screen.getByText('Export draft list as .csv')).toBeInTheDocument();
      expect(screen.getAllByText('2 Columns').length).toBe(2);
      expect(screen.getByText('Single Column')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /export csv/i })).toBeInTheDocument();
    });

    it.each([
      { layout: null, name: 'default (first-last)' },
      { layout: 'Single Column', name: 'single column' },
      { layout: 'Last name, First name | Team', name: 'last-first' },
    ])('should trigger CSV download with $name layout', async ({ layout }) => {
      const user = userEvent.setup();
      setup({ draftList: mockDraftListSingle });
      const { mockClick } = setupDownloadMocks();

      const exportButton = screen.getByRole('button', { name: /export/i });
      await user.click(exportButton);

      if (layout) {
        await user.click(screen.getByText(layout));
      }

      await user.click(screen.getByRole('button', { name: /export csv/i }));

      expect(mockClick).toHaveBeenCalled();
      jest.restoreAllMocks();
    });

    it.each([
      { name: 'Luis Garcia Jr.', layout: null, expected: '"Luis, Garcia Jr.",WSH' },
      { name: 'Luis Garcia Jr.', layout: 'Last name, First name | Team', expected: '"Garcia Jr., Luis",WSH' },
      { name: 'Luis Garcia Jr.', layout: 'Single Column', expected: '"Luis Garcia Jr., WSH"' },
      { name: 'Shohei Ohtani (Batter)', layout: null, expected: '"Shohei, Ohtani (Batter)",WSH' },
      { name: 'Shohei Ohtani (Batter)', layout: 'Last name, First name | Team', expected: '"Ohtani (Batter), Shohei",WSH' },
      { name: 'Shohei Ohtani (Batter)', layout: 'Single Column', expected: '"Shohei Ohtani (Batter), WSH"' },
      { name: 'Shohei Ohtani (IL)', layout: null, expected: '"Shohei, Ohtani",WSH' },
      { name: 'Shohei Ohtani (IL)', layout: 'Single Column', expected: '"Shohei Ohtani, WSH"' },
    ])('should export $name as $expected', async ({ name, layout, expected }) => {
      const user = userEvent.setup();
      setup({ draftList: [{ ...mockStoredDraftPlayers.garciaJr, name }] });
      const { mockCreateObjectURL } = setupDownloadMocks();

      await user.click(screen.getByRole('button', { name: /export/i }));
      if (layout) {
        await user.click(screen.getByText(layout));
      }
      await user.click(screen.getByRole('button', { name: /export csv/i }));

      expect(await readBlob(mockCreateObjectURL.mock.calls[0][0])).toBe(expected);
    });

    it.each([
      { layout: 'multi-first-last', option: 'First name, Last name | Team' },
      { layout: 'multi-last-first', option: 'Last name, First name | Team' },
      { layout: 'single', option: 'Single Column' },
    ] as const)('should export a $layout file that imports with every player matched', async ({ layout, option }) => {
      const { trout, garciaJr } = mockStoredDraftPlayers;
      const draftList: StoredDraftPlayer[] = [
        trout,
        garciaJr,
        { ...trout, player_key: '431.p.1', name: 'José Ramírez', team: 'CLE' },
        { ...trout, player_key: '431.p.2', name: 'Shohei Ohtani (Batter)', team: 'LAD' },
        { ...trout, player_key: '431.p.3', name: 'Free Agent', team: '' },
        { ...trout, player_key: '431.p.4', name: 'Shohei Ohtani (Pitcher)', team: 'LAD' },
        { ...trout, player_key: '431.p.5', name: 'Vladimir Guerrero Jr. (Batter)', team: 'TOR' },
      ];
      const user = userEvent.setup();
      setup({ draftList });
      const { mockCreateObjectURL } = setupDownloadMocks();

      await user.click(screen.getByRole('button', { name: /export/i }));
      await user.click(screen.getByText(option));
      await user.click(screen.getByRole('button', { name: /export csv/i }));

      // Yahoo lists both entries of a two-way player, even when only one is on the draft list
      const undrafted = { ...trout, player_key: '431.p.6', name: 'Vladimir Guerrero Jr. (Pitcher)', team: 'TOR' };
      const players = [...draftList, undrafted].map(fromStoredPlayer);
      const parsed = parseCSV(await readBlob(mockCreateObjectURL.mock.calls[0][0]), layout, players);
      const matches = parsed.success ? matchPlayers(parsed.rows, players) : [];
      expect(matches.map((match) => match.matched?.player_key)).toEqual(draftList.map((player) => player.player_key));
    });
  });

  describe('show drafted toggle', () => {
    it('should render show drafted toggle', () => {
      setup({ draftList: mockDraftListSingle });

      expect(screen.getByText('Show Drafted')).toBeInTheDocument();
    });

    it('should disable show drafted toggle when no players drafted', () => {
      setup();

      const toggle = screen.getByRole('switch', { name: /show drafted/i });
      expect(toggle).toBeDisabled();
    });
  });

  describe('player stats popover', () => {
    it('should name each stats button after its player', () => {
      setup();

      expect(screen.getByRole('button', { name: 'View Stats: Mike Trout' })).toBeInTheDocument();
    });
  });

  describe('hasMore pagination', () => {
    it('should show scroll to load more message when hasMore', () => {
      setup({ playersManagerOverrides: { hasMore: true, totalMatchingPlayers: 100 } });

      expect(screen.getByText(/Scroll to load more/)).toBeInTheDocument();
    });
  });

  describe('empty states', () => {
    it('should show no players found message when no results', () => {
      setup({ players: [] });

      expect(screen.getByText('No players found.')).toBeInTheDocument();
    });

    it('should explain the player limit when a search finds nobody', () => {
      setup({ players: [], playersManagerOverrides: { searchTerm: 'Deep Bench' } });

      expect(screen.getByText('Search covers the top 500 batters and 400 pitchers.')).toBeInTheDocument();
    });
  });

  describe('position display', () => {
    it('should format positions with slashes', () => {
      setup();

      expect(screen.getByText('2B/OF')).toBeInTheDocument();
    });
  });

  describe('rank move popover functionality', () => {
    it('should open popover with player list when rank button clicked', async () => {
      const user = userEvent.setup();
      setup({ draftList: mockDraftListMultiple });

      const rankButtons = screen.getAllByRole('button').filter(btn =>
        btn.textContent === '1'
      );

      await user.click(rankButtons[0]);

      await waitFor(() => {
        expect(screen.getByText('Move Player')).toBeInTheDocument();
        expect(screen.getByRole('textbox', { name: 'Search position' })).toBeInTheDocument();
        expect(screen.getByText(/1\. Mike Trout/)).toBeInTheDocument();
        expect(screen.getByText(/2\. Mookie Betts/)).toBeInTheDocument();
      });
    });

    it('should call reorderPlayer when selecting a different rank', async () => {
      const user = userEvent.setup();
      setup({ draftList: mockDraftListMultiple });

      const rankButtons = screen.getAllByRole('button').filter(btn =>
        btn.textContent === '1'
      );

      await user.click(rankButtons[0]);

      await waitFor(() => {
        expect(screen.getByText('Move Player')).toBeInTheDocument();
      });

      const rank2Button = screen.getByRole('button', { name: /2\. Mookie Betts/ });
      await user.click(rank2Button);

      // newRank - 1 because the component converts to 0-indexed
      expect(draftListMocks.reorderPlayer).toHaveBeenCalledWith('431.p.8967', 1);
    });

    it('should disable current rank button', async () => {
      const user = userEvent.setup();
      setup({ draftList: mockDraftListMultiple });

      const rankButtons = screen.getAllByRole('button').filter(btn =>
        btn.textContent === '1'
      );

      await user.click(rankButtons[0]);

      await waitFor(() => {
        expect(screen.getByText('Move Player')).toBeInTheDocument();
      });

      const currentRankButton = screen.getByRole('button', { name: /1\. Mike Trout.*current/i });
      expect(currentRankButton).toBeDisabled();
    });

    it('should filter players by search term and show no matches', async () => {
      const user = userEvent.setup();
      setup({ draftList: mockDraftListMultiple });

      const rankButtons = screen.getAllByRole('button').filter(btn =>
        btn.textContent === '1'
      );

      await user.click(rankButtons[0]);

      await waitFor(() => {
        expect(screen.getByRole('textbox', { name: 'Search position' })).toBeInTheDocument();
      });

      const searchInput = screen.getByRole('textbox', { name: 'Search position' });
      expect(searchInput).toHaveAttribute('name', 'position-search');

      // Filter to show only rank 2
      await user.type(searchInput, '2');
      expect(screen.getByText(/2\. Mookie Betts/)).toBeInTheDocument();
      expect(screen.queryByText(/1\. Mike Trout/)).not.toBeInTheDocument();

      // Search for non-existent rank
      await user.clear(searchInput);
      await user.type(searchInput, '99');
      expect(screen.getByText('No positions found')).toBeInTheDocument();
    });
  });

  describe('draft list search filtering', () => {
    it('should filter draft list when searching', async () => {
      const user = userEvent.setup();
      setup({ draftList: mockDraftListMultiple });

      await user.click(screen.getByRole('button', { name: 'Search Players: Draft List' }));
      const searchInput = screen.getByRole('textbox', { name: 'Search Player: Draft List' });
      await user.type(searchInput, 'Trout');

      expect(searchInput).toHaveValue('Trout');
      expect(screen.getByRole('button', { name: 'Remove from Draft: Mike Trout' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Remove from Draft: Mookie Betts' })).not.toBeInTheDocument();
      expect(playersManagerMocks.onSearchChange).not.toHaveBeenCalled();
    });
  });

  describe('show drafted toggle interaction', () => {
    it('should toggle show drafted when clicked', async () => {
      const user = userEvent.setup();
      setup({ draftList: mockDraftListSingle });

      const toggle = screen.getByRole('switch', { name: /show drafted/i });
      expect(toggle).not.toBeDisabled();

      await user.click(toggle);

      expect(toggle).toHaveAttribute('data-state', 'checked');
    });
  });

  describe('plural/singular player count', () => {
    it('should show singular "player" for one player', () => {
      setup({ draftList: mockDraftListSingle });

      expect(screen.getByText('1 player in your draft list')).toBeInTheDocument();
    });

    it('should show plural "players" for multiple players', () => {
      setup({ draftList: mockDraftListMultiple });

      expect(screen.getByText('2 players in your draft list')).toBeInTheDocument();
    });
  });

  describe('refreshing saved players', () => {
    it("should update saved players from Yahoo's lists once they load", () => {
      setup({ draftList: mockDraftListSingle });

      expect(draftListMocks.refreshPlayers).toHaveBeenCalledTimes(1);
      expect(draftListMocks.refreshPlayers).toHaveBeenCalledWith(
        expect.arrayContaining([expect.objectContaining({ player_key: '431.p.8967' })])
      );
    });

    it("should leave saved players alone when Yahoo's lists fail to load", () => {
      setup({ draftList: mockDraftListSingle, poolError: new Error('Forbidden') });

      expect(draftListMocks.refreshPlayers).not.toHaveBeenCalled();
    });
  });

  describe('CSV import matching', () => {
    type PoolOverrides = Record<string, unknown>;

    // Separate results for the batter and pitcher pools
    const mockPools = (batters: PoolOverrides, pitchers: PoolOverrides) => {
      setupDraftListMock();
      setupPlayersManagerMock(mockMixedPlayersWithRank);
      setupInfiniteScrollMock();
      mockUsePlayerPool.mockImplementation(({ playerType }) =>
        createMockPlayerPoolResult(playerType === 'ALL_BATTERS' ? batters : pitchers)
      );
    };

    const renderBuilder = () =>
      render(<DraftListBuilder importSheetOpen onImportSheetOpenChange={jest.fn()} />, {
        wrapper: ({ children }) => <TooltipProvider>{children}</TooltipProvider>,
      });

    const uploadCsv = async (content: string) => {
      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      await userEvent.upload(fileInput, createMockFile(content));
    };

    it('should match names in the player pool and report names outside it as not found', async () => {
      setup({ importSheetOpen: true });
      const inPool = mockMixedPlayersWithRank[0];

      await uploadCsv(`${inPool.name.full},${inPool.editorial_team_abbr}\nDeep Bench Prospect,XXX`);

      await waitFor(() => {
        expect(screen.getByText(/1 of 2 players matched/)).toBeInTheDocument();
      });
      expect(screen.getByText('Deep Bench Prospect')).toBeInTheDocument();
      expect(screen.getByText('Not found')).toBeInTheDocument();
    });

    it('should explain when the player pool failed to load', () => {
      setup({ importSheetOpen: true, poolError: new Error('Forbidden') });

      expect(
        screen.getByText("Player data couldn't load from Yahoo, so imported names can't be matched yet.")
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Choose CSV File' })).toBeDisabled();
    });

    it('should wait until both pools have loaded', () => {
      mockPools({}, { data: undefined, isLoading: true, isFetching: true });
      renderBuilder();

      expect(screen.getByText(/^Loading players\./)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Choose CSV File' })).toBeDisabled();
    });

    it('should keep import available when a refetch fails but both pools are cached', () => {
      mockPools({ error: new Error('Too many requests') }, {});
      renderBuilder();

      expect(screen.getByRole('button', { name: 'Choose CSV File' })).toBeEnabled();
    });

    it('should block import while offline with a pool missing', () => {
      mockPools({}, { data: undefined, isPaused: true });
      renderBuilder();

      expect(screen.getByText("You're offline. You can import players when you reconnect.")).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Choose CSV File' })).toBeDisabled();
    });

    it('should keep draft list players outside the pools when replacing the list', async () => {
      const outsidePool: StoredDraftPlayer = {
        player_key: 'mlb.p.620', name: 'Deep Bench', team: 'ORC', position: 'OF', originalRank: 620,
      };
      mockPools({ data: mockMixedPlayersWithRank }, { data: mockMixedPlayersWithRank });
      const { importPlayers } = setupDraftListMock([outsidePool]);
      renderBuilder();

      await userEvent.click(screen.getByLabelText('Replace existing list'));
      await uploadCsv('Deep Bench,ORC');
      await userEvent.click(await screen.findByRole('button', { name: 'Import 1 Player' }));

      expect(importPlayers).toHaveBeenCalledWith([{ ...outsidePool, originalRank: 1 }], 'replace');
    });

    it.each([
      ['a multi-word first name', 'Juan Carlos Smith', 'Juan Smith'],
      ['a suffix', 'Luis Garcia Jr.', 'L Garcia'],
    ])('should match a draft list player outside the pools who has %s', async (_case, storedName, csvName) => {
      const outsidePool: StoredDraftPlayer = {
        player_key: 'mlb.p.620', name: storedName, team: 'ORC', position: 'OF', originalRank: 620,
      };
      mockPools({ data: mockMixedPlayersWithRank }, { data: mockMixedPlayersWithRank });
      const { importPlayers } = setupDraftListMock([outsidePool]);
      renderBuilder();

      await userEvent.click(screen.getByLabelText('Replace existing list'));
      await uploadCsv(`${csvName},ORC\nSomeone Else Jr.,ORC`);
      await userEvent.click(await screen.findByRole('button', { name: 'Import 1 Player' }));

      expect(importPlayers).toHaveBeenCalledWith([{ ...outsidePool, originalRank: 1 }], 'replace');
    });

    it('should retry only the pool that failed', async () => {
      const refetchBatters = jest.fn();
      const refetchPitchers = jest.fn();
      mockPools(
        { refetch: refetchBatters },
        { data: undefined, error: new Error('Forbidden'), refetch: refetchPitchers }
      );
      renderBuilder();

      await userEvent.click(screen.getByRole('button', { name: 'Try Again' }));

      expect(refetchPitchers).toHaveBeenCalledTimes(1);
      expect(refetchBatters).not.toHaveBeenCalled();
    });
  });

  it('should explain being offline instead of showing no players', () => {
    setup({ players: [], playersManagerOverrides: { isOffline: true } });

    expect(screen.getByText("You're offline. Players will load when you reconnect.")).toBeInTheDocument();
    expect(screen.queryByText('No players found.')).not.toBeInTheDocument();
  });

  it('should show an error with a retry when available players fail to load', async () => {
    const refetch = jest.fn();
    setup({ players: [], playersManagerOverrides: { error: new Error('Forbidden'), refetch } });

    expect(screen.getByText("Couldn't load players from Yahoo.")).toBeInTheDocument();
    expect(screen.queryByText('No players found.')).not.toBeInTheDocument();
    expect(screen.queryByText(/Showing 0 of 0/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Try Again' }));

    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
