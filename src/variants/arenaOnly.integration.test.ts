// 闘技場だけに出す問題（src/variants）が、闘技場に出て、ほかの場所には出ないことを確かめる配線のテスト
import { describe, it, expect } from 'vitest';
import { ARENA_ONLY_QUESTIONS, type ArenaOnlyQuestion } from '.';
import { ALL_QUESTIONS, questionOf, type Seen } from '../pool';
import { LEAGUE_IDS, bookOf, tooClose, startTournament, questionOf as arenaQuestionOf } from '../arena';
import { sourceUrlOf } from '../syllabusPdf';
import { ownWanted } from '../wanted';
import { newSave, recordAnswers } from '../progress';
import type { QuizQuestion } from '../questions';

/** 本編の問題を全部答えたことにした記録（まだ答えていない問題を先に出すので、闘技場だけの問題が選ばれやすくなる） */
const SEEN_ALL: Seen = Object.fromEntries(ALL_QUESTIONS.map((q, i) => [q.id, { n: i + 1, ok: true }]));
const ARENA_IDS = new Set(ARENA_ONLY_QUESTIONS.map(q => q.id));

describe('闘技場だけの問題の置き場', () => {
  it('闘技場だけの問題は、本編・地下迷宮の問題の山（ALL_QUESTIONS）に入っていない', () => {
    expect(ARENA_ONLY_QUESTIONS.length).toBeGreaterThan(100);
    expect(ALL_QUESTIONS.filter(q => ARENA_IDS.has(q.id))).toEqual([]);
  });

  it('ID から引ける（大会・見直し・結果の画面で使う）', () => {
    for (const q of ARENA_ONLY_QUESTIONS) {
      expect(questionOf(q.id), q.id).toBe(q);
      expect(arenaQuestionOf(q.id), q.id).toBe(q);
    }
  });

  it('闘技場だけの問題をまちがえても、自分の手配書（本編で戦う）には貼らない', () => {
    const s = newSave('テスト');
    const missed = ARENA_ONLY_QUESTIONS[0].id;
    const main = ALL_QUESTIONS.find(q => q.genre !== 'terms')!.id;
    // 闘技場も、答えた問題は recordAnswers で記録する。まちがえた問題は翌日から貼られる
    const save = recordAnswers(s, [{ id: main, correct: false }, { id: missed, correct: false }], 20000);
    expect(ownWanted(save, 20001)).toEqual([main]);
  });
});

describe('闘技場の大会に出る', () => {
  it('本編の問題を答え尽くした人の大会には、闘技場だけの問題が出る（どの組でも）', () => {
    for (const league of LEAGUE_IDS) {
      const ids = startTournament(league, 3, SEEN_ALL).questions;
      expect(ids.some(id => ARENA_IDS.has(id)), league).toBe(true);
    }
  });

  it('同じ大会に、近すぎる問題・同じ group の問題・もとの問題と作りかえた問題を入れない', () => {
    for (const league of LEAGUE_IDS) {
      for (let seed = 1; seed <= 30; seed++) {
        const qs = startTournament(league, seed, SEEN_ALL).questions.map(arenaQuestionOf) as ArenaOnlyQuestion[];
        for (let i = 0; i < qs.length; i++) {
          for (let j = i + 1; j < qs.length; j++) {
            const [a, b] = [qs[i], qs[j]];
            const where = `${league}/${seed}: ${a.id} と ${b.id}`;
            expect(tooClose(a, b), where).toBe(false);
            if (a.group) expect(b.group, where).not.toBe(a.group);
            expect(a.base === b.id || b.base === a.id || (!!a.base && a.base === b.base), where).toBe(false);
          }
        }
      }
    }
  });

  it('用語集から作った問題は、1つの本として数え、1大会に2問まで', () => {
    expect(bookOf('ISTQB用語集 v4.8.2 スタブ（stub）')).toBe('ISTQB用語集');
    for (const league of LEAGUE_IDS) {
      for (let seed = 1; seed <= 30; seed++) {
        const books = startTournament(league, seed, SEEN_ALL).questions.map(id => bookOf(arenaQuestionOf(id).source));
        expect(books.filter(b => b === 'ISTQB用語集').length, `${league}/${seed}`).toBeLessThanOrEqual(2);
      }
    }
  });
});

