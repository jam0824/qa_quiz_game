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
import { MULTI_QUESTIONS } from './multi';
import { ARENA_ONLY_QUESTIONS } from './variants';
import { RETORT_QUESTIONS } from './retorts';
import { difficulty, type Difficulty } from './difficulty';
import { shuffle } from './shared/rng';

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
  ...MULTI_QUESTIONS,
];

/** 闘技場だけの問題（src/variants）と、敵の言い負かす問題（src/retorts.ts）も ID で引けるようにする（大会・見直し・結果の画面で使う）。問題の山には入れない */
const BY_ID = new Map<string, QuizQuestion>([...ALL_QUESTIONS, ...ARENA_ONLY_QUESTIONS, ...RETORT_QUESTIONS].map(q => [q.id, q]));
/** ID から問題を探す（無ければ undefined。問題を消したあとの古い記録に残った ID など） */
export const questionOf = (id: string) => BY_ID.get(id);
const ARENA_ONLY_IDS = new Set(ARENA_ONLY_QUESTIONS.map(q => q.id));
/** 闘技場だけに出す問題か（本編の手配書などには使わない） */
export const isArenaOnly = (id: string) => ARENA_ONLY_IDS.has(id);

export const questionsFor = (genre: GenreId) => ALL_QUESTIONS.filter(q => q.genre === genre);

/** 敵に出す問題の山：sources（問題IDの頭＝どのシラバスか）があれば、それに合う問題だけ。無ければそのまま */
export const questPool = <T extends { id: string }>(questions: readonly T[], sources?: readonly string[]): T[] =>
  sources ? questions.filter(q => sources.some(p => q.id.startsWith(p))) : questions.slice();

/** 答えた問題の記録：答えた順番（大きいほど最近）と、そのとき正解したか */
export type Seen = Record<string, { n: number; ok: boolean }>;

/**
 * リベンジ：前にまちがえた問題がまた出た。この戦いの中で先に答えていれば、そのときの正誤で決める（聞き返すボス）。
 * 答えていなければ、記録で最後に答えたときまちがえていたか（missedBefore）
 */
export function isRevenge(id: string, missedBefore: boolean, earlier: readonly { id: string; correct: boolean }[]): boolean {
  const here = earlier.filter(a => a.id === id).at(-1);
  return here ? !here.correct : missedBefore;
}

/**
 * 見直し：最近答えた問題を、新しいものから limit 問まで。正誤は最後に答えたときのもの。
 * いまは無い問題（作り直して消えた問題）の記録は飛ばす
 */
export function recentAnswered(seen: Seen, limit: number): { question: QuizQuestion; ok: boolean }[] {
  return Object.entries(seen)
    .sort((a, b) => b[1].n - a[1].n)
    .flatMap(([id, v]) => {
      const question = BY_ID.get(id);
      return question ? [{ question, ok: v.ok }] : [];
    })
    .slice(0, limit);
}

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
  const a = shuffle(questions, rng);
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
 * 分野をかわるがわる並べる（分野ごとの並びは変えない。分野の順は、その分野の問題が最初に出てくる順）。
 * いくつもの分野から出す昇格試験・最後のルートコーズで使う。freshOrder だけだと、全部答えたあとは
 * 答えたのが古い問題（最初に遊んだ草原の問題）ばかりが先に来る（34回目のプレイテストで、S の試験と最後の戦いが FL だけだった）
 */
export const spreadGenres = <T extends { genre: string }>(order: readonly T[]): T[] => takeBalanced(order, order.length, new Map());

/** 出典のシラバス（出典の頭の「…（CTAL-TA）v4.0」の部分） */
export const syllabusOf = (q: { source: string }) => q.source.match(/^.*?）\S*/)?.[0] ?? q.source;

/** 最後のルートコーズで出す順：用語を除く全部の問題を、まだ答えていない・まちがえた問題を先に、分野をかわるがわる */
export const finalOrder = (seen: Seen, rng: () => number = Math.random) =>
  spreadGenres(freshOrder(ALL_QUESTIONS.filter(q => q.genre !== 'terms'), seen, rng));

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

