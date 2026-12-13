// 賞金と指名手配バグ（手配書）
// 賞金は、敵を倒すと少し入る（毎回の基本の収入）。手配書の問題に正解して討伐しても入る
// 手配書は2種類：自分がまちがえた問題（翌日から貼り、別の日に2回続けて正解したら討伐。src/review.ts）と、
// ギルドが貼る「まだ答えていない難しい問題」（1問で討伐。まちがえると、はがされる）
import type { Save } from './progress';
import { ALL_QUESTIONS, isArenaOnly, questionOf } from './pool';
import { difficulty } from './difficulty';
import { openToPlayer } from './forms';
import { REVIEW_STREAK, dayOf, isPosted, missReview } from './review';

export const BOUNTY = {
  /** 自分の手配書：討伐までに別の日の正解が2回要るので、ギルドの手配書より高くする（わざとまちがえて稼ぐには日がかかりすぎる） */
  own: 30,
  /** ギルドの手配書：1問でノーリスクなので、連戦で敵を倒すより稼げすぎない額にする（まちがえると、はがされる） */
  guild: 25,
};
/** ギルドが一度に貼る手配書の数 */
export const GUILD_WANTED_COUNT = 3;

/** 誓約1つで増える賞金の割合 */
export const VOW_BOUNTY = 0.2;

/** 敵を倒したときの賞金：クエストは★に応じて、ルートコーズは多め。誓約を1つ立てるごとに20%増える */
export function defeatBounty(kind: 'quest' | 'boss' | 'final', stars = 1, vows = 0): number {
  const base = kind === 'final' ? 200 : kind === 'boss' ? 100 : stars * 15;
  return Math.round(base * (1 + VOW_BOUNTY * vows));
}

/** 手配書にする問題：「ふつう」「難しい」の問題（常識だけでは解けない問題）。言の葉の書庫の用語は除く */
export const HARD_QUESTIONS: string[] = ALL_QUESTIONS.filter(q => q.genre !== 'terms' && difficulty(q.id) !== 'easy').map(q => q.id);

/** 自分の手配書：今日、貼られている問題（まちがえた日の翌日から）。新しく答えた順。闘技場だけの問題は除く（手配書は本編の戦いで出す） */
export function ownWanted(s: Save, today = dayOf()): string[] {
  return Object.entries(s.reviews)
    .filter(([id]) => isPosted(s.reviews, id, today) && !isArenaOnly(id))
    .sort((a, b) => (s.seen[b[0]]?.n ?? 0) - (s.seen[a[0]]?.n ?? 0))
    .map(([id]) => id);
}

/** まだ貼っていない（明日から貼る）自分の手配書の数 */
export const waitingWanted = (s: Save, today = dayOf()) => Object.values(s.reviews).filter(v => v.due > today).length;

/** 自分の手配書が、あと1回の正解で討伐になるか */
export const lastOne = (s: Save, id: string) => s.reviews[id]?.streak === REVIEW_STREAK - 1;

/**
 * ギルドの手配書を、まだ答えていない難しい問題で3枚まで埋める。exclude の問題（いま答えたばかりの問題）は貼らない。
 * まだ出せない答え方の問題（ほかの地域の「2つ選べ」、草原の1周目の計算）も貼らない
 */
export function refillGuildWanted(s: Save, rng: () => number = Math.random, exclude: string[] = []): Save {
  const board = s.guildWanted.slice();
  const pool = HARD_QUESTIONS.filter(id => !s.seen[id] && !board.includes(id) && !exclude.includes(id) && openToPlayer(s, questionOf(id)!));
  while (board.length < GUILD_WANTED_COUNT && pool.length) board.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return board.length === s.guildWanted.length && board.every((id, i) => id === s.guildWanted[i]) ? s : { ...s, guildWanted: board };
}

export type Hunt = { id: string; kind: 'own' | 'guild'; bounty: number };

/**
 * 戦いで答えた問題を、手配書に照らす。答えた順に見る（同じ戦いで、まちがえてから正解しても討伐にしない）。
 * - ギルドの手配書：正解なら討伐。まちがえたら、はがされる。どちらも外して貼り直す
 * - 自分の手配書：貼られている問題に正解すると1回に数え、翌日まで外す。REVIEW_STREAK 回で討伐。
 *   まちがえた問題は、続けての正解を0に戻し、翌日に貼る（ギルドの手配書をまちがえたときも、自分の手配書に移る）
 * nearly は、正解して、あと1回で討伐になった問題
 */
export function payBounties(
  s: Save, answers: { id: string; correct: boolean }[], rng: () => number = Math.random, today = dayOf(),
): { save: Save; hunted: Hunt[]; nearly: string[] } {
  const hunted: Hunt[] = [];
  const nearly: string[] = [];
  const torn: string[] = [];
  let reviews = s.reviews;
  for (const a of answers) {
    if (!a.correct) {
      if (s.guildWanted.includes(a.id) && !hunted.some(h => h.id === a.id)) torn.push(a.id);
      reviews = missReview(reviews, a.id, today);
      continue;
    }
    if (s.guildWanted.includes(a.id)) {
      if (!hunted.some(h => h.id === a.id) && !torn.includes(a.id)) hunted.push({ id: a.id, kind: 'guild', bounty: BOUNTY.guild });
      continue;
    }
    const r = reviews[a.id];
    if (!r || r.due > today) continue;
    if (r.streak + 1 >= REVIEW_STREAK) {
      const { [a.id]: _done, ...rest } = reviews;
      reviews = rest;
      hunted.push({ id: a.id, kind: 'own', bounty: BOUNTY.own });
    } else {
      reviews = { ...reviews, [a.id]: { due: today + 1, streak: r.streak + 1 } };
      nearly.push(a.id);
    }
  }
  const done = new Set(hunted.map(h => h.id));
  // 同じ戦いで、正解のあとにまちがえた問題は、あと1回ではなくなっている
  const close = nearly.filter(id => lastOne({ ...s, reviews }, id));
  if (!hunted.length && !torn.length && reviews === s.reviews) return { save: s, hunted, nearly: close };
  const money = s.money + hunted.reduce((n, h) => n + h.bounty, 0);
  const guildWanted = s.guildWanted.filter(id => !done.has(id) && !torn.includes(id));
  const changed = { ...s, money, reviews };
  const save = guildWanted.length === s.guildWanted.length ? changed : refillGuildWanted({ ...changed, guildWanted }, rng, answers.map(a => a.id));
  return { save, hunted, nearly: close };
}
