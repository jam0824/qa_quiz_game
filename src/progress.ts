// プレイヤーの進み具合（ランク・貢献度・達成したクエスト）と、その保存
import type { GenreId } from './questions';
import { REGIONS } from './content';
import type { Seen } from './pool';
import type { ItemId } from './items';
import type { VowId } from './battle';

// 階級はギルドのランク（F→S）。貢献度を貯めて昇格試験に受かると上がる。下がらない
export const RANKS = ['F', 'E', 'D', 'C', 'B', 'A', 'S'] as const;
export type Rank = (typeof RANKS)[number];

/** そのランクから次の昇格試験を受けるのに要る貢献度（仮の値） */
export const EXAM_POINTS: Record<Rank, number | null> = { F: 100, E: 400, D: 900, C: 1600, B: 2500, A: 3600, S: null };
/** 昇格試験の問題数と合格ライン（仮の値） */
export const EXAM = { questions: 10, pass: 7 };

/** プレイヤーのHPの最大。HPは地域の連戦のあいだだけ持ち越し、ギルドに戻ると満タンに戻る */
export const MAX_HP = 100;

/** 道具のカードの持ち枠：はじめは5枠。賞金で広げられ、最大8枠 */
export const SLOTS = { start: 5, max: 8 };
/** 道具のカードを手放したときにもらえる賞金（1枚あたり） */
export const SELL_PRICE = 10;

const GENRES: GenreId[] = ['basic', 'mgmt', 'design', 'tech', 'auto', 'agile', 'ai', 'domain'];
/** 最初から開いている地域 */
export const START_REGIONS: GenreId[] = ['basic', 'agile'];
/** 最後のルートコーズに挑むのに、ボスを倒しておく地域（ランクで開く6地域。港町と水晶の森は寄り道） */
export const MAIN_REGIONS: GenreId[] = ['basic', 'mgmt', 'design', 'tech', 'auto', 'agile'];

/** 場所を開くアイテム：船の切符（港町）・水晶の鍵（水晶の森）・古い地図（地下迷宮） */
export type KeyId = 'ticket' | 'crystal' | 'map';

/** 条件つきのカードの判定に使う記録 */
export type Tally = {
  /** 指名手配バグを討伐した数（うちギルドの手配書の数） */
  hunts: number;
  guildHunts: number;
  /** 道具のカードを使った数 */
  itemsUsed: number;
  /** 1つの戦いでの最大コンボ */
  maxCombo: number;
  /** ノーミスでルートコーズを倒した回数 */
  perfectBoss: number;
  /** HP10以下で勝った回数 */
  closeWin: number;
  /** 地域の連戦を最初から休まずにルートコーズまで倒しきった回数 */
  fullRuns: number;
  /** 地下迷宮で倒したいちばん深い階 */
  dungeonBest: number;
  /** 地域のルートコーズを倒したときに立てていた誓約の数の、いちばん多い記録 */
  vowBest: number;
};
const newTally = (): Tally => ({ hunts: 0, guildHunts: 0, itemsUsed: 0, maxCombo: 0, perfectBoss: 0, closeWin: 0, fullRuns: 0, dungeonBest: 0, vowBest: 0 });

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
  /** 賞金（貢献度とは別。道具のカードを買うのに使う） */
  money: number;
  /** 持っている道具のカード（同じ種類も1枚ずつ。持ち枠の数まで） */
  items: ItemId[];
  /** 道具のカードの持ち枠の数 */
  slots: number;
  /** ギルドが貼っている手配書（まだ答えていない難しい問題のID） */
  guildWanted: string[];
  /** スナップショット：地域ごとの、次の出発で始める敵の番号 */
  resume: Partial<Record<GenreId, number>>;
  /** 持っている、場所を開くアイテム */
  keys: KeyId[];
  /** 条件つきのカードの判定に使う記録 */
  tally: Tally;
  /** もらった正解のカード・条件つきのカードの番号（一度もらえば無くならない） */
  cards: number[];
  /** もう知らせた「開いた」こと（地域・特別依頼・地下迷宮） */
  notified: string[];
  /** 真のエンディングを見た */
  trueEnding: boolean;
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
    money: 0,
    items: [],
    slots: SLOTS.start,
    guildWanted: [],
    resume: {},
    keys: [],
    tally: newTally(),
    cards: [],
    notified: [...START_REGIONS],
    trueEnding: false,
  };
}

export const nextRank = (rank: Rank): Rank | null => RANKS[RANKS.indexOf(rank) + 1] ?? null;

