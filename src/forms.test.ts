import { describe, it, expect } from 'vitest';
import { newSave } from './progress';
import { questionsFor } from './pool';
import type { Question } from './battle';
import type { QuizQuestion } from './questions';
import { formOf, firstLap, multiOpen, openToPlayer, firstLapStage, leadsWithNewForm, unseenForms, runQuestions, questionPreview } from './forms';
import { ALL_QUESTIONS } from './pool';
import { difficulty } from './difficulty';

const q = (id: string, over: Partial<QuizQuestion> & { type: Question['type'] }): QuizQuestion =>
  ({ id, genre: 'basic', text: id, explain: '', source: '', ...over }) as QuizQuestion;
const ox = (id: string) => q(id, { type: 'choice', choices: ['○', '×'], answer: 0 });
const four = (id: string) => q(id, { type: 'choice', choices: ['a', 'b', 'c', 'd'], answer: 0 });
const calc = (id: string) => q(id, { type: 'choice', choices: ['1', '2', '3', '4'], answer: 0, calc: true });
const match = (id: string, n: number) => q(id, { type: 'match', pairs: Array.from({ length: n }, (_, i): [string, string] => [`l${i}`, `r${i}`]) });
const order = (id: string) => q(id, { type: 'order', items: ['a', 'b', 'c'] });
const multi = (id: string, genre: QuizQuestion['genre'] = 'basic') => q(id, { genre, type: 'multi', choices: ['a', 'b', 'c', 'd', 'e'], answers: [0, 1] });

const beaten = (...genres: QuizQuestion['genre'][]) => ({ ...newSave('a'), bosses: genres });

describe('答え方の見分け', () => {
  it('○×・4択・計算・組み合わせ・並べ替え・2つ選べを見分ける', () => {
    expect([ox('1'), four('2'), calc('3'), match('4', 3), order('5'), multi('6')].map(formOf)).toEqual(['ox', 'choice', 'calc', 'match', 'order', 'multi']);
  });
});

describe('作戦を選ぶときに見せる、次の問題の札', () => {
  it('答え方を、○×・N択・計算・組み合わせ・並べ替え・2つ選べで出す', () => {
    const three = q('3c', { type: 'choice', choices: ['a', 'b', 'c'], answer: 0 });
    expect([ox('1'), four('2'), three, calc('3'), match('4', 3), order('5'), multi('6')].map(x => questionPreview(x).form))
      .toEqual(['○×', '4択', '3択', '計算', '組み合わせ', '並べ替え', '2つ選べ']);
  });

  it('難しさを、易しい・ふつう・難しいで出す。連続正解で前へ出した難問は「難問」', () => {
    const of = (d: string) => ALL_QUESTIONS.find(x => difficulty(x.id) === d)!;
    expect(['easy', 'normal', 'hard'].map(d => questionPreview(of(d)).level)).toEqual(['易しい', 'ふつう', '難しい']);
    expect(questionPreview(of('easy'), true).level).toBe('難問');
  });
});

describe('草原の1周目', () => {
  it('草原のボスを初めて倒すまでが1周目（ほかの地域のボスは関係ない）', () => {
    expect(firstLap(newSave('a'))).toBe(true);
    expect(firstLap(beaten('agile'))).toBe(true);
    expect(firstLap(beaten('basic'))).toBe(false);
  });

  it('1〜2体目は○×と4択だけ', () => {
    const all = [ox('o'), four('f'), calc('c'), match('m', 3), order('r')];
    for (const stage of [0, 1]) expect(firstLapStage(all, stage).map(x => x.id)).toEqual(['o', 'f']);
  });

  it('3体目は4組までの組み合わせを足し、1問目に組み合わせを出す（5組は出さない）', () => {
    const out = firstLapStage([ox('o'), four('f'), match('m5', 5), match('m4', 4), order('r')], 2);
    expect(out.map(x => x.id)).toEqual(['m4', 'o', 'f']);
  });

  it('4体目は並べ替えを足し、1問目に並べ替えを出す', () => {
    const out = firstLapStage([ox('o'), match('m3', 3), match('m5', 5), order('r')], 3);
    expect(out.map(x => x.id)).toEqual(['r', 'o', 'm3']);
  });

  it('ボスは5組の組み合わせも含めて全部出す。計算は出さない。並びは変えない', () => {
    const out = firstLapStage([calc('c'), ox('o'), match('m5', 5), order('r'), four('f')], 4);
    expect(out.map(x => x.id)).toEqual(['o', 'm5', 'r', 'f']);
  });

  it('1問目に決めて出す敵（3体目・4体目）が分かる', () => {
    expect([0, 1, 2, 3, 4].map(leadsWithNewForm)).toEqual([false, false, true, true, false]);
  });

  it('実際の草原の問題で、1〜2体目に出せる問題が、1戦で答える数より十分ある', () => {
    expect(firstLapStage(questionsFor('basic'), 0).length).toBeGreaterThanOrEqual(30);
  });
});

