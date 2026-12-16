// プレイヤーの進み具合（ランク・貢献度・達成したクエスト）と、その保存
import type { GenreId, ShelfId } from './questions';
import { REGIONS } from './content';
import type { DifficultyMix, Seen } from './pool';
import { dayOf, missReview, reviewsFromSeen, type Reviews } from './review';
import type { ItemId } from './items';
import { bitingVows, type VowId } from './battle';
import type { ArenaRecord } from './arena';
import type { Delve } from './dungeon';
import type { TitleId } from './arenaTitles';
import { writesFrozen } from './stale';

// 階級はギルドのランク（F→S）。貢献度を貯めて昇格試験に受かると上がる。下がらない。
// S の上に隠しの SS がある：真のエンディングを見た S ランクだけが試験を受けられる（それまでは名札にも昇格の画面にも出さない）
export const RANKS = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS'] as const;
export type Rank = (typeof RANKS)[number];

/**
 * そのランクから次の昇格試験を受けるのに要る貢献度。周回しない人（1地域で約500）が、本筋と少しの寄り道で届く値：
 * E は2戦目、D ははじめの2地域（＋特別依頼）、C は D で開く2地域（＋港町・水晶の森）、B は技術・非機能、A は自動化（6地域）、
 * S は最後のルートコーズのあと（18回目のプレイテストの実測から）。S→SS は貢献度ではなく真のエンディングで決めるので、S に上がったときの値のまま
 */
export const EXAM_POINTS: Record<Rank, number | null> = { F: 100, E: 1000, D: 2500, C: 3200, B: 3800, A: 4500, S: 4500, SS: null };
/**
 * そのランクから次の昇格試験を受けるのに、倒しておく本筋の地域（MAIN_REGIONS）のボスの数。A→S は、さらに最後のルートコーズ。
 * E→D ははじめの2地域、そこから上級の地域のボスを1ランクに1体ずつ（D→C は3体、C→B は4体、B→A は5体）、A→S は6地域すべて。
 * ボスの前で帰って周回する人は貢献度が早く貯まり、地域を追い越して昇格していたため、貢献度と合わせて地域の進み方でも決める（19回目のプレイテスト）。
 * 上級を1体ずつにしたのは、D→C で上級2体をまとめて求めると、正答率7割の遊び手が D で約730問止まったため（scripts/game-sim.ts の試算。2026-12-15、ユーザー）。
 * 1体ずつなら、いちばん長く上がれないあいだが約570問になり、C で開く2地域も入れた残りの上級から選べる。S までに倒すボスの数は同じ
 */
export const EXAM_BOSSES: Record<Rank, number> = { F: 0, E: 2, D: 3, C: 4, B: 5, A: 6, S: 0, SS: 0 };
/** 昇格試験の問題数と合格ライン（仮の値） */
export const EXAM = { questions: 10, pass: 7 };
/**
 * SSランクの試験の問題数と合格ライン。真のエンディングまで来た人はほとんどの問題を一度は答えているので、
 * S の試験を難しくしただけにせず、問題を増やして合格ラインも上げる（2026-12-12）
 */
export const EXAM_SS = { questions: 15, pass: 12 };
/** 上がる先のランクの試験の問題数と合格ライン */
export const examOf = (next: Rank) => (next === 'SS' ? EXAM_SS : EXAM);
/**
 * 昇格試験の難しさの内訳（上がる先のランクごと）：少なくとも入れる「難しい」「ふつう」の問題の数。残りは難しさを問わない。
 * 何もしなければ8割近くが常識で解ける「易しい」問題になり、試験が易しすぎたため（仮の値）
 */
export const EXAM_MIX: Record<Rank, DifficultyMix> = {
  F: { hard: 0, normal: 0 }, // F へ上がる試験は無い
  E: { hard: 0, normal: 2 },
  D: { hard: 1, normal: 3 },
  C: { hard: 2, normal: 4 },
  B: { hard: 3, normal: 4 },
  A: { hard: 4, normal: 4 },
  S: { hard: 5, normal: 5 },
  SS: { hard: 10, normal: 5 },
};