export function canTakeExam(s: Save): boolean {
  const need = EXAM_POINTS[s.rank];
  return need !== null && s.points >= need;
}

/** 1回の戦いの結果（クエストの敵・地域のボス） */
export type BattleResult = {
  genre: GenreId;
  won: boolean;
  points: number;
  answered: number;
  correct: number;
};

/** 戦いの結果を記録に足す：貢献度・ジャンルごとの答えた数。カードは連戦から持ち帰ったときに足す（bankRun） */
/** 1つの戦いの結果を記録に足す（条件つきのカードの判定に使う） */
export function tallyBattle(
  s: Save,
  o: { kind: string; won: boolean; hpLeft: number; maxCombo: number; perfect: boolean; hunts: number; guildHunts: number },
): Save {
  const t = s.tally;
  const real = o.won && o.kind !== 'wanted' && o.kind !== 'exam' && o.kind !== 'check';
  return {
    ...s,
    tally: {
      ...t,
      hunts: t.hunts + o.hunts,
      guildHunts: t.guildHunts + o.guildHunts,
      maxCombo: Math.max(t.maxCombo, o.maxCombo),
      perfectBoss: t.perfectBoss + (real && o.perfect && (o.kind === 'boss' || o.kind === 'final') ? 1 : 0),
      closeWin: t.closeWin + (real && o.hpLeft <= 10 ? 1 : 0),
    },
  };
}

export function applyBattle(s: Save, o: BattleResult): Save {
  const stat = s.stats[o.genre];
  return {
    ...s,
    points: s.points + o.points,
    stats: { ...s.stats, [o.genre]: { answered: stat.answered + o.answered, correct: stat.correct + o.correct } },
  };
}

// ===== 地域の連戦 =====
// 地域に入ると、クエスト1→2→3→4→ルートコーズの順に戦う。倒した敵のカードを拾い、
// 敵を倒すたびに「ギルドへ持ち帰る」か「HPそのままで次へ進む」かを選ぶ。
// 倒れたら拾ったカードは全部なくなる。持ち帰ったあと次に来るときは、また最初から。
// HPは連戦のあいだ回復しない。ギルドに戻ると（持ち帰っても倒れても）満タンに戻るので、記録には残さない
export type Run = {
  genre: GenreId;
  /** 次に戦う敵の番号（0〜3がクエスト、4がルートコーズ） */
  stage: number;
  /** この連戦で倒した敵（まだ持ち帰っていないカード） */
  loot: string[];
  /** いまのHP */
  hp: number;
  /** 敵を倒して拾った賞金（持ち帰るまで預かり。倒れるとなくなる） */
  money: number;
  /** 最初の敵から出発したか（続きからではない） */
  fromStart: boolean;
  /** この連戦で出た問題のID（同じ連戦で同じ問題を出さないため。ギルドへ戻ると忘れる） */
  asked?: string[];
  /** 出発するときに立てた誓約 */
  vows?: VowId[];
  /** 連続正解の数（次の戦いへ持ちこし、続くと難しい問題が出る） */
  streak?: number;
};

const regionOf = (genre: GenreId) => {
  const r = REGIONS.find(x => x.genre === genre);
  if (!r) throw new Error(`地域が無い：${genre}`);
  return r;
};
/** 連戦で戦う敵の順番 */
export const runStages = (genre: GenreId) => {
  const r = regionOf(genre);
  return [...r.quests.map(q => q.id), r.boss.id];
};
export const startRun = (genre: GenreId, stage = 0, vows: VowId[] = []): Run => ({
  genre, stage, loot: [], hp: MAX_HP, money: 0, fromStart: stage === 0, ...(vows.length ? { vows } : {}),
});
/** 次に戦う敵 */
export const runEnemy = (run: Run): string | undefined => runStages(run.genre)[run.stage];
/** 敵を倒した：その敵のカードと賞金を拾い、残ったHPのまま次の敵へ進む。asked はその戦いで出た問題、streak は終わったときの連続正解の数 */
export const winStage = (run: Run, hpLeft: number, bounty = 0, asked: string[] = [], streak?: number): Run => ({
  ...run,
  ...(streak !== undefined ? { streak } : {}),
  asked: [...(run.asked ?? []), ...asked],
  stage: run.stage + 1,
  loot: [...run.loot, runEnemy(run)!],
  hp: Math.max(0, Math.min(MAX_HP, hpLeft)),
  money: run.money + bounty,
});
/** 道具「応急手当」：HPを回復する（最大は超えない） */
export const healRun = (run: Run, amount: number): Run => ({ ...run, hp: Math.min(MAX_HP, run.hp + amount) });

