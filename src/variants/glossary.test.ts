import { describe, it, expect } from 'vitest';
import { ALL_QUESTIONS } from '../pool';
import { syllabusPdf } from '../syllabusPdf';
import type { GlossaryQuestion, GlossaryVariant } from './types';
import { ARENA_ONLY_QUESTIONS } from '.';
import { GLOSSARY_QUESTIONS } from './glossary';
import { GLOSSARY_SECURITY } from './glossarySecurity';
import { GLOSSARY_MANAGEMENT } from './glossaryManagement';
import { GLOSSARY_DATA } from './glossaryData';
import { GLOSSARY_USABILITY } from './glossaryUsability';
import { GLOSSARY_MORE_2 } from './glossaryMore2';
import { GLOSSARY_MORE_3 } from './glossaryMore3';
import { GLOSSARY_MORE_4 } from './glossaryMore4';
import { GLOSSARY_MORE_5 } from './glossaryMore5';
import { GLOSSARY_REVERSE } from './glossaryReverse';

/** 説明 → 用語の問題（1つの用語から1問） */
const ALL: GlossaryQuestion[] = [
  ...GLOSSARY_QUESTIONS, ...GLOSSARY_SECURITY, ...GLOSSARY_MANAGEMENT, ...GLOSSARY_DATA, ...GLOSSARY_USABILITY,
  ...GLOSSARY_MORE_2, ...GLOSSARY_MORE_3, ...GLOSSARY_MORE_4, ...GLOSSARY_MORE_5,
];
/** 形の決まり（字数・出典・極端な言い方など）は、逆引き（用語 → 説明）にも同じものを当てる */
const EVERY: GlossaryQuestion[] = [...ALL, ...GLOSSARY_REVERSE];
const SHELVES = ['basic', 'mgmt', 'design', 'tech', 'auto', 'agile', 'ai', 'domain'];
const GLOSSARY_SOURCE = 'ISTQB用語集 v4.8.2 ';

describe('用語集から作った闘技場の4択', () => {
  it('id がほかの新問ともいまの問題とも重ならない', () => {
    const ids = ARENA_ONLY_QUESTIONS.map(q => q.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
    const existing = new Set(ALL_QUESTIONS.map(q => q.id));
    expect(ids.filter(id => existing.has(id))).toEqual([]);
  });

  it('書庫の形（genre は terms、棚と問う用語がある）', () => {
    for (const q of EVERY) {
      expect(q.genre, q.id).toBe('terms');
      expect(SHELVES, q.id).toContain(q.shelf);
      expect(q.terms.length, q.id).toBeGreaterThan(0);
    }
  });

  it('1つの用語から作るのは1問だけ', () => {
    const terms = ALL.flatMap(q => q.terms);
    expect(terms.filter((t, i) => terms.indexOf(t) !== i)).toEqual([]);
  });

  it('4択で、選択肢に重複がなく、正解が範囲内', () => {
    for (const q of EVERY) {
      expect(q.choices.length, q.id).toBe(4);
      expect(new Set(q.choices).size, q.id).toBe(4);
      expect(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < 4, q.id).toBe(true);
    }
  });

  it('問題文120字・選択肢30字・解説140字まで', () => {
    for (const q of EVERY) {
      expect(q.text.length, q.id).toBeLessThanOrEqual(120);
      expect(q.explain.length, q.id).toBeLessThanOrEqual(140);
      for (const c of q.choices) expect(c.length, `${q.id} ${c}`).toBeLessThanOrEqual(30);
    }
  });

  it('出典は、用語集ならその用語のページへのリンクを持ち、シラバスなら節とページが入っている', () => {
    for (const q of EVERY) {
      if (q.source.startsWith(GLOSSARY_SOURCE)) {
        expect(q.sourceUrl, q.id).toMatch(/^https:\/\/glossary\.istqb\.org\/ja_JP\/term\/[^/?#\s]+$/);
      } else {
        expect(q.sourceUrl, q.id).toBeUndefined();
        expect(syllabusPdf(q.source), `${q.id} ${q.source}`).toBeDefined();
        expect(q.source, q.id).toMatch(/\s\d+(\.\d+)*\s.+（p\.\d+(?:〜\d+)?）$/);
      }
    }
  });

  it('いまの問題と同じ問題文を使わない', () => {
    const texts = new Set(ALL_QUESTIONS.map(q => q.text));
    expect(EVERY.filter(q => texts.has(q.text)).map(q => q.id)).toEqual([]);
  });

  // いまの問題（src/questions.test.ts の「答えが言い回しで透けない」）と同じ決まり
  const EXTREME = /だけ|のみ|要らな|いらな|不要|必要(が)?な|しなくて|しない|しなかった|せず|一度きり|一切|絶対|決して|すべて|全部|全く|まったく|どれでも|何でも|なんでも|気にしな|考えな|任せ|後回し|あとで|省(く|略)|やめ|無視|しか/;
  it('正解にない極端な言い方が、誤答の2つ以上に入っていない', () => {
    const bad = EVERY.filter(q => {
      const wrong = q.choices.filter((_, i) => i !== q.answer);
      return !EXTREME.test(q.choices[q.answer]) && wrong.filter(w => EXTREME.test(w)).length >= 2;
    }).map(q => q.id);
    expect(bad).toEqual([]);
  });

  it('正解だけが、誤答より飛び抜けて長くない', () => {
    const bad = EVERY.filter(q => {
      const right = q.choices[q.answer];
      const wrong = q.choices.filter((_, i) => i !== q.answer);
      const avg = wrong.reduce((n, w) => n + w.length, 0) / wrong.length;
      return right.length >= avg * 1.6 && right.length - avg >= 8;
    }).map(q => q.id);
    expect(bad).toEqual([]);
  });
});

describe('用語集の問題の逆引き（用語 → 説明）', () => {
  const byId = new Map<string, GlossaryQuestion>(ALL.map(q => [q.id, q]));
  const REVERSE: GlossaryVariant[] = GLOSSARY_REVERSE;

  it('もとの問題（説明 → 用語）があり、棚・問う用語・出典・group がもとと同じ', () => {
    for (const v of REVERSE) {
      const b = byId.get(v.base);
      expect(b, `${v.id} の base ${v.base}`).toBeDefined();
      expect([v.shelf, v.terms, v.source, v.sourceUrl, v.group], v.id).toEqual([b!.shelf, b!.terms, b!.source, b!.sourceUrl, b!.group]);
    }
  });

  it('1つのもとの問題から1問だけ（正解の説明が1つに決まるので、2問目は言い回しを変えただけになる）', () => {
    const bases = REVERSE.map(v => v.base);
    expect(bases.filter((b, i) => bases.indexOf(b) !== i)).toEqual([]);
  });

  it('選択肢（説明）に、問う用語そのものを入れない', () => {
    for (const v of REVERSE) {
      const names = v.terms.flatMap(t => [t.replace(/[（(].*$/, ''), ...[...t.matchAll(/[（(]([^）)]*)[）)]/g)].map(m => m[1])]);
      for (const c of v.choices) for (const n of names) expect(c.includes(n), `${v.id} ${c}`).toBe(false);
    }
  });
});