/** プレイヤーのHPの最大。HPは地域の連戦のあいだだけ持ち越し、ギルドに戻ると満タンに戻る */
export const MAX_HP = 100;

/** 道具のカードの持ち枠：はじめは5枠。賞金で広げられ、最大8枠 */
export const SLOTS = { start: 5, max: 8 };
/** 道具のカードを手放したときにもらえる賞金（1枚あたり） */
export const SELL_PRICE = 10;

/** 地図の分野の8地域（昇格試験に出すジャンル）。言の葉の書庫（terms）は入れない */
const GENRES: GenreId[] = ['basic', 'mgmt', 'design', 'tech', 'auto', 'agile', 'ai', 'domain'];
/** 答えた数を数えるジャンル：8地域と言の葉の書庫 */
const ALL_GENRES: GenreId[] = [...GENRES, 'terms'];
/**
 * いまのカードの番号の振り方。2：書庫の討伐のカード（No.042〜046）を足し、もとの No.042 以降を5つずらした。3：クロウから買うカード（No.090）を足し、もとの No.090 以降を1つずらした。
 * 4：交換所で買う「闘技場の招待状」（No.091）を足し、もとの No.091 以降を1つずらした
 */
const CARD_ORDER = 4;
/** 最初から開いている地域 */
export const START_REGIONS: GenreId[] = ['basic', 'agile'];
/** 最後のルートコーズに挑むのに、ボスを倒しておく地域（ランクで開く6地域。港町と水晶の森は寄り道） */
export const MAIN_REGIONS: GenreId[] = ['basic', 'mgmt', 'design', 'tech', 'auto', 'agile'];

/** 場所を開くアイテム：船の切符（港町）・水晶の鍵（水晶の森）・古い地図（地下迷宮）・闘技場の招待状 */
export type KeyId = 'ticket' | 'crystal' | 'map' | 'arena';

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
  /** 地下迷宮を踏破したときに立てていた誓約の数（いちばん多いとき） */
  dungeonVows: number;
  /** その誓約の数で踏破したとき、迷宮の主を倒すのにかかった問題数の、いちばん少ない記録（踏破していなければ0） */
  dungeonLordQ: number;
  /** 奈落の大迷宮で倒したいちばん深い階と、そこに初めて着いた時刻（ミリ秒。石碑で、同じ階なら先に着いた人が上） */
  abyssBest: number;
  abyssAt: number;
};
const newTally = (): Tally => ({
  hunts: 0, guildHunts: 0, itemsUsed: 0, maxCombo: 0, perfectBoss: 0, closeWin: 0, fullRuns: 0, dungeonBest: 0, vowBest: 0, dungeonVows: 0, dungeonLordQ: 0, abyssBest: 0, abyssAt: 0,
});

