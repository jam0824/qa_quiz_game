// 復習の予定：まちがえた問題を、日をおいて自分の手配書に貼る（解説を読んだ直後の記憶で倒せないように）。
// まちがえた日の翌日から貼り、貼られているあいだに別の日に2回続けて正解したら討伐。まちがえたら、はじめからやり直し
import type { Seen } from './pool';
import { isArenaOnly } from './pool';

/** 復習の予定：貼る日（dayOf の数。この日から自分の手配書に貼る）と、貼られてから続けて正解した回数 */
export type Review = { due: number; streak: number };
export type Reviews = Record<string, Review>;

/** 討伐に要る、続けての正解の回数（1日に1回まで数える） */
export const REVIEW_STREAK = 2;

/** 日付を、日ごとに1つずつ増える数にする（端末の時刻の日付で区切る。toISOString は UTC になるので使わない） */
export const dayOf = (d: Date = new Date()) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;

/** 今日、自分の手配書に貼られているか */
export const isPosted = (reviews: Reviews, id: string, today: number) => (reviews[id]?.due ?? Infinity) <= today;

/** まちがえた：続けての正解を0に戻し、翌日に貼る。闘技場だけの問題は手配書にしない */
export function missReview(reviews: Reviews, id: string, today: number): Reviews {
  return isArenaOnly(id) ? reviews : { ...reviews, [id]: { due: today + 1, streak: 0 } };
}

/** 前の保存データには予定が無いので、最後に答えたときまちがえた問題を、すぐ貼る予定にする */
export const reviewsFromSeen = (seen: Seen): Reviews =>
  Object.fromEntries(Object.entries(seen).filter(([id, v]) => !v.ok && !isArenaOnly(id)).map(([id]) => [id, { due: 0, streak: 0 }]));
