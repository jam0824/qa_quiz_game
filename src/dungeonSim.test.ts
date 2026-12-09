import { describe, expect, it } from 'vitest';
import { PLAYERS, simulateDelve, summarize, type Player } from './dungeonSim';
import { seededRng as seeded } from './shared/rng';

const never: Player = { name: '全部まちがえる', accuracy: { easy: 0, normal: 0, hard: 0 }, critical: 0, bold: false, tactic: () => 'normal' };
const perfect = PLAYERS.find(p => p.name === '完璧')!;

describe('地下迷宮の試算', () => {
  it('全部まちがえる遊び手は、1階で倒れる', () => {
    expect(simulateDelve(never, seeded(1)).fellAt).toBe(1);
  });

  it('全部正解する遊び手は、迷宮の主まで行き、主の戦いで答えた数が数えられる', () => {
    const run = simulateDelve(perfect, seeded(2));
    expect(run.lordHp).not.toBeNull();
    expect(run.lordQuestions).toBeGreaterThan(0);
    expect(run.battles).toBeGreaterThanOrEqual(2);
  });

  it('同じ種なら同じ結果になる', () => {
    expect(summarize(PLAYERS[1], 20, 7)).toEqual(summarize(PLAYERS[1], 20, 7));
  });
});
