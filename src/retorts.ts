// 決着の一問（言い負かす問題。2026-12-12、Codex の案）
// 敵は HPが0になる一撃を受けても、口ぐせを言い張って HP1 で踏みとどまる。そこで出る問題に正解すると、言い負かして倒せる。
// 問題は敵の口ぐせの場面に、シラバスの知識を当てはめる形にする。出典はほかの問題と同じくシラバスの節とページ。
// 問題の山（pool.ts の ALL_QUESTIONS）には入れない（ふつうの出題・習得率・闘技場・迷宮には出さない）。ID では引ける
import type { QuizQuestion } from './questions';
import type { BattleConfig } from './battle';
import type { Seen } from './pool';
import { RETORTS_BASIC } from './retorts-basic';
import { RETORTS_MGMT } from './retorts-mgmt';
import { RETORTS_DESIGN } from './retorts-design';
import { RETORTS_TECH } from './retorts-tech';
import { RETORTS_AUTO } from './retorts-auto';
import { RETORTS_AGILE } from './retorts-agile';
import { RETORTS_AI } from './retorts-ai';
import { RETORTS_DOMAIN } from './retorts-domain';
import { RETORTS_TERMS } from './retorts-terms';
import { RETORTS_FINAL } from './retorts-final';

export type Retort = {
  /** HPが0になる一撃を受けて、言い張るときの台詞 */
  insist: string;
  /** 言い負かす問題をまちがえたときに、勝ち誇る台詞 */
  gloat: string;
  /** 言い負かされて倒れるときの台詞 */
  beaten: string;
  /** 言い負かす問題（順に出し、使い切ったら最初から） */
  questions: QuizQuestion[];
  /** 言い負かす問題の答えを先に教えてしまう、ふつうの問題のID（言い負かす問題が残っているあいだは、その戦いの後ろへ回す） */
  near: string[];
};

/** 敵のID（ふつうの敵・地域のボス・最後のルートコーズ）→ 言い負かす問題と台詞。地域ごとのファイル（src/retorts-<ジャンル>.ts）と最後のルートコーズ（retorts-final.ts）をまとめる */
export const RETORTS: Record<string, Retort> = {
  ...RETORTS_BASIC, ...RETORTS_MGMT, ...RETORTS_DESIGN, ...RETORTS_TECH, ...RETORTS_AUTO, ...RETORTS_AGILE, ...RETORTS_AI, ...RETORTS_DOMAIN, ...RETORTS_TERMS, ...RETORTS_FINAL,
};

/** 言い負かす問題の全部（ID で引けるようにするため。問題の山には入れない） */
export const RETORT_QUESTIONS: QuizQuestion[] = Object.values(RETORTS).flatMap(r => r.questions);

/**
 * 敵の戦いの設定に、まだ言い負かしていない問題を足す（まだ答えていない問題 → まちがえた問題の順）。
 * 全部言い負かした敵と、言い負かす問題の無い敵は、設定をそのまま返す（言い張らずに倒れる）。
 * 言い負かす問題が残っている敵は、HP を一撃ぶん減らす（とどめの1問と相殺して、倒すまでの問題数を今までと同じくらいにする）。
 * 言い負かす場面が楽しいのは初めての問題のときで、同じ問題を毎回出すと周回で作業になったため（51回目のプレイテスト）
 */
export function withRetort(questId: string, c: BattleConfig, seen: Seen): BattleConfig {
  const qs = RETORTS[questId]?.questions ?? [];
  const left = [...qs.filter(q => !seen[q.id]), ...qs.filter(q => seen[q.id] && !seen[q.id].ok)];
  // とどめの1問が増えるぶん戦いが長くならないよう、HP をふつうの正解1回ぶん減らしておく（ユーザー、2026-12-12）
  return left.length ? { ...c, finisher: left, enemyMaxHp: Math.max(1, c.enemyMaxHp - c.baseDamage) } : c;
}

/**
 * 言い負かす問題がまだ残っている敵の戦いでは、その答えを先に教えてしまうふつうの問題を後ろへ回す（ほかの順は変えない）。
 * keepFirst：1問目を決めて出す戦い（草原の1周目の新しい答え方）では、1問目は動かさない。
 * 51回目のプレイテストで、確認テスト→リグレッションテストの問題のすぐあとに、言い負かす問題でまたリグレッションテストが答えになったため
 */
export function deferNear<T extends { id: string }>(questions: readonly T[], questId: string, seen: Seen, keepFirst = false): T[] {
  const near = pendingNear(questId, seen);
  if (!near.length) return questions.slice();
  const head = keepFirst ? questions.slice(0, 1) : [];
  const rest = questions.slice(head.length);
  return [...head, ...rest.filter(q => !near.includes(q.id)), ...rest.filter(q => near.includes(q.id))];
}

/**
 * 言い負かす問題がまだ残っている敵の、答えを先に教えてしまうふつうの問題のID（無ければ空）。
 * 戦いの asked にも足して、連続正解の難問として前へ引き出さないようにする（後ろへ回しても、難問は山の全体から選ぶため）
 */
export function pendingNear(questId: string, seen: Seen): string[] {
  const r = RETORTS[questId];
  return r && !r.questions.every(q => seen[q.id]?.ok) ? r.near : [];
}
