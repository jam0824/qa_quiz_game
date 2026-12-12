import { describe, it, expect } from 'vitest';
import { FL_QUESTIONS } from './questions-fl';
import { ALL_QUESTIONS } from './pool';
import { RETORT_QUESTIONS } from './retorts';
import { SYLLABUS_LOS } from './syllabus-los';
import { createBattle, DEFAULT_CONFIG } from './battle';
import { MULTI_BASIC } from './multi/basic';
import type { GenreId } from './questions';

// 敵の言い負かす問題（src/retorts.ts）は問題の山に入れないが、同じ決まりで確かめる
const QUESTIONS = [...ALL_QUESTIONS, ...RETORT_QUESTIONS];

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

  it('FLの問題の出典には、シラバスのPDFで何ページ目かが入っている', () => {
    for (const q of FL_QUESTIONS) {
      const m = q.source.match(/（p\.(\d+)(?:〜(\d+))?）$/);
      expect(m, q.id).not.toBeNull();
      const [from, to] = [Number(m![1]), Number(m![2] ?? m![1])];
      expect(from, q.id).toBeGreaterThanOrEqual(1);
      expect(to, q.id).toBeGreaterThanOrEqual(from);
      expect(to, q.id).toBeLessThanOrEqual(73); // CTFL v4.0 日本語版は全73ページ
    }
  });

  it('FL以外の問題も、出典にシラバス名・節・ページが入っていて、ページはそのシラバスの範囲内にある', () => {
    // 書庫の問題は FL も出典にするので、terms.test.ts で別に確かめる
    const others = QUESTIONS.filter(q => q.genre !== 'basic' && q.genre !== 'terms');
    expect(others.length).toBeGreaterThan(0);
    for (const q of others) {
      const syl = SYLLABUS_LOS.find(s => q.source.startsWith(`${s.name} `));
      expect(syl, `${q.id} の出典のシラバスが学習目標の表に無い：${q.source}`).toBeDefined();
      const m = q.source.slice(syl!.name.length + 1).match(/^\S+ .+（p\.(\d+)(?:〜(\d+))?）$/);
      expect(m, `${q.id} の出典に節・見出し・ページが無い：${q.source}`).not.toBeNull();
      const [from, to] = [Number(m![1]), Number(m![2] ?? m![1])];
      expect(from, q.id).toBeGreaterThanOrEqual(1);
      expect(to, q.id).toBeGreaterThanOrEqual(from);
      expect(to, q.id).toBeLessThanOrEqual(syl!.pages);
    }
  });

  it('FL以外のシラバスも、Kレベルの学習目標すべてに、そのシラバスから作った問題が1問以上ある', () => {
    const byId = new Map(QUESTIONS.map(q => [q.id, q]));
    for (const syl of SYLLABUS_LOS) {
      const kLos = syl.los.filter(lo => /^K\d$/.test(lo.k));
      expect(kLos.length, syl.name).toBeGreaterThan(0);
      for (const lo of kLos) {
        expect(lo.questions.length, `${lo.lo} を問う問題が無い`).toBeGreaterThan(0);
        for (const id of lo.questions) {
          expect(byId.get(id)?.source.startsWith(`${syl.name} `), `${lo.lo} の ${id} が無いか、別のシラバスの問題`).toBe(true);
        }
      }
    }
  });

  it('問題文・選択肢・組み合わせの右側・解説が、画面に収まる長さになっている', () => {
    for (const q of QUESTIONS) {
      expect(q.text.length, q.id).toBeLessThanOrEqual(120);
      // 解説は140字まで。字数に収めるために主語や「〜の」を削ると、指す先が変わってしまうため、問題文より長くとる。
      // 140字は、細いスマホ（317×625）で正解とあなたの答えが長い選択肢でも、スクロールせずに収まる長さ（2026-12-06）
      expect(q.explain.length, q.id).toBeLessThanOrEqual(140);
      if (q.type === 'choice' || q.type === 'multi') for (const c of q.choices) expect(c.length, `${q.id} ${c}`).toBeLessThanOrEqual(30);
      if (q.type === 'match') for (const [, r] of q.pairs) expect(r.length, `${q.id} ${r}`).toBeLessThanOrEqual(25);
    }
  });

  it('図（コード・表）は、細いスマホの戦場に収まる大きさで、問題文は図があることに触れる', () => {
    const figured = QUESTIONS.filter(q => q.figure);
    expect(figured.length).toBeGreaterThan(0);
    for (const q of figured) {
      const f = q.figure!;
      // 問題文が「図」と言わないと、戦場の図に気づかない
      expect(q.text, q.id).toMatch(/図/);
      if (f.kind === 'code') {
        expect(f.lines.length, q.id).toBeLessThanOrEqual(8);
        for (const l of f.lines) expect(l.length, `${q.id} ${l}`).toBeLessThanOrEqual(30);
      } else {
        expect(f.rows.length, q.id).toBeLessThanOrEqual(5);
        expect(f.head.length, q.id).toBeLessThanOrEqual(4);
        for (const r of f.rows) expect(r.length, q.id).toBe(f.head.length);
        for (const c of [...f.head, ...f.rows.flat()]) expect(c.length, `${q.id} ${c}`).toBeLessThanOrEqual(10);
        expect((f.note ?? '').length, q.id).toBeLessThanOrEqual(40);
      }
    }
    // 図の無い問題が「図」を指していない（見えない図を指すと答えられない）
    for (const q of QUESTIONS.filter(q => !q.figure)) expect(q.text, q.id).not.toMatch(/(下|上|次|この|右|左)の(図|表|コード)|^図(の|は)/);
  });

  it('問題文の中で決めた記号（Q1＝〜、真＝T など）を、選択肢や組み合わせの項目で使わない（問題文を読み返さないと答えられない）', () => {
    for (const q of QUESTIONS) {
      const parts = q.type === 'order' ? q.items : q.type === 'match' ? q.pairs.flat() : q.choices;
      // 「記号＝意味」「意味＝記号」の記号と、問題文に出てくる丸数字（①②）
      const defs = [
        ...[...q.text.matchAll(/([A-Za-z0-9+]{1,4})\s*[＝=]\s*[^、。，,）)\s]/g)].map(m => m[1]),
        ...[...q.text.matchAll(/[^、。，,（(\s]\s*[＝=]\s*([A-Za-z0-9+]{1,4})(?=[、。，,）)\s]|$)/g)].map(m => m[1]),
        ...(q.text.match(/[①-⑳]/g) ?? []),
      ];
      for (const d of defs) for (const p of parts) expect(p.includes(d), `${q.id}：「${d}」を問題文で決めて、選択肢「${p}」で使っている`).toBe(false);
    }
  });

  it('○×問題は、選択肢が「○」「×」の順になっている', () => {
    for (const q of QUESTIONS) {
      if (q.type !== 'choice' || !(q.choices.includes('○') || q.choices.includes('×'))) continue;
      expect(q.choices, q.id).toEqual(['○', '×']);
    }
  });

  it('問題文の先頭に「○か×か：」を付けない（選択肢の○×で分かるため）', () => {
    for (const q of QUESTIONS) expect(q.text.startsWith('○か×か'), q.id).toBe(false);
  });

  it('すべての問題に問題文・解説・出典がある', () => {
    for (const q of QUESTIONS) {
      expect(q.text, q.id).not.toBe('');
      expect(q.explain, q.id).not.toBe('');
      expect(q.source, q.id).not.toBe('');
    }
  });
});

