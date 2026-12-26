import {
  validateFile,
  parseCSV,
  matchPlayers,
  toStoredPlayers,
  filterDuplicates,
  MAX_FILE_SIZE,
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_TYPES,
  IMPORT_OPTIONS,
} from '@/lib/csv-import';
import { createMockPlayerWithRank } from '@/__tests__/utils/test-fixtures';
import { createMockFile } from '@/__tests__/utils/test-helpers';
import type { PlayerWithRank } from '@/types/yahoo-fantasy';

describe('csv-import', () => {
  describe('constants', () => {
    it('exports file size limit', () => {
      expect(MAX_FILE_SIZE).toBe(1024 * 1024);
    });

    it('exports allowed extensions', () => {
      expect(ALLOWED_EXTENSIONS).toContain('.csv');
      expect(ALLOWED_EXTENSIONS).toContain('.txt');
    });

    it('exports allowed mime types', () => {
      expect(ALLOWED_MIME_TYPES).toContain('text/csv');
      expect(ALLOWED_MIME_TYPES).toContain('text/plain');
    });

    it('exports import options', () => {
      expect(IMPORT_OPTIONS).toHaveLength(3);
      expect(IMPORT_OPTIONS.map(o => o.value)).toEqual(['multi-first-last', 'multi-last-first', 'single']);
    });
  });

  describe('validateFile', () => {
    it('returns valid for a proper CSV file', () => {
      const file = createMockFile('name,team\nMike Trout,LAA', 'players.csv', 'text/csv');
      const result = validateFile(file);
      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('returns error for empty file', () => {
      const file = createMockFile('', 'empty.csv', 'text/csv', 0);
      const result = validateFile(file);
      expect(result.valid).toBe(false);
      expect(result.error).toBe('File is empty');
    });

    it('returns error for file exceeding size limit', () => {
      const file = createMockFile('x', 'large.csv', 'text/csv', MAX_FILE_SIZE + 1);
      const result = validateFile(file);
      expect(result.valid).toBe(false);
      expect(result.error).toBe('File too large (max 1MB)');
    });

    it('returns valid for .txt extension', () => {
      const file = createMockFile('Mike Trout, LAA', 'players.txt', 'text/plain');
      const result = validateFile(file);
      expect(result.valid).toBe(true);
    });

    it('returns valid for empty mime type with valid extension', () => {
      const file = createMockFile('Mike Trout, LAA', 'players.csv', '');
      const result = validateFile(file);
      expect(result.valid).toBe(true);
    });

    it('returns error for invalid file type', () => {
      const file = createMockFile('data', 'players.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      const result = validateFile(file);
      expect(result.valid).toBe(false);
      expect(result.error).toBe('Please upload a CSV file');
    });
  });

  describe('parseCSV', () => {
    describe('single column format', () => {
      it('parses multi-column CSV in single mode using first column', () => {
        const content = '"Mike Trout, LAA",extra\n"Aaron Judge, NYY",extra';
        const result = parseCSV(content, 'single');
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.rows).toHaveLength(2);
          expect(result.rows[0].name).toBe('Mike Trout');
          expect(result.rows[0].team).toBe('LAA');
          expect(result.rows[1].name).toBe('Aaron Judge');
          expect(result.rows[1].team).toBe('NYY');
        }
      });

      it('parses name with team in single value', () => {
        const content = 'Name,Extra\n"Mike Trout, LAA",data';
        const result = parseCSV(content, 'single');
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.rows[0].name).toBe('Mike Trout');
          expect(result.rows[0].team).toBe('LAA');
        }
      });

      it('skips header row', () => {
        const content = 'Name,Extra\n"Mike Trout, LAA",data';
        const result = parseCSV(content, 'single');
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.rows).toHaveLength(1);
          expect(result.rows[0].name).toBe('Mike Trout');
        }
      });

      const trout = { name: 'Mike Trout', team: 'LAA' };
      const judge = { name: 'Aaron Judge', team: 'NYY' };

      it.each([
        { file: 'one quoted column', content: '"Mike Trout, LAA"\n"Aaron Judge, NYY"', expected: [trout, judge] },
        { file: 'names only', content: 'Mike Trout\nAaron Judge', expected: [{ name: 'Mike Trout' }, { name: 'Aaron Judge' }] },
        { file: 'unquoted teams', content: 'Mike Trout, LAA\nAaron Judge, NYY', expected: [trout, judge] },
        { file: 'quoted and unquoted rows', content: '"Mike Trout, LAA"\nAaron Judge, NYY', expected: [trout, judge] },
        { file: 'a player with no team', content: '"Mike Trout, "\n"Aaron Judge, NYY"', expected: [{ name: 'Mike Trout' }, judge] },
      ])('parses a file with $file', ({ content, expected }) => {
        expect(parseCSV(content, 'single')).toMatchObject({
          success: true,
          rows: expected.map(({ name, ...rest }) => ({ name, team: undefined, ...rest })),
        });
      });

      it.each(['"Name, Team"', 'Name, Team', '"Player, Pos"'])('skips the header row %s', (header) => {
        expect(parseCSV(`${header}\n"Mike Trout, LAA"`, 'single')).toMatchObject({
          success: true,
          rows: [trout],
        });
      });

      describe.each([
        { quotes: 'with', wrap: (row: string) => `"${row}"` },
        { quotes: 'without', wrap: (row: string) => row },
      ])('rows $quotes quotes', ({ wrap }) => {
        it.each([
          { row: 'Mike Trout, LAA, OF', name: 'Mike Trout', team: 'LAA' },
          { row: 'Mike Trout, OF, LAA', name: 'Mike Trout', team: 'LAA' },
          { row: 'Mike Trout, Util, LAA', name: 'Mike Trout', team: 'LAA' },
          { row: 'Mike Trout, INF, LAA', name: 'Mike Trout', team: 'LAA' },
          { row: 'Mike Trout, C/1B, LAA', name: 'Mike Trout', team: 'LAA' },
          { row: 'Mike Trout, 2024, LAA', name: 'Mike Trout', team: 'LAA' },
          { row: 'Mike Trout, C', name: 'Mike Trout', team: undefined },
          { row: 'Mike Trout, Los Angeles', name: 'Mike Trout', team: undefined },
          { row: 'Luis Garcia, Jr., WSH', name: 'Luis Garcia Jr.', team: 'WSH' },
          { row: 'Luis Garcia Jr., WSH', name: 'Luis Garcia Jr.', team: 'WSH' },
          { row: 'Luis Garcia, III', name: 'Luis Garcia III', team: undefined },
        ])('reads "$row" as $name, $team', ({ row, name, team }) => {
          expect(parseCSV(wrap(row), 'single')).toMatchObject({ success: true, rows: [{ name, team }] });
        });
      });
    });

    describe('multi-column format', () => {
      it.each(['multi-first-last', 'multi-last-first'] as const)('parses a names-only file (%s)', (layout) => {
        expect(parseCSV('Mike Trout\nAaron Judge', layout)).toMatchObject({
          success: true,
          rows: [{ name: 'Mike Trout' }, { name: 'Aaron Judge' }],
        });
      });

      it('parses two columns with team', () => {
        const content = 'Mike Trout,LAA\nAaron Judge,NYY';
        const result = parseCSV(content, 'multi-first-last');
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.rows).toHaveLength(2);
          expect(result.rows[0].name).toBe('Mike Trout');
          expect(result.rows[0].team).toBe('LAA');
        }
      });

      it('handles "Last, First" format in name column', () => {
        const content = '"Trout, Mike",LAA';
        const result = parseCSV(content, 'multi-last-first');
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.rows[0].name).toBe('Mike Trout');
        }
      });

      it('handles "First, Last" format in name column', () => {
        const content = '"Mike, Trout",LAA';
        const result = parseCSV(content, 'multi-first-last');
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.rows[0].name).toBe('Mike Trout');
        }
      });

      it('detects rank column and uses correct name column', () => {
        const content = '1,Mike Trout,LAA\n2,Aaron Judge,NYY';
        const result = parseCSV(content, 'multi-first-last');
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.rows[0].name).toBe('Mike Trout');
          expect(result.rows[1].name).toBe('Aaron Judge');
        }
      });

      it('skips header row with common headers', () => {
        const content = 'Player,Team\nMike Trout,LAA';
        const result = parseCSV(content, 'multi-first-last');
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.rows).toHaveLength(1);
          expect(result.rows[0].name).toBe('Mike Trout');
        }
      });
    });

    describe('error handling', () => {
      it('returns error for empty content', () => {
        expect(parseCSV('', 'single')).toEqual({ success: false, error: 'No player data found in file' });
      });

      it('returns error for a quote that is never closed', () => {
        const result = parseCSV('"Mike Trout, LAA\nAaron Judge, NYY', 'single');
        expect(result).toEqual({ success: false, error: 'Quoted field unterminated' });
      });

      it('returns error when only header row exists', () => {
        const result = parseCSV('Name,Team', 'multi-first-last');
        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.error).toBe('No player data found in file');
        }
      });

      it('returns error when no valid names found', () => {
        const result = parseCSV('   \n   ', 'single');
        expect(result.success).toBe(false);
      });
    });
  });

  describe('matchPlayers', () => {
    const mockPlayers: PlayerWithRank[] = [
      createMockPlayerWithRank({
        player_key: 'mlb.p.1',
        name: { full: 'Mike Trout', first: 'Mike', last: 'Trout' },
        editorial_team_abbr: 'LAA',
      }),
      createMockPlayerWithRank({
        player_key: 'mlb.p.2',
        name: { full: 'José Ramírez', first: 'José', last: 'Ramírez' },
        editorial_team_abbr: 'CLE',
      }),
      createMockPlayerWithRank({
        player_key: 'mlb.p.3',
        name: { full: 'Aaron Judge', first: 'Aaron', last: 'Judge' },
        editorial_team_abbr: 'NYY',
      }),
      createMockPlayerWithRank({
        player_key: 'mlb.p.4',
        name: { full: 'Luis Garcia Jr.', first: 'Luis', last: 'Garcia Jr.' },
        editorial_team_abbr: 'WSH',
      }),
    ];

    it('matches exact full name', () => {
      const parsed = [{ name: 'Mike Trout', rawRow: ['Mike Trout'] }];
      const results = matchPlayers(parsed, mockPlayers);
      expect(results).toHaveLength(1);
      expect(results[0].matched?.player_key).toBe('mlb.p.1');
      expect(results[0].confidence).toBe('exact');
    });

    it('matches with accent normalization', () => {
      const parsed = [{ name: 'Jose Ramirez', rawRow: ['Jose Ramirez'] }];
      const results = matchPlayers(parsed, mockPlayers);
      expect(results).toHaveLength(1);
      expect(results[0].matched?.player_key).toBe('mlb.p.2');
      expect(results[0].confidence).toBe('exact');
    });

    it('matches by last name and team', () => {
      const parsed = [{ name: 'Aaron Judge', team: 'NYY', rawRow: ['Aaron Judge', 'NYY'] }];
      const results = matchPlayers(parsed, mockPlayers);
      expect(results).toHaveLength(1);
      expect(results[0].matched?.player_key).toBe('mlb.p.3');
    });

    it('matches a last name alone by team', () => {
      const parsed = [{ name: 'Judge', team: 'NYY', rawRow: ['Judge', 'NYY'] }];
      const results = matchPlayers(parsed, mockPlayers);
      expect(results[0].matched?.player_key).toBe('mlb.p.3');
    });

    it('matches by last name and team when the name has a suffix', () => {
      const parsed = [{ name: 'L. Garcia Jr.', team: 'WSH', rawRow: ['L. Garcia Jr.', 'WSH'] }];
      const results = matchPlayers(parsed, mockPlayers);
      expect(results[0].matched?.player_key).toBe('mlb.p.4');
    });

    it.each([
      { name: 'M. Trout', team: 'LAA', matched: 'Mike Trout' },
      { name: 'Michael Trout', team: 'LAA', matched: 'Mike Trout' },
      { name: 'Jose A. Ramirez', team: 'CLE', matched: 'José Ramírez' },
      { name: 'Josh Trout', team: 'LAA', matched: undefined },
      { name: 'Andy Garcia Jr.', team: 'WSH', matched: undefined },
    ])('matches "$name" by last name and team to $matched', ({ name, team, matched }) => {
      const [result] = matchPlayers([{ name, team, rawRow: [] }], mockPlayers);
      expect(result.matched?.name.full).toBe(matched);
    });

    it('matches by last name and team when the player has no first name', () => {
      const garcia = createMockPlayerWithRank({
        name: { full: 'Garcia Jr.', first: '', last: 'Garcia Jr.' },
        editorial_team_abbr: 'WSH',
      });
      const [result] = matchPlayers([{ name: 'Luis Garcia Jr.', team: 'WSH', rawRow: [] }], [garcia]);
      expect(result.matched).toBe(garcia);
    });

    it('matches a suffix written after a comma to the player with that suffix', () => {
      const garcia = createMockPlayerWithRank({
        player_key: 'mlb.p.5',
        name: { full: 'Luis Garcia', first: 'Luis', last: 'Garcia' },
        editorial_team_abbr: 'HOU',
      });
      const parsed = parseCSV('Luis Garcia, Jr., WSH', 'single');
      const [result] = matchPlayers(parsed.success ? parsed.rows : [], [...mockPlayers, garcia]);
      expect(result.matched?.name.full).toBe('Luis Garcia Jr.');
    });

    describe('when two players on a team share a last name', () => {
      const garciaJr = mockPlayers[3];
      const garcia = createMockPlayerWithRank({
        player_key: 'mlb.p.5',
        name: { full: 'Luis Garcia', first: 'Luis', last: 'Garcia' },
        editorial_team_abbr: 'WSH',
      });
      const anaRamirez = createMockPlayerWithRank({
        player_key: 'mlb.p.6',
        name: { full: 'Ana Ramírez', first: 'Ana', last: 'Ramírez' },
        editorial_team_abbr: 'CLE',
      });

      it.each([
        ['L. Garcia Jr.', 'mlb.p.4'],
        ['L. Garcia Jr', 'mlb.p.4'],
        ['L. Garcia', 'mlb.p.5'],
        ['Luis Garcia Jr.', 'mlb.p.4'],
        ['Luis Garcia', 'mlb.p.5'],
      ])('matches %s to the player with the same suffix', (name, expected) => {
        // Both orders, so the result doesn't depend on which player is listed last
        for (const pool of [[garciaJr, garcia], [garcia, garciaJr]]) {
          const results = matchPlayers([{ name, team: 'WSH', rawRow: [name, 'WSH'] }], pool);
          expect(results[0].matched?.player_key).toBe(expected);
        }
      });

      it('does not match a suffixed name to a player without the suffix', () => {
        const results = matchPlayers([{ name: 'L. Garcia Jr.', team: 'WSH', rawRow: [] }], [garcia]);
        expect(results[0].matched).toBeNull();
      });

      it.each([
        ['Luis Garcia Jr.', garcia],
        ['Luis Garcia', garciaJr],
      ])('matches the full name %s when only the other form is listed', (name, player) => {
        const results = matchPlayers([{ name, rawRow: [name] }], [player]);
        expect(results[0].matched?.player_key).toBe(player.player_key);
      });

      it('leaves a full name unmatched when its suffix fits neither player', () => {
        const row = { name: 'Luis Garcia III', team: 'WSH', rawRow: ['Luis Garcia III', 'WSH'] };
        const results = matchPlayers([row], [garciaJr, garcia]);
        expect(results[0].matched).toBeNull();
      });

      it('leaves the row unmatched when the last name is ambiguous', () => {
        const results = matchPlayers(
          [{ name: 'J. Ramirez', team: 'CLE', rawRow: ['J. Ramirez', 'CLE'] }],
          [...mockPlayers, anaRamirez]
        );
        expect(results[0].matched).toBeNull();
        expect(results[0].confidence).toBe('none');
      });
    });

    it.each([
      ['in both pools', '469.p.1'],
      ["saved under last season's key", '458.p.1'],
    ])('matches a player listed twice, %s, to the later entry', (_case, firstKey) => {
      const trout = { name: { full: 'Mike Trout', first: 'Mike', last: 'Trout' }, editorial_team_abbr: 'LAA' };
      const earlier = createMockPlayerWithRank({ ...trout, player_key: firstKey });
      const later = createMockPlayerWithRank({ ...trout, player_key: '469.p.1' });
      const results = matchPlayers([{ name: 'M. Trout', team: 'LAA', rawRow: ['M. Trout', 'LAA'] }], [earlier, later]);
      expect(results[0].matched).toBe(later);
    });

    it('matches the later entry when a saved name has since gained a suffix', () => {
      const saved = createMockPlayerWithRank({
        player_key: '458.p.4',
        name: { full: 'Luis Garcia', first: 'Luis', last: 'Garcia' },
      });
      const current = createMockPlayerWithRank({
        player_key: '469.p.4',
        name: { full: 'Luis Garcia Jr.', first: 'Luis', last: 'Garcia Jr.' },
      });
      const results = matchPlayers([{ name: 'Luis Garcia', rawRow: ['Luis Garcia'] }], [saved, current]);
      expect(results[0].matched).toBe(current);
    });

    it('keeps players apart when they share an id but not a name', () => {
      const saved = createMockPlayerWithRank({
        player_key: '458.p.7',
        name: { full: 'Mike Trout', first: 'Mike', last: 'Trout' },
      });
      const current = createMockPlayerWithRank({
        player_key: '469.p.7',
        name: { full: 'Aaron Judge', first: 'Aaron', last: 'Judge' },
      });
      const results = matchPlayers([{ name: 'Mike Trout', rawRow: ['Mike Trout'] }], [saved, current]);
      expect(results[0].matched).toBe(saved);
    });

    it('returns no match for unknown player', () => {
      const parsed = [{ name: 'Unknown Player', rawRow: ['Unknown Player'] }];
      const results = matchPlayers(parsed, mockPlayers);
      expect(results).toHaveLength(1);
      expect(results[0].matched).toBeNull();
      expect(results[0].confidence).toBe('none');
    });

    it('handles case insensitive matching', () => {
      const parsed = [{ name: 'MIKE TROUT', rawRow: ['MIKE TROUT'] }];
      const results = matchPlayers(parsed, mockPlayers);
      expect(results[0].matched?.player_key).toBe('mlb.p.1');
    });
  });

  describe('toStoredPlayers', () => {
    it('converts matched players to stored format', () => {
      const matches = [
        {
          parsed: { name: 'Mike Trout', rawRow: ['Mike Trout'] },
          matched: createMockPlayerWithRank({
            player_key: 'mlb.p.1',
            name: { full: 'Mike Trout', first: 'Mike', last: 'Trout' },
            editorial_team_abbr: 'LAA',
          }),
          confidence: 'exact' as const,
        },
      ];
      const result = toStoredPlayers(matches);
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        player_key: 'mlb.p.1',
        name: 'Mike Trout',
        team: 'LAA',
        position: 'OF',
        originalRank: 1,
      });
    });

    it('filters out unmatched players', () => {
      const matches = [
        {
          parsed: { name: 'Mike Trout', rawRow: ['Mike Trout'] },
          matched: createMockPlayerWithRank({ player_key: 'mlb.p.1' }),
          confidence: 'exact' as const,
        },
        {
          parsed: { name: 'Unknown', rawRow: ['Unknown'] },
          matched: null,
          confidence: 'none' as const,
        },
      ];
      const result = toStoredPlayers(matches);
      expect(result).toHaveLength(1);
    });

    it('assigns sequential ranks starting from provided value', () => {
      const matches = [
        {
          parsed: { name: 'Player 1', rawRow: [] },
          matched: createMockPlayerWithRank({ player_key: 'mlb.p.1' }),
          confidence: 'exact' as const,
        },
        {
          parsed: { name: 'Player 2', rawRow: [] },
          matched: createMockPlayerWithRank({ player_key: 'mlb.p.2' }),
          confidence: 'exact' as const,
        },
      ];
      const result = toStoredPlayers(matches, 10);
      expect(result[0].originalRank).toBe(10);
      expect(result[1].originalRank).toBe(11);
    });
  });

  describe('filterDuplicates', () => {
    it('filters out players already in draft list', () => {
      const matches = [
        {
          parsed: { name: 'Mike Trout', rawRow: [] },
          matched: createMockPlayerWithRank({ player_key: 'mlb.p.1' }),
          confidence: 'exact' as const,
        },
        {
          parsed: { name: 'Aaron Judge', rawRow: [] },
          matched: createMockPlayerWithRank({ player_key: 'mlb.p.2' }),
          confidence: 'exact' as const,
        },
      ];
      const existingKeys = new Set(['mlb.p.1']);
      const result = filterDuplicates(matches, existingKeys);
      expect(result.newMatches).toHaveLength(1);
      expect(result.newMatches[0].matched?.player_key).toBe('mlb.p.2');
      expect(result.duplicateCount).toBe(1);
    });

    it('keeps unmatched players in results', () => {
      const matches = [
        {
          parsed: { name: 'Unknown', rawRow: [] },
          matched: null,
          confidence: 'none' as const,
        },
      ];
      const existingKeys = new Set<string>();
      const result = filterDuplicates(matches, existingKeys);
      expect(result.newMatches).toHaveLength(1);
      expect(result.duplicateCount).toBe(0);
    });

    it('returns zero duplicates when none exist', () => {
      const matches = [
        {
          parsed: { name: 'Mike Trout', rawRow: [] },
          matched: createMockPlayerWithRank({ player_key: 'mlb.p.1' }),
          confidence: 'exact' as const,
        },
      ];
      const existingKeys = new Set<string>();
      const result = filterDuplicates(matches, existingKeys);
      expect(result.newMatches).toHaveLength(1);
      expect(result.duplicateCount).toBe(0);
    });
  });
});
