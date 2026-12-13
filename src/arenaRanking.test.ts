import { describe, it, expect } from 'vitest';
import { NPC_BESTS, rankingRows, rankingNote, type Ranker } from './arenaRanking';
import { LEAGUES, LEAGUE_IDS, FINAL_QUESTIONS, FINAL_MAX, contestant, scoreOf, newArena } from './arena';

const ranker = (name: string, league: Ranker['league'], bestBy: Ranker['bestBy'], extra: Partial<Ranker> = {}): Ranker =>
  ({ name, league, bestBy, wearing: null, me: false, ...extra });
const names = (rows: { ranker: Ranker }[]) => rows.map(r => r.ranker.name);

describe('組ごとのランキングの顔ぶれ', () => {
  it('NPC は、その組の席に座る相手を決まった最高点で並べる', () => {
    for (const l of LEAGUE_IDS) {
      const rows = rankingRows(l, [], null);
      expect(names(rows).sort()).toEqual(LEAGUES[l].seats.map(id => contestant(id).name).sort());
      rows.forEach(r => expect(r.points).toBe(NPC_BESTS[l][r.ranker.name]));
    }
  });

  it('その組の最高点があって、いまその組にいる人を載せる', () => {
    const rows = rankingRows('integration', [ranker('いまの人', 'integration', { integration: { points: 999, at: 1 } })], null);
    expect(rows[0]).toMatchObject({ points: 999, promoted: false });
    expect(rows[0].ranker.name).toBe('いまの人');
  });

  it('上の組へ上がった人は「昇格」として残す', () => {
    const rows = rankingRows('unit', [ranker('上がった人', 'system', { unit: { points: 800, at: 1 }, system: { points: 500, at: 2 } })], null);
    expect(rows.find(r => r.ranker.name === '上がった人')).toMatchObject({ points: 800, promoted: true });
  });

  it('下の組へ落ちた人は外す（最高点が残っていても）', () => {
    const rows = rankingRows('system', [ranker('落ちた人', 'integration', { system: { points: 800, at: 1 } })], null);
    expect(names(rows)).not.toContain('落ちた人');
  });

  it('その組の最高点が無い人は載せない', () => {
    const rows = rankingRows('system', [ranker('まだの人', 'system', { integration: { points: 800, at: 1 } })], null);
    expect(names(rows)).not.toContain('まだの人');
  });

  it('自分にも同じ決まりを使う', () => {
    const me = (league: Ranker['league']) => ranker('自分', league, { system: { points: 800, at: 1 } }, { me: true });
    expect(names(rankingRows('system', [], me('system')))).toContain('自分');
    expect(names(rankingRows('system', [], me('integration')))).not.toContain('自分');
  });
});

describe('組ごとのランキングの並び', () => {
  it('点の高い順、同じ点なら先に出した人が上', () => {
    const rows = rankingRows('system', [
      ranker('後', 'system', { system: { points: 800, at: 20 } }),
      ranker('先', 'system', { system: { points: 800, at: 10 } }),
      ranker('上', 'system', { system: { points: 850, at: 30 } }),
    ], null);
    expect(names(rows).slice(0, 3)).toEqual(['上', '先', '後']);
  });

  it('点も時刻も同じなら、自分を後にする（並んだだけで抜いたように見せない）', () => {
    const rows = rankingRows('system', [ranker('ほか', 'system', { system: { points: 800, at: 10 } })],
      ranker('自分', 'system', { system: { points: 800, at: 10 } }, { me: true }));
    expect(names(rows).slice(0, 2)).toEqual(['ほか', '自分']);
  });

  it('NPC の決まった最高点と同じ点なら NPC が上（NPC は先に出したことにする）', () => {
    const top = Math.max(...Object.values(NPC_BESTS.unit));
    const rows = rankingRows('unit', [], ranker('自分', 'unit', { unit: { points: top, at: Date.now() } }, { me: true }));
    expect(rows[1].ranker.me).toBe(true);
  });

  it('どの組の NPC のいちばん上も、決勝の全問を制限時間の4分の1で正解すれば抜ける', () => {
    const fast = FINAL_QUESTIONS * scoreOf({ correct: true, elapsed: 2.5 }, 10, true);
    for (const l of LEAGUE_IDS) expect(Math.max(...Object.values(NPC_BESTS[l]))).toBeLessThan(fast);
    expect(fast).toBeLessThanOrEqual(FINAL_MAX);
  });
});

describe('自分が載っていないときの一言', () => {
  const rec = (league: Ranker['league'], bestBy: Ranker['bestBy']) => ({ ...newArena(), league, bestBy });
  it('その組の最高点が無ければ、決勝に進むと載ると言う', () => {
    expect(rankingNote('system', rec('unit', {}))).toBe('総合組の決勝に進むと載る');
  });
  it('落ちて外れているなら、戻れば最高点で載ると言う', () => {
    expect(rankingNote('system', rec('integration', { system: { points: 712, at: 1 } }))).toBe('総合組に戻ると、最高点 712点 で載る');
  });
  it('載っていれば何も言わない', () => {
    expect(rankingNote('unit', rec('system', { unit: { points: 712, at: 1 } }))).toBeNull();
  });
});