describe('「2つ選べ」を出す地域', () => {
  it('上級の地域は、はじめから出す', () => {
    for (const g of ['mgmt', 'design', 'tech', 'auto'] as const) expect(multiOpen(newSave('a'), g), g).toBe(true);
  });

  it('草原と中級の地域は、その地域のボスを倒したあとから出す', () => {
    for (const g of ['basic', 'agile', 'ai', 'domain'] as const) {
      expect(multiOpen(newSave('a'), g), g).toBe(false);
      expect(multiOpen(beaten(g), g), g).toBe(true);
    }
    expect(multiOpen(beaten('basic'), 'agile')).toBe(false);
  });
});

describe('その人に出してよい問題', () => {
  it('まだ出せない地域の「2つ選べ」は出さない', () => {
    expect(openToPlayer(newSave('a'), multi('m', 'agile'))).toBe(false);
    expect(openToPlayer(newSave('a'), multi('m', 'mgmt'))).toBe(true);
    expect(openToPlayer(beaten('agile'), multi('m', 'agile'))).toBe(true);
  });

  it('草原の1周目は、草原の計算の問題を出さない（ほかのジャンルの計算は出す）', () => {
    expect(openToPlayer(newSave('a'), calc('c'))).toBe(false);
    expect(openToPlayer(beaten('basic'), calc('c'))).toBe(true);
    expect(openToPlayer(newSave('a'), { ...calc('c'), genre: 'ai' })).toBe(true);
  });

  it('ほかの問題はいつでも出す', () => {
    for (const x of [ox('o'), four('f'), match('m', 5), order('r')]) expect(openToPlayer(newSave('a'), x), x.id).toBe(true);
  });
});

describe('初めての答え方', () => {
  it('組み合わせ・並べ替え・2つ選べのうち、まだ1問も答えていない形を返す', () => {
    const pool = [match('m', 3), order('r'), multi('x'), four('f')];
    expect(unseenForms({}, pool)).toEqual(['match', 'order', 'multi']);
    expect(unseenForms({ m: { n: 1, ok: false } }, pool)).toEqual(['order', 'multi']);
    expect(unseenForms({ m: { n: 1, ok: true }, r: { n: 2, ok: true }, x: { n: 3, ok: false } }, pool)).toEqual([]);
  });
});