describe('近すぎる問題の見分け方（闘技場だけの問題で足したもの）', () => {
  // 選択肢は問題ごとに別の言葉にする（同じ正解の2問は、それだけで近すぎる問題になるため）
  const q = (id: string, o: Partial<ArenaOnlyQuestion>) =>
    ({ id, genre: 'design', type: 'choice', text: '', choices: [`正解${id}`, `誤答${id}甲`, `誤答${id}乙`, `誤答${id}丙`], answer: 0, explain: '', source: '', ...o }) as QuizQuestion;

  it('作りかえた問題と、そのもとの問題・同じもとから作った問題', () => {
    expect(tooClose(q('x', { base: 'y' } as Partial<ArenaOnlyQuestion>), q('y', {}))).toBe(true);
    expect(tooClose(q('y', {}), q('x', { base: 'y' } as Partial<ArenaOnlyQuestion>))).toBe(true);
    expect(tooClose(q('x', { base: 'z' } as Partial<ArenaOnlyQuestion>), q('w', { base: 'z' } as Partial<ArenaOnlyQuestion>))).toBe(true);
  });

  it('同じ group の問題', () => {
    expect(tooClose(q('a', { group: 'g1' } as Partial<ArenaOnlyQuestion>), q('b', { group: 'g1' } as Partial<ArenaOnlyQuestion>))).toBe(true);
    expect(tooClose(q('a', { group: 'g1' } as Partial<ArenaOnlyQuestion>), q('b', { group: 'g2' } as Partial<ArenaOnlyQuestion>))).toBe(false);
  });

  // 本編の問題とは group を分け合えないので、並べない相手の id を書いておく（2回目の束のレビュー。2026-12-12）
  it('apart に書いた相手（片方にだけ書けばよい）', () => {
    expect(tooClose(q('a', { apart: ['b'] } as Partial<ArenaOnlyQuestion>), q('b', {}))).toBe(true);
    expect(tooClose(q('b', {}), q('a', { apart: ['b'] } as Partial<ArenaOnlyQuestion>))).toBe(true);
    expect(tooClose(q('a', { apart: ['c'] } as Partial<ArenaOnlyQuestion>), q('b', {}))).toBe(false);
  });

  // 片方の解説が、もう片方の誤答を2つ説明すると、残りが二択になる（用語集の問題のレビューで多かった）
  it('片方の問題文か解説が、もう片方の誤答を2つ以上言っている', () => {
    const target = q('t', {});
    expect(tooClose(q('s', { explain: '誤答t甲は〜で、誤答t乙は〜。' }), target)).toBe(true);
    expect(tooClose(target, q('s', { explain: '誤答t甲は〜で、誤答t乙は〜。' }))).toBe(true);
    expect(tooClose(q('s', { explain: '誤答t甲は〜。' }), target)).toBe(false);
    // 括弧の中の略語で言っていても数える（「Webサイト解析と測定一覧表（WAMMI）」と解説の「WAMMI」）
    const abbr = q('u', { choices: ['正解u', 'Webサイト解析と測定一覧表（WAMMI）', 'ソフトウェア使用性測定一覧表（SUMI）', '誤答u丙'] });
    expect(tooClose(q('s', { explain: 'WAMMI と SUMI は〜。' }), abbr)).toBe(true);
  });
});

describe('レビューで見つけた、同じ大会に並べない組', () => {
  // 片方の解説・問題文がもう片方の答えを言う、同じ区別を聞く、などの組（2回目の束のレビュー。2026-12-12）
  const PAIRS: [string, string][] = [
    ['arena-gb-1', 'arena-gm-11'], ['arena-gb-1', 'arena-gr-15'],
    ['arena-gt-1', 'arena-om-2'], ['arena-gt-1', 'arena-gc-5'],
    ['arena-gc-7', 'arena-gl-6'], ['arena-gc-7', 'arena-gr-4'],
    ['arena-tr-106', 'etm-100'], ['arena-tr-207', 'genai-32'], ['arena-tr-208', 'arena-om-22'],
    ['arena-om-302', 'arena-ex-205'], ['arena-om-307', 'att-m1'], ['arena-om-321', 'cai-m11'], ['arena-om-323', 'term-ai-12'],
    ['arena-om-210', 'tm-m8'], ['arena-ex-105', 'etm-60'], ['arena-mp-12', 'arena-ex-108'],
    ['arena-ge-3', 'ta-19'], ['arena-ge-5', 'ta-19'],
    ['arena-om-215', 'etm-61'], ['arena-tr-107', 'tm-40'], ['arena-tr-203', 'term-agile-4'], ['arena-om-408', 'aut-m1'],
    ['arena-gc-10', 'arena-tr-7'], ['arena-gr-7', 'ta-23'], ['arena-gr-16', 'tas-57'], ['arena-gr-5', 'arena-om-111'], ['arena-om-409', 'aut-14'],
    ['arena-tr-106', 'etm-m9'], ['arena-tr-208', 'aut-38'], ['arena-tr-208', 'aut-m5'], ['arena-mp-117', 'aut-40'], ['arena-tr-204', 'cai-m7'], ['arena-tr-204', 'cai-56'],
    ['arena-tr-102', 'cai-113'], ['arena-ex-101', 'arena-mp-7'], ['arena-ex-101', 'etm-m8'], ['arena-ex-216', 'game-21'],
  ];
  it.each(PAIRS)('%s と %s', (a, b) => {
    expect(tooClose(arenaQuestionOf(a), arenaQuestionOf(b))).toBe(true);
  });

  it('apart・base に書いた id は、どれも実在する問題（消した問題の id が残っていない）', () => {
    const ids = new Set([...ALL_QUESTIONS, ...ARENA_ONLY_QUESTIONS].map(q => q.id));
    const bad = ARENA_ONLY_QUESTIONS.flatMap(q => [...(q.apart ?? []), ...(q.base ? [q.base] : [])].filter(id => !ids.has(id)).map(id => `${q.id} → ${id}`));
    expect(bad).toEqual([]);
  });
});

describe('出典のリンク', () => {
  it('用語集の問題はその用語のページ、シラバスの問題はシラバスの PDF', () => {
    const gl = ARENA_ONLY_QUESTIONS.find(q => q.sourceUrl)!;
    expect(sourceUrlOf(gl)).toBe(gl.sourceUrl);
    const syl = ALL_QUESTIONS.find(q => q.genre === 'basic')!;
    expect(sourceUrlOf(syl)).toMatch(/^https:\/\/www\.jstqb\.jp\//);
  });
});
