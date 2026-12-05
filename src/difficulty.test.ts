import { describe, it, expect } from 'vitest';
import { difficulty, hasDifficulty, DIFFICULTY_IDS } from './difficulty';
import { ALL_QUESTIONS } from './pool';

describe('問題の難しさ', () => {
  it('シラバスを知らなくても常識で解けた問題は「易しい」', () => {
    // 打ち上げに出られないオフショアのメンバーへの対応（プレイテストでも易しいと言われた）
    expect(difficulty('etm-46')).toBe('easy');
  });

  it('知識があれば迷わず解ける問題は「ふつう」', () => {
    expect(difficulty('tta-79')).toBe('normal');
  });

  it('当てはめ・計算が要る問題や、詳しい人でも迷う問題は「難しい」', () => {
    expect(difficulty('fl-16')).toBe('hard');
    // レーシングホイールは代表的な入力装置、ジョイスティックが専用装置（直感と逆）
    expect(difficulty('game-69')).toBe('hard');
  });

  it('測っていない問題は「ふつう」とみなす', () => {
    expect(hasDifficulty('no-such-question')).toBe(false);
    expect(difficulty('no-such-question')).toBe('normal');
  });

  it('表の問題は、どれも今ある問題（消した問題が残っていない）', () => {
    const ids = new Set(ALL_QUESTIONS.map(q => q.id));
    expect(DIFFICULTY_IDS.filter(id => !ids.has(id))).toEqual([]);
  });

  it('表の中で、同じ問題が2つの難しさに入っていない', () => {
    expect(new Set(DIFFICULTY_IDS).size).toBe(DIFFICULTY_IDS.length);
  });
});
