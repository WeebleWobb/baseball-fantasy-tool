import { createPlayerLookup, getSeasonlessKey } from '@/lib/player-identity';

describe('player-identity', () => {
  describe('getSeasonlessKey', () => {
    it('should give a saved player and the same Yahoo player one key across seasons', () => {
      expect(getSeasonlessKey({ player_key: '458.p.1', name: 'Mike Trout' })).toBe(
        getSeasonlessKey({ player_key: '469.p.1', name: { full: 'Mike Trout' } })
      );
    });
  });

  describe('createPlayerLookup', () => {
    it.each([
      ['the same key', '458.p.1', 'Mike Trout'],
      ["another season's key", '469.p.1', 'Mike Trout'],
      ['the same key with the name respelled', '458.p.1', 'Michael Trout'],
      ["another season's key and a new suffix", '469.p.1', 'Mike Trout Jr.'],
      ["another season's key and an accent", '469.p.1', 'Miké Trout'],
    ])('should find a saved player by %s', (_case, player_key, full) => {
      const isSaved = createPlayerLookup([{ player_key: '458.p.1', name: 'Mike Trout' }]);

      expect(isSaved({ player_key, name: { full } })).toBe(true);
    });

    it.each([
      ['the same id in another season but another name', '469.p.1', 'Aaron Judge'],
      ['the same name but another id', '458.p.2', 'Mike Trout'],
    ])('should not find a player with %s', (_case, player_key, full) => {
      const isSaved = createPlayerLookup([{ player_key: '458.p.1', name: 'Mike Trout' }]);

      expect(isSaved({ player_key, name: { full } })).toBe(false);
    });

    it('should keep the two entries of a two-way player apart', () => {
      const isSaved = createPlayerLookup([{ player_key: '458.p.10', name: 'Shohei Ohtani (Batter)' }]);

      expect(isSaved({ player_key: '469.p.10', name: 'Shohei Ohtani (Batter)' })).toBe(true);
      expect(isSaved({ player_key: '469.p.11', name: 'Shohei Ohtani (Pitcher)' })).toBe(false);
    });

    it('should compare keys that have no season', () => {
      const isSaved = createPlayerLookup([{ player_key: 'custom-1', name: 'Mike Trout' }]);

      expect(isSaved({ player_key: 'custom-1', name: 'Mike Trout' })).toBe(true);
      expect(isSaved({ player_key: 'custom-2', name: 'Mike Trout' })).toBe(false);
    });

    it('should find nobody in an empty list', () => {
      expect(createPlayerLookup([])({ player_key: '458.p.1', name: 'Mike Trout' })).toBe(false);
    });
  });
});
