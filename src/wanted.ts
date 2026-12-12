// 賞金と指名手配バグ（手配書）
// 賞金は、敵を倒すと少し入る（毎回の基本の収入）。手配書の問題に正解して討伐しても入る
// 手配書は2種類：自分がまちがえた問題（賞金は控えめ）と、ギルドが貼る「まだ答えていない難しい問題」（賞金は高い）
import type { Save } from './progress';
import { ALL_QUESTIONS, isArenaOnly, questionOf } from './pool';
import { difficulty } from './difficulty';
import { openToPlayer } from './forms';

export const BOUNTY = {
  /** 自分の手配書：わざとまちがえて稼ぐより、ふつうに敵を倒すほうが稼げる額にする */
  own: 10,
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

/** 自分の手配書：最後に答えたときまちがえた問題。新しくまちがえた順。闘技場だけの問題は除く（手配書は本編の戦いで出す） */
export function ownWanted(s: Save): string[] {
  return Object.entries(s.seen)
    .filter(([id, v]) => !v.ok && !isArenaOnly(id))
    .sort((a, b) => b[1].n - a[1].n)
    .map(([id]) => id);
}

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
 * 戦いで答えた問題のうち、手配書の問題に正解したものを討伐にして賞金を払う。ギルドの手配書は外して貼り直す。
 * 答えを記録する（recordAnswers）より前に呼ぶ（「前にまちがえた問題か」を記録から見るため）
 */
export function payBounties(s: Save, answers: { id: string; correct: boolean }[], rng: () => number = Math.random): { save: Save; hunted: Hunt[] } {
  const hunted: Hunt[] = [];
  for (const a of answers) {
    if (!a.correct || hunted.some(h => h.id === a.id)) continue;
    if (s.guildWanted.includes(a.id)) hunted.push({ id: a.id, kind: 'guild', bounty: BOUNTY.guild });
    else if (s.seen[a.id] && !s.seen[a.id].ok) hunted.push({ id: a.id, kind: 'own', bounty: BOUNTY.own });
  }
  // まちがえたギルドの手配書は、はがされる（その問題は自分の手配書に移る）
  const torn = answers.filter(a => !a.correct && s.guildWanted.includes(a.id)).map(a => a.id);
  if (!hunted.length && !torn.length) return { save: s, hunted };
  const money = s.money + hunted.reduce((n, h) => n + h.bounty, 0);
  const guildWanted = s.guildWanted.filter(id => !hunted.some(h => h.id === id) && !torn.includes(id));
  const save = refillGuildWanted({ ...s, money, guildWanted }, rng, answers.map(a => a.id));
  return { save, hunted };
}
