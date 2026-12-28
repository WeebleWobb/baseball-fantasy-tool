/**
 * CSV import utilities for draft list.
 * Handles parsing CSV files and matching player names against available players.
 */

import Papa from 'papaparse';
import { NAME_SUFFIX, cleanName, getTwoWayLabel, normalizeName, splitName, stripDiacritics } from './name-utils';
import { createPlayerLookup, getSeasonlessKey } from './player-identity';
import type { PlayerWithRank } from '@/types/yahoo-fantasy';
import type { StoredDraftPlayer } from '@/types/draft-list';

/** Name for matching with its suffix kept: "García Jr." -> "garcia jr" */
function nameKey(name: string): string {
  return stripDiacritics(cleanName(name)).toLowerCase().replaceAll('.', '').replaceAll(/\s+/g, ' ').trim();
}

/**
 * Keep one entry per player, the later one. A player can be listed twice: in both pools, or saved
 * under last season's key.
 */
function dedupePlayers(players: PlayerWithRank[]): PlayerWithRank[] {
  return [...new Map(players.map((player) => [getSeasonlessKey(player), player])).values()];
}

// File validation constants
export const MAX_FILE_SIZE = 1024 * 1024; // 1MB
export const ALLOWED_EXTENSIONS = ['.csv', '.txt'];
export const ALLOWED_MIME_TYPES = ['text/csv', 'text/plain', 'application/vnd.ms-excel'];

// Import format types - matches export formats
export type ImportLayout = 'multi-first-last' | 'multi-last-first' | 'single';

export const IMPORT_OPTIONS: { value: ImportLayout; label: string; description: string }[] = [
  {
    value: 'multi-first-last',
    label: '2 Columns',
    description: 'First name, Last name | Team',
  },
  {
    value: 'multi-last-first',
    label: '2 Columns',
    description: 'Last name, First name | Team',
  },
  {
    value: 'single',
    label: 'Single Column',
    description: 'First name Last name, Team',
  },
];

export interface ParsedCSVRow {
  name: string;
  team?: string;
  rawRow: string[];
}

export interface MatchResult {
  parsed: ParsedCSVRow;
  matched: PlayerWithRank | null;
  confidence: 'exact' | 'fuzzy' | 'none';
  /** Set when the row could be any of these players, so the user has to choose */
  candidates?: PlayerWithRank[];
}

export interface MarkedMatch extends MatchResult {
  /** Why a matched row isn't imported: the player is in the draft list, or an earlier row has them */
  duplicate?: 'saved' | 'repeat';
}

export interface CSVParseResult {
  success: true;
  rows: ParsedCSVRow[];
}

export interface CSVParseError {
  success: false;
  error: string;
}

export type ParseResult = CSVParseResult | CSVParseError;

export interface FileValidationResult {
  valid: boolean;
  error?: string;
}

/**
 * Validate file before parsing
 */
export function validateFile(file: File): FileValidationResult {
  // Check file size
  if (file.size === 0) {
    return { valid: false, error: 'File is empty' };
  }

  if (file.size > MAX_FILE_SIZE) {
    return { valid: false, error: 'File too large (max 1MB)' };
  }

  // Check file extension
  const fileName = file.name.toLowerCase();
  const hasValidExtension = ALLOWED_EXTENSIONS.some((ext) => fileName.endsWith(ext));

  // Check MIME type
  const hasValidMimeType = ALLOWED_MIME_TYPES.includes(file.type) || file.type === '';

  if (!hasValidExtension && !hasValidMimeType) {
    return { valid: false, error: 'Please upload a CSV file' };
  }

  return { valid: true };
}

/** The first five filled cells of a column, enough to tell what it holds */
function sampleColumn(rows: string[][], col: number): string[] {
  return rows.map((row) => row[col]?.trim()).filter(Boolean).slice(0, 5);
}

const TEAM_HEADER = /^(team|tm)$/i;

