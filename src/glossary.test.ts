import { describe, it, expect } from 'vitest';
import { findTerms, termsFor, GLOSSARY } from './glossary';
import { ABBREVIATIONS } from './abbr';
import { ALL_QUESTIONS } from './pool';
import { MEANING_FILES } from './meanings';
import { ASKED_TERMS } from './meanings/asked';
import type { QuizQuestion } from './questions';

const DICT = {
  テスト: 'ためす',
  テストベース: 'テストの元にするもの',
  テスト条件: 'テストで確かめる点',
  モデル: '対象を簡単に表したもの',
  リスク: 'よくないことが起きる見込み',
  スプリント: '短く区切った開発の期間',
  ベータテスト: '利用者が自分の場所で試す',
};
const words = (text: string, dict: Record<string, string> = DICT) => findTerms(text, dict).map(h => h.term);

describe('文の中の用語を見つける', () => {
  it('長い用語を優先して拾う（テストベースの中のテストは拾わない）', () => {
    expect(words('テストベースからテスト条件を導く')).toEqual(['テストベース', 'テスト条件']);
  });

  it('カタカナ語の途中にある用語は拾わない', () => {
    expect(words('モデルベースドテストを使う')).toEqual([]);
    expect(words('このモデルを使う')).toEqual(['モデル']);
    // 前がカタカナ（アルファテストのテスト）でも拾わない
    expect(words('アルファテストのあと')).toEqual([]);
  });

  it('英字の語の途中にある用語は拾わない', () => {
    expect(words('Sprint と sprintly', { Sprint: '期間' })).toEqual(['Sprint']);
    expect(words('Sprints', { Sprint: '期間' })).toEqual([]);
  });

  it('同じ用語は最初の1回だけ拾う', () => {
    const hits = findTerms('リスクを洗い出し、リスクを下げる', DICT);
    expect(hits.map(h => [h.term, h.at])).toEqual([['リスク', 0]]);
  });

  it('見つけた位置と意味を返す', () => {
    expect(findTerms('次のスプリントで', DICT)).toEqual([{ at: 2, end: 7, term: 'スプリント', meaning: '短く区切った開発の期間' }]);
  });
});

const choiceQ = (over: Partial<QuizQuestion> = {}): QuizQuestion =>
  ({ id: 'x', genre: 'agile', type: 'choice', text: '次のスプリントでリスクを見直すのは？', choices: ['テスト条件', 'モデル', 'ふりかえり', '計画'], answer: 0, explain: '', source: '', ...over }) as QuizQuestion;

