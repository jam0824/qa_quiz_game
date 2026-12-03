// プレイヤーの進み具合（ランク・貢献度・達成したクエスト）と、その保存
import type { GenreId } from './questions';
import { REGIONS } from './content';
import type { Seen } from './pool';

// 階級はギルドのランク（F→S）。貢献度を貯めて昇格試験に受かると上がる。下がらない
export const RANKS = ['F', 'E', 'D', 'C', 'B', 'A', 'S'] as const;
export type Rank = (typeof RANKS)[number];

/** そのランクから次の昇格試験を受けるのに要る貢献度（仮の値） */
export const EXAM_POINTS: Record<Rank, number | null> = { F: 100, E: 400, D: 900, C: 1600, B: 2500, A: 3600, S: null };
/** 昇格試験の問題数と合格ライン（仮の値） */
export const EXAM = { questions: 10, pass: 7 };

/** プレイヤーのHPの最大。HPはクエストのあいだ持ち越し、宿屋に泊まるか負けると満タンに戻る */
export const MAX_HP = 100;

const GENRES: GenreId[] = ['basic', 'mgmt', 'design', 'tech', 'auto', 'agile', 'ai', 'domain'];

export type Save = {
  version: 1;
  name: string;
  rank: Rank;
  points: number;
  clearedQuests: string[];
  /** ボスを倒した地域 */
  bosses: GenreId[];
  finalDefeated: boolean;
  /** ジャンルごとの答えた数と正解数 */
  stats: Record<GenreId, { answered: number; correct: number }>;
  /** 答えた問題の記録（同じ問題ばかり出さないため） */
  seen: Seen;
  /** いまのHP（クエストのあいだ持ち越す） */
  hp: number;
};

export function newSave(name: string): Save {
  return {
    version: 1,
    name,
    rank: 'F',
    points: 0,
    clearedQuests: [],
    bosses: [],
    finalDefeated: false,
    stats: Object.fromEntries(GENRES.map(g => [g, { answered: 0, correct: 0 }])) as Save['stats'],
    seen: {},
    hp: MAX_HP,
  };
}

export const nextRank = (rank: Rank): Rank | null => RANKS[RANKS.indexOf(rank) + 1] ?? null;

export function canTakeExam(s: Save): boolean {
  const need = EXAM_POINTS[s.rank];
  return need !== null && s.points >= need;
}

export type QuestOutcome = {
  questId: string;
  genre: GenreId;
  won: boolean;
  points: number;
  answered: number;
  correct: number;
  /** 地域のボスとの戦いか */
  boss: boolean;
  /** 戦いが終わったときに残っていたHP */
  hpLeft: number;
};

/** 勝てば残ったHPを持ち越す。負けたらギルドへ戻されて満タンに戻る */
const hpAfter = (won: boolean, hpLeft: number) => (won ? Math.max(0, Math.min(MAX_HP, hpLeft)) : MAX_HP);

export function applyQuest(s: Save, o: QuestOutcome): Save {
  const stat = s.stats[o.genre];
  return {
    ...s,
    points: s.points + o.points,
    clearedQuests: o.won && !s.clearedQuests.includes(o.questId) ? [...s.clearedQuests, o.questId] : s.clearedQuests,
    bosses: o.won && o.boss && !s.bosses.includes(o.genre) ? [...s.bosses, o.genre] : s.bosses,
    stats: { ...s.stats, [o.genre]: { answered: stat.answered + o.answered, correct: stat.correct + o.correct } },
    hp: hpAfter(o.won, o.hpLeft),
  };
}

/** 宿屋に泊まって、HPを満タンにする */
export const restAtInn = (s: Save): Save => ({ ...s, hp: MAX_HP });

/** いくつものジャンルにまたがる回答（昇格試験・最後のボス）を、ジャンルごとの答えた数と正解数に足す */
export function countAnswers(s: Save, answers: { genre: GenreId; correct: boolean }[]): Save {
  const stats = { ...s.stats };
  for (const a of answers) {
    const st = stats[a.genre];
    stats[a.genre] = { answered: st.answered + 1, correct: st.correct + (a.correct ? 1 : 0) };
  }
  return { ...s, stats };
}

/** 答えた問題を、答えた順番と正解したかとともに記録する。同じ問題は新しい結果で上書きする */
export function recordAnswers(s: Save, answers: { id: string; correct: boolean }[]): Save {
  let n = Math.max(0, ...Object.values(s.seen).map(v => v.n));
  const seen = { ...s.seen };
  for (const a of answers) seen[a.id] = { n: ++n, ok: a.correct };
  return { ...s, seen };
}

/** 最後のルートコーズとの戦いの結果。答えた数は、出題された問題のジャンルごとに渡す */
export function applyFinal(s: Save, won: boolean, points: number, answers: { genre: GenreId; correct: boolean }[], hpLeft: number): Save {
  return { ...countAnswers(s, answers), points: s.points + points, finalDefeated: s.finalDefeated || won, hp: hpAfter(won, hpLeft) };
}

export function applyExam(s: Save, passed: boolean): Save {
  const next = nextRank(s.rank);
  if (!passed || !next || !canTakeExam(s)) return s;
  return { ...s, rank: next };
}

export const isCleared = (s: Save, questId: string) => s.clearedQuests.includes(questId);

export function bossUnlocked(s: Save, genre: GenreId): boolean {
  const region = REGIONS.find(r => r.genre === genre);
  return !!region && region.quests.every(q => s.clearedQuests.includes(q.id));
}

export const finalUnlocked = (s: Save) => REGIONS.every(r => s.bosses.includes(r.genre));

/** 昇格試験の出題に使うジャンル：遊んだことのあるジャンル。まだ無ければテストの基礎 */
export function examGenres(s: Save): GenreId[] {
  const played = GENRES.filter(g => s.stats[g].answered > 0);
  return played.length ? played : ['basic'];
}

// ===== 保存（ブラウザの localStorage） =====
const KEY = 'qa-isekai-quest/save';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

export function storeSave(s: Save, store: Store = localStorage) {
  store.setItem(KEY, JSON.stringify(s));
}

export function loadSave(store: Store = localStorage): Save | null {
  try {
    const raw = store.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    const ok =
      d?.version === 1 && typeof d.name === 'string' && RANKS.includes(d.rank) && typeof d.points === 'number' &&
      Array.isArray(d.clearedQuests) && Array.isArray(d.bosses) && typeof d.finalDefeated === 'boolean' &&
      GENRES.every(g => typeof d.stats?.[g]?.answered === 'number' && typeof d.stats?.[g]?.correct === 'number');
    if (!ok) return null;
    // 答えた問題の記録は後から足したので、無い保存データは空から始める
    const seen = d.seen && typeof d.seen === 'object' && !Array.isArray(d.seen) ? d.seen : {};
    // HP も後から足したので、無い（または変な値の）保存データは満タンから始める
    const hp = typeof d.hp === 'number' && d.hp > 0 && d.hp <= MAX_HP ? d.hp : MAX_HP;
    return { ...d, seen, hp } as Save;
  } catch {
    return null;
  }
}

export function clearSave(store: Pick<Storage, 'removeItem'> = localStorage) {
  store.removeItem(KEY);
}