describe('「2つ選べ」の問題データ', () => {
  const multis = QUESTIONS.filter(q => q.type === 'multi');

  it('選択肢は5つで重複がなく、正解は範囲内の別々の2つ', () => {
    for (const q of multis) {
      if (q.type !== 'multi') continue;
      expect(q.choices, q.id).toHaveLength(5);
      expect(new Set(q.choices).size, q.id).toBe(5);
      expect(q.answers, q.id).toHaveLength(2);
      expect(q.answers[0], q.id).not.toBe(q.answers[1]);
      for (const a of q.answers) {
        expect(a, q.id).toBeGreaterThanOrEqual(0);
        expect(a, q.id).toBeLessThan(5);
      }
    }
  });

  it('問題文で2つ選ぶことが分かる', () => {
    for (const q of multis) expect(q.text, q.id).toContain('2つ');
  });

  // 縦持ちでは問題文・選択肢5つ・「決める」を1画面に並べる。問題文が4行になると、317×625 で選択肢の字が10px未満まで縮む
  it('問題文は45文字以内（縦持ちのスマホで問題文が3行に収まる）', () => {
    for (const q of multis) expect(q.text.length, `${q.id} ${q.text}`).toBeLessThanOrEqual(45);
  });

  it('書庫を除くどのジャンルにも18問以上あり、書庫には無い', () => {
    const genres: GenreId[] = ['basic', 'mgmt', 'design', 'tech', 'auto', 'agile', 'ai', 'domain'];
    for (const g of genres) expect(multis.filter(q => q.genre === g).length, g).toBeGreaterThanOrEqual(18);
    expect(multis.filter(q => q.genre === 'terms')).toEqual([]);
  });

  it('草原の「2つ選べ」は「テストの基礎」ジャンルで、出典にFLの章・節とページが入っている', () => {
    for (const q of MULTI_BASIC) {
      expect(q.genre, q.id).toBe('basic');
      const m = q.source.match(/^Foundation Level（CTFL）v4\.0 [1-6](\.\d+)* \S.*（p\.(\d+)(?:〜(\d+))?）$/);
      expect(m, `${q.id} ${q.source}`).not.toBeNull();
      expect(Number(m![3] ?? m![2]), q.id).toBeLessThanOrEqual(73);
    }
  });
});