export type Save = {
  version: 1;
  name: string;
  rank: Rank;
  points: number;
  /** 倒したことのある敵（クエストの敵とルートコーズ）。倒した時点でつき、倒れても消えない */
  clearedQuests: string[];
  /** 持っている討伐のカード（敵のID）。倒した敵から落ちたカードを、ギルドへ持ち帰ったもの */
  huntCards: string[];
  /** まだ持っていないカードが、その敵を倒しても落ちなかった回数（続けて外れたら次は必ず落ちる） */
  huntMiss: Record<string, number>;
  /** ボスを倒した地域 */
  bosses: GenreId[];
  finalDefeated: boolean;
  /** ジャンルごとの答えた数と正解数 */
  stats: Record<GenreId, { answered: number; correct: number }>;
  /** 答えた問題の記録（同じ問題ばかり出さないため） */
  seen: Seen;
  /** 自分の手配書の予定：まちがえた問題を、いつ貼るかと、貼られてから続けて正解した回数（src/review.ts） */
  reviews: Reviews;
  /** 賞金（貢献度とは別。道具のカードを買うのに使う） */
  money: number;
  /** 持っている道具のカード（同じ種類も1枚ずつ。持ち枠の数まで） */
  items: ItemId[];
  /** 道具のカードの持ち枠の数 */
  slots: number;
  /** ギルドが貼っている手配書（まだ答えていない難しい問題のID） */
  guildWanted: string[];
  /** 情報屋で手がかりを買ったカードの番号 */
  clues: number[];
  /** 手がかりの手配書（正解のカードの手がかりを買って貼った、まだ正解していない問題のID） */
  clueWanted: string[];
  /** スナップショット：地域ごとの、次の出発で始める敵の番号 */
  resume: Partial<Record<GenreId, number>>;
  /** 持っている、場所を開くアイテム */
  keys: KeyId[];
  /** 条件つきのカードの判定に使う記録 */
  tally: Tally;
  /** もらった正解のカード・条件つきのカードの番号（一度もらえば無くならない） */
  cards: number[];
  /** cards の番号の振り方（CARD_ORDER）。古い振り方の記録は、読み込むときに読み替える */
  cardOrder: number;
  /** 言の葉の書庫で、棚を選んで出発しルートコーズを倒した棚（栞のカードに使う） */
  shelfBosses: ShelfId[];
  /** もう知らせた「開いた」こと（地域・特別依頼・地下迷宮） */
  notified: string[];
  /** 真のエンディングを見た */
  trueEnding: boolean;
  /** 手に入れてから、まだ図鑑を開いて見ていないカードの番号（図鑑のボタンとカードに NEW の印を出す） */
  unseenCards: number[];
  /** 闘技場の記録（組・戦績・称号）。読むときは src/arena.ts の arenaOf で、無い・おかしい値をはじめの値に直す */
  arena?: ArenaRecord;
  /** 奈落の大迷宮で、主を倒したところで中断した潜り（地図の入口から続きを潜る） */
  abyssPause?: Delve;
};

export function newSave(name: string): Save {
  return {
    version: 1,
    name,
    rank: 'F',
    points: 0,
    clearedQuests: [],
    huntCards: [],
    huntMiss: {},
    bosses: [],
    finalDefeated: false,
    stats: Object.fromEntries(ALL_GENRES.map(g => [g, { answered: 0, correct: 0 }])) as Save['stats'],
    seen: {},
    reviews: {},
    money: 0,
    items: [],
    slots: SLOTS.start,
    guildWanted: [],
    clues: [],
    clueWanted: [],
    resume: {},
    keys: [],
    tally: newTally(),
    cards: [],
    cardOrder: CARD_ORDER,
    shelfBosses: [],
    // 言の葉の書庫と、はじめから開いている地域の棚も、はじめから開いているので知らせない
    notified: [...START_REGIONS, 'terms', ...START_REGIONS.map(g => `shelf:${g}`)],
    trueEnding: false,
    unseenCards: [],
  };
}

export const nextRank = (rank: Rank): Rank | null => RANKS[RANKS.indexOf(rank) + 1] ?? null;
/** 昇格試験に受かったときにもらう闘技場の称号：SS だけ「SS級テストオラクル」 */
export const examTitles = (next: Rank): TitleId[] => (next === 'SS' ? ['ss-oracle'] : []);
/** 昇格の画面に並べるランク：SS になるまでは SS を出さない（隠しランク） */
export const visibleRanks = (rank: Rank): Rank[] => RANKS.filter(r => r !== 'SS' || rank === 'SS');

/**
 * 昇格試験を受けるまでに足りないもの：貢献度・本筋の地域のボスの数・最後のルートコーズ（A→S だけ）。
 * 真のエンディングを見ていない S ランクと、SS ランクは null（試験は無い。SS の試験は隠しなので、足りないものも出さない）。
 * 全部 0／false なら受けられる
 */
export function examNeeds(s: Save): { points: number; bosses: number; final: boolean } | null {
  const need = EXAM_POINTS[s.rank];
  if (need === null || (s.rank === 'S' && !s.trueEnding)) return null;
  const beaten = MAIN_REGIONS.filter(g => s.bosses.includes(g)).length;
  return { points: Math.max(0, need - s.points), bosses: Math.max(0, EXAM_BOSSES[s.rank] - beaten), final: s.rank === 'A' && !s.finalDefeated };
}

