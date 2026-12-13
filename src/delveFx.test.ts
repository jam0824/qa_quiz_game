import { describe, it, expect } from 'vitest';
import { startDelve, delveChanges, type Delve } from './dungeon';

const at = (over: Partial<Delve> = {}): Delve => ({ ...startDelve(), ...over });

describe('迷宮の画面で知らせる変化', () => {
  it('HPと預かりの賞金の増減を出す', () => {
    expect(delveChanges(at({ hp: 50, money: 100 }), at({ hp: 80, money: 230 }))).toEqual({ hp: 30, money: 130, added: [] });
    expect(delveChanges(at({ hp: 50 }), at({ hp: 40 })).hp).toBe(-10);
  });

  it('次に戦う階の効き目と技術的負債が増えたら、その名前を出す（前からあるものは出さない）', () => {
    const before = at({ next: { trap: true } });
    const after = at({ next: { trap: true, pair: true }, debt: 1 });
    expect(delveChanges(before, after).added).toEqual(['ペアテストの仲間', '技術的負債']);
  });

  it('何も変わらなければ、何も出さない', () => {
    expect(delveChanges(at(), at())).toEqual({ hp: 0, money: 0, added: [] });
  });
});
