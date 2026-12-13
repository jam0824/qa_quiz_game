// 記録の置き場（docs/backend.md）に送る記録の形と、その確かめ。ゲームと Worker の両方で使う。
// Worker に問題の本文などを持ちこまないよう、ゲームのモジュールは読み込まず、要る値をここに写す（ずれは wiring.test.ts で確かめる）

export const RANK_IDS = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS'] as const;
export type RankId = (typeof RANK_IDS)[number];
/** そのランクにいるのに要る貢献度の下限：前のランクの昇格試験に要る貢献度（src/progress.ts の EXAM_POINTS） */
export const RANK_MIN_POINTS: Record<RankId, number> = { F: 0, E: 100, D: 1000, C: 2500, B: 3200, A: 3800, S: 4500, SS: 4500 };
export const GENRE_IDS = ['basic', 'mgmt', 'design', 'tech', 'auto', 'agile', 'ai', 'domain', 'terms'] as const;
export type GenreKey = (typeof GENRE_IDS)[number];
export const LEAGUE_KEYS = ['unit', 'integration', 'system'] as const;
export type LeagueKey = (typeof LEAGUE_KEYS)[number];
export const FORM_IDS = ['ox', 'choice', 'calc', 'match', 'order', 'multi'] as const;
export type FormKey = (typeof FORM_IDS)[number];
/** 闘技場の称号の ID（src/arenaTitles.ts の TITLE_IDS） */
export const TITLE_KEYS = [
  'unit-final', 'unit-second', 'unit-win', 'integration-final', 'integration-second', 'integration-win', 'system-final', 'system-second', 'system-win',
  'guardian', 'first-win', 'streak3', 'streak5', 'streak10', 'perfect', 'boundary', 'root-all', 'entries10', 'entries50', 'entries100', 'shift-left',
  'sage-basic', 'sage-mgmt', 'sage-design', 'sage-tech', 'sage-auto', 'sage-agile', 'sage-ai', 'sage-domain', 'sage-terms', 'mukan', 'dr', 'shinsoku',
  'vow-master', 'abyss-king', 'ss-oracle',
  'e2e', 'wins10', 'wins30', 'field-test', 'roll-forward', 'last-commit', 'full-coverage', 'explorer', 'stress-test', 'bug-hunter', 'all-red',
] as const;
/** コレクションのカードの総数（src/cards.ts の CARD_TOTAL） */
export const CARD_COUNT = 119;
/** 誓約の数（src/battle.ts の VOW_IDS） */
export const VOW_COUNT = 5;
/** 奈落の大迷宮の階の数（src/dungeon.ts の ABYSS_FLOORS） */
export const ABYSS_FLOOR_COUNT = 50;
/** 闘技場の決勝の点の上限（src/arena.ts の FINAL_MAX） */
export const FINAL_POINTS_MAX = 900;
/** 名前の字の数の上限（登録の用紙と同じ） */
export const NAME_MAX = 12;
/** 問題のまちがいの報告の、意見の字の数の上限（前後の空白を落としたあと） */
export const REPORT_TEXT_MAX = 400;

/**
 * ありえない記録をはじく境目（仮の値。プレイテストの記録を見て決める。docs/backend.md の「ありえない記録をはじく」）
 * - pointsPerCorrect：貢献度は正解1問で10と勝ちのボーナス。正解数の合計のこの倍を超えない
 * - minAnsweredArena：闘技場の記録があるなら、少なくともお試しの大会の予選（8問）に答えている。
 *   闘技場は交換所の招待状で開き、どのランクでも入れる（2026-12-08。前は最後のルートコーズを越えた A・S ランクだけで、150問）
 * - maxRate：全部のジャンルを合わせた正答率の上限（答えた数が maxRateFrom 以上のとき）
 * - perfectFrom：この数以上答えたジャンルで全問正解ならはじく
 * - minLordQ：迷宮の主を倒すのにかかる問題数の下限
 * - minPace：闘技場で答える速さの割合（答えた秒数÷制限時間）の平均の下限（paceFrom 問以上答えた答え方で見る）
 */
export const LIMITS = {
  pointsPerCorrect: 50, minAnsweredArena: 8, maxRate: 0.97, maxRateFrom: 100, perfectFrom: 30, minLordQ: 2, minPace: 0.1, paceFrom: 5,
  maxIds: 3000, maxIdLength: 32, maxPoints: 10_000_000,
} as const;