/**
 * 地図で、まだ倒していない地域のボスが、次の昇格試験のボスの条件に数えるか（本筋の地域なら true、港町・水晶の森・書庫は false）。
 * ボスの条件が無い・もう足りている・その地域のボスを倒してあるときは null（何も言わない）。
 * ギルドは「ボス あと1体」とだけ言い、どの地域のボスが数えるか分からず、数えない地域で回り道をしていた（60回目のプレイテスト）
 */
export function bossCountsForExam(s: Save, genre: GenreId): boolean | null {
  if (!examNeeds(s)?.bosses || s.bosses.includes(genre)) return null;
  return MAIN_REGIONS.includes(genre);
}

/**
 * 名札のバーの横に並べる王冠：条件にした本筋のボスの数（total）と、そのうち倒した数（beaten。前のランクで倒したぶんも数える）。
 * A→S は、最後のルートコーズを倒したか（final）も返す。ボスの条件が無い F と、試験の無い S は null
 */
export function examBossMarks(s: Save): { total: number; beaten: number; final?: boolean } | null {
  const total = EXAM_BOSSES[s.rank];
  if (EXAM_POINTS[s.rank] === null || total === 0) return null;
  const beaten = Math.min(total, MAIN_REGIONS.filter(g => s.bosses.includes(g)).length);
  return s.rank === 'A' ? { total, beaten, final: s.finalDefeated } : { total, beaten };
}

export function canTakeExam(s: Save): boolean {
  const n = examNeeds(s);
  return !!n && n.points === 0 && n.bosses === 0 && !n.final;
}

/** 前（before）と比べて、昇格試験を受けられるようになったら、その試験のランク。そうでなければ null */
export function examUnlocked(before: Save, after: Save): Rank | null {
  const next = nextRank(after.rank);
  return next && !canTakeExam(before) && canTakeExam(after) ? next : null;
}

/** 1回の戦いの結果（クエストの敵・地域のボス） */
export type BattleResult = {
  genre: GenreId;
  won: boolean;
  points: number;
  answered: number;
  correct: number;
};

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

/** 戦いの結果を記録に足す：貢献度・ジャンルごとの答えた数。カードは連戦から持ち帰ったときに足す（bankRun） */
export function applyBattle(s: Save, o: BattleResult): Save {
  const stat = s.stats[o.genre];
  return {
    ...s,
    points: s.points + o.points,
    stats: { ...s.stats, [o.genre]: { answered: stat.answered + o.answered, correct: stat.correct + o.correct } },
  };
}

// ===== 地域の連戦 =====
// 地域に入ると、クエスト1→2→3→4→ルートコーズの順に戦う。倒した敵からカードが落ちれば拾い、
// 敵を倒すたびに「ギルドへ持ち帰る」か「HPそのままで次へ進む」かを選ぶ。
// 倒れたら拾ったカードは全部なくなる。持ち帰ったあと次に来るときは、また最初から。
// HPは連戦のあいだ回復しない。ギルドに戻ると（持ち帰っても倒れても）満タンに戻るので、記録には残さない
export type Run = {
  genre: GenreId;
  /** 次に戦う敵の番号（0〜3がクエスト、4がルートコーズ） */
  stage: number;
  /** この連戦で拾った討伐のカード（敵のID。まだ持ち帰っていない） */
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
  /** 言の葉の書庫で、出発するときに選んだ棚（空なら開いている棚の全部） */
  shelves?: ShelfId[];
};

const regionOf = (genre: GenreId) => {
  const r = REGIONS.find(x => x.genre === genre);
  if (!r) throw new Error(`地域が無い：${genre}`);
  return r;
};
/** 地域のクエストの敵のうち、討伐のカードを持ち帰った数（倒しただけでカードが落ちなかった敵は入れない） */
export const regionCards = (s: Save, genre: GenreId) => regionOf(genre).quests.filter(q => s.huntCards.includes(q.id)).length;
/** 連戦で戦う敵の順番 */
export const runStages = (genre: GenreId) => {
  const r = regionOf(genre);
  return [...r.quests.map(q => q.id), r.boss.id];
};
/** 道のりの1つの印：倒した・次・まだ先。boss は最後の敵（ルートコーズ・地下の主） */
export type RouteMark = { state: 'done' | 'next' | 'todo'; boss: boolean };
/**
 * 連戦の道のり。next は次に戦う敵の位置（0から）、total は敵の数（ボスを含む）。
 * 帰るか進むかを選ぶ画面に、ボスまでの残りを出すため（次の相手だけでは、あと何体か分からなかった）
 */