/**
 * 敵の★（難しさ。content.ts の difficultyStars）に合わせて問題を混ぜる。
 * - ★1：「難しい」問題を後ろへ回す（入りやすくする）
 * - ★2〜4：「ふつう」「難しい」の問題を、どこまで出しても TOUGH_SHARE の割合以上になるよう混ぜる
 * 同じ難しさどうしの順（まだ答えていない問題が先、など）は変えない
 */
export function starOrder<T extends { id: string }>(order: readonly T[], stars: number): T[] {
  if (stars <= 1) return [...order.filter(q => difficulty(q.id) !== 'hard'), ...order.filter(q => difficulty(q.id) === 'hard')];
  const share = TOUGH_SHARE[Math.min(stars, 4)];
  const tough = order.filter(q => difficulty(q.id) !== 'easy');
  const easy = order.filter(q => difficulty(q.id) === 'easy');
  const out: T[] = [];
  let taken = 0;
  while (tough.length || easy.length) {
    if (tough.length && (!easy.length || taken < share * (out.length + 1))) {
      out.push(tough.shift()!);
      taken++;
    } else out.push(easy.shift()!);
  }
  return out;
}

/** ★ごとの「ふつう」「難しい」の問題の割合の下限。何もしなければ8割近くが「易しい」になる（仮の値。2026-12-13、ideas.md の B6） */
const TOUGH_SHARE: Record<number, number> = { 2: 1 / 4, 3: 1 / 3, 4: 1 / 2 };

/**
 * order から n 問を取る。分野ごとの並びは変えず、毎回、これまでに選んだ数（counts。取った分を足す）がいちばん少ない分野から取る。
 * 同じ数なら、order で先に出てくる分野から
 */
function takeBalanced<T extends { genre: string }>(order: readonly T[], n: number, counts: Map<string, number>, used?: Set<string>, key?: (q: T) => string, syl?: { of: (q: T) => string; counts: Map<string, number>; tier: (q: T) => number }): T[] {
  const byGenre = new Map<string, T[]>();
  for (const q of order) {
    const lane = byGenre.get(q.genre);
    if (lane) lane.push(q);
    else byGenre.set(q.genre, [q]);
  }
  const lanes = [...byGenre.values()];
  const out: T[] = [];
  // used と key を渡すと、まだ使っていない節（key）の問題を先に取る。どの分野にも無くなったら、同じ節からも取る。
  // syl を渡すと、取れる問題のうち、これまでに選んだ数がいちばん少ないシラバスの問題を取る（分野の中で1つのシラバスに偏らないように）。
  // 選び分けるのは先頭と同じ区分（まだ答えていない・まちがえた・正解した）の問題どうしだけで、まだ答えていない問題を先に選ぶ順は崩さない
  const pickable = (lane: T[], strict: boolean) => {
    const ok = lane.map((q, i) => (!strict || !used || !key || !used.has(key(q)) ? i : -1)).filter(i => i >= 0);
    if (!ok.length) return -1;
    if (!syl) return ok[0];
    const c = (i: number) => syl.counts.get(syl.of(lane[i])) ?? 0;
    const same = ok.filter(i => syl.tier(lane[i]) === syl.tier(lane[ok[0]]));
    return same.reduce((best, i) => (c(i) < c(best) ? i : best), same[0]);
  };
  while (out.length < n) {
    let best: T[] | undefined;
    let at = -1;
    for (const strict of [true, false]) {
      for (const lane of lanes) {
        const i = pickable(lane, strict);
        if (i >= 0 && (!best || (counts.get(lane[0].genre) ?? 0) < (counts.get(best[0].genre) ?? 0))) {
          best = lane;
          at = i;
        }
      }
      if (best) break;
    }
    if (!best) break;
    const [q] = best.splice(at, 1);
    counts.set(q.genre, (counts.get(q.genre) ?? 0) + 1);
    if (syl) syl.counts.set(syl.of(q), (syl.counts.get(syl.of(q)) ?? 0) + 1);
    if (used && key) used.add(key(q));
    out.push(q);
  }
  return out;
}

/** 試験の難しさの内訳：少なくとも入れる「難しい」「ふつう」の問題の数（残りは難しさを問わない） */
export type DifficultyMix = { hard: number; normal: number };