/** 道具「スナップショット」：次の出発を、この連戦の続き（次の敵）から始められるようにする */
export const snapshotRun = (s: Save, run: Run): Save => ({ ...s, resume: { ...s.resume, [run.genre]: run.stage } });

/** 出発する：スナップショットがあればその続きから、無ければ最初から。HPは満タン */
export const resumeRun = (s: Save, genre: GenreId, vows: VowId[] = []): Run => startRun(genre, s.resume[genre] ?? 0, vows);

/** スナップショットを使い終えた（出発した）ので消す */
export const clearResume = (s: Save, genre: GenreId): Save => {
  const { [genre]: _, ...rest } = s.resume;
  return { ...s, resume: rest };
};

/** ルートコーズまで倒しきったか */
export const runCleared = (run: Run) => run.stage >= runStages(run.genre).length;

/**
 * ギルドへ持ち帰る：拾ったカードと賞金を自分のものにする。ルートコーズを倒していれば、その地域のボスを倒したことになる。
 * 最初から出発してルートコーズまで倒しきっていれば、一気通貫の記録に数える
 */
export function bankRun(s: Save, run: Run): Save {
  const cleared = [...s.clearedQuests, ...run.loot.filter((id, i) => !s.clearedQuests.includes(id) && run.loot.indexOf(id) === i)];
  const beatBoss = run.loot.includes(regionOf(run.genre).boss.id);
  const boss = beatBoss && !s.bosses.includes(run.genre);
  const full = beatBoss && run.fromStart;
  const vows = beatBoss ? (run.vows?.length ?? 0) : 0;
  return {
    ...s,
    clearedQuests: cleared,
    bosses: boss ? [...s.bosses, run.genre] : s.bosses,
    money: s.money + run.money,
    tally: { ...s.tally, fullRuns: s.tally.fullRuns + (full ? 1 : 0), vowBest: Math.max(s.tally.vowBest, vows) },
  };
}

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
export function applyFinal(s: Save, won: boolean, points: number, answers: { genre: GenreId; correct: boolean }[]): Save {
  return { ...countAnswers(s, answers), points: s.points + points, finalDefeated: s.finalDefeated || won };
}

export function applyExam(s: Save, passed: boolean): Save {
  const next = nextRank(s.rank);
  if (!passed || !next || !canTakeExam(s)) return s;
  return { ...s, rank: next };
}

export const isCleared = (s: Save, questId: string) => s.clearedQuests.includes(questId);

export const finalUnlocked = (s: Save) => MAIN_REGIONS.every(g => s.bosses.includes(g));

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
    // 賞金・道具・持ち枠・手配書・スナップショットも後から足したので、無ければはじめの値にする
    const num = (v: unknown, def: number) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : def);
    const slots = Math.min(SLOTS.max, Math.max(SLOTS.start, num(d.slots, SLOTS.start)));
    const items: ItemId[] = Array.isArray(d.items) ? d.items.filter((x: unknown) => typeof x === 'string') : [];
    // 持ち枠より多く持ったまま閉じていたら、多い分は売ったことにする（束を開けた直後に閉じたとき）
    const extra = Math.max(0, items.length - slots);
    const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x: unknown) => typeof x === 'string') : []);
    // 鍵・記録・カード・知らせも後から足した。前の記録で遊んでいた地域は、もう知っている地域として扱う
    const played = GENRES.filter(g => d.bosses.includes(g) || d.clearedQuests.some((id: string) => id.startsWith(`${g}-`)));
    const tally = newTally();
    for (const k of Object.keys(tally) as (keyof Tally)[]) tally[k] = num(d.tally?.[k], 0);
    return {
      ...d, seen, slots,
      items: items.slice(0, slots),
      money: num(d.money, 0) + extra * SELL_PRICE,
      guildWanted: Array.isArray(d.guildWanted) ? d.guildWanted.filter((x: unknown) => typeof x === 'string') : [],
      resume: d.resume && typeof d.resume === 'object' && !Array.isArray(d.resume) ? d.resume : {},
      keys: strings(d.keys) as KeyId[],
      tally,
      cards: Array.isArray(d.cards) ? d.cards.filter((x: unknown) => typeof x === 'number') : [],
      notified: Array.isArray(d.notified) ? strings(d.notified) : [...new Set([...START_REGIONS, ...played])],
      trueEnding: d.trueEnding === true,
    } as Save;
  } catch {
    return null;
  }
}

export function clearSave(store: Pick<Storage, 'removeItem'> = localStorage) {
  store.removeItem(KEY);
}