export const routeMarks = (next: number, total: number): RouteMark[] =>
  Array.from({ length: total }, (_, i) => ({ state: i < next ? 'done' : i === next ? 'next' : 'todo', boss: i === total - 1 }));
export const startRun = (genre: GenreId, stage = 0, vows: VowId[] = [], shelves?: ShelfId[]): Run => ({
  genre, stage, loot: [], hp: MAX_HP, money: 0, fromStart: stage === 0, ...(vows.length ? { vows } : {}), ...(shelves ? { shelves } : {}),
});
/** 次に戦う敵 */
export const runEnemy = (run: Run): string | undefined => runStages(run.genre)[run.stage];
/**
 * 敵を倒した：賞金を拾い、残ったHPのまま次の敵へ進む。drop ならその敵のカードも拾う。
 * asked はその戦いで出た問題、streak は終わったときの連続正解の数
 */
export const winStage = (run: Run, hpLeft: number, bounty = 0, asked: string[] = [], streak?: number, drop = true): Run => ({
  ...run,
  ...(streak !== undefined ? { streak } : {}),
  asked: [...(run.asked ?? []), ...asked],
  stage: run.stage + 1,
  loot: drop ? [...run.loot, runEnemy(run)!] : run.loot,
  hp: Math.max(0, Math.min(MAX_HP, hpLeft)),
  money: run.money + bounty,
});
/** クエストの敵がカードを落とす確率 */
export const DROP_RATE = 0.5;
/** この回数続けて外れたら、次は必ず落ちる */
export const DROP_PITY = 2;

/**
 * 連戦の敵を倒した：倒した記録をつけ、カードが落ちるかを決めて、次の敵へ進む。
 * まだ持っていないカードだけが落ちる。ルートコーズのカードは必ず落ち、クエストの敵は DROP_RATE で落ちる。
 * sure なら必ず落ちる（最初の依頼。はじめて遊んだ人が1枚も持ち帰れないことが無いように）
 */
export function defeatEnemy(
  s: Save, run: Run, o: { hp: number; bounty?: number; asked?: string[]; streak?: number; sure?: boolean }, rng: () => number = Math.random,
): { save: Save; run: Run; drop: boolean } {
  const id = runEnemy(run)!;
  const owned = s.huntCards.includes(id) || run.loot.includes(id);
  const misses = s.huntMiss[id] ?? 0;
  const drop = !owned && (o.sure || id === regionOf(run.genre).boss.id || misses >= DROP_PITY || rng() < DROP_RATE);
  const { [id]: _, ...rest } = s.huntMiss;
  const huntMiss = owned ? s.huntMiss : drop ? rest : { ...s.huntMiss, [id]: misses + 1 };
  const clearedQuests = s.clearedQuests.includes(id) ? s.clearedQuests : [...s.clearedQuests, id];
  return { save: { ...s, clearedQuests, huntMiss }, run: winStage(run, o.hp, o.bounty, o.asked, o.streak, drop), drop };
}

/** 道具「応急手当」：HPを回復する（最大は超えない） */
export const healRun = (run: Run, amount: number): Run => ({ ...run, hp: Math.min(MAX_HP, run.hp + amount) });

/** 道具「スナップショット」：次の出発を、この連戦の続き（次の敵）から始められるようにする */
export const snapshotRun = (s: Save, run: Run): Save => ({ ...s, resume: { ...s.resume, [run.genre]: run.stage } });

/** 出発する：スナップショットがあればその続きから、無ければ最初から。HPは満タン */
export const resumeRun = (s: Save, genre: GenreId, vows: VowId[] = [], shelves?: ShelfId[]): Run => startRun(genre, s.resume[genre] ?? 0, vows, shelves);

