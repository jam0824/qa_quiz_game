import { describe, it, expect } from 'vitest';
import { kLevel, hasLevel } from './klevel';
import { ALL_QUESTIONS } from './pool';

describe('問題のKレベル', () => {
  it('FL以外の問題は、学習目標の表のKレベル', () => {
    // CTAL-TM 1.2.7 は K4、1.1.1 は K2
    expect(kLevel('tm-20')).toBe(4);
    expect(kLevel('tm-11')).toBe(2);
  });

  it('FLの問題は、出典の節の学習目標のKレベル（節に目標がいくつかあれば高いほう）', () => {
    // 4.2.1 同値分割は K3、1.1.1 テストの目的は K1、1.3 テストの原則は K2
    const bySection = (sec: string) => ALL_QUESTIONS.find(q => q.genre === 'basic' && q.source.includes(` ${sec} `))!.id;
    expect(kLevel(bySection('4.2.1'))).toBe(3);
    expect(kLevel(bySection('1.1.1'))).toBe(1);
    expect(kLevel(bySection('1.3'))).toBe(2);
    expect(kLevel(bySection('4.2'))).toBe(3);
  });

  it('FLの問題は、どれも出典の節からKレベルが分かる', () => {
    const missing = ALL_QUESTIONS.filter(q => q.genre === 'basic' && !hasLevel(q.id)).map(q => q.id);
    expect(missing).toEqual([]);
  });

  it('言の葉の書庫の用語の問題は、どれもK1（シラバスの章の頭のキーワードは、覚える用語＝K1）', () => {
    const terms = ALL_QUESTIONS.filter(q => q.genre === 'terms');
    expect(terms.length).toBeGreaterThan(0);
    for (const q of terms) expect(kLevel(q.id), q.id).toBe(1);
  });

  it('学習目標の表に無い問題（ハンズオンの目標だけの問題など）は、K2とみなす', () => {
    expect(hasLevel('cai-41')).toBe(false);
    expect(kLevel('cai-41')).toBe(2);
  });
});