/** Headers of columns that can come before the names */
const OTHER_HEADER = /^(#|rank|rk|adp|tier|team|tm|pos|position)$/i;

/**
 * Detect which column contains player names: the first one that isn't blank, all numbers ("1", "1.", "1.5"),
 * or labeled as something else. A label only rules out one-word values, since "Team" can be the label of
 * the players. Looking for a name header instead would pick a later column, such as owners or opposing
 * pitchers, whenever the real one has an unfamiliar header.
 */
function detectNameColumn(rows: string[][], header: string[]): number {
  const columnCount = rows.reduce((widest, row) => Math.max(widest, row.length), 0);

  for (let col = 0; col < columnCount; col++) {
    const values = sampleColumn(rows, col);
    const isNumbers = values.every((value) => /^\d+\.?\d*$/.test(value));
    const isOther = OTHER_HEADER.test(header[col]?.trim() ?? '') && values.every((value) => /^[^\s,]+$/.test(value));
    if (!isNumbers && !isOther) return col;
  }

  return 0;
}

/** Positions short enough to pass for a team abbreviation */
const POSITION = /^(1B|2B|3B|SS|LF|CF|RF|OF|IF|CI|MI|INF|DH|UT|Util|SP|RP)$/i;

/** Team abbreviations are typically 2-4 letters */
function canBeTeam(value: string): boolean {
  return /^[a-z]{2,4}$/i.test(value) && !POSITION.test(value);
}

/**
 * Detect which column contains team abbreviations: the first one where at least half of the filled cells
 * are teams with a player in the app. Notes ("KEEP") and leagues ("AL") look like teams too, so the letters
 * alone aren't enough, and a later column can hold other teams, such as opponents. A column before the name
 * only counts when its header says it's the team.
 */
function detectTeamColumn(
  rows: string[][],
  header: string[],
  nameCol: number,
  knownTeams: Set<string>
): number | null {
  const columnCount = rows.reduce((widest, row) => Math.max(widest, row.length), 0);

  for (let col = 0; col < columnCount; col++) {
    const canHoldTeams = col > nameCol || (col < nameCol && TEAM_HEADER.test(header[col]?.trim() ?? ''));
    if (!canHoldTeams) continue;

    const values = rows.map((row) => row[col]?.trim().toLowerCase()).filter(Boolean);
    const teamCount = values.filter((value) => knownTeams.has(value)).length;
    if (teamCount > 0 && teamCount >= values.length / 2) return col;
  }

  return null;
}

/**
 * Check if a row looks like a header row
 */
function isHeaderRow(row: string[]): boolean {
  const nameHeader = /^(name|player|player name|full name|first|last)$/i;
  return row.some((cell) => nameHeader.test(cell.trim()) || OTHER_HEADER.test(cell.trim()));
}

/**
 * Parse a single-column row like "First Last, Team". Quoted rows arrive as one cell and unquoted ones
 * as several, so both are split on commas and read the same way: the name comes first, and the team is
 * the first later part that is a known team, or else can be one. A team in the name's own cell comes
 * before other columns, which are otherwise ignored.
 */
function parseSingleColumnRow(row: string[], knownTeams: Set<string>): { name: string; team?: string } {
  const parts = row.flatMap((cell) => cell.split(',')).map((part) => part.trim());

  // "Luis Garcia, Jr., WSH": the suffix belongs to the name
  const nameLength = parts.length > 1 && NAME_SUFFIX.test(` ${parts[1]}`) ? 2 : 1;
  const name = parts.slice(0, nameLength).join(' ');

  const findTeam = (values: string[]) =>
    values.find((value) => knownTeams.has(value.toLowerCase())) ?? values.find(canBeTeam);
  const nameCellLength = row[0].split(',').length;
  const team = findTeam(parts.slice(nameLength, nameCellLength)) ?? findTeam(parts.slice(nameLength));
  return { name, team };
}

/**
 * Parse a multi-column row based on the selected layout format
 */
function parseMultiColumnRow(
  row: string[],
  nameCol: number,
  teamCol: number | null,
  layout: 'multi-first-last' | 'multi-last-first'
): { name: string; team?: string } {
  let name = row[nameCol]?.trim() || '';
  const teamCell = teamCol !== null ? row[teamCol]?.trim() : undefined;
  const team = teamCell && canBeTeam(teamCell) ? teamCell : undefined;

  // Handle comma in name column based on selected format
  if (name.includes(',')) {
    const [part1, part2] = name.split(',').map((s) => s.trim());
    // multi-first-last: "First, Last" -> "First Last"
    // multi-last-first: "Last, First" -> "First Last"
    name = layout === 'multi-first-last' ? `${part1} ${part2}` : `${part2} ${part1}`;
  }

  return { name, team };
}

/**
 * Parse a single row based on the selected layout format
 */
function parseRow(
  row: string[],
  layout: ImportLayout,
  nameCol: number,
  teamCol: number | null,
  knownTeams: Set<string>
): { name: string; team?: string } | null {
  // Skip empty rows
  const hasContent = row.some((cell) => cell.trim());
  if (!hasContent) return null;

  if (layout === 'single') {
    return parseSingleColumnRow(row, knownTeams);
  }

  return parseMultiColumnRow(row, nameCol, teamCol, layout);
}

/**
 * Parse CSV content and extract player rows based on selected format. Teams are recognized from the
 * available players.
 */
export function parseCSV(
  content: string,
  layout: ImportLayout,
  availablePlayers: PlayerWithRank[]
): ParseResult {
  const result = Papa.parse<string[]>(content, {
    header: false,
    skipEmptyLines: true,
    dynamicTyping: false,
  });

  // A one-column file has no delimiter to detect. Papa Parse reports that but still parses the file.
  const parseError = result.errors.find((error) => error.code !== 'UndetectableDelimiter');
  if (parseError) {
    const errorMsg = parseError.message || 'Unable to parse file';
    return { success: false, error: errorMsg };
  }

  const rows = result.data;
  if (rows.length === 0) {
    return { success: false, error: 'No player data found in file' };
  }

  // Skip header row if detected. A single-column header can hold both labels: "Name, Team"
  const firstRow = layout === 'single' ? rows[0].flatMap((cell) => cell.split(',')) : rows[0];
  const hasHeader = isHeaderRow(firstRow);
  const dataRows = hasHeader ? rows.slice(1) : rows;
  if (dataRows.length === 0) {
    return { success: false, error: 'No player data found in file' };
  }

  // Detect column structure for multi-column formats
  // A header with fewer cells than the rows doesn't line up with them, so its labels can't be trusted
  const header = hasHeader && dataRows.every((row) => row.length <= rows[0].length) ? rows[0] : [];
  const nameCol = detectNameColumn(dataRows, header);
  const knownTeams = new Set(
    availablePlayers.map((player) => player.editorial_team_abbr.toLowerCase()).filter(Boolean)
  );
  const teamCol = detectTeamColumn(dataRows, header, nameCol, knownTeams);

  const parsedRows: ParsedCSVRow[] = [];

  for (const row of dataRows) {
    const parsed = parseRow(row, layout, nameCol, teamCol, knownTeams);
    if (parsed?.name) {
      parsedRows.push({ ...parsed, rawRow: row });
    }
  }

  if (parsedRows.length === 0) {
    return { success: false, error: 'Could not identify player names in file' };
  }

  return { success: true, rows: parsedRows };
}

/** The players `test` accepts, or all of them when it accepts none */
function narrow(players: PlayerWithRank[], test: (player: PlayerWithRank) => boolean): PlayerWithRank[] {
  const kept = players.filter(test);
  return kept.length > 0 ? kept : players;
}

/** Whether one first name can be short for the other: "J." or "Jose A." for "José", but not "Josefina" */
function isSameFirstName(a: string, b: string): boolean {
  const aWords = a.split(' ');
  const bWords = b.split(' ');
  return aWords.slice(0, bWords.length).every((word, index) => {
    const other = bWords[index];
    const isInitial = word.length === 1 || other.length === 1;
    return isInitial ? word[0] === other[0] : word === other;
  });
}

/**
 * Keep the later of any players with the same name, team and position. A player saved under another id
 * would otherwise be offered twice, as two options that read the same.
 */
function dropLookalikes(players: PlayerWithRank[]): PlayerWithRank[] {
  const byDescription = new Map(
    players.map((player) => [
      [player.name.full, player.editorial_team_abbr, player.display_position].join('|'),
      player,
    ])
  );
  return [...byDescription.values()];
}

/** Returns a function that finds every player a CSV row could mean */
function createCandidateFinder(availablePlayers: PlayerWithRank[]): (parsed: ParsedCSVRow) => PlayerWithRank[] {
  // Each name is looked up with its suffix kept ("luis garcia jr") and stripped ("luis garcia")
  const byFullName = new Map<string, PlayerWithRank[]>();
  const byBaseFullName = new Map<string, PlayerWithRank[]>();
  const byLastAndTeam = new Map<string, PlayerWithRank[]>();
  const byBaseLastAndTeam = new Map<string, PlayerWithRank[]>();
  const add = (map: Map<string, PlayerWithRank[]>, key: string, player: PlayerWithRank) => {
    const players = map.get(key);
    if (players) players.push(player);
    else map.set(key, [player]);
  };

  for (const player of dedupePlayers(availablePlayers)) {
    add(byFullName, nameKey(player.name.full), player);
    add(byBaseFullName, normalizeName(player.name.full), player);

    const team = player.editorial_team_abbr.toLowerCase();
    add(byLastAndTeam, `${nameKey(player.name.last)}|${team}`, player);
    add(byBaseLastAndTeam, `${normalizeName(player.name.last)}|${team}`, player);
  }

  // A batter row never means the pitcher, even when only the pitcher is listed
  const withLabel = (players: PlayerWithRank[] = [], label: string | undefined) =>
    players.filter((player) => !label || (getTwoWayLabel(player.name.full) ?? label) === label);

  const findByFullName = (name: string, team: string | undefined): PlayerWithRank[] => {
    const label = getTwoWayLabel(name);
    const onTeam = (player: PlayerWithRank) => player.editorial_team_abbr.toLowerCase() === team;
    const sameName = withLabel(byFullName.get(nameKey(name)), label);
    const sameBaseName = withLabel(byBaseFullName.get(normalizeName(name)), label);

    // A CSV or Yahoo may leave the suffix off, but "Garcia III" can't be one of several other Garcias
    if (sameName.length === 0) {
      const hasSuffix = NAME_SUFFIX.test(cleanName(name));
      return hasSuffix && sameBaseName.length > 1 ? [] : narrow(sameBaseName, onTeam);
    }

    // "Luis Garcia, WSH" when only Luis Garcia Jr. plays there: a missing suffix or an old team
    if (!sameName.some(onTeam)) {
      const onTeamWithSuffix = NAME_SUFFIX.test(cleanName(name)) ? [] : sameBaseName.filter(onTeam);
      return [...sameName, ...onTeamWithSuffix];
    }
    return narrow(sameName, onTeam);
  };

  const findByLastName = (name: string, team: string): PlayerWithRank[] => {
    const label = getTwoWayLabel(name);
    // A one-word name ("Judge") comes back as firstName and is the last name here.
    const { firstName, lastName } = splitName(name);
    const last = lastName || firstName;
    const csvFirst = lastName ? nameKey(firstName) : '';

    // A teammate can share the last name, so "Josh Smith" must not match "Will Smith". Comparing first
    // letters still allows "M. Trout" and "Michael Trout"; a last name alone, on either side, has nothing
    // to compare. With several teammates a first letter isn't enough: "Josh Smith" isn't "John Smith".
    // Both entries of a two-way player count as teammates, so the label is applied last.
    const findTeammates = (teammates: PlayerWithRank[] = []) => {
      const sameFirst = teammates.filter((player) => {
        const first = nameKey(player.name.first);
        if (!csvFirst || !first) return true;
        return teammates.length === 1 ? csvFirst[0] === first[0] : isSameFirstName(csvFirst, first);
      });
      return withLabel(sameFirst, label);
    };

    // "Garcia Jr." only matches a "Garcia Jr."; a plain "Garcia" also matches one when nobody else fits
    const sameLast = findTeammates(byLastAndTeam.get(`${nameKey(last)}|${team}`));
    if (sameLast.length > 0 || NAME_SUFFIX.test(last)) return sameLast;
    return findTeammates(byBaseLastAndTeam.get(`${normalizeName(last)}|${team}`));
  };

  return ({ name, team: parsedTeam }) => {
    const team = parsedTeam?.toLowerCase();
    const players = findByFullName(name, team);
    return players.length === 0 && team ? findByLastName(name, team) : players;
  };
}

/**
 * Match parsed CSV rows against available players. A row that fits several players is left for the user
 * to choose, never guessed.
 */
export function matchPlayers(
  parsedRows: ParsedCSVRow[],
  availablePlayers: PlayerWithRank[]
): MatchResult[] {
  const findCandidates = createCandidateFinder(availablePlayers);

  return parsedRows.map((parsed) => {
    const candidates = dropLookalikes(findCandidates(parsed));
    if (candidates.length === 1) {
      return { parsed, matched: candidates[0], confidence: 'exact' as const };
    }
    return {
      parsed,
      matched: null,
      confidence: 'none' as const,
      ...(candidates.length > 1 && { candidates }),
    };
  });
}

/**
 * Convert matched players to StoredDraftPlayer format
 */
export function toStoredPlayers(
  matches: MatchResult[],
  startingRank: number = 1
): StoredDraftPlayer[] {
  return matches
    .filter((m): m is MatchResult & { matched: PlayerWithRank } => m.matched !== null)
    .map((m, index) => ({
      player_key: m.matched.player_key,
      name: m.matched.name.full,
      team: m.matched.editorial_team_abbr,
      position: m.matched.display_position,
      originalRank: startingRank + index,
    }));
}

/**
 * Mark rows whose player is already in the draft list or in an earlier row, so each is imported once
 */
export function markDuplicates(matches: MatchResult[], currentPlayers: StoredDraftPlayer[]): MarkedMatch[] {
  const isCurrent = createPlayerLookup(currentPlayers);
  const seen = new Set<string>();

  return matches.map((match) => {
    if (!match.matched) return match;
    if (isCurrent(match.matched)) return { ...match, duplicate: 'saved' as const };

    // matchPlayers takes every match from a list with one entry per player, so the key is enough
    const key = match.matched.player_key;
    if (seen.has(key)) return { ...match, duplicate: 'repeat' as const };
    seen.add(key);
    return match;
  });
}
