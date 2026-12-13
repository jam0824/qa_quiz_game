import { describe, it, expect } from 'vitest';
import { dayOf, reviewsFromSeen } from './review';
import { ARENA_ONLY_QUESTIONS } from './variants';

describe('日付', () => {
  it('同じ日なら同じ数、日付が変わると1つ増える', () => {
    expect(dayOf(new Date(2026, 11, 13, 0, 0))).toBe(dayOf(new Date(2026, 11, 13, 23, 59)));
    expect(dayOf(new Date(2026, 11, 14, 0, 0)) - dayOf(new Date(2026, 11, 13, 23, 59))).toBe(1);
  });

  it('月や年をまたいでも1日ずつ増える', () => {
    expect(dayOf(new Date(2027, 0, 1)) - dayOf(new Date(2026, 11, 31))).toBe(1);
  });
});

describe('前の保存データからの復習の予定', () => {
  it('最後に答えたときまちがえた問題を、すぐ貼る予定にする（闘技場だけの問題は除く）', () => {
    const arena = ARENA_ONLY_QUESTIONS[0].id;
    expect(reviewsFromSeen({ 'fl-1': { n: 1, ok: false }, 'fl-2': { n: 2, ok: true }, [arena]: { n: 3, ok: false } })).toEqual({ 'fl-1': { due: 0, streak: 0 } });
  });
});
