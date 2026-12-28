import { cleanName, getTwoWayLabel, getTwoWaySuffix, splitName, normalizeName, stripDiacritics } from '@/lib/name-utils';

describe('name-utils', () => {
  describe('cleanName', () => {
    it('removes parenthetical suffixes', () => {
      expect(cleanName('Shohei Ohtani (Batter)')).toBe('Shohei Ohtani');
      expect(cleanName('Shohei Ohtani (Pitcher)')).toBe('Shohei Ohtani');
    });

    it('handles names without suffixes', () => {
      expect(cleanName('Mike Trout')).toBe('Mike Trout');
    });
  });

  describe('two-way player labels', () => {
    it.each([
      ['Shohei Ohtani (Batter)', 'batter', ' (Batter)'],
      ['Shohei Ohtani (Pitcher) ', 'pitcher', ' (Pitcher)'],
      ['Shohei Ohtani(batter)', 'batter', ' (batter)'],
      ['Shohei Ohtani', undefined, ''],
      ['Shohei Ohtani (IL)', undefined, ''],
    ])('reads the label of "%s"', (name, label, suffix) => {
      expect(getTwoWayLabel(name)).toBe(label);
      expect(getTwoWaySuffix(name)).toBe(suffix);
    });
  });

  describe('splitName', () => {
    it('splits simple names', () => {
      expect(splitName('Mike Trout')).toEqual({ firstName: 'Mike', lastName: 'Trout' });
    });

    it('handles multi-word first names', () => {
      expect(splitName('Juan Carlos Oviedo')).toEqual({ firstName: 'Juan Carlos', lastName: 'Oviedo' });
    });

    it('handles single names', () => {
      expect(splitName('Prince')).toEqual({ firstName: 'Prince', lastName: '' });
    });

    it.each([
      ['Luis Garcia Jr.', 'Luis', 'Garcia Jr.'],
      ['Ken Griffey Jr', 'Ken', 'Griffey Jr'],
      ['Ken Griffey Sr.', 'Ken', 'Griffey Sr.'],
      ['Ronald Acuña Jr.', 'Ronald', 'Acuña Jr.'],
      ['Michael Harris II', 'Michael', 'Harris II'],
      ['Cal Ripken III', 'Cal', 'Ripken III'],
      ['John Smith IV', 'John', 'Smith IV'],
      ['Vladimir Guerrero Jr. (Batter)', 'Vladimir', 'Guerrero Jr.'],
      ['Juan Carlos Garcia Jr.', 'Juan Carlos', 'Garcia Jr.'],
      ['Luis Garcia  Jr.', 'Luis', 'Garcia Jr.'],
    ])('keeps the suffix with the last name: %s', (fullName, firstName, lastName) => {
      expect(splitName(fullName)).toEqual({ firstName, lastName });
    });

    it('treats a single name with a suffix as a last name', () => {
      expect(splitName('Garcia Jr.')).toEqual({ firstName: '', lastName: 'Garcia Jr.' });
    });
  });

  describe('stripDiacritics', () => {
    it('removes accents from characters', () => {
      expect(stripDiacritics('José')).toBe('Jose');
      expect(stripDiacritics('Ramírez')).toBe('Ramirez');
      expect(stripDiacritics('José Ramírez')).toBe('Jose Ramirez');
    });

    it('handles tildes', () => {
      expect(stripDiacritics('Señor')).toBe('Senor');
      expect(stripDiacritics('Núñez')).toBe('Nunez');
    });

    it('preserves non-accented characters', () => {
      expect(stripDiacritics('Aaron Judge')).toBe('Aaron Judge');
    });
  });

  describe('normalizeName', () => {
    it('lowercases names', () => {
      expect(normalizeName('Mike Trout')).toBe('mike trout');
    });

    it('removes suffixes', () => {
      expect(normalizeName('Ronald Acuña Jr.')).toBe('ronald acuna');
      expect(normalizeName('Ken Griffey Jr')).toBe('ken griffey');
      expect(normalizeName('Cal Ripken III')).toBe('cal ripken');
    });

    it('strips accents for matching', () => {
      expect(normalizeName('José Ramírez')).toBe('jose ramirez');
      expect(normalizeName('Ronald Acuña Jr.')).toBe('ronald acuna');
    });

    it('removes parenthetical suffixes', () => {
      expect(normalizeName('Shohei Ohtani (Batter)')).toBe('shohei ohtani');
    });

    it('handles combined normalization', () => {
      expect(normalizeName('José Ramírez Jr. (Batter)')).toBe('jose ramirez');
    });
  });
});
