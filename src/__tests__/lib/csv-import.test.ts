import {
  validateFile,
  parseCSV as parseCSVWithPlayers,
  matchPlayers,
  toStoredPlayers,
  markDuplicates,
  MAX_FILE_SIZE,
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_TYPES,
  IMPORT_OPTIONS,
  type ImportLayout,
} from '@/lib/csv-import';
import { createMockPlayerWithRank } from '@/__tests__/utils/test-fixtures';
import { createMockFile } from '@/__tests__/utils/test-helpers';
import { toStoredPlayer } from '@/types/draft-list';
import type { PlayerWithRank } from '@/types/yahoo-fantasy';

// Teams are recognized from the players loaded in the app
const teamPlayers = ['LAA', 'NYY', 'WSH'].map((team, index) =>
  createMockPlayerWithRank({ player_key: `469.p.9${index}`, editorial_team_abbr: team })
);
const parseCSV = (content: string, layout: ImportLayout) => parseCSVWithPlayers(content, layout, teamPlayers);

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

      it.each([
        { content: '"Mike Trout, OAK",LAA', name: 'Mike Trout', team: 'OAK' },
        { content: '"Mike Trout, KEEP, LAA",NYY', name: 'Mike Trout', team: 'LAA' },
        { content: '"Mike Trout, 2024",LAA', name: 'Mike Trout', team: 'LAA' },
        { content: '"Luis Garcia, Jr",WSH', name: 'Luis Garcia Jr', team: 'WSH' },
      ])('uses the team beside the name before other columns: $content', ({ content, name, team }) => {
        expect(parseCSV(content, 'single')).toMatchObject({ success: true, rows: [{ name, team }] });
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
          { row: 'Mike Trout, KEEP, LAA', name: 'Mike Trout', team: 'LAA' },
          { row: 'Mike Trout, OAK', name: 'Mike Trout', team: 'OAK' },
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

      const withTeams = [{ name: 'Mike Trout', team: 'LAA' }, { name: 'Aaron Judge', team: 'NYY' }];
      const withoutTeams = [{ name: 'Mike Trout' }, { name: 'Aaron Judge' }];

      it.each([
        { file: 'a blank rank', content: 'Rank,Name,Team\n1,Mike Trout,LAA\n,Aaron Judge,NYY', expected: withTeams },
        { file: 'a blank rank and no header', content: '1,Mike Trout,LAA\n,Aaron Judge,NYY', expected: withTeams },
        { file: 'every rank blank', content: ',Mike Trout,LAA\n,Aaron Judge,NYY', expected: withTeams },
        { file: 'a rank that is not a number', content: 'Rank,Name,Team\nNR,Mike Trout,LAA\n2,Aaron Judge,NYY', expected: withTeams },
        { file: 'positions first', content: 'Pos,Player,Team\nOF,Mike Trout,LAA\nOF,Aaron Judge,NYY', expected: withTeams },
        { file: 'two number columns first', content: 'Rank,ADP,Name,Team\n1,2,Mike Trout,LAA\n2,3,Aaron Judge,NYY', expected: withTeams },
        { file: 'teams first', content: 'Team,Name\nLAA,Mike Trout\nNYY,Aaron Judge', expected: withTeams },
        { file: 'a "Player Name" header', content: 'Rank,PLAYER NAME,Team\n1,Mike Trout,LAA\n,Aaron Judge,NYY', expected: withTeams },
        { file: 'only a "Player Name" column', content: 'Player Name\nMike Trout\nAaron Judge', expected: withoutTeams },
        { file: 'owners in a later "Name" column', content: 'Player,Team,Name\nMike Trout,LAA,Bob\nAaron Judge,NYY,Sue', expected: withTeams },
        { file: 'owners after a "Batter" column', content: 'Rank,Batter,Team,Name\n1,Mike Trout,LAA,Bob\n2,Aaron Judge,NYY,Sue', expected: withTeams },
        { file: 'owners after a "Full Name" column', content: 'Rank,Full Name,Team,Name\n1,Mike Trout,LAA,Bob\n2,Aaron Judge,NYY,Sue', expected: withTeams },
        { file: 'a blank column before the ranks', content: ',1,Mike Trout,LAA\n,2,Aaron Judge,NYY', expected: withTeams },
        { file: 'two number columns and no header', content: '1,2,Mike Trout,LAA\n2,3,Aaron Judge,NYY', expected: withTeams },
        { file: 'only numbers', content: '1,2\n3,4', expected: [{ name: '1' }, { name: '3' }] },
        { file: 'opposing pitchers after the names', content: 'Players,Team,Pitcher\nMike Trout,LAA,Gerrit Cole\nAaron Judge,NYY,Chris Sale', expected: withTeams },
        { file: 'owners after an unfamiliar header', content: 'Rank,Athlete,Team,Name\n1,Mike Trout,LAA,Bob\n2,Aaron Judge,NYY,Sue', expected: withTeams },
        { file: 'ranks like "1." and no header', content: '1.,Mike Trout,LAA\n2.,Aaron Judge,NYY', expected: withTeams },
        { file: 'decimal draft positions', content: 'Avg,Name,Team\n1.5,Mike Trout,LAA\n2.25,Aaron Judge,NYY', expected: withTeams },
        { file: 'letter tiers first', content: 'Tier,Name,Team\nA,Mike Trout,LAA\nB,Aaron Judge,NYY', expected: withTeams },
        { file: 'a blank draft position marked "-"', content: 'ADP,Name,Team\n-,Mike Trout,LAA\n2,Aaron Judge,NYY', expected: withTeams },
        { file: 'teams first and opponents last', content: 'Team,Name,Opp\nLAA,Mike Trout,NYY\nNYY,Aaron Judge,LAA', expected: withTeams },
        { file: 'fantasy teams first', content: 'Team,Name,MLB\nBombers,Mike Trout,LAA\nSluggers,Aaron Judge,NYY', expected: withTeams },
        { file: 'short headers', content: 'Rk,Tm,Player\nNR,LAA,Mike Trout\n2,NYY,Aaron Judge', expected: withTeams },
        { file: 'a header with no name label', content: 'ADP,Hitter,MLB\n1,Mike Trout,LAA\n2,Aaron Judge,NYY', expected: withTeams },
        { file: 'a rank column missing from the header', content: 'Name,Team\n1,Mike Trout,LAA\n2,Aaron Judge,NYY', expected: withTeams },
        { file: 'last names and a header missing a cell', content: 'Player,Tm\n1,Trout,LAA\n2,Judge,NYY', expected: [{ name: 'Trout', team: 'LAA' }, { name: 'Judge', team: 'NYY' }] },
        { file: 'names labeled "Team"', content: 'Team,Notes\nMike Trout,sleeper\nAaron Judge,', expected: withoutTeams },
        { file: 'ids in the "Player" column', content: 'Player,Name,Team\n1001,Mike Trout,LAA\n1002,Aaron Judge,NYY', expected: withTeams },
        { file: 'ranks after the names', content: 'Name,Rank,Team\nMike Trout,1,LAA\nAaron Judge,,NYY', expected: withTeams },
      ])('finds the names in a file with $file', ({ content, expected }) => {
        const result = parseCSV(content, 'multi-first-last');
        expect(result.success && result.rows.map(({ name, team }) => ({ name, team }))).toEqual(expected);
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

    it.each(['multi-first-last', 'multi-last-first', 'single'] as const)(
      'keeps the first player of a file with roles and no header (%s)',
      (layout) => {
        expect(parseCSV('Mike Trout,Batter,LAA', layout)).toMatchObject({
          success: true,
          rows: [{ name: 'Mike Trout', team: 'LAA' }],
        });

        const result = parseCSV('Mike Trout,Hitter,LAA\nPaul Skenes,Pitcher,PIT', layout);
        expect(result.success && result.rows.map((row) => row.name)).toEqual(['Mike Trout', 'Paul Skenes']);
      }
    );

    describe('team column in the 2 Columns formats', () => {
      it.each([
        { file: 'a row with a blank team', content: 'Judge,NYY\nNobody,\nTrout,LAA', teams: ['NYY', undefined, 'LAA'] },
        { file: 'a first row with only a name', content: 'Mike Trout\nJudge,NYY', teams: [undefined, 'NYY'] },
        { file: 'a position before the team', content: 'M. Trout,OF,LAA', teams: ['LAA'] },
        { file: 'a position after the team', content: 'M. Trout,LAA,OF', teams: ['LAA'] },
        { file: 'a position in the team column', content: 'M. Trout,LAA\nA. Judge,OF', teams: ['LAA', undefined] },
        { file: 'a year before the team', content: 'M. Trout,2024,LAA', teams: ['LAA'] },
        { file: 'a team between other columns', content: '1,M. Trout,OF,LAA,35\n2,A. Judge,OF,NYY,34', teams: ['LAA', 'NYY'] },
        { file: 'short first names in their own column', content: 'Trout,Mike,LAA\nJudge,Aaron,NYY', teams: ['LAA', 'NYY'] },
        { file: 'a sparse notes column', content: 'M. Trout,IL,LAA\nA. Judge,,NYY', teams: ['LAA', 'NYY'] },
        { file: 'a league column and a blank team', content: 'M. Trout,LAA,AL\nA. Judge,NYY,AL\nFree Agent,,NL', teams: ['LAA', 'NYY', undefined] },
        { file: 'a notes column with more values than teams', content: 'M. Trout,KEEP,LAA\nA. Rendon,DROP,LAA\nZ. Neto,HOLD,LAA', teams: ['LAA', 'LAA', 'LAA'] },
        { file: 'an old team among known ones', content: 'M. Trout,LAA\nB. Rooker,OAK', teams: ['LAA', 'OAK'] },
        { file: 'an opponent column and a blank team', content: 'M. Trout,LAA,NYY\nA. Judge,NYY,WSH\nFree Agent,,NYY', teams: ['LAA', 'NYY', undefined] },
        { file: 'one team-like note before the team', content: 'M. Trout,LAA,LAA\nA. Judge,KEEP,NYY\nJ. Wood,DROP,WSH', teams: ['LAA', 'NYY', 'WSH'] },
        { file: 'only teams nobody plays for', content: 'M. Trout,KEEP\nA. Judge,DROP', teams: [undefined, undefined] },
        { file: 'no teams', content: 'Mike Trout,Los Angeles\nAaron Judge,New York', teams: [undefined, undefined] },
        { file: 'mostly long words', content: 'Mike Trout,Angels\nAaron Judge,Yankees\nJuan Soto,Mets', teams: [undefined, undefined, undefined] },
      ])('reads teams from a file with $file', ({ content, teams }) => {
        const result = parseCSV(content, 'multi-last-first');
        expect(result.success && result.rows.map((row) => row.team)).toEqual(teams);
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

      it('uses the first initial to choose between them', () => {
        const [result] = matchPlayers([{ name: 'J. Ramirez', team: 'CLE', rawRow: [] }], [...mockPlayers, anaRamirez]);
        expect(result.matched?.player_key).toBe('mlb.p.2');
      });

      it.each([
        ['Josh Ramirez', undefined],
        ['Josefina Ramirez', undefined],
        ['J. A. Ramirez', 'mlb.p.2'],
        ['Jose A. Ramirez', 'mlb.p.2'],
      ])('compares the whole first name of %s', (name, expected) => {
        const [result] = matchPlayers([{ name, team: 'CLE', rawRow: [] }], [...mockPlayers, anaRamirez]);
        expect(result.matched?.player_key).toBe(expected);
        expect(result.candidates).toBeUndefined();
      });

      it('asks which player a last name alone means', () => {
        const [result] = matchPlayers([{ name: 'Ramirez', team: 'CLE', rawRow: [] }], [...mockPlayers, anaRamirez]);
        expect(result).toMatchObject({ matched: null, confidence: 'none' });
        expect(result.candidates?.map((player) => player.player_key)).toEqual(['mlb.p.2', 'mlb.p.6']);
      });

      it('matches the initial to a player with a suffix when the one without has another initial', () => {
        const anaGarcia = createMockPlayerWithRank({
          player_key: 'mlb.p.7',
          name: { full: 'Ana Garcia', first: 'Ana', last: 'Garcia' },
          editorial_team_abbr: 'WSH',
        });
        const [result] = matchPlayers([{ name: 'L. Garcia', team: 'WSH', rawRow: [] }], [garciaJr, anaGarcia]);
        expect(result.matched).toBe(garciaJr);
      });
    });

    describe('when a full name fits several players', () => {
      const player = (id: number, full: string, team: string) => {
        const [first, ...last] = full.replace(/ \(.*/, '').split(' ');
        return createMockPlayerWithRank({
          player_key: `469.p.${id}`,
          name: { full, first, last: last.join(' ') },
          editorial_team_abbr: team,
        });
      };
      const dodger = player(1, 'Max Muncy', 'LAD');
      const athletic = player(2, 'Max Muncy', 'ATH');
      const batter = player(3, 'Shohei Ohtani (Batter)', 'LAD');
      const pitcher = player(4, 'Shohei Ohtani (Pitcher)', 'LAD');
      const formerBatter = player(3, 'Shohei Ohtani (Batter)', 'LAA');
      const garcia = player(5, 'Luis Garcia', 'HOU');
      const garciaJr = player(6, 'Luis Garcia Jr.', 'WSH');
      const garciaIII = player(7, 'Luis Garcia III', 'SEA');

      // Both orders, so the result doesn't depend on which player is listed last
      const matchInBothOrders = (name: string, team: string | undefined, pool: PlayerWithRank[]) =>
        [pool, [...pool].reverse()].map((players) => matchPlayers([{ name, team, rawRow: [] }], players)[0]);

      it.each([
        { name: 'Max Muncy', team: 'LAD', pool: [dodger, athletic], expected: dodger },
        { name: 'Max Muncy', team: 'ath', pool: [dodger, athletic], expected: athletic },
        { name: 'Shohei Ohtani (Batter)', team: 'LAD', pool: [batter, pitcher], expected: batter },
        { name: 'Shohei Ohtani (Pitcher)', team: undefined, pool: [batter, pitcher], expected: pitcher },
        { name: 'Max Muncy (Batter)', team: 'LAD', pool: [dodger, athletic], expected: dodger },
        // The label counts before the team, which can be out of date
        { name: 'Shohei Ohtani (Batter)', team: 'LAD', pool: [formerBatter, pitcher], expected: formerBatter },
        { name: 'S. Ohtani (Batter)', team: 'LAD', pool: [batter, pitcher], expected: batter },
        { name: 'Luis Garcia', team: 'HOU', pool: [garcia, garciaJr], expected: garcia },
        { name: 'Luis Garcia', team: undefined, pool: [garcia, garciaJr], expected: garcia },
        { name: 'Luis Garcia', team: 'SEA', pool: [garciaJr, garciaIII], expected: garciaIII },
        // Nobody else has the name, so an out-of-date team doesn't matter
        { name: 'Max Muncy', team: 'SEA', pool: [dodger], expected: dodger },
        { name: 'Luis Garcia', team: 'SEA', pool: [garcia, garciaJr], expected: garcia },
      ])('matches $name, $team to $expected.name.full, $expected.editorial_team_abbr', ({ name, team, pool, expected }) => {
        for (const result of matchInBothOrders(name, team, pool)) {
          expect(result.matched).toBe(expected);
          expect(result.candidates).toBeUndefined();
        }
      });

      it.each([
        { why: 'no team', name: 'Max Muncy', team: undefined, pool: [dodger, athletic] },
        { why: 'a team neither is on', name: 'Max Muncy', team: 'SEA', pool: [dodger, athletic] },
        { why: 'both on the team', name: 'Shohei Ohtani', team: 'LAD', pool: [batter, pitcher] },
        { why: 'both on the team, by initial', name: 'S. Ohtani', team: 'LAD', pool: [batter, pitcher] },
        { why: 'the team of the player with a suffix', name: 'Luis Garcia', team: 'WSH', pool: [garcia, garciaJr] },
        { why: 'only players with a suffix', name: 'Luis Garcia', team: undefined, pool: [garciaJr, garciaIII] },
      ])('asks which player $name means with $why', ({ name, team, pool }) => {
        for (const result of matchInBothOrders(name, team, pool)) {
          expect(result.matched).toBeNull();
          expect(result.candidates).toHaveLength(2);
          expect(result.candidates).toEqual(expect.arrayContaining(pool));
        }
      });

      it('does not match a labeled row with another first name', () => {
        for (const result of matchInBothOrders('Sam Ohtani (Batter)', 'LAD', [batter, pitcher])) {
          expect(result.matched).toBeNull();
          expect(result.candidates).toBeUndefined();
        }
      });

      it('does not match a batter row to the pitcher when only the pitcher is listed', () => {
        const [result] = matchPlayers([{ name: 'Shohei Ohtani (Batter)', team: 'LAD', rawRow: [] }], [pitcher]);
        expect(result.matched).toBeNull();
        expect(result.candidates).toBeUndefined();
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

    it('matches the later entry when a saved player is listed under another id', () => {
      const trout = { name: { full: 'Mike Trout', first: 'Mike', last: 'Trout' }, editorial_team_abbr: 'LAA' };
      const [saved, current] = ['458.p.9', '469.p.3'].map((player_key) => createMockPlayerWithRank({ ...trout, player_key }));
      const [result] = matchPlayers([{ name: 'Mike Trout', team: 'LAA', rawRow: [] }], [saved, current]);
      expect(result.matched).toBe(current);
      expect(result.candidates).toBeUndefined();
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

  describe('markDuplicates', () => {
    const toMatch = (matched: PlayerWithRank | null) => ({
      parsed: { name: 'Any Name', rawRow: [] },
      matched,
      confidence: matched ? ('exact' as const) : ('none' as const),
    });
    const trout = createMockPlayerWithRank({ player_key: '469.p.1', name: { full: 'Mike Trout', first: 'Mike', last: 'Trout' } });
    const judge = createMockPlayerWithRank({ player_key: '469.p.2', name: { full: 'Aaron Judge', first: 'Aaron', last: 'Judge' } });
    const mark = (players: (PlayerWithRank | null)[], saved: PlayerWithRank[] = []) =>
      markDuplicates(players.map(toMatch), saved.map(toStoredPlayer)).map((match) => match.duplicate);

    it('marks players already in the draft list', () => {
      expect(mark([trout, judge], [trout])).toEqual(['saved', undefined]);
    });

    it('marks every row after the first for one player', () => {
      expect(mark([trout, judge, trout, trout])).toEqual([undefined, undefined, 'repeat', 'repeat']);
    });

    it('marks repeated rows of a saved player as saved', () => {
      expect(mark([trout, trout], [trout])).toEqual(['saved', 'saved']);
    });

    it('does not mark rows without a player', () => {
      expect(mark([null, null])).toEqual([undefined, undefined]);
    });
  });
});