/** [数, 合計]：ジャンルなら [答えた数, 正解数]、速さなら [答えた数, 割合の合計] */
export type Pair = [number, number];

export type ArenaUpload = {
  league: LeagueKey;
  wearing: string | null;
  /** 最後に正解した問題・まちがえた問題の ID */
  seenOk: string[];
  seenNg: string[];
  /** 答え方ごとの速さ（答えた秒数÷制限時間）の [数, 合計] */
  pace: Partial<Record<FormKey, Pair>>;
  /** 組ごとの決勝の最高点の [点, 出した時刻（ミリ秒）]（闘技場のランキング。前の版のゲームは送らない） */
  best?: Partial<Record<LeagueKey, Pair>>;
};

/** 記録を送る（POST /me）ときの体 */
export type Upload = {
  ver: 1;
  id: string;
  secret: string;
  name: string;
  rank: RankId;
  points: number;
  cards: number;
  /** 踏破したときの誓約の数と、その数で主を倒した問題数（踏破していなければ無い） */
  dungeon?: { vows: number; lordQ: number };
  /** 奈落の大迷宮で倒したいちばん深い階と、そこに初めて着いた時刻（ミリ秒。1階も倒していなければ無い） */
  abyss?: { best: number; at: number };
  stats: Record<GenreKey, Pair>;
  /** 闘技場に1回出てから */
  arena?: ArenaUpload;
};