/** 出典のシラバスが Advanced Level か Expert Level か（CTFL と、CT- で始まる専門のシラバスは Foundation 系） */
export const advancedSource = (q: QuizQuestion) => /Advanced Level|Expert Level/.test(q.source);

/**
 * 昇格試験に出してよい問題の重さ。A・S・SS へ上がる試験は、Advanced・Expert のシラバスの問題か「難しい」問題だけにする。
 * 37回目のプレイテストで、A の試験の7問中4問が Foundation 系（CT-PT・CT-MAT の○×・CT-AuT など）で、A の重みが無かった。
 * テストの基礎・AI・分野別は Foundation 系のシラバスしか無いので、その分野からは「難しい」問題だけが出る
 */
export const examLevelOk = (next: string) => (q: QuizQuestion) => !(next === 'A' || next === 'S' || next === 'SS') || advancedSource(q) || difficulty(q.id) === 'hard';

/** シラバスの節（出典からページを除いたもの）。同じ節の問題は、1回の試験に1問までにする */
const sectionOf = (q: QuizQuestion) => q.source.replace(/（p\.[^）]*）$/, '');

/**
 * いくつかのジャンルから、重ならないように count 問を選ぶ（昇格試験で使う）。まだ答えていない問題を先に選ぶ。
 * mix を渡すと、先に「難しい」「ふつう」の問題をその数だけ選ぶ。「難しい」が足りなければ、足りない分も「ふつう」から選ぶ。
 * allow を渡すと、それが true の問題だけから選ぶ（まだ出せない答え方の問題を除くため）。
 * 同じ節の問題は1問まで（足りないときだけ、同じ節からも取る）。分野の中では、選んだ数の少ないシラバスから取る（D の試験で7問中6問が CT-MBT だった。ideas.md の B6）。並びは、難しさを決めた枠の問題を先に、難しさを問わない残りを後ろに置く
 * （試験は合格・不合格が決まったところで終わるので、後ろの問題は出ないことが多い。36回目のプレイテストで、A の試験の最初の2問が入門の定義で、
 * B の試験に同じ節が2問出ていた）
 */
export function pickQuestions(genres: GenreId[], count: number, rng: () => number = Math.random, seen: Seen = {}, mix: DifficultyMix = { hard: 0, normal: 0 }, allow: (q: QuizQuestion) => boolean = () => true): QuizQuestion[] {
  const order = freshOrder(ALL_QUESTIONS.filter(q => genres.includes(q.genre) && allow(q)), seen, rng);
  // 分野ごとに選んだ数。難しさの枠ごとに、選んだ数がいちばん少ない分野から取る（全部答えたあとも、古い草原の問題ばかりにならないように）。
  // 選んだ問題の節を覚えておき、まだ使っていない節の問題から取る
  const counts = new Map<string, number>();
  const used = new Set<string>();
  const of = (d: Difficulty) => order.filter(q => difficulty(q.id) === d);
  // 「難しい」の枠は、「ふつう」を出せない分野から先に埋める（上の試験で、テストの基礎・AI・分野別は「難しい」しか出せないので、
  // ほかの分野に「難しい」を取られると、その分野が試験から消えた）
  const normalGenres = new Set(of('normal').map(q => q.genre));
  const BIAS = 0.5;
  for (const g of normalGenres) counts.set(g, (counts.get(g) ?? 0) + BIAS);
  const syl = { of: syllabusOf, counts: new Map<string, number>(), tier: (q: QuizQuestion) => (seen[q.id] ? (seen[q.id].ok ? 2 : 1) : 0) };
  const hard = takeBalanced(of('hard'), Math.min(mix.hard, count), counts, used, sectionOf, syl);
  for (const g of normalGenres) counts.set(g, counts.get(g)! - BIAS);
  const normal = takeBalanced(of('normal'), Math.min(mix.normal + mix.hard - hard.length, count - hard.length), counts, used, sectionOf, syl);
  const taken = new Set([...hard, ...normal]);
  const rest = takeBalanced(order.filter(q => !taken.has(q)), count - taken.size, counts, used, sectionOf, syl);
  // 枠の中の順番は混ぜる（まちがえた問題がいつも後ろに固まらないように）
  return [...shuffle([...hard, ...normal], rng), ...shuffle(rest, rng)];
}
