import { describe, it, expect } from 'vitest';
import { ALL_QUESTIONS } from '../pool';
import { syllabusPdf } from '../syllabusPdf';
import type { Variant } from './types';
import { ORDER_MATCH_VARIANTS } from './orderMatch';
import { TERMS_REVERSE_VARIANTS } from './termsReverse';
import { FROM_EXPLAIN_VARIANTS } from './fromExplain';
import { ORDER_MATCH_1 } from './orderMatch1';
import { ORDER_MATCH_2 } from './orderMatch2';
import { ORDER_MATCH_3 } from './orderMatch3';
import { ORDER_MATCH_4 } from './orderMatch4';
import { MULTI_PICK_1 } from './multiPick1';
import { MULTI_PICK_2 } from './multiPick2';
import { FROM_EXPLAIN_1 } from './fromExplain1';
import { FROM_EXPLAIN_2 } from './fromExplain2';
import { TERMS_REVERSE_1 } from './termsReverse1';
import { TERMS_REVERSE_2 } from './termsReverse2';

const GROUPS: [string, Variant[]][] = [
  ['並べ替え・組み合わせから', [...ORDER_MATCH_VARIANTS, ...ORDER_MATCH_1, ...ORDER_MATCH_2, ...ORDER_MATCH_3, ...ORDER_MATCH_4]],
  ['2つ選ぶ問題から', [...MULTI_PICK_1, ...MULTI_PICK_2]],
  ['用語の逆引き', [...TERMS_REVERSE_VARIANTS, ...TERMS_REVERSE_1, ...TERMS_REVERSE_2]],
  ['解説の誤答から', [...FROM_EXPLAIN_VARIANTS, ...FROM_EXPLAIN_1, ...FROM_EXPLAIN_2]],
];
const REVERSE = GROUPS.find(([name]) => name === '用語の逆引き')![1];
const ALL = GROUPS.flatMap(([, v]) => v);
const byId = new Map(ALL_QUESTIONS.map(q => [q.id, q] as const));

/** 同じもとの問題から作り、正解の選択肢が同じ組（同じ知識を言い回しだけ変えて聞いている） */
function sameAnswerSiblings(list: Variant[]): [string, string][] {
  const correct = (v: Variant) => (v.choices[v.answer as number] ?? '').trim();
  const out: [string, string][] = [];
  list.forEach((a, i) => list.slice(i + 1).forEach(b => {
    if (a.base === b.base && correct(a) === correct(b)) out.push([a.id, b.id]);
  }));
  return out;
}

describe('闘技場の新しい4択', () => {
  it('id がほかの新問ともいまの問題とも重ならない', () => {
    const ids = ALL.map(v => v.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter(id => byId.has(id))).toEqual([]);
  });

  it('もとの問題があり、ジャンルがもとの問題と同じ（逆引きは書庫の同じ棚）', () => {
    for (const v of ALL) {
      const b = byId.get(v.base);
      expect(b, `${v.id} の base ${v.base}`).toBeDefined();
      expect(v.genre, v.id).toBe(b!.genre);
      if (v.genre === 'terms') {
        expect(v.shelf, v.id).toBe(b!.shelf);
        expect(v.terms?.length, v.id).toBeGreaterThan(0);
      }
    }
  });

  it('1つのもとの問題から何問作ってもよいが、正解（問う知識）はそれぞれ違う', () => {
    expect(sameAnswerSiblings(ALL)).toEqual([]);
  });

  it('同じもとの問題から作って正解が同じ組を見つける', () => {
    const v = (id: string, base: string, answer: string) =>
      ({ id, base, choices: [answer, 'x', 'y', 'z'], answer: 0 }) as unknown as Variant;
    expect(sameAnswerSiblings([v('a', 'b1', '計画'), v('b', 'b1', '計画 '), v('c', 'b1', '分析'), v('d', 'b2', '計画')]))
      .toEqual([['a', 'b']]);
  });

  it('4択で、選択肢に重複がなく、正解が範囲内', () => {
    for (const v of ALL) {
      expect(v.type, v.id).toBe('choice');
      expect(v.choices.length, v.id).toBe(4);
      expect(new Set(v.choices).size, v.id).toBe(4);
      expect(Number.isInteger(v.answer) && v.answer >= 0 && v.answer < 4, v.id).toBe(true);
    }
  });

  it('問題文120字・選択肢30字・解説140字まで', () => {
    for (const v of ALL) {
      expect(v.text.length, v.id).toBeLessThanOrEqual(120);
      expect(v.explain.length, v.id).toBeLessThanOrEqual(140);
      for (const c of v.choices) expect(c.length, `${v.id} ${c}`).toBeLessThanOrEqual(30);
    }
  });

  it('出典は知っているシラバスで、節とページが入っている', () => {
    for (const v of ALL) {
      expect(syllabusPdf(v.source), `${v.id} ${v.source}`).toBeDefined();
      expect(v.source, v.id).toMatch(/\s\d+(\.\d+)*\s.+（p\.\d+(?:〜\d+)?）$/);
    }
  });

  it('いまの問題と同じ問題文を使わない', () => {
    const texts = new Set(ALL_QUESTIONS.map(q => q.text));
    expect(ALL.filter(v => texts.has(v.text)).map(v => v.id)).toEqual([]);
  });

  it('逆引きの選択肢に、問う用語そのものを入れない', () => {
    for (const v of REVERSE) for (const t of v.terms ?? []) for (const c of v.choices) expect(c.includes(t), `${v.id} ${c}`).toBe(false);
  });

  // いまの問題（src/questions.test.ts の「答えが言い回しで透けない」）と同じ決まり
  const EXTREME = /だけ|のみ|要らな|いらな|不要|必要(が)?な|しなくて|しない|しなかった|せず|一度きり|一切|絶対|決して|すべて|全部|全く|まったく|どれでも|何でも|なんでも|気にしな|考えな|任せ|後回し|あとで|省(く|略)|やめ|無視|しか/;
  it('正解にない極端な言い方が、誤答の2つ以上に入っていない', () => {
    const bad = ALL.filter(v => {
      const right = v.choices[v.answer];
      const wrong = v.choices.filter((_, i) => i !== v.answer);
      return !EXTREME.test(right) && wrong.filter(w => EXTREME.test(w)).length >= 2;
    }).map(v => v.id);
    expect(bad).toEqual([]);
  });

  it('正解だけが、誤答より飛び抜けて長くない', () => {
    const bad = ALL.filter(v => {
      const right = v.choices[v.answer];
      const wrong = v.choices.filter((_, i) => i !== v.answer);
      const avg = wrong.reduce((n, w) => n + w.length, 0) / wrong.length;
      return right.length >= avg * 1.6 && right.length - avg >= 8;
    }).map(v => v.id);
    expect(bad).toEqual([]);
  });
});
