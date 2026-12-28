/**
 * Utilities for parsing and normalizing player names.
 * Used by both CSV import and export functionality.
 */

/** Generational suffix at the end of a name, e.g. " Jr." or " III" */
export const NAME_SUFFIX = /\s+(jr\.?|sr\.?|i{1,3}|iv|v)$/i;

/**
 * Remove parenthetical suffixes like "(Batter)" or "(Pitcher)"
 */
export function cleanName(name: string): string {
  return name.replace(/\s*\([^)]*\)\s*$/, '').trim();
}

/** Yahoo lists a two-way player twice: "Shohei Ohtani (Batter)" and "Shohei Ohtani (Pitcher)" */
const TWO_WAY_LABEL = /\((batter|pitcher)\)\s*$/i;

/** "batter" or "pitcher" for one entry of a two-way player */
export function getTwoWayLabel(name: string): string | undefined {
  return TWO_WAY_LABEL.exec(name)?.[1].toLowerCase();
}

/** The label as written, to put back after a cleaned or split name: " (Batter)", or "" without one */
export function getTwoWaySuffix(name: string): string {
  const label = TWO_WAY_LABEL.exec(name)?.[0].trim();
  return label ? ` ${label}` : '';
}

/**
 * Split a full name into first and last name parts.
 * Handles multi-word first names (e.g., "Juan Carlos" -> firstName: "Juan Carlos")
 * and keeps a generational suffix with the last name ("Luis Garcia Jr." -> "Garcia Jr.").
 */
export function splitName(fullName: string): { firstName: string; lastName: string } {
  const cleaned = cleanName(fullName);
  const suffixMatch = NAME_SUFFIX.exec(cleaned);
  const base = suffixMatch ? cleaned.slice(0, suffixMatch.index) : cleaned;
  const suffix = suffixMatch ? ` ${suffixMatch[1]}` : '';
  const parts = base.split(/\s+/);

  if (parts.length === 1) {
    // "Garcia Jr." is a last name; a lone "Ohtani" stays a first name, as before
    return suffix ? { firstName: '', lastName: `${parts[0]}${suffix}` } : { firstName: parts[0], lastName: '' };
  }
  const lastName = parts.pop() || '';
  return { firstName: parts.join(' '), lastName: `${lastName}${suffix}` };
}

/**
 * Strip diacritical marks (accents) from a string.
 * "José Ramírez" → "Jose Ramirez"
 */
export function stripDiacritics(str: string): string {
  return str.normalize('NFD').replaceAll(/[̀-ͯ]/g, '');
}

/**
 * Normalize a name for comparison (lowercase, strip accents, remove suffixes like Jr., III, etc.)
 */
export function normalizeName(name: string): string {
  return stripDiacritics(cleanName(name))
    .toLowerCase()
    .replace(NAME_SUFFIX, '')
    .trim();
}