describe('統合テスト：地域の連戦に出す問題', () => {
  const basic = questionsFor('basic');
  const stages = 5;

  it('草原の1周目の1体目は、○×と4択（計算なし）だけ', () => {
    const { questions, fixedFirst } = runQuestions(newSave('a'), 'basic', basic, [], 0, stages);
    expect(questions.length).toBeGreaterThan(0);
    expect(new Set(questions.map(formOf))).toEqual(new Set(['ox', 'choice']));
    expect(fixedFirst).toBe(false);
  });

  it('草原の1周目の3体目は、1問目が4組までの組み合わせで、難問に差し替えない', () => {
    const { questions, fixedFirst } = runQuestions(newSave('a'), 'basic', basic, [], 2, stages);
    const first = questions[0];
    expect(first.type === 'match' && first.pairs.length <= 4).toBe(true);
    expect(fixedFirst).toBe(true);
  });

  it('同じ連戦ですでに出た組み合わせは、3体目の1問目にしない', () => {
    const smallMatch = basic.filter(q => q.type === 'match' && q.pairs.length <= 4).map(q => q.id);
    const { questions } = runQuestions(newSave('a'), 'basic', basic, [], 2, stages, smallMatch.slice(0, 1));
    expect(questions[0].id).not.toBe(smallMatch[0]);
  });

  it('上級の地域は1体目から★3で、どこまで出しても3問に1問以上が「ふつう」か「難しい」問題', () => {
    const mgmt = questionsFor('mgmt');
    const { questions } = runQuestions(newSave('a'), 'mgmt', mgmt, [], 0, stages, ['x']);
    for (let n = 1; n <= 20; n++) expect(questions.slice(0, n).filter(x => difficulty(x.id) !== 'easy').length, `${n}問目まで`).toBeGreaterThanOrEqual(Math.ceil(n / 3));
  });

  it('入門の草原の1体目は★1で、「難しい」問題を先に出さない', () => {
    const { questions } = runQuestions(beaten('basic'), 'basic', basic, [], 0, stages, ['x']);
    const firstHard = questions.findIndex(x => difficulty(x.id) === 'hard');
    expect(questions.slice(0, firstHard).some(x => difficulty(x.id) === 'hard')).toBe(false);
    expect(firstHard).toBeGreaterThan(questions.filter(x => difficulty(x.id) !== 'hard').length - 1);
  });

  describe('自分の手配書を連戦に混ぜる', () => {
    const D = 20000;
    // 正解したことのある問題は山の後ろに回るので、混ぜたかどうかが前に来たかで分かる
    const id = basic.filter(x => difficulty(x.id) === 'easy').at(-1)!.id;
    const posted = (due: number) => ({ ...beaten('basic'), seen: { [id]: { n: 1, ok: true } }, reviews: { [id]: { due, streak: 1 } } });

    it('出発して1体目の2問目に、その地域の貼られている手配書の問題を1問だけ出す', () => {
      expect(runQuestions(posted(D), 'basic', basic, [], 0, stages, [], D).questions[1].id).toBe(id);
    });

    it('出発して2体目からは混ぜない（1回の出発で1問だけ）', () => {
      expect(runQuestions(posted(D), 'basic', basic, [], 1, stages, ['x'], D).questions[1].id).not.toBe(id);
    });

    it('まだ貼られていない（翌日に貼る）問題は混ぜない', () => {
      expect(runQuestions(posted(D + 1), 'basic', basic, [], 0, stages, [], D).questions[1].id).not.toBe(id);
    });

    it('草原の1周目は混ぜない（答え方を順に教えているため）', () => {
      const s = { ...posted(D), bosses: [] };
      expect(runQuestions(s, 'basic', basic, [], 0, stages, [], D).questions[1]?.id).not.toBe(id);
    });
  });

  it('草原のボスを倒したあとは、計算も出し、1問目も決めない', () => {
    const { questions, fixedFirst } = runQuestions(beaten('basic'), 'basic', basic, [], 2, stages);
    expect(questions.some(q => formOf(q) === 'calc')).toBe(true);
    expect(questions).toHaveLength(basic.length);
    expect(fixedFirst).toBe(false);
  });

  it('中級の地域は1周目から全部の答え方を出すが、ボスを倒すまで「2つ選べ」は出さない', () => {
    const agile = questionsFor('agile');
    const { questions } = runQuestions(newSave('a'), 'agile', agile, [], 0, stages);
    expect(questions).toHaveLength(agile.filter(q => q.type !== 'multi').length);
    expect(runQuestions(beaten('agile'), 'agile', agile, [], 0, stages).questions).toHaveLength(agile.length);
  });

  it('上級の地域は、はじめから「2つ選べ」も出す', () => {
    const mgmt = questionsFor('mgmt');
    expect(runQuestions(newSave('a'), 'mgmt', mgmt, [], 0, stages).questions).toHaveLength(mgmt.length);
  });
});
