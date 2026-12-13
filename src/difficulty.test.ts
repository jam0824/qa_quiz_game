import { describe, it, expect } from 'vitest';
import { difficulty, hasDifficulty, DIFFICULTY_IDS } from './difficulty';
import { ALL_QUESTIONS } from './pool';
import { ARENA_ONLY_QUESTIONS } from './variants';
import { RETORT_QUESTIONS } from './retorts';

describe('問題の難しさ', () => {
  it('シラバスを知らなくても常識で解けた問題は「易しい」', () => {
    // 定型の回帰テストを若手とベテランに同じように割り振るときの、モチベーションの心配
    expect(difficulty('etm-45')).toBe('easy');
  });

  it('知識があれば迷わず解ける問題は「ふつう」', () => {
    expect(difficulty('tta-79')).toBe('normal');
  });

  it('当てはめ・計算が要る問題や、詳しい人でも迷う問題は「難しい」', () => {
    expect(difficulty('fl-16')).toBe('hard');
    // 計算が要る問題
    expect(difficulty('fl-48')).toBe('hard');
  });

  it('プレイテストで札と中身が合わないと言われた問題を付け直す（36回目、テストのプロ）', () => {
    // 共有のテスト環境に TAS を入れる：誤答が「知らせずに入れる」「話さずに決める」で、常識で消せる
    expect(difficulty('tas-44')).toBe('easy');
    // パイロットの進め方（5つから2つ）：CI/CD にパイロット中から組み込むのはシラバスを知らないと選べない
    expect(difficulty('tae-m4')).toBe('normal');
  });

  it('測っていない問題は「ふつう」とみなす', () => {
    expect(hasDifficulty('no-such-question')).toBe(false);
    expect(difficulty('no-such-question')).toBe('normal');
  });

  it('表の問題は、どれも今ある問題（消した問題が残っていない）', () => {
    const ids = new Set([...ALL_QUESTIONS, ...ARENA_ONLY_QUESTIONS, ...RETORT_QUESTIONS].map(q => q.id));
    expect(DIFFICULTY_IDS.filter(id => !ids.has(id))).toEqual([]);
  });

  // 測っていなかったころは「ふつう」とみなされ、奈落の深い階で、問題文がほぼ答えを言う用語集の問題が「難問」として出ていた（48回目のプレイテスト）
  it('闘技場だけの問題も、どれも難しさを測ってある', () => {
    expect(ARENA_ONLY_QUESTIONS.filter(q => !hasDifficulty(q.id)).map(q => q.id)).toEqual([]);
  });

  // 2026-12-13（B8）に測るまでは、言い負かす問題は測っておらず、全部「ふつう」とみなされていた
  it('言い負かす問題も、どれも難しさを測ってある', () => {
    expect(RETORT_QUESTIONS.filter(q => !hasDifficulty(q.id)).map(q => q.id)).toEqual([]);
  });

  it('表の中で、同じ問題が2つの難しさに入っていない', () => {
    expect(new Set(DIFFICULTY_IDS).size).toBe(DIFFICULTY_IDS.length);
  });
});