describe('問題の中身', () => {
  it('F1スコアの問題は、ありうる適合率・再現率（どちらも0より大きい）で出し、正解が調和平均と合う', () => {
    // 適合率が0より大きいなら真陽性がある。真陽性があれば再現率も0より大きいので、片方だけ0の組み合わせは起こらない
    const q = QUESTIONS.find(x => x.id === 'cai-55');
    if (q?.type !== 'choice') throw new Error('cai-55 が選択問題ではない');
    const [p, r] = q.text.match(/適合率が([\d.]+)、再現率が([\d.]+)/)!.slice(1).map(Number);
    expect(p).toBeGreaterThan(0);
    expect(r).toBeGreaterThan(0);
    expect(Number(q.choices[q.answer])).toBeCloseTo((2 * p * r) / (p + r), 2);
  });
});

// 答えが言い回しだけで分かってしまう問題を出さない（内容を知らなくても選べると、クイズとしてつまらないため）。
// ここで見るのは目で見て分かる形だけ。誤答がもっともらしいかどうかは、問題を書くときに読んで確かめる
describe('答えが言い回しで透けない', () => {
  // 「〜だけ」「要らない」「しない」など、誤答の作り方として安易になりやすい言い方
  const EXTREME = /だけ|のみ|要らな|いらな|不要|必要(が)?な|しなくて|しない|しなかった|せず|一度きり|一切|絶対|決して|すべて|全部|全く|まったく|どれでも|何でも|なんでも|気にしな|考えな|任せ|後回し|あとで|省(く|略)|やめ|無視|しか/;
  // 4択は正解1つ、「2つ選べ」は正解2つ
  const choices = QUESTIONS.flatMap(q =>
    q.type === 'choice' && q.choices[0] !== '○'
      ? [{ id: q.id, rights: [q.choices[q.answer]], wrong: q.choices.filter((_, i) => i !== q.answer) }]
      : q.type === 'multi'
        ? [{ id: q.id, rights: q.answers.map(i => q.choices[i]), wrong: q.choices.filter((_, i) => !q.answers.includes(i)) }]
        : [],
  );

  it('正解にない極端な言い方（だけ・要らない・しない など）が、誤答の2つ以上に入っていない', () => {
    const bad = choices.filter(c => !c.rights.some(r => EXTREME.test(r)) && c.wrong.filter(w => EXTREME.test(w)).length >= 2).map(c => c.id);
    expect(bad).toEqual([]);
  });

  it('正解だけが、誤答より飛び抜けて長くない', () => {
    const bad = choices.filter(c => {
      const avg = c.wrong.reduce((n, w) => n + w.length, 0) / c.wrong.length;
      return c.rights.some(r => r.length >= avg * 1.6 && r.length - avg >= 8);
    }).map(c => c.id);
    expect(bad).toEqual([]);
  });
});

describe('計算問題の印（統合テスト）', () => {
  // 14回目のプレイテストで、時間切れ・ぎりぎりになったのは計算の要る問題だった
  const examples = ['fl-48', 'fl-51', 'fl-53', 'fl-64', 'tta-13', 'cai-55', 'etm-90'];

  it('数えたり計算したりする問題に印が付いている', () => {
    for (const id of examples) expect(QUESTIONS.find(q => q.id === id), id).toMatchObject({ calc: true });
  });

  it('式を覚えているかだけを問う問題には付けない（三点見積りの式）', () => {
    expect(QUESTIONS.find(q => q.id === 'fl-22')).not.toHaveProperty('calc');
  });

  it('印の付いた実際の問題では、戦闘で「せかす」が出ない', () => {
    const calc = QUESTIONS.filter(q => q.type === 'choice' && q.calc);
    expect(calc.length).toBeGreaterThanOrEqual(40);
    for (const q of calc)
      for (let i = 0; i < 20; i++)
        expect(createBattle([q], { ...DEFAULT_CONFIG, intents: true }, () => i / 20).current.intent, q.id).not.toBe('rush');
  });
});
