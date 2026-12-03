import { describe, it, expect } from 'vitest';
import { FL_QUESTIONS } from './questions-fl';
import { ALL_QUESTIONS as QUESTIONS } from './pool';

describe('問題データ', () => {
  it('問題のIDが重複していない', () => {
    const ids = QUESTIONS.map(q => q.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('選択問題の正解の番号が選択肢の範囲内にある', () => {
    for (const q of QUESTIONS) {
      if (q.type !== 'choice') continue;
      expect(q.answer, q.id).toBeGreaterThanOrEqual(0);
      expect(q.answer, q.id).toBeLessThan(q.choices.length);
    }
  });

  it('並べ替え問題の項目が2つ以上あり、重複していない', () => {
    for (const q of QUESTIONS) {
      if (q.type !== 'order') continue;
      expect(q.items.length, q.id).toBeGreaterThanOrEqual(2);
      expect(new Set(q.items).size, q.id).toBe(q.items.length);
    }
  });

  it('組み合わせ問題は3〜6組で、左右どちらの項目も重複していない', () => {
    for (const q of QUESTIONS) {
      if (q.type !== 'match') continue;
      expect(q.pairs.length, q.id).toBeGreaterThanOrEqual(3);
      expect(q.pairs.length, q.id).toBeLessThanOrEqual(6); // 右側はA〜Fのキーで選ぶため
      expect(new Set(q.pairs.map(([l]) => l)).size, q.id).toBe(q.pairs.length);
      expect(new Set(q.pairs.map(([, r]) => r)).size, q.id).toBe(q.pairs.length);
    }
  });

  it('FLの問題は「テストの基礎」ジャンルで、出典にFLの章・節が入っている', () => {
    expect(FL_QUESTIONS.length).toBeGreaterThan(0);
    for (const q of FL_QUESTIONS) {
      expect(q.genre, q.id).toBe('basic');
      expect(q.source, q.id).toMatch(/^Foundation Level（CTFL）v4\.0 [1-6](\.\d+)* \S/);
    }
  });

  it('○×問題は、選択肢が「○」「×」の順になっている', () => {
    for (const q of QUESTIONS) {
      if (q.type !== 'choice' || !q.text.startsWith('○か×か')) continue;
      expect(q.choices, q.id).toEqual(['○', '×']);
    }
  });

  it('すべての問題に問題文・解説・出典がある', () => {
    for (const q of QUESTIONS) {
      expect(q.text, q.id).not.toBe('');
      expect(q.explain, q.id).not.toBe('');
      expect(q.source, q.id).not.toBe('');
    }
  });
});