export type Reason = 'shape' | 'name' | 'rank' | 'stats' | 'arena' | 'points' | 'too-strong';
export type Check = { ok: true; value: Upload } | { ok: false; reason: Reason };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SECRET = /^[0-9a-f]{64}$/;
const QID = new RegExp(`^[a-z0-9-]{1,${LIMITS.maxIdLength}}$`);

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isInt = (v: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isPair = (v: unknown): v is Pair => Array.isArray(v) && v.length === 2 && isInt(v[0]) && isNum(v[1]);
const isIds = (v: unknown): v is string[] => Array.isArray(v) && v.length <= LIMITS.maxIds && v.every(x => typeof x === 'string' && QID.test(x));
const fail = (reason: Reason): Check => ({ ok: false, reason });

/** 形を確かめて、知っている項目だけを写した記録を返す（形がおかしければ null） */
function shapeOf(d: unknown): Upload | null {
  if (!isObj(d) || d.ver !== 1 || typeof d.id !== 'string' || !UUID.test(d.id) || typeof d.secret !== 'string' || !SECRET.test(d.secret)) return null;
  if (typeof d.name !== 'string' || !RANK_IDS.includes(d.rank as RankId) || !isInt(d.points, 0, LIMITS.maxPoints) || !isInt(d.cards, 1, CARD_COUNT)) return null;
  if (!isObj(d.stats)) return null;
  const stats = {} as Record<GenreKey, Pair>;
  for (const g of GENRE_IDS) {
    const p = d.stats[g];
    if (!isPair(p) || !isInt(p[1])) return null;
    stats[g] = [p[0], p[1]];
  }
  const out: Upload = { ver: 1, id: d.id, secret: d.secret, name: d.name.trim(), rank: d.rank as RankId, points: d.points, cards: d.cards, stats };
  if (d.dungeon !== undefined) {
    const v = d.dungeon;
    if (!isObj(v) || !isInt(v.vows, 0, VOW_COUNT) || !isInt(v.lordQ, 1)) return null;
    out.dungeon = { vows: v.vows, lordQ: v.lordQ };
  }
  if (d.abyss !== undefined) {
    const v = d.abyss;
    if (!isObj(v) || !isInt(v.best, 1, ABYSS_FLOOR_COUNT) || !isInt(v.at)) return null;
    out.abyss = { best: v.best, at: v.at };
  }
  if (d.arena !== undefined) {
    const a = d.arena;
    if (!isObj(a) || !LEAGUE_KEYS.includes(a.league as LeagueKey)) return null;
    if (!(a.wearing === null || (typeof a.wearing === 'string' && (TITLE_KEYS as readonly string[]).includes(a.wearing)))) return null;
    if (!isIds(a.seenOk) || !isIds(a.seenNg) || a.seenOk.length + a.seenNg.length > LIMITS.maxIds || !isObj(a.pace)) return null;
    const pace: ArenaUpload['pace'] = {};
    for (const [f, p] of Object.entries(a.pace)) {
      // 割合は1回で1を超えない（時間切れで1）
      if (!FORM_IDS.includes(f as FormKey) || !isPair(p) || p[1] > p[0]) return null;
      pace[f as FormKey] = [p[0], p[1]];
    }
    out.arena = { league: a.league as LeagueKey, wearing: a.wearing as string | null, seenOk: [...a.seenOk], seenNg: [...a.seenNg], pace };
    if (a.best !== undefined) {
      if (!isObj(a.best)) return null;
      const best: ArenaUpload['best'] = {};
      for (const [l, p] of Object.entries(a.best)) {
        if (!LEAGUE_KEYS.includes(l as LeagueKey) || !isPair(p) || !isInt(p[0], 0, FINAL_POINTS_MAX) || !isInt(p[1])) return null;
        best[l as LeagueKey] = [p[0], p[1]];
      }
      out.arena.best = best;
    }
  }
  return out;
}

/**
 * 送られた記録を確かめる。はじくときはわけを返す。
 * 名前の NG の言葉はここでははじかない（席には座らせ、名前だけ「とある転生者」にするため。names.ts の nameAllowed）
 */
export function checkUpload(raw: unknown): Check {
  const u = shapeOf(raw);
  if (!u) return fail('shape');
  const len = [...u.name].length;
  if (len < 1 || len > NAME_MAX) return fail('name');
  if (u.points < RANK_MIN_POINTS[u.rank]) return fail('rank');
  // SS は真のエンディング（カードが全部そろう）のあとにしか受けられない
  if (u.rank === 'SS' && u.cards < CARD_COUNT) return fail('rank');
  const stats = Object.values(u.stats);
  if (stats.some(([a, c]) => c > a)) return fail('stats');
  const answered = stats.reduce((s, [a]) => s + a, 0);
  const correct = stats.reduce((s, [, c]) => s + c, 0);
  if (u.arena) {
    if (u.arena.seenOk.length + u.arena.seenNg.length > answered || u.arena.seenOk.length > correct) return fail('stats');
    if (answered < LIMITS.minAnsweredArena) return fail('arena');
  }
  if (u.points > correct * LIMITS.pointsPerCorrect) return fail('points');
  if (answered >= LIMITS.maxRateFrom && correct / answered > LIMITS.maxRate) return fail('too-strong');
  if (stats.some(([a, c]) => a >= LIMITS.perfectFrom && a === c)) return fail('too-strong');
  if (u.dungeon && u.dungeon.lordQ < LIMITS.minLordQ) return fail('too-strong');
  if (u.arena && Object.values(u.arena.pace).some(([n, sum]) => n >= LIMITS.paceFrom && sum / n < LIMITS.minPace)) return fail('too-strong');
  return { ok: true, value: u };
}

/** 問題の ID を「,」でつなぐ（頭と終わりにも「,」。`includes(',' + id + ',')` で引けるように） */
export const joinIds = (ids: readonly string[]): string => (ids.length ? `,${ids.join(',')},` : ',');

/** 問題ごとの最後の正誤（1：正解 0：まちがい null：答えたことが無い） */
export type Known = 1 | 0 | null;
export function knownOf(seenOk: string, seenNg: string, qids: readonly string[]): Known[] {
  return qids.map(id => (seenOk.includes(`,${id},`) ? 1 : seenNg.includes(`,${id},`) ? 0 : null));
}

/** ゴーストを取る（GET /ghosts）ときに返す1人ぶん */
export type GhostData = {
  name: string;
  rank: RankId;
  wearing: string | null;
  /** この大会の問題それぞれの最後の正誤 */
  known: Known[];
  stats: Record<GenreKey, Pair>;
  pace: Partial<Record<FormKey, Pair>>;
};

/**
 * 名簿と石碑の一覧の1行：[ID, 名前, ランク, 貢献度, カード, 誓約の数, 主を倒した問題数, 奈落の最深の階, そこに着いた時刻,
 * 闘技場のいまの組, 名乗っている称号, 組ごとの決勝の最高点]。奈落の2つと闘技場の3つは後から足したので、前の一覧の行には無い。
 * 闘技場に出ていない人は闘技場の3つが null、最高点を送っていない人（前の版のゲーム）は最高点だけ null
 */
export type BoardRow = [
  string, string, RankId, number, number, number | null, number | null, (number | null)?, (number | null)?,
  (LeagueKey | null)?, (string | null)?, (Partial<Record<LeagueKey, Pair>> | null)?,
];

/** ほかの人に出せない名前の代わり */
export const HIDDEN_NAME = 'とある転生者';
