// 答え方（○×・4択・計算・組み合わせ・並べ替え・2つ選べ）を、いつから出すか（docs/decisions.md「答え方を増やす順と「2つ選べ」」）
// 草原の1周目（草原のボスを初めて倒すまで）は、敵が進むごとに答え方を1つずつ足す。計算は2周目から。
// 「2つ選べ」は上級の地域でははじめから、草原と中級の地域ではその地域のボスを倒したあとから出す
import type { Question } from './battle';
import type { GenreId, QuizQuestion } from './questions';
import type { Save } from './progress';
import { askedLast, questFirst, stageOrder, type Seen } from './pool';
import { REGIONS } from './content';

export type Form = 'ox' | 'choice' | 'calc' | 'match' | 'order' | 'multi';

export function formOf(q: Question): Form {
  if (q.type !== 'choice') return q.type;
  if (q.choices.length === 2 && q.choices[0] === '○') return 'ox';
  return q.calc ? 'calc' : 'choice';
}

/** 草原の1周目か：草原のボスを、まだ一度も倒していない */
export const firstLap = (s: Save) => !s.bosses.includes('basic');

/** そのジャンルの地域で「2つ選べ」を出すか：上級の地域ははじめから、ほかはその地域のボスを倒したあとから */
export const multiOpen = (s: Save, genre: GenreId) =>
  REGIONS.some(r => r.genre === genre && r.level === '上級') || s.bosses.includes(genre);

/** この人に出してよい問題か（どの戦いでも使う）。まだ出せない地域の「2つ選べ」と、草原の1周目の草原の計算は出さない */
export function openToPlayer(s: Save, q: QuizQuestion): boolean {
  const form = formOf(q);
  if (form === 'multi') return multiOpen(s, q.genre);
  if (form === 'calc' && q.genre === 'basic') return !firstLap(s);
  return true;
}

/** 草原の1周目の組み合わせは、ボスの前までは4組まで（5組はボスから） */
const SMALL_MATCH = 4;
/** 草原の1周目のボスは連戦の5体目（0から数えて4） */
const BOSS_STAGE = 4;

/** 草原の1周目で、何体目（0から）にその問題を出してよいか */
function allowedAt(q: Question, stage: number): boolean {
  switch (formOf(q)) {
    case 'ox':
    case 'choice':
      return true;
    case 'match':
      return stage >= BOSS_STAGE || (stage >= 2 && q.type === 'match' && q.pairs.length <= SMALL_MATCH);
    case 'order':
      return stage >= 3;
    default:
      return false; // 計算と「2つ選べ」は2周目から
  }
}

/** 1問目に決めて出す、その敵で初めて足す答え方（3体目は組み合わせ、4体目は並べ替え） */
const LEAD: Partial<Record<number, Form>> = { 2: 'match', 3: 'order' };

/** 1問目を決めて出す敵か（その問題は難問に差し替えない） */
export const leadsWithNewForm = (stage: number) => LEAD[stage] !== undefined;

/**
 * 草原の1周目の連戦で出す問題：その敵で出してよい答え方だけに絞る。3体目・4体目は、足した答え方の問題を1問目に出す。
 * ほかの並び（まだ答えていない問題が先、など）は変えない
 */
export function firstLapStage<T extends Question>(order: readonly T[], stage: number): T[] {
  const ok = order.filter(q => allowedAt(q, stage));
  const lead = LEAD[stage];
  const i = lead ? ok.findIndex(q => formOf(q) === lead) : -1;
  return i < 0 ? ok : [ok[i], ...ok.slice(0, i), ...ok.slice(i + 1)];
}

/** 初めての答え方の案内を出す形 */
const TAUGHT: readonly Form[] = ['match', 'order', 'multi'];

/** 組み合わせ・並べ替え・2つ選べのうち、まだ1問も答えていない形（初めて出たときに案内を出すため） */
export function unseenForms(seen: Seen, pool: readonly Question[]): Form[] {
  return TAUGHT.filter(f => !pool.some(q => formOf(q) === f && seen[q.id]));
}

/**
 * 地域の連戦（クエストとボス）に出す問題。まだ出せない答え方を除き、名前に合った問題・まだ答えていない問題を先に、
 * 敵が進むほど難しい問題を混ぜ、同じ連戦で出た問題は後ろへ回す。草原の1周目は、その敵で出せる答え方に絞る。
 * fixedFirst は、1問目を決めて出す（難問に差し替えない）か
 */
export function runQuestions(
  s: Save, genre: GenreId, questions: readonly QuizQuestion[], focus: string[], stage: number, stages: number, asked: readonly string[] = [],
): { questions: QuizQuestion[]; fixedFirst: boolean } {
  const order = askedLast(stageOrder(questFirst(questions.filter(q => openToPlayer(s, q)), focus, s.seen), stage, stages), asked);
  if (genre !== 'basic' || !firstLap(s)) return { questions: order, fixedFirst: false };
  return { questions: firstLapStage(order, stage), fixedFirst: leadsWithNewForm(stage) };
}
