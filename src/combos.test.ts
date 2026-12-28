import { describe, it, expect } from 'vitest';
import { COMBOS, MAX_GOALS, hedgeBase, isPolyBuildable, type Combo, type Score } from './combos.ts';

/** Every scoreline 0-0 … MAX-MAX (covers 4-0, 5-7, and beyond Poly's 3-3 grid). */
function allScores(): Score[] {
  const out: Score[] = [];
  for (let h = 0; h <= MAX_GOALS; h++) for (let a = 0; a <= MAX_GOALS; a++) out.push({ h, a });
  return out;
}

/** For a combo, split every scoreline into WIN cells and LOSE cells. */
function partition(c: Combo) {
  const win: Score[] = [], lose: Score[] = [];
  for (const s of allScores()) (c.winPred(s) ? win : lose).push(s);
  return { win, lose };
}

describe('combo library — exhaustive per-scoreline verification', () => {
  for (const c of COMBOS) {
    describe(c.id, () => {
      it('AT MOST 3 Poly hedge tokens and no Win-to-Nil (user 2026-10-11: more is too many bets; WTN is not on Poly)', () => {
        expect(c.hedge.length).toBeLessThanOrEqual(3);
        expect(c.hedge.some((t) => t.market.kind === 'winToNil')).toBe(false);
      });

      const { win, lose } = partition(c);
      // tokens that pay on a score; `base` = how many pay on a WINNING score (0 for a classic hedge; k-1 for k "No on a winning
      // exact score" tokens, user 2026-12-28) — a losing score must then be paid by exactly base + 1.
      const paid = (x: Score) => c.hedge.filter((t) => t.pays(x)).length;
      const base = hedgeBase(c);

      it('COMPLETE: the hedge pays on EVERY losing scoreline', () => {
        const uncovered = lose.filter((s) => paid(s) < base + 1);
        expect(uncovered, `uncovered lose cells: ${uncovered.map((s) => `${s.h}-${s.a}`).join(', ')}`).toEqual([]);
      });

      it('CLEAN: the hedge pays on NO winning scoreline', () => {
        const leaks = win.filter((s) => paid(s) > base);
        expect(leaks, `hedge leaks onto win cells: ${leaks.map((s) => `${s.h}-${s.a}`).join(', ')}`).toEqual([]);
      });

      it('BUILDABLE: every hedge token exists on Poly (exact ≤ 3-3, or a whole-market outcome)', () => {
        const unbuildable = c.hedge.filter((t) => !isPolyBuildable(t));
        expect(unbuildable.map((t) => t.id), 'tokens Poly does not offer').toEqual([]);
      });

      it('has at least one winning and one losing scoreline (sanity — not degenerate)', () => {
        expect(win.length).toBeGreaterThan(0);
        expect(lose.length).toBeGreaterThan(0);
      });

      it('DISJOINT: no scoreline is covered by more than one hedge token (clean sizing)', () => {
        // overlap muddies per-leg sizing (the away-Under-0.5 trap). We require a clean
        // partition: at most one token pays on any given score.
        const overlaps = allScores().filter((s) => paid(s) > (c.winPred(s) ? base : base + 1));
        expect(overlaps.map((s) => `${s.h}-${s.a}`), 'scores covered by >1 token (overlap)').toEqual([]);
      });
    });
  }
});

describe('"No on the winning exact score" options (user 2026-12-28, FC Porto vs. CD Nacional)', () => {
  const byId = Object.fromEntries(COMBOS.map((c) => [c.id, c]));
  const winners = (c: Combo) => allScores().filter((x) => c.winPred(x)).map((x) => `${x.h}-${x.a}`);
  it('Home Total Over 2.5 + BTTS Yes + Under 4.5 wins ONLY on 3-1; the hedge is ONE token, No on 3-1', () => {
    const c = byId['homeover2.5+btts+under4.5'];
    expect(winners(c)).toEqual(['3-1']);
    expect(c.hedge.map((t) => t.id)).toEqual(['no-3-1']);
    expect(hedgeBase(c)).toBe(0);
  });
  it('Home Total Over 1.5 + BTTS No + Under 3.5 wins ONLY on 2-0 and 3-0; the hedge is No on 2-0 + No on 3-0 (one of them still pays on a win)', () => {
    const c = byId['homeover1.5+bttsno+under3.5'];
    expect(winners(c)).toEqual(['2-0', '3-0']);
    expect(c.hedge.map((t) => t.id)).toEqual(['no-2-0', 'no-3-0']);
    expect(hedgeBase(c)).toBe(1);
  });
  it('every older option has base 0 (nothing changes for them)', () => {
    for (const c of COMBOS) if (!/^homeover\d/.test(c.id)) expect(hedgeBase(c), c.id).toBe(0);
  });
  it('no handicap leg anywhere (user 2026-12-28: "on builders u cannot have asian handicap")', () => {
    for (const c of COMBOS) expect(c.legs.join(' | '), c.id).not.toMatch(/handicap/i);
  });
  it('the two new options are the LAST two of the list', () => {
    expect(COMBOS.slice(-2).map((c) => c.id)).toEqual(['homeover2.5+btts+under4.5', 'homeover1.5+bttsno+under3.5']);
  });
});

describe('spot-check key scorelines against decompositions (human-readable)', () => {
  const byId = Object.fromEntries(COMBOS.map((c) => [c.id, c]));
  const pays = (c: Combo, h: number, a: number) => c.hedge.some((t) => t.pays({ h, a }));
  const wins = (c: Combo, h: number, a: number) => c.winPred({ h, a });

  it('BTTS+O2.5: 2-1 wins (hedge silent), 1-1 loses (hedge pays), 1-0 loses (hedge pays)', () => {
    const c = byId['btts+over2.5'];
    expect(wins(c, 2, 1)).toBe(true); expect(pays(c, 2, 1)).toBe(false); // win: both score + 3 goals
    expect(wins(c, 1, 1)).toBe(false); expect(pays(c, 1, 1)).toBe(true); // lose: both score, only 2 goals
    expect(wins(c, 1, 0)).toBe(false); expect(pays(c, 1, 0)).toBe(true); // lose: no BTTS
  });

  it('Draw+O3.5: 2-2 WINS (4 goals), 1-1 & 0-0 lose, 3-0 loses', () => {
    const c = byId['draw+over3.5'];
    expect(wins(c, 2, 2)).toBe(true); expect(pays(c, 2, 2)).toBe(false); // draw + 4 goals = win
    expect(wins(c, 1, 1)).toBe(false); expect(pays(c, 1, 1)).toBe(true);
    expect(wins(c, 0, 0)).toBe(false); expect(pays(c, 0, 0)).toBe(true);
    expect(wins(c, 3, 0)).toBe(false); expect(pays(c, 3, 0)).toBe(true); // not a draw
  });

  it('HomeWin+O2.5: 2-1 WINS (3 goals) so hedge must NOT pay on it (the leak we fixed)', () => {
    const c = byId['homewin+over2.5'];
    expect(wins(c, 2, 1)).toBe(true); expect(pays(c, 2, 1)).toBe(false);
    expect(wins(c, 2, 0)).toBe(false); expect(pays(c, 2, 0)).toBe(true);
  });
});
