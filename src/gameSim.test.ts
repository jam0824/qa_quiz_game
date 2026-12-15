import { describe, it, expect } from 'vitest';
import { simulateGame, SIM_PLAYERS, type SimPlayer } from './gameSim';
import { seededRng } from './shared/rng';
import { CARD_TOTAL } from './cards';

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

  it('7割の遊び手の正答率は、だいたい7割になる', () => {
    const r = simulateGame(player('7割'), seededRng(5), { maxQuestions: 1000 });
    expect(r.correct / r.answered).toBeGreaterThan(0.62);
    expect(r.correct / r.answered).toBeLessThan(0.8);
  }, 120_000);
});
