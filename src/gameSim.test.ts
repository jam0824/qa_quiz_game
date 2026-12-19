import { describe, it, expect } from 'vitest';
import { simulateGame, SIM_PLAYERS, type SimPlayer } from './gameSim';
import { seededRng } from './shared/rng';
import { CARD_TOTAL } from './cards';
import { ITEMS } from './items';

const player = (name: string): SimPlayer => SIM_PLAYERS.find(p => p.name === name)!;

describe('ゲーム全体の試算（まっさらから真のエンディングまで）', () => {
  it('全問正解の遊び手は、Sランクになって最後のルートコーズを倒す', () => {
    const r = simulateGame(player('完璧'), seededRng(1), { maxQuestions: 6000 });
    expect(r.rankAt.S).toBeDefined();
    expect(r.finalAt).not.toBeNull();
    expect(r.rankAt.S!).toBeGreaterThan(r.finalAt!);
  }, 120_000);

  it('ランクは順に上がり、上がったときに答えていた数は増えていく', () => {
    const r = simulateGame(player('完璧'), seededRng(2), { maxQuestions: 6000 });
    const at = (['E', 'D', 'C', 'B', 'A', 'S'] as const).map(k => r.rankAt[k]!);
    expect(at.every(n => n !== undefined)).toBe(true);
    for (let i = 1; i < at.length; i++) expect(at[i]).toBeGreaterThanOrEqual(at[i - 1]);
  }, 120_000);

  it('カードの数は減らず、答えた数の上限で止まる', () => {
    const r = simulateGame(player('7割'), seededRng(3), { maxQuestions: 800 });
    expect(r.answered).toBeGreaterThanOrEqual(800);
    expect(r.answered).toBeLessThan(800 + 200);
    for (let i = 1; i < r.timeline.length; i++) expect(r.timeline[i].cards).toBeGreaterThanOrEqual(r.timeline[i - 1].cards);
    expect(r.cards).toBeLessThanOrEqual(CARD_TOTAL);
  }, 120_000);

  it('正答率が低い遊び手ほど、Dランクに上がるまでに多くの問題を答える', () => {
    const hi = simulateGame(player('完璧'), seededRng(4), { maxQuestions: 1500 });
    const lo = simulateGame(player('7割'), seededRng(4), { maxQuestions: 1500 });
    expect(lo.rankAt.D ?? Infinity).toBeGreaterThan(hi.rankAt.D!);
  }, 120_000);

  describe('回復の道具（応急手当・スナップショット）', () => {
    const regions = (r: ReturnType<typeof simulateGame>) => Object.values(r.regions);

    it('応急手当は、連戦の敵と敵のあいだで使い、使った数を数える', () => {
      const r = simulateGame(player('7割'), seededRng(6), { maxQuestions: 1500 });
      expect(r.tools.firstaid).toBeGreaterThan(0);
    }, 120_000);

    it('スナップショットを残して帰ると、次の出発はその続きの敵から始まる', () => {
      const r = simulateGame(player('7割'), seededRng(6), { maxQuestions: 1500 });
      const resumed = regions(r).reduce((n, l) => n + l!.resumed, 0);
      expect(r.tools.snapshot).toBeGreaterThan(0);
      expect(resumed).toBeGreaterThan(0);
      expect(resumed).toBeLessThanOrEqual(r.tools.snapshot);
    }, 120_000);

    it('戦闘中にも使える設定では、連戦の戦いの中で HP が減ったときにも応急手当を使う。設定が無ければ戦いの中では使わない', () => {
      const off = simulateGame(player('7割'), seededRng(6), { maxQuestions: 1500 });
      const on = simulateGame(player('7割'), seededRng(6), { maxQuestions: 1500, firstAidInBattle: true });
      expect(off.tools.firstaidInBattle).toBe(0);
      expect(on.tools.firstaidInBattle).toBeGreaterThan(0);
      expect(on.tools.firstaidInBattle).toBeLessThanOrEqual(on.tools.firstaid);
    }, 120_000);

    it('束の重みを変えて試せる（応急手当を出やすくすると、使う数が増える）。試算のあとは元の重みに戻す', () => {
      const base = simulateGame(player('7割'), seededRng(7), { maxQuestions: 1000 });
      const more = simulateGame(player('7割'), seededRng(7), { maxQuestions: 1000, weights: { firstaid: 200 } });
      expect(more.tools.firstaid).toBeGreaterThan(base.tools.firstaid);
      expect(ITEMS.firstaid.weight).toBe(24);
    }, 120_000);
  });

  it('7割の遊び手の正答率は、だいたい7割になる', () => {
    const r = simulateGame(player('7割'), seededRng(5), { maxQuestions: 1000 });
    expect(r.correct / r.answered).toBeGreaterThan(0.62);
    expect(r.correct / r.answered).toBeLessThan(0.8);
  }, 120_000);
});