describe('その問題で意味を出してよい用語', () => {
  it('答える前は、問題文の用語の意味を出す', () => {
    expect(Object.keys(termsFor(choiceQ(), false, DICT))).toEqual(expect.arrayContaining(['スプリント', 'リスク']));
  });

  // arena-om-4：選択肢を「確立（改善の計画を立て、…）」の形にしたら、IDEAL の意味「開始・診断・確立・行動・学習…」が答える前に出て、順番が読めた
  it('選択肢が「用語（説明）」の形なら、括弧の前の用語が意味の文に入っている用語は出さない', () => {
    const dict = { IDEAL: '開始・診断・確立・行動・学習の5段階', KPI: '重要業績評価指標' };
    const q = choiceQ({ text: 'IDEAL で診断の次は？ KPI も見る', choices: ['行動（計画を実装する）', '確立（改善の計画を立てる）', '評価（合うか分析する）'] });
    const d = termsFor(q, false, dict);
    expect(d).not.toHaveProperty('IDEAL');
    expect(d).toHaveProperty('KPI'); // 「評価」は熟語の一部で、答えのヒントにならない
  });

  it('答える前は、選択肢に出てくる用語は出さない（答えの候補なので）', () => {
    const d = termsFor(choiceQ(), false, DICT);
    expect(d).not.toHaveProperty('テスト条件');
    expect(d).not.toHaveProperty('モデル');
  });

  it('答える前は、意味の文に選択肢が入っている用語は出さない（意味から答えが分かるので）', () => {
    const d = termsFor(choiceQ({ choices: ['期間', 'モデル', 'ふりかえり', '計画'] }), false, DICT);
    expect(d).not.toHaveProperty('スプリント');
  });

  it('答える前は、その問題が問うている用語は出さない', () => {
    expect(termsFor(choiceQ({ terms: ['リスク'] }), false, DICT)).not.toHaveProperty('リスク');
  });

  it('答える前は、その問題で伏せると決めた用語（意味を知ること自体を問う問題）は出さない', () => {
    const asked = { x: ['スプリント'] };
    expect(termsFor(choiceQ(), false, DICT, asked)).not.toHaveProperty('スプリント');
    expect(termsFor(choiceQ({ id: 'y' }), false, DICT, asked)).toHaveProperty('スプリント');
    expect(termsFor(choiceQ(), true, DICT, asked)).toHaveProperty('スプリント');
  });

  it('○×の「○」「×」は選択肢として数えない', () => {
    expect(termsFor(choiceQ({ choices: ['○', '×'] }), false, DICT)).toHaveProperty('スプリント');
  });

  it('並べ替え・組み合わせの項目に出てくる用語も、答える前は出さない', () => {
    const order = { id: 'o', genre: 'basic', type: 'order', text: 'スプリントの流れ', items: ['リスク', 'テスト条件'], explain: '', source: '' } as QuizQuestion;
    expect(termsFor(order, false, DICT)).not.toHaveProperty('リスク');
    const match = { id: 'm', genre: 'basic', type: 'match', text: 'スプリント', pairs: [['モデル', 'リスク']], explain: '', source: '' } as QuizQuestion;
    expect(termsFor(match, false, DICT)).not.toHaveProperty('モデル');
    expect(termsFor(match, false, DICT)).not.toHaveProperty('リスク');
  });

  it('言の葉の書庫では、答える前は何も出さない（用語の意味を問う場所なので）', () => {
    expect(termsFor(choiceQ({ genre: 'terms' }), false, DICT)).toEqual({});
  });

  it('答えたあと（解説）は、どの用語も出す', () => {
    expect(termsFor(choiceQ({ genre: 'terms', terms: ['リスク'] }), true, DICT)).toEqual(DICT);
  });
});

describe('用語の辞書', () => {
  const entries = Object.entries(GLOSSARY);

  it('意味は1行に収まる短い文', () => {
    const long = entries.filter(([, m]) => m.includes('\n') || m.length > 50).map(([t]) => t);
    expect(long).toEqual([]);
  });

  it('同じ用語を2つの棚のファイルに書かない', () => {
    const terms = MEANING_FILES.flatMap(f => Object.keys(f));
    expect(terms.filter((t, i) => terms.indexOf(t) !== i)).toEqual([]);
  });

  it('略語の一覧にある略語は入れない（略語は問題文の下に正式名が出る）', () => {
    expect(entries.map(([t]) => t).filter(t => t in ABBREVIATIONS)).toEqual([]);
  });

  it('問題ごとに伏せる用語は、その問題の問題文に出てくる辞書の用語', () => {
    const byId = new Map(ALL_QUESTIONS.map(q => [q.id, q]));
    const bad = Object.entries(ASKED_TERMS).flatMap(([id, terms]) => {
      const q = byId.get(id);
      if (!q) return [`${id}：問題が無い`];
      return terms.filter(t => !(t in GLOSSARY) || !findTerms(q.text, GLOSSARY).some(h => h.term === t)).map(t => `${id}：${t}`);
    });
    expect(bad).toEqual([]);
  });

  it('どの用語も、どこかの問題文か解説に出てくる', () => {
    const all = ALL_QUESTIONS.map(q => `${q.text} / ${q.explain}`).join(' / ');
    const unused = entries.map(([t]) => t).filter(t => findTerms(all, { [t]: '' }).length === 0);
    expect(unused).toEqual([]);
  });
});