/** スナップショットを使い終えた（出発した）ので消す */
export const clearResume = (s: Save, genre: GenreId): Save => {
  const { [genre]: _, ...rest } = s.resume;
  return { ...s, resume: rest };
};

/** ルートコーズまで倒しきったか */
export const runCleared = (run: Run) => run.stage >= runStages(run.genre).length;

/**
 * ギルドへ持ち帰る：拾ったカードと賞金を自分のものにする。ルートコーズまで倒しきっていれば、その地域のボスを倒したことになる。
 * 最初から出発してルートコーズまで倒しきっていれば、一気通貫の記録に数える
 */
export function bankRun(s: Save, run: Run): Save {
  const cards = [...s.huntCards, ...run.loot.filter((id, i) => !s.huntCards.includes(id) && run.loot.indexOf(id) === i)];
  const beatBoss = runCleared(run);
  const boss = beatBoss && !s.bosses.includes(run.genre);
  const full = beatBoss && run.fromStart;
  // ルートコーズと同じルールの誓約は数えない（重ねても何も変わらないため。battle.ts の bitingVows）
  const vows = beatBoss ? bitingVows(run.vows, REGIONS.find(r => r.genre === run.genre)?.boss.rule).length : 0;
  // 言の葉の書庫：選んだ棚を、ルートコーズを倒した棚として記録する（棚を選ばずに出発したときは記録しない）
  const shelves = beatBoss && run.genre === 'terms' ? (run.shelves ?? []).filter(g => !s.shelfBosses.includes(g)) : [];
  return {
    ...s,
    huntCards: cards,
    bosses: boss ? [...s.bosses, run.genre] : s.bosses,
    shelfBosses: shelves.length ? [...s.shelfBosses, ...shelves] : s.shelfBosses,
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

/**
 * 答えた問題を、答えた順番と正解したかとともに記録する。同じ問題は新しい結果で上書きする。
 * まちがえた問題は、翌日に自分の手配書に貼る予定にする（正解を討伐に数えるのは、賞金を払う payBounties）
 */
export function recordAnswers(s: Save, answers: { id: string; correct: boolean }[], today = dayOf()): Save {
  let n = Math.max(0, ...Object.values(s.seen).map(v => v.n));
  const seen = { ...s.seen };
  let reviews = s.reviews;
  for (const a of answers) {
    seen[a.id] = { n: ++n, ok: a.correct };
    if (!a.correct) reviews = missReview(reviews, a.id, today);
  }
  return { ...s, seen, reviews };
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

/** その地域で遊んだか：ボスか、連戦の敵を1体でも倒した */
export const playedRegion = (s: Pick<Save, 'bosses' | 'clearedQuests'>, genre: GenreId) =>
  s.bosses.includes(genre) || s.clearedQuests.some(id => id.startsWith(`${genre}-`));

/**
 * 昇格試験の出題に使うジャンル：遊んだことのある地域のジャンル（書庫の用語は出さない）。まだ無ければテストの基礎。
 * 手配書・迷宮・闘技場・試験で答えただけのジャンルは入れない（手配書は全部の分野の難問を貼るので、まだ行っていない
 * 地域の分野が試験に出て、練習のしようがなかった。62回目のプレイテスト）。
 * SS ランクの試験は、全部の分野（言の葉の書庫も）から出す
 */
export function examGenres(s: Save, next?: Rank): GenreId[] {
  if (next === 'SS') return ALL_GENRES;
  const played = GENRES.filter(g => playedRegion(s, g));
  return played.length ? played : ['basic'];
}

// ===== 保存（ブラウザの localStorage） =====
const KEY = 'qa-isekai-quest/save';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

export function storeSave(s: Save, store: Store = localStorage) {
  // 古いページ（読み込み直す途中）からは書かない（src/stale.ts）
  if (writesFrozen()) return;
  store.setItem(KEY, JSON.stringify(s));
}

/** 中断した奈落の潜りの形（階・HP・預かりの賞金が数で、奈落の潜り） */
const okPause = (v: unknown): v is Delve => {
  const d = v as Record<string, unknown> | null;
  const n = (x: unknown) => typeof x === 'number' && Number.isFinite(x);
  return !!d && typeof d === 'object' && !Array.isArray(d) && n(d.floor) && n(d.hp) && n(d.money) && d.abyss === true;
};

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
    const played = GENRES.filter(g => playedRegion(d, g));
    const tally = newTally();
    for (const k of Object.keys(tally) as (keyof Tally)[]) tally[k] = num(d.tally?.[k], 0);
    // 言の葉の書庫は後から足したので、答えた数が無ければ0から
    const stats = { ...d.stats, terms: d.stats.terms && typeof d.stats.terms.answered === 'number' ? d.stats.terms : { answered: 0, correct: 0 } };
    // カードの番号の振り方が変わる前の記録は、いまの番号に読み替える。
    // 1→2：書庫の討伐のカード（No.042〜046）を足して、もとの No.042 以降が5つずれた（No.042 は最後のルートコーズで、記録には入らない）
    // 2→3：クロウから買うカード（No.090）を足して、もとの No.090 以降が1つずれた
    // 3→4：交換所で買う「闘技場の招待状」（No.091）を足して、もとの No.091 以降が1つずれた
    const oldCards: number[] = Array.isArray(d.cards) ? d.cards.filter((x: unknown) => typeof x === 'number') : [];
    const order = typeof d.cardOrder === 'number' ? d.cardOrder : 1;
    const cards = oldCards.map(n => (order < 2 && n >= 42 ? n + 5 : n)).map(n => (order < 3 && n >= 90 ? n + 1 : n)).map(n => (order < 4 && n >= 91 ? n + 1 : n));
    // 討伐のカードは、前は倒した記録と同じものだった。分ける前の記録では、倒した敵のカードを持っていることにする
    const huntCards = Array.isArray(d.huntCards) ? strings(d.huntCards) : strings(d.clearedQuests);
    const huntMiss = Object.fromEntries(
      Object.entries(d.huntMiss && typeof d.huntMiss === 'object' && !Array.isArray(d.huntMiss) ? d.huntMiss : {}).filter(([, v]) => typeof v === 'number' && v > 0),
    ) as Record<string, number>;
    // 自分の手配書の予定も後から足した。無い記録では、最後にまちがえた問題をすぐ貼る
    const reviews = d.reviews && typeof d.reviews === 'object' && !Array.isArray(d.reviews)
      ? Object.fromEntries(Object.entries(d.reviews as Record<string, { due?: unknown; streak?: unknown } | null>).filter(([, v]) => typeof v?.due === 'number' && typeof v?.streak === 'number'))
      : reviewsFromSeen(seen);
    return {
      ...d, seen, reviews, slots, stats,
      items: items.slice(0, slots),
      money: num(d.money, 0) + extra * SELL_PRICE,
      guildWanted: Array.isArray(d.guildWanted) ? d.guildWanted.filter((x: unknown) => typeof x === 'string') : [],
      // 情報屋の手がかりも後から足した
      clues: Array.isArray(d.clues) ? d.clues.filter((x: unknown) => typeof x === 'number') : [],
      clueWanted: strings(d.clueWanted),
      resume: d.resume && typeof d.resume === 'object' && !Array.isArray(d.resume) ? d.resume : {},
      keys: strings(d.keys) as KeyId[],
      tally, huntCards, huntMiss,
      // 奈落の大迷宮の中断：形の合わないものは捨てる（続きから潜れないだけで、ほかの記録は読める）
      abyssPause: okPause(d.abyssPause) ? d.abyssPause : undefined,
      cards, cardOrder: CARD_ORDER,
      shelfBosses: strings(d.shelfBosses) as ShelfId[],
      notified: Array.isArray(d.notified) ? strings(d.notified) : [...new Set([...START_REGIONS, ...played])],
      trueEnding: d.trueEnding === true,
      // 図鑑のNEWの印も後から足した。無い記録では、持っているカードを全部NEWにしないよう、見ていないカードは無しにする
      unseenCards: Array.isArray(d.unseenCards) ? d.unseenCards.filter((x: unknown) => typeof x === 'number') : [],
    } as Save;
  } catch {
    return null;
  }
}
