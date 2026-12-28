import { describe, it, expect } from 'vitest';
import { classify, parseLeg } from './classify.ts';
import { COMBOS } from './combos.ts';

describe('parseLeg', () => {
  it('reads the common leg phrasings', () => {
    expect(parseLeg('BTTS')).toEqual({ t: 'btts' });
    expect(parseLeg('both teams to score')).toEqual({ t: 'btts' });
    expect(parseLeg('Over 2.5')).toEqual({ t: 'over', line: 2.5 });
    expect(parseLeg('total goals over 1.5')).toEqual({ t: 'over', line: 1.5 });
    expect(parseLeg('Draw')).toEqual({ t: 'draw' });
    expect(parseLeg('Home Win')).toEqual({ t: 'win', team: 'home' });
    expect(parseLeg('away win')).toEqual({ t: 'win', team: 'away' });
    expect(parseLeg('1X')).toEqual({ t: 'dc', kind: '1x' });
    expect(parseLeg('home over 0.5')).toEqual({ t: 'teamOver', team: 'home', line: 0.5 });
  });
  it('returns null for gibberish', () => {
    expect(parseLeg('referee to book someone')).toBeNull();
    expect(parseLeg('')).toBeNull();
  });
});

describe('classify — free legs -> combo (order-independent)', () => {
  it('classifies BTTS + Over 2.5 (either order)', () => {
    const a = classify(['BTTS', 'Over 2.5']);
    const b = classify(['Over 2.5', 'both teams to score']);
    expect(a.ok && a.combo.id).toBe('btts+over2.5');
    expect(b.ok && b.combo.id).toBe('btts+over2.5');
  });

  it('classifies Draw + Over 3.5 and the double-chance combos', () => {
    expect((classify(['Draw', 'Over 3.5']) as any).combo?.id).toBe('draw+over3.5');
    expect(classify(['Home Win', 'BTTS']).ok).toBe(false); // removed 2026-10-11: its hedge needed Win-to-Nil
    expect((classify(['1X', 'Over 0.5']) as any).combo?.id).toBe('1x+over0.5');
  });

  it('classifies the 3-leg workarounds', () => {
    expect((classify(['Draw', 'Over 3.5', 'BTTS']) as any).combo?.id).toBe('draw+over3.5+btts');
    expect((classify(['Draw', 'home over 0.5', 'away over 0.5']) as any).combo?.id).toBe('draw+teamover0.5x2');
  });

  it('reads Under and BTTS-No legs (2026-10-11 additions) and classifies the new combos', () => {
    expect(parseLeg('Under 2.5')).toEqual({ t: 'under', line: 2.5 });
    expect(parseLeg('BTTS No')).toEqual({ t: 'bttsNo' });
    expect(parseLeg('Both teams to score: No')).toEqual({ t: 'bttsNo' });
    expect(parseLeg('BTTS')).toEqual({ t: 'btts' });
    expect((classify(['1X', 'Under 2.5']) as any).combo?.id).toBe('1x+under2.5');
    // removed 2026-10-11 (hedge needs > 3 Poly tokens) — must now be refused, not mis-matched
    for (const legs of [['Home Win', 'Under 2.5'], ['Away Win', 'Under 2.5'], ['12', 'Over 2.5'], ['Over 2.5', 'BTTS No']]) expect(classify(legs).ok, legs.join(' + ')).toBe(false);
    expect(classify(['12', 'BTTS']).ok).toBe(false); // removed 2026-10-11: its hedge needed Win-to-Nil
  });

  it('bookie-BLOCKED goal combos are gone from the library (user 2026-10-11: BTTS+O1.5, O1.5+O2.5, team O0.5+O1.5)', () => {
    for (const legs of [
      ['BTTS', 'Over 1.5'], ['Draw', 'BTTS', 'Over 1.5'], ['Home Win', 'BTTS', 'Over 1.5'], ['Away Win', 'BTTS', 'Over 1.5'],
      ['BTTS', 'Over 2.5', 'Over 1.5'], ['Over 1.5', 'Over 2.5'],
      ['Home Win', 'Over 1.5', 'home over 0.5'], ['Away Win', 'Over 1.5', 'away over 0.5'],
      ['BTTS', 'home over 0.5', 'away over 0.5'], // also blocked (user 2026-10-11); Draw + both teams O0.5 still works
      ['Draw', 'Under 2.5'], // bookie refuses Draw + Under 2.5 (user 2026-10-11)
      // double chance + BTTS + one team O0.5 — all six refused by the bookie (user 2026-10-11)
      ...(['12', '1X', 'X2'] as const).flatMap((dc) => [[dc, 'BTTS', 'home over 0.5'], [dc, 'BTTS', 'away over 0.5']]),
    ]) {
      const r = classify(legs);
      expect(r.ok, legs.join(' + ')).toBe(false);
    }
  });

  it('EVERY library combo classifies back to itself from its own legs', () => {
    // guards against the classifier and the library drifting apart
    for (const c of COMBOS) {
      const typed = c.legs.map((l: string) => l
        .replace(/both teams to score/i, 'BTTS')
        .replace(/result:\s*/i, '')
        .replace(/double chance:.*\((1x|12|x2)\)/i, '$1')
        .replace(/(home|away) total:/i, '$1'));
      const r = classify(typed);
      expect(r.ok, `combo ${c.id} did not classify from ${JSON.stringify(typed)}`).toBe(true);
      if (r.ok) expect(r.combo.id).toBe(c.id);
    }
  });

  it('rejects an unknown/unsupported combo cleanly (no guess)', () => {
    const r = classify(['BTTS', 'Over 4.5']); // valid legs, but this combo is not in the library
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/not in the verified library/);
  });

  it('reports which leg it could not read', () => {
    const r = classify(['BTTS', 'referee to watch VAR']);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/couldn't read/);
  });
  it('reads a handicap leg (2026-12-28)', () => {
    expect(parseLeg('Home -1.5')).toEqual({ t: 'hcap', team: 'home', line: -1.5 });
    expect(parseLeg('home handicap: -1.5')).toEqual({ t: 'hcap', team: 'home', line: -1.5 });
    expect(parseLeg('Home Win')).toEqual({ t: 'win', team: 'home' });
  });
});
