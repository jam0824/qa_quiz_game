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

  it('FLシラバスの学習目標（64個）すべてに、その節から作った問題が1問以上ある', () => {
    // 学習目標と、その内容が書かれている節。小節が無い節（1.3、2.3、4.1、5.4、5.5、6.1、6.2）は節そのもの
    const sections = [
      '1.1.1', '1.1.2', '1.2.1', '1.2.2', '1.2.3', '1.3', '1.4.1', '1.4.2', '1.4.3', '1.4.4', '1.4.5', '1.5.1', '1.5.2', '1.5.3',
      '2.1.1', '2.1.2', '2.1.3', '2.1.4', '2.1.5', '2.1.6', '2.2.1', '2.2.2', '2.2.3', '2.3',
      '3.1.1', '3.1.2', '3.1.3', '3.2.1', '3.2.2', '3.2.3', '3.2.4', '3.2.5',
      '4.1', '4.2.1', '4.2.2', '4.2.3', '4.2.4', '4.3.1', '4.3.2', '4.3.3', '4.4.1', '4.4.2', '4.4.3', '4.5.1', '4.5.2', '4.5.3',
      '5.1.1', '5.1.2', '5.1.3', '5.1.4', '5.1.5', '5.1.6', '5.1.7', '5.2.1', '5.2.2', '5.2.3', '5.2.4', '5.3.1', '5.3.2', '5.3.3', '5.4', '5.5',
      '6.1', '6.2',
    ];
    expect(sections).toHaveLength(64);
    const missing = sections.filter(s => !FL_QUESTIONS.some(q => q.source.startsWith(`Foundation Level（CTFL）v4.0 ${s} `)));
    expect(missing).toEqual([]);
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
