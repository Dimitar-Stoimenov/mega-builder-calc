import { describe, it, expect } from 'vitest';
import { LEAGUES, leagueSelector } from './gamma.ts';

describe('leagueSelector', () => {
  it('asks Gamma by tag or by series', () => {
    expect(leagueSelector({ tag: 780 })).toBe('tag_id=780');
    expect(leagueSelector({ series: 10971 })).toBe('series_id=10971');
  });
  it('asks for hand-picked events by their slugs', () => {
    expect(leagueSelector({ slugs: ['a-b', 'a-b-more-markets'] })).toBe('slug=a-b&slug=a-b-more-markets');
  });
});

describe('Custom category', () => {
  it('carries Inter vs Lazio (Supercoppa, 2026-12-22) and its companion events', () => {
    const c = LEAGUES.custom;
    expect(c.label).toBe('Custom');
    expect('slugs' in c && c.slugs).toEqual([
      'isc-int-laz-2026-12-22',
      'isc-int-laz-2026-12-22-more-markets',
      'isc-int-laz-2026-12-22-halftime-result',
      'isc-int-laz-2026-12-22-first-to-score',
      'isc-int-laz-2026-12-22-exact-score',
    ]);
  });
});
