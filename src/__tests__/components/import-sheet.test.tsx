import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ImportSheet } from '@/components/draft-list/import-sheet';
import { createMockPlayerWithRank } from '@/__tests__/utils/test-fixtures';
import { createMockFile } from '@/__tests__/utils/test-helpers';
import { toStoredPlayer } from '@/types/draft-list';
import type { PlayerWithRank } from '@/types/yahoo-fantasy';

const mockPlayers: PlayerWithRank[] = [
  createMockPlayerWithRank({
    player_key: 'mlb.p.1',
    name: { full: 'Mike Trout', first: 'Mike', last: 'Trout' },
    editorial_team_abbr: 'LAA',
  }),
  createMockPlayerWithRank({
    player_key: 'mlb.p.2',
    name: { full: 'Aaron Judge', first: 'Aaron', last: 'Judge' },
    editorial_team_abbr: 'NYY',
  }),
  createMockPlayerWithRank({
    player_key: 'mlb.p.3',
    name: { full: 'Shohei Ohtani', first: 'Shohei', last: 'Ohtani' },
    editorial_team_abbr: 'LAD',
  }),
];

const [savedTrout, savedJudge, savedOhtani] = mockPlayers.map(toStoredPlayer);

describe('ImportSheet', () => {
  const defaultProps = {
    open: true,
    onOpenChange: jest.fn(),
    availablePlayers: mockPlayers,
    currentPlayers: [],
    onImport: jest.fn(() => ({ success: true })),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('rendering', () => {
    it('renders sheet with title and description', () => {
      render(<ImportSheet {...defaultProps} />);
      expect(screen.getByText('Import Draft List')).toBeInTheDocument();
      expect(screen.getByText(/Import player rankings from a CSV/)).toBeInTheDocument();
    });

    it('renders import mode options', () => {
      render(<ImportSheet {...defaultProps} />);
      expect(screen.getByLabelText('Append to list')).toBeInTheDocument();
      expect(screen.getByLabelText('Replace existing list')).toBeInTheDocument();
    });

    it('renders CSV format options', () => {
      render(<ImportSheet {...defaultProps} />);
      expect(screen.getAllByText('2 Columns')).toHaveLength(2);
      expect(screen.getByText('Single Column')).toBeInTheDocument();
    });

    it('renders file upload area', () => {
      render(<ImportSheet {...defaultProps} />);
      expect(screen.getByText('Drag & drop CSV file here')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Choose CSV File' })).toBeInTheDocument();
    });

    it('opens the file picker from the keyboard', async () => {
      const user = userEvent.setup();
      const openPicker = jest.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => {});
      render(<ImportSheet {...defaultProps} />);

      const chooseButton = screen.getByRole('button', { name: 'Choose CSV File' });
      chooseButton.focus();
      await user.keyboard('{Enter}');

      expect(chooseButton).toHaveFocus();
      expect(openPicker).toHaveBeenCalledTimes(1);
      openPicker.mockRestore();
    });

    it('renders cancel button', () => {
      render(<ImportSheet {...defaultProps} />);
      expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument();
    });
  });

  describe('file upload', () => {
    it('processes valid CSV file and shows preview', async () => {
      render(<ImportSheet {...defaultProps} />);

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const file = createMockFile('Mike Trout,LAA\nAaron Judge,NYY');

      await userEvent.upload(fileInput, file);

      await waitFor(() => {
        expect(screen.getByText(/2 of 2 players matched/)).toBeInTheDocument();
      });
    });

    it('shows preview table with matched players', async () => {
      render(<ImportSheet {...defaultProps} />);

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const file = createMockFile('Mike Trout,LAA');

      await userEvent.upload(fileInput, file);

      await waitFor(() => {
        expect(screen.getByText('Mike Trout')).toBeInTheDocument();
        expect(screen.getByText('LAA')).toBeInTheDocument();
        expect(screen.getByText('Matched')).toBeInTheDocument();
      });
    });

    it('shows unmatched players with warning', async () => {
      render(<ImportSheet {...defaultProps} />);

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const file = createMockFile('Unknown Player,XXX');

      await userEvent.upload(fileInput, file);

      await waitFor(() => {
        expect(screen.getByText('Not found')).toBeInTheDocument();
        expect(screen.getByText(/0 of 1 players matched/)).toBeInTheDocument();
      });
    });

    it('shows error for empty file', async () => {
      const emptyFile = new File([''], 'empty.csv', { type: 'text/csv' });
      Object.defineProperty(emptyFile, 'size', { value: 0 });

      render(<ImportSheet {...defaultProps} />);

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;

      fireEvent.change(fileInput, { target: { files: [emptyFile] } });

      await waitFor(() => {
        expect(screen.getByText('File is empty')).toBeInTheDocument();
      });
    });

    it('shows error for file that is too large', async () => {
      const largeFile = createMockFile('x');
      Object.defineProperty(largeFile, 'size', { value: 2 * 1024 * 1024 });

      render(<ImportSheet {...defaultProps} />);

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;

      fireEvent.change(fileInput, { target: { files: [largeFile] } });

      await waitFor(() => {
        expect(screen.getByText('File too large (max 1MB)')).toBeInTheDocument();
      });
    });

    it('handles drag and drop', async () => {
      render(<ImportSheet {...defaultProps} />);

      const dropZone = screen.getByText('Drag & drop CSV file here').parentElement!;
      const file = createMockFile('Mike Trout,LAA');

      const dataTransfer = {
        files: [file],
        types: ['Files'],
      };

      fireEvent.dragOver(dropZone, { dataTransfer });
      fireEvent.drop(dropZone, { dataTransfer });

      await waitFor(() => {
        expect(screen.getByText(/1 of 1 players matched/)).toBeInTheDocument();
      });
    });
  });

  describe('import mode', () => {
    it('filters duplicates in append mode', async () => {
      render(<ImportSheet {...defaultProps} currentPlayers={[savedTrout]} />);

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const file = createMockFile('Mike Trout,LAA\nAaron Judge,NYY');

      await userEvent.upload(fileInput, file);

      await waitFor(() => {
        expect(screen.getByText(/1 of 2 players matched/)).toBeInTheDocument();
        expect(screen.getByText(/1 already in list/)).toBeInTheDocument();
      });
    });

    it("counts a player saved under last season's key as already in the list", async () => {
      render(<ImportSheet {...defaultProps} currentPlayers={[{ ...savedTrout, player_key: '458.p.1' }]} />);

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      await userEvent.upload(fileInput, createMockFile('Mike Trout,LAA\nAaron Judge,NYY'));

      expect(await screen.findByText(/1 of 2 players matched/)).toBeInTheDocument();
      expect(screen.getByText(/1 already in list/)).toBeInTheDocument();
    });

    it('includes all players in replace mode', async () => {
      render(<ImportSheet {...defaultProps} currentPlayers={[savedTrout]} />);

      // Switch to replace mode
      await userEvent.click(screen.getByLabelText('Replace existing list'));

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const file = createMockFile('Mike Trout,LAA\nAaron Judge,NYY');

      await userEvent.upload(fileInput, file);

      await waitFor(() => {
        expect(screen.getByText(/2 of 2 players matched/)).toBeInTheDocument();
        expect(screen.queryByText(/already in list/)).not.toBeInTheDocument();
      });
    });

    it('re-processes file when mode changes', async () => {
      render(<ImportSheet {...defaultProps} currentPlayers={[savedTrout]} />);

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const file = createMockFile('Mike Trout,LAA\nAaron Judge,NYY');

      await userEvent.upload(fileInput, file);

      await waitFor(() => {
        expect(screen.getByText(/1 of 2 players matched/)).toBeInTheDocument();
      });

      // Switch to replace mode
      await userEvent.click(screen.getByLabelText('Replace existing list'));

      await waitFor(() => {
        expect(screen.getByText(/2 of 2 players matched/)).toBeInTheDocument();
      });
    });
  });

  describe('CSV format selection', () => {
    it('changes layout without file', async () => {
      render(<ImportSheet {...defaultProps} />);

      // Initially multi-first-last is selected
      const radioGroups = screen.getAllByRole('radiogroup');
      expect(radioGroups.length).toBeGreaterThan(0);

      // Switch to single column format by clicking the radio button
      const singleOption = screen.getByRole('radio', { name: /Single Column/i });
      await userEvent.click(singleOption);

      // Verify it can be selected without error
      expect(singleOption).toBeChecked();
    });
  });

  describe('import action', () => {
    it('shows import button with count after file upload', async () => {
      render(<ImportSheet {...defaultProps} />);

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const file = createMockFile('Mike Trout,LAA\nAaron Judge,NYY');

      await userEvent.upload(fileInput, file);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Import 2 Players' })).toBeInTheDocument();
      });
    });

    it('calls onImport with matched players on import', async () => {
      const onImport = jest.fn(() => ({ success: true }));
      render(<ImportSheet {...defaultProps} onImport={onImport} />);

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const file = createMockFile('Mike Trout,LAA');

      await userEvent.upload(fileInput, file);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Import 1 Player' })).toBeInTheDocument();
      });

      await userEvent.click(screen.getByRole('button', { name: 'Import 1 Player' }));

      expect(onImport).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ player_key: 'mlb.p.1', name: 'Mike Trout' }),
        ]),
        'append'
      );
    });

    it('closes sheet on successful import', async () => {
      const onOpenChange = jest.fn();
      const onImport = jest.fn(() => ({ success: true }));
      render(<ImportSheet {...defaultProps} onOpenChange={onOpenChange} onImport={onImport} />);

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const file = createMockFile('Mike Trout,LAA');

      await userEvent.upload(fileInput, file);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Import 1 Player' })).toBeInTheDocument();
      });

      await userEvent.click(screen.getByRole('button', { name: 'Import 1 Player' }));

      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('shows error on failed import', async () => {
      const onImport = jest.fn(() => ({ success: false, error: 'Import failed' }));
      render(<ImportSheet {...defaultProps} onImport={onImport} />);

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const file = createMockFile('Mike Trout,LAA');

      await userEvent.upload(fileInput, file);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Import 1 Player' })).toBeInTheDocument();
      });

      await userEvent.click(screen.getByRole('button', { name: 'Import 1 Player' }));

      await waitFor(() => {
        expect(screen.getByText('Import failed')).toBeInTheDocument();
      });
    });

    it('disables import button when no matches', async () => {
      render(<ImportSheet {...defaultProps} />);

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const file = createMockFile('Unknown Player,XXX');

      await userEvent.upload(fileInput, file);

      await waitFor(() => {
        expect(screen.getByRole('button', { name: 'Import 0 Players' })).toBeDisabled();
      });
    });
  });

  describe('when player data failed to load', () => {
    const poolErrorMessage =
      "Player data couldn't load from Yahoo, so imported names can't be matched yet.";

    it('explains the failure and disables choosing a file', () => {
      render(<ImportSheet {...defaultProps} availablePlayers={[]} poolStatus="error" />);

      expect(screen.getByRole('alert')).toHaveTextContent(poolErrorMessage);
      expect(screen.getByRole('button', { name: 'Choose CSV File' })).toBeDisabled();
    });

    it('ignores dropped files', () => {
      render(<ImportSheet {...defaultProps} availablePlayers={[]} poolStatus="error" />);

      const dropZone = screen.getByText('Drag & drop CSV file here').parentElement!;
      const file = createMockFile('Mike Trout,LAA');
      fireEvent.drop(dropZone, { dataTransfer: { files: [file], types: ['Files'] } });

      expect(file.text).not.toHaveBeenCalled();
      expect(screen.getByText('Drag & drop CSV file here')).toBeInTheDocument();
      expect(screen.queryByText(/players matched/)).not.toBeInTheDocument();
    });

    it('retries loading player data', async () => {
      const onRetryPools = jest.fn();
      render(<ImportSheet {...defaultProps} availablePlayers={[]} poolStatus="error" onRetryPools={onRetryPools} />);

      await userEvent.click(screen.getByRole('button', { name: 'Try Again' }));

      expect(onRetryPools).toHaveBeenCalledTimes(1);
    });

    it('disables import even when a preview is showing', async () => {
      const { rerender } = render(<ImportSheet {...defaultProps} />);

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      await userEvent.upload(fileInput, createMockFile('Mike Trout,LAA'));
      expect(await screen.findByRole('button', { name: 'Import 1 Player' })).toBeEnabled();

      rerender(<ImportSheet {...defaultProps} poolStatus="error" />);

      expect(screen.getByRole('button', { name: 'Import 1 Player' })).toBeDisabled();
    });
  });

  describe('while player data is loading', () => {
    it('explains the wait and does not accept files', () => {
      render(<ImportSheet {...defaultProps} availablePlayers={[]} poolStatus="loading" />);

      const file = createMockFile('Mike Trout,LAA');
      const dropZone = screen.getByText('Drag & drop CSV file here').parentElement!;
      fireEvent.drop(dropZone, { dataTransfer: { files: [file], types: ['Files'] } });

      expect(screen.getByRole('status')).toHaveTextContent('Loading players.');
      expect(screen.getByRole('button', { name: 'Choose CSV File' })).toBeDisabled();
      expect(file.text).not.toHaveBeenCalled();
    });
  });

  it('explains being offline and does not accept files', () => {
    render(<ImportSheet {...defaultProps} availablePlayers={[]} poolStatus="offline" />);

    expect(screen.getByRole('alert')).toHaveTextContent("You're offline. You can import players when you reconnect.");
    expect(screen.getByRole('button', { name: 'Choose CSV File' })).toBeDisabled();
  });

  describe('when the file leaves out current draft list players', () => {
    const uploadTrout = async () => {
      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      await userEvent.upload(fileInput, createMockFile('Mike Trout,LAA'));
      await screen.findByText(/players matched/);
    };

    it.each([
      ['1 player', [savedTrout, savedJudge]],
      ['2 players', [savedTrout, savedJudge, savedOhtani]],
    ])('warns that replacing removes %s', async (count, currentPlayers) => {
      render(<ImportSheet {...defaultProps} currentPlayers={currentPlayers} />);
      await userEvent.click(screen.getByLabelText('Replace existing list'));

      await uploadTrout();

      expect(screen.getByRole('alert')).toHaveTextContent(
        `Importing will remove ${count} from your current draft list.`
      );
    });

    it.each([
      ['', savedTrout],
      [" saved under last season's key", { ...savedTrout, player_key: '458.p.1' }],
    ])('does not warn when replacing keeps every player%s', async (_case, currentPlayer) => {
      render(<ImportSheet {...defaultProps} currentPlayers={[currentPlayer]} />);
      await userEvent.click(screen.getByLabelText('Replace existing list'));

      await uploadTrout();

      expect(screen.queryByText(/Importing will remove/)).not.toBeInTheDocument();
    });

    it('does not warn when appending', async () => {
      render(<ImportSheet {...defaultProps} currentPlayers={[savedJudge]} />);

      await uploadTrout();

      expect(screen.queryByText(/Importing will remove/)).not.toBeInTheDocument();
    });
  });

  it('explains the player limit when names are unmatched', async () => {
    render(<ImportSheet {...defaultProps} />);

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await userEvent.upload(fileInput, createMockFile('Unknown Player,XXX'));

    expect(await screen.findByText(/Only players on your draft list and the top 500 batters and 400 pitchers/)).toBeInTheDocument();
  });

  describe('format hint', () => {
    const hint = /choose the Single Column format/;
    const upload = async (content: string) => {
      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      await userEvent.upload(fileInput, createMockFile(content));
      await screen.findByText(/\d+ players matched/);
    };

    it('suggests Single Column when a one-column file matches nobody, until the format is changed', async () => {
      render(<ImportSheet {...defaultProps} />);

      await upload('"Mike Trout, LAA"\n"Aaron Judge, NYY"');
      expect(screen.getByRole('status')).toHaveTextContent(hint);

      await userEvent.click(screen.getByRole('radio', { name: /Single Column/i }));
      expect(screen.getByText(/2 of 2 players matched/)).toBeInTheDocument();
      expect(screen.queryByText(hint)).not.toBeInTheDocument();
    });

    it.each([
      { file: 'two columns', content: 'Unknown Player,XXX' },
      { file: 'names only', content: 'Unknown Player\nOther Player' },
      { file: 'one column with a match', content: '"Mike, Trout"\n"Unknown, Player"' },
    ])('does not suggest it for $file', async ({ content }) => {
      render(<ImportSheet {...defaultProps} />);

      await upload(content);

      expect(screen.queryByText(hint)).not.toBeInTheDocument();
    });
  });

  describe('cancel and close', () => {
    it('calls onOpenChange when cancel is clicked', async () => {
      const onOpenChange = jest.fn();
      render(<ImportSheet {...defaultProps} onOpenChange={onOpenChange} />);

      await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it('resets state when sheet closes', async () => {
      const { rerender } = render(<ImportSheet {...defaultProps} />);

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const file = createMockFile('Mike Trout,LAA');

      await userEvent.upload(fileInput, file);

      await waitFor(() => {
        expect(screen.getByText(/1 of 1 players matched/)).toBeInTheDocument();
      });

      // Close and reopen sheet
      rerender(<ImportSheet {...defaultProps} open={false} />);
      rerender(<ImportSheet {...defaultProps} open={true} />);

      // Should be back to upload state
      expect(screen.getByText('Drag & drop CSV file here')).toBeInTheDocument();
    });
  });
});
