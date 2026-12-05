// ジャンルごとの問題の山（各ファイルの問題をまとめる）
import type { GenreId, QuizQuestion, ShelfId } from './questions';
import { FL_QUESTIONS } from './questions-fl';
import { MGMT_QUESTIONS } from './questions-mgmt';
import { DESIGN_QUESTIONS } from './questions-design';
import { TECH_QUESTIONS } from './questions-tech';
import { AUTO_QUESTIONS } from './questions-auto';
import { AGILE_QUESTIONS } from './questions-agile';
import { AI_QUESTIONS } from './questions-ai';
import { DOMAIN_QUESTIONS } from './questions-domain';
import { TERM_QUESTIONS } from './terms';

export const ALL_QUESTIONS: QuizQuestion[] = [
  ...FL_QUESTIONS,
  ...MGMT_QUESTIONS,
  ...DESIGN_QUESTIONS,
  ...TECH_QUESTIONS,
  ...AUTO_QUESTIONS,
  ...AGILE_QUESTIONS,
  ...AI_QUESTIONS,
  ...DOMAIN_QUESTIONS,
  ...TERM_QUESTIONS,
];

export const questionsFor = (genre: GenreId) => ALL_QUESTIONS.filter(q => q.genre === genre);

/** 答えた問題の記録：答えた順番（大きいほど最近）と、そのとき正解したか */
export type Seen = Record<string, { n: number; ok: boolean }>;

const count = (seen: Seen, questions: readonly QuizQuestion[]) => ({ mastered: questions.filter(q => seen[q.id]?.ok).length, total: questions.length });

/**
 * 習得率：問題のうち、最後に答えたとき正解だった問題の数。分母はそのジャンルの問題の数。
 * ジャンルを指定しなければ、言の葉の書庫の用語を除いた全部（書庫は用語の覚えなおしの場所なので、別に数える）。
 * まちがえた問題も、あとで正解し直せば数に戻る
 */
export function mastery(seen: Seen, genre?: GenreId): { mastered: number; total: number } {
  return count(seen, genre ? questionsFor(genre) : ALL_QUESTIONS.filter(q => q.genre !== 'terms'));
}

/** 言の葉の書庫の棚ごとの習得率 */
export const shelfMastery = (seen: Seen, shelf: ShelfId) => count(seen, ALL_QUESTIONS.filter(q => q.genre === 'terms' && q.shelf === shelf));

/** 答えた問題どうしの並びをまぜる幅（答えた数）。周回1〜2回ぶんの差なら、古い順が入れかわることがある */
const SEEN_JITTER = 40;

/**
 * 同じ問題ばかり出ないよう並べる：まだ答えたことのない問題（混ぜる）→ 前回まちがえた問題 → 正解した問題。
 * 答えた問題どうしは、だいたい答えたのが古い順。毎回同じ順にならないよう、近い時期に答えた問題どうしはまぜる
 */
export function freshOrder<T extends { id: string }>(questions: readonly T[], seen: Seen, rng: () => number = Math.random): T[] {
  const a = questions.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  const rank = (q: T) => {
    const s = seen[q.id];
    return s ? [s.ok ? 2 : 1, s.n + rng() * SEEN_JITTER] : [0, 0];
  };
  return a
    .map((q, i) => ({ q, i, r: rank(q) }))
    .sort((x, y) => x.r[0] - y.r[0] || x.r[1] - y.r[1] || x.i - y.i)
    .map(x => x.q);
}

/**
 * クエストで出す順：名前に合った問題（focus）のうち、まだ正解していない問題を先に、残りは freshOrder の順。
 * 正解したことのある問題まで先に出すと、周回のたびに1問目が同じになるため
 */
export function questFirst<T extends { id: string }>(questions: readonly T[], focus: string[], seen: Seen, rng: () => number = Math.random): T[] {
  const isFocus = (q: T) => focus.includes(q.id) && !seen[q.id]?.ok;
  return [...freshOrder(questions.filter(isFocus), seen, rng), ...freshOrder(questions.filter(q => !isFocus(q)), seen, rng)];
}

/** 同じ連戦ですでに出た問題を後ろへ回す（ほかの問題の並びは変えない）。問題が足りなくなったときだけ、また出る */
export function askedLast<T extends { id: string }>(order: readonly T[], asked: readonly string[]): T[] {
  const done = new Set(asked);
  return [...order.filter(q => !done.has(q.id)), ...order.filter(q => done.has(q.id))];
}

/** いくつかのジャンルから、重ならないように count 問を選ぶ（昇格試験で使う）。まだ答えていない問題を先に選ぶ */
export function pickQuestions(genres: GenreId[], count: number, rng: () => number = Math.random, seen: Seen = {}): QuizQuestion[] {
  const chosen = freshOrder(ALL_QUESTIONS.filter(q => genres.includes(q.genre)), seen, rng).slice(0, count);
  // 選んだ問題の中の順番は混ぜる（まちがえた問題がいつも後ろに固まらないように）
  for (let i = chosen.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [chosen[i], chosen[j]] = [chosen[j], chosen[i]];
  }
  return chosen;
}
