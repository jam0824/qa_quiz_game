// 忘れられた地下迷宮：全部のジャンルから出る10階の連戦。古い地図で開く
// HPは持ち越し。1階ごとに、次の部屋を2つの扉から選んで進む（分かれ道）。10階は迷宮の主。
// 部屋は、ふつうの敵・強敵・休憩所・商人・宝箱・イベント（女神が事情を話す）・分野の扉。
// 強敵と宝箱からは、その潜りのあいだだけ効く「遺物」が手に入る（地上へは持ち帰れない）。
// 賞金は帰るまで預かりで、倒れるとなくなる。毎回1階から（スナップショットは使えない）
import { ASSERTION_MAX, BOSS_RULES, DEFAULT_CONFIG, VOWS, isOxQuestion, CI_EVERY, CI_HEAL, PYRAMID_HP, type BattleConfig, type BossRule, type VowId } from './battle';
import { askedLast, questionOf } from './pool';
import { tooClose } from './arena';
import { difficulty } from './difficulty';
import { MAX_HP, type Save } from './progress';
import { ITEMS, ITEM_IDS, type ItemId } from './items';
import type { GenreId, QuizQuestion } from './questions';
import type { BattleSave } from './journey';
import type { TitleId } from './arenaTitles';
import { setsOf, partnerOf, type Rarity, type RelicSetId } from './relicSets';

export const DUNGEON_FLOORS = 10;
/** ごほうびのHP回復の量 */
export const HEAL_REWARD = 25;
/**
 * ごほうびの賞金：倒した階×10。10階の値（100）で止める（奈落の大迷宮で増え続けると、1問あたりの稼ぎが10階の迷宮の約2倍になり、
 * 闘技場の挑戦料などのお金の使い道も軽くなるため。2026-12-11）
 */
export const floorMoney = (floor: number) => Math.min(floor, DUNGEON_FLOORS) * 10;

/** 主の名前・あおり文句・絵（public/assets/enemies/<art>.webp）・ボスのルール（奈落の主だけ） */
export type Lord = { name: string; taunts: string[]; art: string; rule?: BossRule };
/** 10階の主 */
export const DUNGEON_LORD: Lord = {
  name: '迷宮の主「本番で確かめれば十分」',
  taunts: ['本番で確かめれば十分！', '利用者がテストしてくれます！'],
  art: 'dungeon-lord',
};

/** n階の敵の強さ。降りるほど硬く、攻撃が痛い。10階は迷宮の主 */
export function floorConfig(floor: number): BattleConfig {
  if (floor >= DUNGEON_FLOORS) return { ...DEFAULT_CONFIG, intents: true, enemyMaxHp: 110, enemyAttack: 30, clearBonus: 150 };
  // 攻撃は 10+階。10+2×階だった時は、正答率75%の遊び手の踏破が3割に届かず、多くは主の手前で削り倒されていた（試算。dungeonSim.ts）
  return { ...DEFAULT_CONFIG, intents: true, enemyMaxHp: 30 + 5 * floor, enemyAttack: 10 + floor, clearBonus: 10 + 5 * floor };
}

/** 深い迷宮（10階を踏破すると開く別の場所。名前は未定）：50階まで、10階ごとに主 */
export const ABYSS_FLOORS = 50;
export const LORD_EVERY = 10;
/**
 * 深い迷宮のふつうの階の敵の攻撃：10階までは10階の迷宮と同じ 10+階、11〜20階は1階で+0.8、21階からは1階で+1.4。
 * 21階から敵の HP の伸びを緩めて戦いを短くしたぶん、1問ごとの痛さを上げる（遺物も10種類になり、試算で慣れの踏破が26%に上がった。48回目のあと）
 */
const ABYSS_DEEP_ATTACK = 1.4;
const abyssAttack = (floor: number) => (floor <= DUNGEON_FLOORS ? 10 + floor : floor <= 20 ? 20 + Math.round(0.8 * (floor - DUNGEON_FLOORS)) : 28 + Math.round(ABYSS_DEEP_ATTACK * (floor - 20)));
/**
 * 深い迷宮のふつうの階の敵の HP：20階までは10階の迷宮と同じ 30+5×階、21階からは1階で +3
 * （+5 のままだと40階で 230 になり、ふつうの敵1体に6〜9問かかってだれた。48回目のプレイテスト）
 */
const abyssHp = (floor: number) => (floor <= 20 ? 30 + 5 * floor : 130 + 3 * (floor - 20));
/** 20〜50階の主の HP の、手前の階のふつうの敵に対する倍率（強敵の ELITE_HP 1.4 より上にする） */
const LORD_HP = 1.6;
/**
 * 深い迷宮のn階の敵の強さ。
 * 主（10・20・30・40・50階）の攻撃は手前の階の敵より11強い。10階の主は今の迷宮の主と同じ HP 110・攻撃 30。
 * 20階からの主の HP は手前の階の敵の 1.6倍で、手前の強敵（1.4倍）より硬い（110+5×(階-10) だったころは、40階の主 260 が40階の強敵 約320 より弱かった。48回目）。
 * 試算（scripts/abyss-sim.ts）で、慣れ（正答率90%）の踏破が1割弱、完璧（100%）が8割くらいになるようにした
 */
export function abyssConfig(floor: number): BattleConfig {
  if (floor % LORD_EVERY === 0) return { ...DEFAULT_CONFIG, intents: true, enemyMaxHp: floor === LORD_EVERY ? 110 : Math.round(abyssHp(floor - 1) * LORD_HP), enemyAttack: abyssAttack(floor - 1) + 11, clearBonus: 150 };
  return { ...DEFAULT_CONFIG, intents: true, enemyMaxHp: abyssHp(floor), enemyAttack: abyssAttack(floor), clearBonus: 10 + 5 * Math.min(floor, DUNGEON_FLOORS) };
}

// ===== 部屋・遺物・イベント =====
export type Room = 'enemy' | 'elite' | 'rest' | 'shop' | 'chest' | 'event' | 'genre';
/**
 * 扉に出す部屋：名前・ひとこと・絵・出やすさ。
 * image は小さい印（部屋の画面など）、door は次の部屋を選ぶときのカードの絵（開いた扉の向こうに部屋の中身が見える）
 */
export const ROOMS: Record<Room, { name: string; note: string; image: string; door: string; weight: number }> = {
  enemy: { name: 'バグの部屋', note: 'ふつうの敵。倒すと、ごほうびを1つ選ぶ', image: 'dungeon/room_enemy.webp', door: 'dungeon/door_enemy.webp', weight: 30 },
  elite: { name: '強敵の部屋', note: 'ボスのルールを持つ強い敵。倒すと遺物を選べる', image: 'dungeon/room_elite.webp', door: 'dungeon/door_elite.webp', weight: 14 },
  rest: { name: '休憩所', note: 'HPを回復する（まちがえた問題があれば、同じところの問題で確かめることも）', image: 'dungeon/room_rest.webp', door: 'dungeon/door_rest.webp', weight: 12 },
  shop: { name: '行商人', note: '預かりの賞金で、道具のカードや遺物を買える', image: 'dungeon/room_shop.webp', door: 'dungeon/door_shop.webp', weight: 10 },
  chest: { name: '宝箱', note: '鍵の問題に正解すると遺物。まちがえると罠', image: 'dungeon/room_chest.webp', door: 'dungeon/door_chest.webp', weight: 12 },
  // イベントは7種類あるのに、重み12では1回の潜りで2〜3回しか入れず、技術的負債に一度も会わない人がいた（23回目のプレイテスト）
  event: { name: 'なにかの気配', note: '何が起きるかは、入ってのお楽しみ', image: 'dungeon/room_event.webp', door: 'dungeon/door_event.webp', weight: 20 },
  genre: { name: '分野の扉', note: '次の敵の問題の分野を、自分で選ぶ', image: 'dungeon/room_genre.webp', door: 'dungeon/door_genre.webp', weight: 10 },
};
export const ROOM_IDS = Object.keys(ROOMS) as Room[];
/** 戦う部屋（倒したあとに、ごほうびか遺物を選ぶ） */
export const BATTLE_ROOMS: readonly Room[] = ['enemy', 'elite', 'genre'];

export type RelicId = 'harness' | 'assertion' | 'hammer' | 'log' | 'lamp' | 'toggle' | 'profiler' | 'mock' | 'smoke' | 'budget' | 'deathmarch' | 'exhaustive'
  | 'canary' | 'ci' | 'gate' | 'regression' | 'pyramid' | 'rca';
/**
 * 遺物：その潜りのあいだだけ効く（地上へは持ち帰れない）。curse は呪いの遺物の損（得と損がセット）。
 * rarity はレア度（ふつう・珍しい・伝説）で、出やすさと行商人の値段が変わる。2つそろうと効く組は relicSets.ts
 */
export const RELICS: Record<RelicId, { name: string; effect: string; image: string; rarity: Rarity; curse?: string }> = {
  harness: { name: 'テストハーネス', effect: '各階の最初の1問は、正解したあとの反撃を受けない', image: 'dungeon/relic_harness.webp', rarity: 'common' },
  assertion: { name: 'アサーション', effect: `手に入れてから正解するたびに、与えるダメージが1ずつ増える（+${ASSERTION_MAX}まで）`, image: 'dungeon/relic_assertion.webp', rarity: 'rare' },
  hammer: { name: 'リファクタリングの槌', effect: '階を突破するたびに、最大HPとHPが5ふえる（最大HP200まで）', image: 'dungeon/relic_hammer.webp', rarity: 'rare' },
  log: { name: 'ログ', effect: 'まちがえた次の問題は、制限時間が5秒のびる', image: 'dungeon/relic_log.webp', rarity: 'common' },
  lamp: { name: 'モニタリングの灯', effect: '本番環境の罠や予告の見えない敵でも、予告が見える（誓約は除く）', image: 'dungeon/relic_lamp.webp', rarity: 'common' },
  toggle: { name: 'フィーチャートグル', effect: '各階で1回、問題文を見たあとに作戦を切り替えられる', image: 'dungeon/relic_toggle.webp', rarity: 'rare' },
  // 48回目のプレイテストのあとに足した4つ（6つでは29階でそろい、後半20階は選ぶものが無かった）
  profiler: { name: 'プロファイラ', effect: 'クリティカルになる時間が、制限時間の4割から5割にのびる', image: 'dungeon/relic_profiler.webp', rarity: 'rare' },
  mock: { name: 'モックオブジェクト', effect: 'まちがえたときに受けるダメージが2割へる', image: 'dungeon/relic_mock.webp', rarity: 'common' },
  smoke: { name: 'スモークテスト', effect: '各階の最初の正解は、与えるダメージが2倍', image: 'dungeon/relic_smoke.webp', rarity: 'common' },
  budget: { name: 'エラーバジェット', effect: 'HPが半分以下のあいだ、与えるダメージが1.5倍', image: 'dungeon/relic_budget.webp', rarity: 'rare' },
  // 呪いの遺物：得と損がセット（Ring of Pain の呪いの装備にならった。遺物は得しか無く、そろうほど楽になって迷わなかった。2026-12-12、ユーザー）
  deathmarch: { name: 'デスマーチ', effect: '与えるダメージが1.5倍', curse: '制限時間がいつもの8割', image: 'dungeon/relic_deathmarch.webp', rarity: 'rare' },
  exhaustive: { name: '全数テスト', effect: '手に入れると、最大HPとHPが50ふえる', curse: 'クリティカルが出なくなる', image: 'dungeon/relic_exhaustive.webp', rarity: 'rare' },
  // D19 で足した6つ（2026-12-13）。伝説の4つは、ふつうの遺物より一段強い
  canary: { name: 'カナリアリリース', effect: '各階で最初にまちがえたときは、受けるダメージが半分', image: 'dungeon/relic_canary.webp', rarity: 'common' },
  ci: { name: '継続的インテグレーション', effect: `連続正解が${CI_EVERY}の倍数になるたびに、HPが${CI_HEAL}回復する`, image: 'dungeon/relic_ci.webp', rarity: 'rare' },
  gate: { name: '品質ゲート', effect: 'この潜りで1回だけ、倒れる一撃を受けても HP1 で踏みとどまる', image: 'dungeon/relic_gate.webp', rarity: 'legend' },
  regression: { name: '回帰テストスイート', effect: '階を突破するたびに、HPが10回復する', image: 'dungeon/relic_regression.webp', rarity: 'legend' },
  pyramid: { name: 'テストピラミッド', effect: `HPが最大の${PYRAMID_HP * 10}割以上のあいだ、与えるダメージが1.5倍`, image: 'dungeon/relic_pyramid.webp', rarity: 'legend' },
  rca: { name: 'ルートコーズ分析', effect: 'まちがえた次の問題に正解すると、与えるダメージが2倍', image: 'dungeon/relic_rca.webp', rarity: 'legend' },
};
/** 呪いの遺物「全数テスト」で増える最大HP */
export const EXHAUSTIVE_HP = 50;
export const RELIC_IDS = Object.keys(RELICS) as RelicId[];
/**
 * 遺物の持ち枠：いっぱいなら、1つ手放さないと取れない（2026-12-13、ユーザー）。
 * 18種類と組にしたら、奈落の後半で遺物をほぼ全部（平均16個）持てて組も重なり、試算で慣れの踏破が 11%→79% になった。
 * 敵の攻撃を倍以上にしても、倒すのが速すぎて 66% までしか下がらなかった。枠があれば、どれを残し・どの組を狙うかを選ぶ遊びになる。
 * 試算（200回。ふつう・慣れ・完璧の踏破）：6つ 0%・4%・32%、7つ 0%・7%・50%、8つ 0%・13%・62%（変更前 0%・11%・約78%）。10階の迷宮では平均4つほどしか集まらない
 */
export const RELIC_SLOTS = 8;
/** 遺物の持ち枠がいっぱいか */
export const relicsFull = (d: Delve, slots = RELIC_SLOTS) => (d.relics?.length ?? 0) >= slots;

export type DungeonEvent = 'debt' | 'trap' | 'regression' | 'pair' | 'review' | 'outage' | 'flaky';

/**
 * 迷宮にもぐっているあいだの状態。floor は次に入る階、asked は降りているあいだに出た問題のID（同じ問題を出さないため）、
 * streak は前の階が終わったときの連続正解の数（地域の連戦と同じく、次の階へ持ちこす）。
 * 分かれ道で足したもの：
 * - relics 持っている遺物、maxHp 最大HP（リファクタリングの槌でふえる）、hits この潜りで正解した数（アサーション）、missed この潜りでまちがえた問題
 * - debt 技術的負債を借りた数、next 次に戦う階だけの効き目（本番環境の罠・ペアテストの仲間・レビュー・隔離したフレーキーなテスト）、
 *   doubled そのごほうびの賞金が2倍（罠の階を倒した）、halved 半分（フレーキーなテストを隔離した階を倒した）
 * - doors いま選べる扉、room いまいる部屋、rule 強敵のルール、event イベント、shop 商人の品、genres・genre 分野の扉
 */
export type Delve = {
  floor: number;
  hp: number;
  money: number;
  asked?: string[];
  streak?: number;
  relics?: RelicId[];
  maxHp?: number;
  /** リファクタリングの槌で増えた最大HP（効き目の表示用。携帯食の分と分けるため） */
  hammered?: number;
  hits?: number;
  missed?: string[];
  debt?: number;
  next?: { trap?: boolean; pair?: boolean; review?: boolean; flaky?: boolean; stub?: boolean };
  doubled?: boolean;
  halved?: boolean;
  doors?: Room[];
  room?: Room;
  rule?: BossRule;
  /** 扉に強敵の部屋があるとき、その強敵のルール（扉のカードに見せる。入るとこの rule になる） */
  eliteRule?: BossRule;
  event?: DungeonEvent;
  /** traded は、この店で買うか売るかした（店を出るときの台詞を分けるため） */
  shop?: { items: ItemId[]; relic?: RelicId; tool?: ToolId; toolSold?: boolean; sold: number[]; traded?: boolean };
  /** 分野の扉で選べる分野（読み込み直しても変わらないよう、入ったときに決めて残す）と、選んだ分野 */
  genres?: GenreId[];
  genre?: GenreId;
  /** 出発の前に立てた誓約（その潜りのあいだ、どの階の戦いにも効く） */
  vows?: VowId[];
  /** この潜りで起きたイベント（まだ起きていないものを先に出すため） */
  events?: DungeonEvent[];
  /** 迷宮の主の手前の休憩所で、もう休んだ */
  lordRested?: boolean;
  /** 技術的負債で借りた賞金の合計（持ち帰るときに返す） */
  borrowed?: number;
  /** この潜りで答えた数と、もらった貢献度（踏破の画面に、潜り全体の数字を出すため） */
  answered?: number;
  earned?: number;
  /**
   * 部屋の1問勝負（宝箱の鍵・休憩所の確かめる・テスト環境の故障・回帰の部屋）の途中：出した問題と、戦いの途中。
   * 読み込み直したら、部屋の選ぶ画面へ戻さず、同じ問題の続きから戦う（戻すと、問題を見てから逃げたり引き直したりできた。24回目のプレイテスト）
   */
  quiz?: { id: string; battle?: BattleSave };
  /** 誓約の賭け金（踏破したら倍で返る） */
  stake?: number;
  /** アサーションを手に入れたときの、この潜りで正解した数（そこから先の正解だけ数える） */
  assertionFrom?: number;
  /** 入口で迷宮の地図を買った。ahead は、次の階に出る扉（地図で見えている） */
  mapped?: boolean;
  ahead?: Room[];
  /** 深い迷宮（50階）の潜り。無ければ10階の迷宮 */
  abyss?: true;
  /** 遺物「品質ゲート」をこの潜りで使った（潜りで1回だけ） */
  gateUsed?: boolean;
  /** 迷宮だけの道具（行商人で買う。潜りのあいだだけ持つ） */
  tools?: ToolId[];
  /** 奈落の潜りを始めたときの、いちばん深い記録とその時刻（塗りかえたら石碑の知らせを出す。前の順位を出すのに時刻も要る） */
  from?: number;
  fromAt?: number;
};

export const startDelve = (vows: VowId[] = []): Delve => ({ floor: 1, hp: MAX_HP, money: 0, ...(vows.length ? { vows } : {}) });
/** 深い迷宮の潜りを始める（誓約は無い） */
export const startAbyss = (): Delve => ({ ...startDelve(), abyss: true });
/** その潜りのいちばん下の階 */
export const lastFloor = (d: Pick<Delve, 'abyss'>) => (d.abyss ? ABYSS_FLOORS : DUNGEON_FLOORS);
/** その階が主の階か（10階の迷宮は10階だけ、深い迷宮は10階ごと） */
export const isLordFloor = (d: Pick<Delve, 'abyss' | 'floor'>) => (d.abyss ? d.floor % LORD_EVERY === 0 : d.floor >= DUNGEON_FLOORS);
/**
 * 奈落の大迷宮の主（10・20・30・40・50階）。どれもテストの悪い習慣が魔物になったもの。深いほど根の深い習慣にし、
 * 50階の奈落の王は、首がたがいに責任を押しつけ合う多頭の竜（2026-12-11）
 */
export const ABYSS_LORDS: Lord[] = [
  // ボスのルールは名前に合わせる（主に決まりが無く、強敵より楽だった。46回目のプレイテスト）：
  // 後回しにした分が最後にまとめて来る・再現しないと言い張ってウソの予告・硬くて手が出せない・急かして中身を見せない・「直りました！」と言うが誰も確かめていない
  { name: '奈落の番人「テストは最後にまとめて」', taunts: ['テストは最後にまとめてやればいい！', 'リリース前の一週間で全部見る！'], art: 'abyss-lord-1', rule: 'enrage' },
  { name: '奈落の亡霊「再現しないので仕様です」', taunts: ['再現しないなら、仕様です！', 'こちらの環境では動いています！'], art: 'abyss-lord-2', rule: 'liar' },
  { name: '奈落の古機「動いているから触るな」', taunts: ['動いているなら触るな！', '中身は誰も知らない。だが動く！'], art: 'abyss-lord-3', rule: 'armor' },
  { name: '奈落の騎士「レビューは時間の無駄」', taunts: ['レビューなど時間の無駄！', '見なくても分かる。承認だ！'], art: 'abyss-lord-4', rule: 'hurry' },
  { name: '奈落の王「品質は誰かが見てくれる」', taunts: ['品質？ 誰かが見てくれる！', '責任は、ほかの首にある！'], art: 'abyss-lord-5', rule: 'revive' },
];
/** その主の階の主（主の階でなければ、その区切りの主） */
export const lordOf = (d: Pick<Delve, 'abyss' | 'floor'>): Lord => (d.abyss ? ABYSS_LORDS[Math.min(ABYSS_LORDS.length, Math.ceil(d.floor / LORD_EVERY)) - 1] : DUNGEON_LORD);

/** いまの階の敵の強さ（部屋の上乗せの前） */
export const delveConfig = (d: Pick<Delve, 'abyss' | 'floor'>): BattleConfig => (d.abyss ? abyssConfig(d.floor) : floorConfig(d.floor));
/** 奈落の大迷宮は、忘れられた地下迷宮を踏破すると地図に出る */
export const abyssOpen = (s: Save) => s.tally.dungeonBest >= DUNGEON_FLOORS;
/** 主を倒したところで中断する（地図の入口から続きを潜る。1〜2時間の潜りのあいだ、ほかの場所で遊べるように） */
export const pauseAbyss = (s: Save, d: Delve): Save => ({ ...s, abyssPause: d });
/** 中断した潜りを続ける（記録からは消す。続きは途中の記録に移る） */
export function resumeAbyss(s: Save): { save: Save; delve: Delve } | null {
  if (!s.abyssPause) return null;
  const { abyssPause: delve, ...rest } = s;
  return { save: rest, delve };
}
/** 中断した潜りをやめる：地上へ帰るのと同じく、預かりの賞金から借りた分を返して受け取る */
export function leavePause(s: Save): Save {
  if (!s.abyssPause) return s;
  const { abyssPause: d, ...rest } = s;
  return bankDelve(rest, d);
}
/**
 * 潜りを倒しきったときにもらう称号：奈落の大迷宮を50階まで倒すと「五十階の覇者」、忘れられた地下迷宮を踏破すると「探索的テスト」、
 * 誓約5つで踏破すると「誓約の覇者」も。d は倒しきったあと（次の階が最後の階より下）
 */
export function clearTitles(d: Delve): TitleId[] {
  if (!delveCleared(d)) return [];
  if (d.abyss) return ['abyss-king'];
  return vowsOf(d).length >= VOW_IDS_COUNT ? ['explorer', 'vow-master'] : ['explorer'];
}
/** 奈落の大迷宮で、ここまで突破すると「ストレステスト」 */
export const STRESS_FLOOR = 25;
/** 奈落の大迷宮の最深の記録でもらう称号（階を倒して記録を書いたあとに見る） */
export const depthTitles = (s: Save): TitleId[] => (s.tally.abyssBest >= STRESS_FLOOR ? ['stress-test'] : []);
/** 誓約の数（全部立てると誓約の覇者） */
const VOW_IDS_COUNT = Object.keys(VOWS).length;
/** 地下迷宮の誓約は、一度10階を倒してから選べる（はじめて潜る人は今までどおり） */
export const dungeonVowsOpen = (s: Save) => s.tally.dungeonBest >= DUNGEON_FLOORS;
/** 立てた誓約（知らない名前は捨てる） */
const vowsOf = (d: Delve): VowId[] => (d.vows ?? []).filter(v => v in VOWS);
/**
 * 誓約1つにつき、出発のときに賭ける賞金。踏破すれば倍になって返り、帰ったり倒れたり力尽きたりすると返らない。
 * 地下迷宮では、誓約の得はこの賭け金だけにする（前は地域の連戦と同じく賞金+20%だったが、ルールを1つにしてお金の使い道も作る。2026-12-08）
 */
export const VOW_STAKE = 50;
/** 最大HP（リファクタリングの槌でふえる） */
export const delveMaxHp = (d: Delve) => d.maxHp ?? MAX_HP;
/** その遺物を持っているか */
export const hasRelic = (d: Delve, r: RelicId) => !!d.relics?.includes(r);

/** リファクタリングの槌：階を突破するたびに、最大HPとHPがこれだけふえる */
export const HAMMER_HP = 5;
/** 組「継続的リファクタリング」のとき、槌で階ごとに増える最大HP */
export const REFACTOR_HAMMER_HP = 8;
/** 遺物「回帰テストスイート」で、階を突破するたびに回復するHP */
export const REGRESSION_SUITE_HEAL = 10;
/** リファクタリングの槌で増える最大HPの上限（深い迷宮で50階ぶん増え続け、深い階が崩れていた。10階の迷宮ではここまで届かない） */
export const HAMMER_MAX_HP = 200;
/** 槌を手に入れたときの最大HP（いまの最大HPから、槌で増えた分を引く） */
export const hammerFrom = (d: Delve) => delveMaxHp(d) - (d.hammered ?? 0);
/** 迷宮の主の手前の休憩所で回復するHP（主の階の手前の画面で、いつも1回） */
export const LORD_REST = 30;
/**
 * 迷宮の主の手前の休憩所でひと息つく（主だけが急にきつかったため。21回目のプレイテストと試算）。
 * 主の階の手前の画面で1回だけ効く。9階を突破したときに足していたころは、9階の結果の画面のHPに先に入り、
 * そこで「HP+25」のごほうびを選ぶと上限で無駄になっていた（22回目のプレイテスト）
 */
export function restBeforeLord(d: Delve): Delve {
  if (!isLordFloor(d) || d.lordRested) return d;
  return { ...d, hp: Math.min(delveMaxHp(d), d.hp + LORD_REST), lordRested: true };
}

/**
 * 階を突破して次の階へ（戦って倒した階も、戦わない部屋も）。部屋ごとの状態は消す。
 * 戦う部屋を突破したら、次の階だけの効き目（罠・仲間）は使い終わる。罠の階を倒したら、そのごほうびの賞金を2倍にする。
 * 深い迷宮で主を倒したら、最大HPまで全回復し、次の主の手前でもまた休める（50階ぶん持ち越すと、削り切られたときに長い潜りが一度に消えるため）
 */
export function winFloor(d: Delve, hpLeft: number, asked: string[] = [], streak?: number): Delve {
  const battled = d.room === undefined || BATTLE_ROOMS.includes(d.room);
  // 組「継続的リファクタリング」（槌＋回帰テストスイート）なら、槌は階ごとに8
  const step = setsOf(d.relics).includes('refactor') ? REFACTOR_HAMMER_HP : HAMMER_HP;
  const grow = hasRelic(d, 'hammer') ? Math.max(0, Math.min(step, HAMMER_MAX_HP - delveMaxHp(d))) : 0;
  // 遺物「回帰テストスイート」：階を突破するたびに回復（倒れていれば回復しない）
  const mend = hasRelic(d, 'regression') ? REGRESSION_SUITE_HEAL : 0;
  const maxHp = delveMaxHp(d) + grow;
  const refill = !!d.abyss && isLordFloor(d) && hpLeft > 0;
  const { doors: _doors, eliteRule: _eliteRule, room: _room, rule: _rule, event: _event, shop: _shop, genres: _genres, genre: _genre, doubled: _doubled, halved: _halved, ...kept } = d;
  const { lordRested: _rested, ...unrested } = kept;
  return {
    ...(refill ? unrested : kept),
    floor: d.floor + 1,
    hp: refill ? maxHp : Math.max(0, Math.min(maxHp, hpLeft + (hpLeft > 0 ? grow + mend : 0))),
    asked: [...(d.asked ?? []), ...asked],
    ...(grow ? { maxHp, hammered: (d.hammered ?? 0) + grow } : {}),
    ...(streak !== undefined ? { streak } : {}),
    ...(battled ? { next: undefined, ...(d.next?.trap ? { doubled: true } : {}), ...(d.next?.flaky ? { halved: true } : {}) } : {}),
  };
}
/** いちばん下の階（10階の迷宮は10階、深い迷宮は50階）まで倒しきったか */
export const delveCleared = (d: Delve) => d.floor > lastFloor(d);

/** 重みつきで1つ選ぶ */
function weighted<T>(items: T[], weight: (x: T) => number, rng: () => number): T {
  const total = items.reduce((n, x) => n + weight(x), 0);
  let r = rng() * total;
  for (const x of items) {
    r -= weight(x);
    if (r < 0) return x;
  }
  return items[items.length - 1];
}

/**
 * 商人の値段：道具のカード30G・遺物60G、カードを売ると20G。
 * 40G・100G で売れなかったころは、試算で5階の預かりの賞金が平均17〜48Gしかなく、遺物はほぼ買えなかった（21回目のプレイテストでも行商人に会えない・買えない）
 */
export const SHOP_ITEM_PRICE = 30;
/** 行商人の遺物の値段は、レア度で変える（ふつうは前の 60G より少し安く、伝説は高く） */
export const SHOP_RELIC_PRICES: Record<Rarity, number> = { common: 50, rare: 70, legend: 100 };
export const shopRelicPrice = (r: RelicId) => SHOP_RELIC_PRICES[RELICS[r].rarity];
export const SHOP_SELL_PRICE = 20;
/** この階では、片方の扉に必ず行商人を出す（潜りの途中で一度は会えるように） */
export const SHOP_FLOOR = 5;

/** 次の部屋の扉を2つ選ぶ（ちがう部屋）。5階（深い迷宮は区切りごとの5階目）は片方が必ず行商人 */
export function pickDoors(d: Delve, rng: () => number = Math.random): Room[] {
  const first = weighted(ROOM_IDS, r => ROOMS[r].weight, rng);
  const second = weighted(ROOM_IDS.filter(r => r !== first), r => ROOMS[r].weight, rng);
  const shopFloor = d.abyss ? d.floor % LORD_EVERY === SHOP_FLOOR : d.floor === SHOP_FLOOR;
  if (shopFloor && first !== 'shop' && second !== 'shop') return [first, 'shop'];
  return [first, second];
}

/** イベントの部屋で起きうること。回帰の部屋は、この潜りでまちがえた問題があるときだけ */
// 誓約「予告が見えない」を立てていたら、本番環境の罠は出さない（予告はもう見えないので、危険が増えずに賞金だけ2倍になっていた。23回目のプレイテスト）
export const eventsFor = (d: Delve): DungeonEvent[] => [
  'debt', ...(vowsOf(d).includes('dark') ? [] : ['trap' as const]), 'pair', 'review', 'outage', 'flaky', ...(d.missed?.length ? ['regression' as const] : []),
];

/** 強敵に付けるボスのルール（1問ずつの戦いで効くもの） */
const ELITE_RULES: BossRule[] = (['armor', 'velocity', 'regen', 'liar', 'hurry', 'echo', 'enrage'] as BossRule[]).filter(r => r in BOSS_RULES);
/**
 * 遺物を全部持っているときの、強敵のごほうび（遺物のかわり）：HP がこれだけ回復する（最大HPまで）。
 * 遺物がそろうと、強敵はいちばんきついのに見返りの無い部屋になっていた（46回目のプレイテスト）。深い階では賞金に使い道が無いので HP にした
 */
export const ELITE_SPARE_HP = 50;
export const eliteSpare = (d: Delve): Delve => ({ ...d, hp: Math.min(delveMaxHp(d), d.hp + ELITE_SPARE_HP) });
/** 強敵のHPの倍率 */
export const ELITE_HP = 1.4;

/**
 * 強敵のルールを選ぶ。奈落では、その区切りの主の決まりを強敵に付けない
 * （30階の主と29階の強敵が同じ「クリティカルでないと半減」で、主の手応えが無かった。48回目のプレイテスト）
 */
export function eliteRuleFor(d: Pick<Delve, 'abyss' | 'floor'>, rng: () => number = Math.random): BossRule {
  const rules = d.abyss ? ELITE_RULES.filter(r => r !== lordOf(d).rule) : ELITE_RULES;
  return rules[Math.floor(rng() * rules.length)];
}

/** 部屋に入る：強敵ならルール、イベントなら何が起きるか、商人なら品を決める（読み込み直しても変わらないよう、ここで決めて残す） */
export function enterRoom(d: Delve, room: Room, rng: () => number = Math.random): Delve {
  const base = { ...d, room, doors: undefined };
  if (room === 'elite') return { ...base, rule: d.eliteRule ?? eliteRuleFor(d, rng), eliteRule: undefined };
  if (room === 'event') {
    // この潜りでまだ起きていないイベントから選ぶ（同じイベントが4回続いた。22回目のプレイテスト）。全部起きたら、また全部から
    const all = eventsFor(d);
    const fresh = all.filter(e => !d.events?.includes(e));
    const list = fresh.length ? fresh : all;
    const event = list[Math.floor(rng() * list.length)];
    return { ...base, event, events: [...(fresh.length ? d.events ?? [] : []), event] };
  }
  if (room === 'shop') return { ...base, shop: shopOffers(d, rng) };
  return base;
}

/** 技術的負債1つで、このあとの敵のHPがふえる割合 */
export const DEBT_HP = 0.2;

/** いまの階の戦いの決まり：階の強さに、強敵・技術的負債・本番環境の罠・遺物を足す */
export function roomConfig(d: Delve): BattleConfig {
  const base = delveConfig(d);
  const elite = d.room === 'elite';
  // 迷宮だけの道具「スタブ」を使った次の戦いは、敵のHPがへる
  const hp = base.enemyMaxHp * (elite ? ELITE_HP : 1) * (1 + DEBT_HP * (d.debt ?? 0)) * (d.next?.stub ? 1 - STUB_CUT : 1);
  const sets = setsOf(d.relics);
  const relics = {
    ...(hasRelic(d, 'harness') ? { harness: true } : {}),
    ...(hasRelic(d, 'assertion') ? { assertion: (d.hits ?? 0) - (d.assertionFrom ?? 0) } : {}),
    ...(hasRelic(d, 'log') ? { log: true } : {}),
    ...(hasRelic(d, 'lamp') ? { lamp: true } : {}),
    ...(hasRelic(d, 'mock') ? { mock: true } : {}),
    ...(hasRelic(d, 'smoke') ? { smoke: true } : {}),
    ...(hasRelic(d, 'budget') ? { budget: true } : {}),
    ...(hasRelic(d, 'deathmarch') ? { deathmarch: true } : {}),
    ...(hasRelic(d, 'canary') ? { canary: true } : {}),
    ...(hasRelic(d, 'ci') ? { ci: true } : {}),
    ...(hasRelic(d, 'gate') && !d.gateUsed ? { gate: true } : {}),
    ...(hasRelic(d, 'rca') ? { rca: true } : {}),
    ...(hasRelic(d, 'pyramid') ? { pyramid: true } : {}),
    ...(sets.length ? { sets } : {}),
  };
  return {
    ...base,
    enemyMaxHp: Math.round(hp),
    playerMaxHp: delveMaxHp(d),
    // 呪いの遺物「全数テスト」はクリティカルが出ない（プロファイラより強い）
    ...(hasRelic(d, 'exhaustive') ? { criticalRatio: 0 } : hasRelic(d, 'profiler') ? { criticalRatio: base.criticalRatio + PROFILER_RATIO } : {}),
    ...(elite && d.rule ? { rule: d.rule } : {}),
    ...(d.abyss && isLordFloor(d) && lordOf(d).rule ? { rule: lordOf(d).rule } : {}),
    ...(d.next?.trap ? { trap: true } : {}),
    ...(d.next?.flaky ? { extraTime: FLAKY_SECONDS } : {}),
    ...(Object.keys(relics).length ? { relics } : {}),
    ...(vowsOf(d).length ? { vows: vowsOf(d) } : {}),
  };
}

/**
 * 部屋の1問勝負（宝箱・回帰の部屋・休憩所の解き直し）の決まり。ダメージは無いが、クリティカルと時間の遺物は効かせる
 * （全数テストを持っていても「クリティカル！」と出て、呪いが効いていないように見えた。49回目のプレイテスト）
 */
export function roomQuizConfig(d: Delve): BattleConfig {
  const room = roomConfig(d);
  return {
    ...DEFAULT_CONFIG, oneShot: true, enemyMaxHp: 1, enemyAttack: 0, clearBonus: 0, criticalRatio: room.criticalRatio,
    ...(room.relics?.deathmarch ? { relics: { deathmarch: true, ...(room.relics.sets?.includes('blaze') ? { sets: ['blaze' as RelicSetId] } : {}) } } : {}),
  };
}
/** 遺物「プロファイラ」で、クリティカルになる時間の割合に足す分（4割 → 5割） */
export const PROFILER_RATIO = 0.1;
/** 遺物の出どころ：入口の持ちこみ・宝箱・行商人・強敵の3択（リファクタリング計画の選び直しも強敵と同じ） */
export type RelicSource = 'start' | 'chest' | 'shop' | 'elite';
/**
 * レア度ごとの出やすさ。いちばんきつい強敵が、伝説がいちばん出やすい。入口の持ちこみ（120G）は伝説を出さない
 * （1階から伝説を持って入ると、潜りの始めが楽になりすぎる）。宝箱は1問で済むので、伝説は出にくい
 */
export const RARITY_WEIGHT: Record<RelicSource, Record<Rarity, number>> = {
  start: { common: 3, rare: 2, legend: 0 },
  chest: { common: 3, rare: 2, legend: 0.5 },
  shop: { common: 3, rare: 2, legend: 1 },
  elite: { common: 2, rare: 3, legend: 2 },
};
/** 組の片方を持っているとき、もう片方の出やすさに掛ける（組がそろう見込みを作る） */
export const PARTNER_BIAS = 2;
/** その遺物の出やすさ：レア度・深さ（伝説は深い階ほど出やすい。奈落の41階で3倍）・組の相方 */
function relicWeight(d: Delve, r: RelicId, source: RelicSource): number {
  const rarity = RELICS[r].rarity;
  const deep = rarity === 'legend' ? 1 + Math.min(2, (d.floor - 1) / 20) : 1;
  const partner = partnerOf(r);
  return RARITY_WEIGHT[source][rarity] * deep * (partner && hasRelic(d, partner) ? PARTNER_BIAS : 1);
}
/**
 * 並べてよい遺物：まだ持っていないもの。使い終えた品質ゲートは、手放しても並べない
 * （手放すとまた候補に出て、取っても使えなかった。53回目のプレイテスト）
 */
const offerable = (d: Delve, r: RelicId) => !hasRelic(d, r) && !(r === 'gate' && d.gateUsed);
/** 選べる遺物：まだ持っていないもの（exclude も除く）から、出やすさの重みで n つまで（同じものは並べない） */
export function relicChoices(d: Delve, rng: () => number = Math.random, n = 2, source: RelicSource = 'elite', exclude: readonly RelicId[] = []): RelicId[] {
  let left = RELIC_IDS.filter(r => offerable(d, r) && !exclude.includes(r) && relicWeight(d, r, source) > 0);
  const out: RelicId[] = [];
  while (out.length < n && left.length) {
    const r = weighted(left, x => relicWeight(d, x, source), rng);
    out.push(r);
    left = left.filter(x => x !== r);
  }
  return out;
}
/**
 * 強敵を倒したら、遺物を3つから選べる（そのうえ、ふつうのごほうびも1つ）。宝箱の遺物は1つで選べない。
 * どちらも「2つから1つ」だったころは、1問で済む宝箱のほうが得だった（21回目のプレイテスト）
 */
export const ELITE_RELICS = 3;
export const chestRelic = (d: Delve, rng: () => number = Math.random): RelicId | undefined => {
  // 宝箱は選べないので、呪いの遺物は出さない（断れないまま損を背負った。49回目のプレイテスト）
  const left = RELIC_IDS.filter(r => offerable(d, r) && !RELICS[r].curse);
  return left.length ? weighted(left, r => relicWeight(d, r, 'chest'), rng) : undefined;
};
/**
 * 宝箱の鍵の問題：まだ出ていない問題から、○×でなく、難しさが「ふつう」か「難しい」の1問。
 * ○×は当てずっぽうで半分当たる。易しい問題も混ぜていたころは、1問でほぼ確実に遺物が取れ、扉が「宝箱があれば宝箱」で決まっていた（22回目のプレイテスト）
 */
export const keyQuestion = (order: readonly QuizQuestion[], asked: readonly string[]): QuizQuestion | undefined =>
  spaceOut(askedLast(order.filter(q => !isOxQuestion(q) && difficulty(q.id) !== 'easy'), asked), asked, SPACE_GAP, 1)[0];

/** 1回の潜りで、近すぎる問題のあいだに空ける問題の数（20問では、38問あとに前の解説が答えになる問題が出た。49回目のプレイテストで40に） */
export const SPACE_GAP = 40;
/**
 * 1回の潜りの問題の並び：直近 gap 問に出た問題と近すぎる問題（同じ節・片方の答えがもう片方の問題文や解説に出る・同じ話題。
 * 闘技場の大会と同じ arena.ts の tooClose。闘技場だけの問題の、もとの問題・同じ仲間・apart の相手と、片方が誤答を2つ以上言っている組も）を後ろへ回す。並べた先頭どうしも同じく間を空ける。近くない問題が尽きたら、元の並びのまま出す。
 * 長い潜りで同じ論点が何度も出て、前の解説が次の答えになっていた（46回目のプレイテスト：CT-GenAI の LLM の基礎が5回、シミュレーターの解説の直後に宝箱で同じ問題）。
 * 並べ直すのは先頭の head 問だけ（1つの戦いで使うのは多くて十数問）
 */
export function spaceOut<T extends QuizQuestion>(order: readonly T[], asked: readonly string[], gap = SPACE_GAP, head = SPACE_GAP + 20): T[] {
  return spaceLanes(order, [], 0, asked, gap, head);
}
/**
 * spaceOut を2つの並び（main と extra）でする：どこで切っても extra が share の割合になるよう、順番にどちらから取るかを決め、
 * その並びの中で近すぎない問題を選ぶ（1つにまぜてから間を空けると、後ろへ回るのが本編の問題に寄り、闘技場だけの問題が前に集まった）
 */
function spaceLanes<T extends QuizQuestion>(main: readonly T[], extra: readonly T[], share: number, asked: readonly string[], gap: number, head: number): T[] {
  const recent: QuizQuestion[] = asked.slice(-gap).flatMap(id => questionOf(id) ?? []);
  const lanes = [[...main], [...extra]];
  const out: T[] = [];
  let taken = 0;
  while (out.length < head && (lanes[0].length || lanes[1].length)) {
    const fromExtra = (Math.floor((out.length + 1) * share) > taken && lanes[1].length > 0) || !lanes[0].length;
    const rest = lanes[fromExtra ? 1 : 0];
    const i = rest.findIndex(q => !recent.some(r => tooClose(r, q)));
    const [q] = rest.splice(Math.max(0, i), 1);
    if (fromExtra) taken++;
    out.push(q);
    recent.push(q);
    if (recent.length > gap) recent.shift();
  }
  return [...out, ...blend(lanes[0], lanes[1], share)];
}
/** 奈落でこの階から、闘技場だけの問題（src/variants）も混ぜる。2体目の主を倒したあと（2026-12-12、ユーザー。深い階で同じ論点がくり返し出て、新しさが無かった。47回目のプレイテスト） */
export const ABYSS_MIX_FLOOR = 21;
/** 混ぜる割合（闘技場だけの問題は、本編を答え尽くした人が闘技場で出会う新しい問題でもあるので、混ぜすぎない） */
export const ABYSS_MIX_SHARE = 0.3;
/** main の並びに extra を、どこで切っても share の割合になるよう散らして差しこむ。片方が尽きたら、残りをそのまま後ろへ */
export function blend<T>(main: readonly T[], extra: readonly T[], share: number): T[] {
  const out: T[] = [];
  let i = 0, j = 0;
  while (i < main.length || j < extra.length) {
    const want = Math.floor((out.length + 1) * share) > j;
    if ((want && j < extra.length) || i >= main.length) out.push(extra[j++]);
    else out.push(main[i++]);
  }
  return out;
}
/**
 * 階の戦いの問題の並び：奈落の21階からは闘技場だけの問題を3割混ぜ、この潜りで出た問題は後ろへ回し、近すぎる問題の間を空ける。
 * main・arenaOnly は、まだ答えていない問題が先になるよう並べたもの（分野の扉なら、その分野だけ）
 */
export function delveQuestions<T extends QuizQuestion>(d: Delve, main: readonly T[], arenaOnly: readonly T[]): T[] {
  const asked = d.asked ?? [];
  const mix = !!d.abyss && d.floor >= ABYSS_MIX_FLOOR;
  return spaceLanes(askedLast(main, asked), mix ? askedLast(arenaOnly, asked) : [], mix ? ABYSS_MIX_SHARE : 0, asked, SPACE_GAP, SPACE_GAP + 20);
}
/**
 * 遺物を手に入れる。アサーションは、手に入れたときの正解の数を覚えておき、そこから先の正解だけ数える
 * （それまでの正解をさかのぼって数えていたころは、遅く買うほど得で、9階で買うとその場で+25になっていた。23回目のプレイテスト）
 */
export const gainRelic = (d: Delve, r: RelicId): Delve =>
  hasRelic(d, r) ? d : {
    ...d, relics: [...(d.relics ?? []), r],
    ...(r === 'assertion' ? { assertionFrom: d.hits ?? 0 } : {}),
    ...(r === 'exhaustive' ? { maxHp: delveMaxHp(d) + EXHAUSTIVE_HP, hp: d.hp + EXHAUSTIVE_HP } : {}),
  };

/**
 * 遺物を手放す（持ち枠がいっぱいのとき・リファクタリング計画）。全数テストは増えた最大HPも戻し、アサーションは数えはじめを消す。
 * 槌で増えた最大HPは、それまでの階で育った分なので残す
 */
export function dropRelic(d: Delve, r: RelicId): Delve {
  if (!hasRelic(d, r)) return d;
  const { assertionFrom: _from, ...rest } = d;
  const kept = r === 'assertion' ? rest : d;
  const maxHp = delveMaxHp(d) - (r === 'exhaustive' ? EXHAUSTIVE_HP : 0);
  return { ...kept, relics: (d.relics ?? []).filter(x => x !== r), ...(r === 'exhaustive' ? { maxHp, hp: Math.min(d.hp, maxHp) } : {}) };
}

// ===== 迷宮だけの道具（行商人が売り、潜りのあいだだけ持つ。道具のカードとちがい、地上へは持ち帰れない） =====
export type ToolId = 'reestimate' | 'refactor' | 'stub';
export const DELVE_TOOLS: Record<ToolId, { name: string; effect: string; image: string }> = {
  reestimate: { name: '再見積り', effect: '階のあいだで使う。いま選べる2つの扉を引き直す', image: 'dungeon/tool_reestimate.webp' },
  refactor: { name: 'リファクタリング計画', effect: '階のあいだで使う。遺物を1つ手放して、3つから1つ選び直す', image: 'dungeon/tool_refactor.webp' },
  stub: { name: 'スタブ', effect: '階のあいだで使う。次に戦う階の敵のHPが3割へる', image: 'dungeon/tool_stub.webp' },
};
export const TOOL_IDS = Object.keys(DELVE_TOOLS) as ToolId[];
/** 迷宮だけの道具の値段と、持てる数 */
export const TOOL_PRICE = 40;
export const TOOL_SLOTS = 2;
/** スタブで、次に戦う階の敵のHPがへる割合 */
export const STUB_CUT = 0.3;
/** 迷宮だけの道具を1つ使う（持っていなければ null） */
export function spendTool(d: Delve, id: ToolId): Delve | null {
  const i = d.tools?.indexOf(id) ?? -1;
  return i < 0 ? null : { ...d, tools: d.tools!.filter((_, j) => j !== i) };
}
/** スタブを使う：次に戦う階の敵のHPがへる（戦ったら消える。winFloor が next を消す） */
export function useStub(d: Delve): Delve | null {
  const spent = spendTool(d, 'stub');
  return spent && { ...spent, next: { ...spent.next, stub: true } };
}
/** 再見積りを使う：いま選べる扉を引き直す（強敵のルールも引き直す。地図で見えている次の階の扉はそのまま） */
export function rerollDoors(d: Delve, rng: () => number = Math.random): Delve | null {
  const spent = d.doors ? spendTool(d, 'reestimate') : null;
  if (!spent) return null;
  // 今の2つと同じ組（並びだけちがうものも）は引き直す（同じ扉がまた出て、40G が無駄になった。53回目のプレイテスト）
  const same = (x: Room[]) => x.length === d.doors!.length && x.every(r => d.doors!.includes(r));
  let doors = pickDoors(d, rng);
  for (let i = 0; i < 20 && same(doors); i++) doors = pickDoors(d, rng);
  return { ...spent, doors, eliteRule: doors.includes('elite') ? eliteRuleFor(d, rng) : undefined };
}
/** 行商人から迷宮だけの道具を買う。足りない・持てない・売り切れなら null */
export function buyShopTool(d: Delve): Delve | null {
  const tool = d.shop?.tool;
  if (!tool || d.shop!.toolSold || d.money < TOOL_PRICE || (d.tools?.length ?? 0) >= TOOL_SLOTS) return null;
  return { ...d, money: d.money - TOOL_PRICE, tools: [...(d.tools ?? []), tool], shop: { ...d.shop!, toolSold: true, traded: true } };
}

/** 戦いの答えを覚える：まちがえた問題（回帰の部屋・休憩所の解き直し）と、正解した数（アサーション）。答えた数ともらった貢献度（points）も数える（踏破の画面） */
export function noteAnswers(d: Delve, answers: readonly { id: string; correct: boolean }[], points = 0): Delve {
  let missed = d.missed ?? [];
  for (const a of answers) missed = a.correct ? missed.filter(id => id !== a.id) : missed.includes(a.id) ? missed : [...missed, a.id];
  return {
    ...d, missed, hits: (d.hits ?? 0) + answers.filter(a => a.correct).length,
    answered: (d.answered ?? 0) + answers.length, earned: (d.earned ?? 0) + points,
  };
}

/** 休憩所で休んだときの回復 */
export const REST_HEAL = 30;
export const restHeal = (d: Delve): Delve => ({ ...d, hp: Math.min(delveMaxHp(d), d.hp + REST_HEAL) });
/**
 * 休憩所で解き直したときの回復：正解で40、まちがえても15（休むのは30）。解ける問題なら休むより得、解けなければ損という賭けにする。
 * 正解で15・まちがいで0だったころは、休むより必ず損で選ぶ理由が無かった（21回目のプレイテスト）
 */
export const RETRY_HEAL = 40;
export const RETRY_MISS_HEAL = 15;
export function retryResult(d: Delve, id: string, correct: boolean): Delve {
  const hp = Math.min(delveMaxHp(d), d.hp + (correct ? RETRY_HEAL : RETRY_MISS_HEAL));
  return correct ? { ...d, hp, missed: (d.missed ?? []).filter(x => x !== id) } : { ...d, hp };
}

/** 技術的負債で、すぐ入る賞金 */
export const debtMoney = (floor: number) => 30 + floorMoney(floor);
export const borrowDebt = (d: Delve): Delve => ({ ...d, money: d.money + debtMoney(d.floor), debt: (d.debt ?? 0) + 1, borrowed: (d.borrowed ?? 0) + debtMoney(d.floor) });
/**
 * 持ち帰る賞金：預かりの賞金から、技術的負債で借りた分を返した残り（足りなければ0）。
 * 返さずに持ち帰れたころは、終盤に借りて反撃で力尽きても借りた分ごと持ち帰れ、借り得だった（22回目のプレイテスト）。
 * 借りたお金は、迷宮の中で行商人に使ってこそ得になる
 */
export const delvePayout = (d: Delve): number => Math.max(0, d.money - (d.borrowed ?? 0));
export const enterTrap = (d: Delve): Delve => ({ ...d, next: { ...d.next, trap: true } });
/** ペアテストの仲間：預かりの賞金の2割を分け前に取る */
export const hirePair = (d: Delve): Delve => ({ ...d, money: Math.floor(d.money * 0.8), next: { ...d.next, pair: true } });

/** 罠のダメージ（宝箱・回帰の部屋・イベント）。罠では倒れない（HP1で止まる） */
const hurt = (d: Delve, damage: number): Delve => ({ ...d, hp: Math.max(1, d.hp - damage) });

/** レビューの誘い：レビューに付き合うとHPが減り、次に戦う階で、最初のまちがいを1回だけ答え直せる（リトライのカードと同じ。カードは使わない） */
export const REVIEW_HP = 10;
export const acceptReview = (d: Delve): Delve => ({ ...hurt(d, REVIEW_HP), next: { ...d.next, review: true } });
/** テスト環境の故障：直すのを手伝う1問。正解なら賞金、まちがえたらHPが減る（倒れない） */
export const outageMoney = (floor: number) => 30 + floorMoney(floor);
export const OUTAGE_HP = 10;
export const outageResult = (d: Delve, correct: boolean): Delve => (correct ? { ...d, money: d.money + outageMoney(d.floor) } : hurt(d, OUTAGE_HP));
/** フレーキーなテストを隔離する：次に戦う階は、どの問題も制限時間がのびる。そのかわり、その階のごほうびの賞金は半分 */
export const FLAKY_SECONDS = 5;
export const quarantine = (d: Delve): Delve => ({ ...d, next: { ...d.next, flaky: true } });
export const chestTrap = (d: Delve): Delve => hurt(d, delveConfig(d).enemyAttack);
/** 回帰の部屋で、正解したときの回復と、まちがえたときのダメージ */
export const REGRESSION_HEAL = 20;
export const REGRESSION_DAMAGE = 10;
export function regressionResult(d: Delve, id: string, correct: boolean): Delve {
  if (!correct) return hurt(d, REGRESSION_DAMAGE);
  return { ...d, hp: Math.min(delveMaxHp(d), d.hp + REGRESSION_HEAL), missed: (d.missed ?? []).filter(x => x !== id) };
}

/** 商人の品：道具のカード3枚と、まだ持っていない遺物1つ */
/**
 * 迷宮の中で出す道具のカード（行商人の品・階のごほうび）：連戦でしか効かない保険とスナップショットは出さない
 * （預かりの賞金で効かない物を買わせていた。46回目のプレイテスト）
 */
export const DELVE_ITEMS: ItemId[] = ITEM_IDS.filter(id => id !== 'insurance' && id !== 'snapshot');
export function shopOffers(d: Delve, rng: () => number = Math.random): NonNullable<Delve['shop']> {
  // 3枚ともちがうカードにする（出やすさの重みは束と同じ。同じカードが2枠・3枠並んでいた。21回目のプレイテスト）
  const items: ItemId[] = [];
  while (items.length < 3) items.push(weighted(DELVE_ITEMS.filter(id => !items.includes(id)), id => ITEMS[id].weight, rng));
  const relic = relicChoices(d, rng, 1, 'shop')[0];
  const tool = TOOL_IDS[Math.floor(rng() * TOOL_IDS.length)];
  return { items, ...(relic ? { relic } : {}), tool, sold: [] };
}
/** 商人から道具のカードを買う（預かりの賞金で）。足りない・持ち枠が埋まっている・売り切れなら null */
export function buyShopItem(s: Save, d: Delve, index: number): { save: Save; delve: Delve } | null {
  const shop = d.shop;
  const item = shop?.items[index];
  if (!shop || !item || shop.sold.includes(index) || d.money < SHOP_ITEM_PRICE || s.items.length >= s.slots) return null;
  return { save: { ...s, items: [...s.items, item] }, delve: { ...d, money: d.money - SHOP_ITEM_PRICE, shop: { ...shop, sold: [...shop.sold, index], traded: true } } };
}
/** 出典の、シラバス・版・節まで（例「Foundation Level（CTFL）v4.0 1.3」）。読めなければ空 */
export const sectionOf = (source = ''): string => source.match(/^.*?）\s*\S+\s+\d+(?:\.\d+)*/)?.[0] ?? '';
/** 節の章まで（例「…v4.0 1」） */
const chapterOf = (section: string) => section.replace(/(\d+)(?:\.\d+)*$/, '$1');

/**
 * 休憩所の解き直しの問題：まちがえた問題と同じ節の、別の問題（○×は出さない）。同じ節に無ければ同じ章、それも無ければまちがえた問題そのもの。
 * まちがえた問題そのものを出していたころは、さっき解説を読んだばかりなので、ほぼ確実に正解して+40になり、休む理由が無かった（22回目のプレイテスト）。
 * 同じところの別の問題なら、解説で分かったことが身についたかを確かめられる
 */
export function retryQuestion(missed: QuizQuestion, pool: readonly QuizQuestion[], asked: readonly string[]): QuizQuestion {
  const section = sectionOf(missed.source);
  if (!section) return missed;
  const others = pool.filter(q => q.id !== missed.id && !isOxQuestion(q));
  const same = others.filter(q => sectionOf(q.source) === section);
  const chapter = chapterOf(section);
  const near = same.length ? same : others.filter(q => { const s2 = sectionOf(q.source); return s2 !== '' && chapterOf(s2) === chapter; });
  return askedLast(near, asked)[0] ?? missed;
}

/** 持っている道具のカードを商人に売る（記録の持ち物から減り、預かりの賞金に入る）。無いカードなら null */
export function sellShopItem(s: Save, d: Delve, index: number): { save: Save; delve: Delve } | null {
  if (index < 0 || index >= s.items.length) return null;
  return { save: { ...s, items: s.items.filter((_, i) => i !== index) }, delve: { ...d, money: d.money + SHOP_SELL_PRICE, ...(d.shop ? { shop: { ...d.shop, traded: true } } : {}) } };
}
/** 商人から遺物を買う。足りない・売り切れなら null */
export function buyShopRelic(d: Delve): Delve | null {
  const relic = d.shop?.relic;
  if (!relic || hasRelic(d, relic) || d.money < shopRelicPrice(relic)) return null;
  return { ...gainRelic(d, relic), money: d.money - shopRelicPrice(relic), shop: { ...d.shop!, traded: true } };
}

/** 分野の扉で選べる分野：開いている分野から3つまで */
export function genreChoices(open: readonly GenreId[], rng: () => number = Math.random): GenreId[] {
  const left = [...open];
  const out: GenreId[] = [];
  while (out.length < 3 && left.length) out.push(left.splice(Math.floor(rng() * left.length), 1)[0]);
  return out;
}

// ===== 倒した階のごほうび =====
export type Reward = 'heal' | 'money' | 'item';
/** 選べるごほうび。持ち枠が埋まっていたら道具のカードは選べない */
export const rewardOptions = (s: Save): Reward[] => (s.items.length < s.slots ? ['heal', 'money', 'item'] : ['heal', 'money']);
/** ごほうびの賞金：倒した階×10。本番環境の罠の階を倒したなら2倍、フレーキーなテストを隔離した階なら半分 */
export const rewardMoney = (d: Delve) => Math.round(floorMoney(d.floor - 1) * (d.doubled ? 2 : 1) * (d.halved ? 0.5 : 1));
/** 迷宮の主を倒した賞金。d は倒したあとの状態で、罠・フレーキーなテストの2倍・半分も、ふつうの階と同じく効く */
export const lordMoney = (d: Delve) => Math.round(floorMoney(DUNGEON_FLOORS) * (d.doubled ? 2 : 1) * (d.halved ? 0.5 : 1));

/** ごほうびを受け取る。d は次の階へ進んだあとの状態（倒した階は d.floor - 1） */
export function takeReward(s: Save, d: Delve, r: Reward, rng: () => number = Math.random): { save: Save; delve: Delve; item?: ItemId } {
  const { doubled: _doubled, halved: _halved, ...rest } = d;
  if (r === 'heal') return { save: s, delve: { ...rest, hp: Math.min(delveMaxHp(d), d.hp + HEAL_REWARD) } };
  if (r === 'money') return { save: s, delve: { ...rest, money: d.money + rewardMoney(d) } };
  if (s.items.length >= s.slots) return { save: s, delve: rest };
  const item = weighted(DELVE_ITEMS, id => ITEMS[id].weight, rng);
  return { save: { ...s, items: [...s.items, item] }, delve: rest, item };
}

/** 倒した階の深さを記録する（浅い階では下がらない）。倒れても、そこまで降りた記録は残る */
export function noteDepth(s: Save, d: Delve, now = Date.now()): Save {
  // 奈落の大迷宮は別に数え、初めてその深さに着いた時刻も残す（石碑で、同じ階なら先に着いた人が上）
  if (d.abyss) return d.floor - 1 > s.tally.abyssBest ? { ...s, tally: { ...s.tally, abyssBest: d.floor - 1, abyssAt: now } } : s;
  const depth = Math.max(s.tally.dungeonBest, d.floor - 1);
  return depth === s.tally.dungeonBest ? s : { ...s, tally: { ...s.tally, dungeonBest: depth } };
}

/**
 * 踏破の記録（入口の石碑・ギルド名簿の「迷宮」）：立てた誓約の数のいちばん多いときと、その数で迷宮の主を倒した問題数のいちばん少ないとき。
 * lordQuestions は迷宮の主の戦いで答えた数
 */
export function noteClear(s: Save, d: Delve, lordQuestions: number): Save {
  const t = noteDepth(s, d).tally;
  const vows = vowsOf(d).length;
  const cleared = t.dungeonLordQ > 0;
  const better = !cleared || vows > t.dungeonVows || (vows === t.dungeonVows && lordQuestions < t.dungeonLordQ);
  return better ? { ...s, tally: { ...t, dungeonVows: Math.max(t.dungeonVows, vows), dungeonLordQ: lordQuestions } } : { ...s, tally: t };
}

/**
 * 地上へ帰る（力尽きたとき・踏破したときも）：預かりの賞金から、借りた分を返して受け取る。
 * 踏破したとき（cleared）だけ、誓約の賭け金が倍で返る
 */
export const bankDelve = (s: Save, d: Delve, cleared = false): Save =>
  ({ ...noteDepth(s, d), money: s.money + delvePayout(d) + (cleared ? (d.stake ?? 0) * 2 : 0) });

// ===== 入口：準備と誓約の賭け金 =====
export type PrepId = 'relic' | 'map' | 'food';
/**
 * 入口で、ギルドの所持金で買う準備（どれも任意で、その潜りだけ）。ギルドの束（60G）と古い地図（300G）のあいだの値段。
 * 道具のカードは今でも持ち込めるので、ここでは迷宮だけの物を売る（お金の使い道を作るため。2026-12-08）
 */
export const PREPS: Record<PrepId, { name: string; note: string; price: number }> = {
  relic: { name: '遺物を1つ持って入る', note: '出発のときに、遺物を3つから1つ選ぶ', price: 120 },
  map: { name: '迷宮の地図', note: '次の階の扉まで見える', price: 50 },
  food: { name: '携帯食', note: '最大HP +10 で出発する', price: 40 },
};
export const PREP_IDS = Object.keys(PREPS) as PrepId[];
/** 携帯食で増える最大HP */
export const FOOD_HP = 10;
/** 出発にかかる賞金：準備の値段と、誓約の賭け金 */
export const gateCost = (vows: readonly VowId[], preps: readonly PrepId[]) =>
  preps.reduce((n, p) => n + PREPS[p].price, 0) + VOW_STAKE * vows.length;
/**
 * 入口で払って出発する。足りなければ null。遺物の準備は、呼ぶ側で遺物を選ばせる（ここでは払うだけ）
 */
export function prepareDelve(s: Save, vowPick: VowId[], preps: PrepId[], abyss = false): { save: Save; delve: Delve } | null {
  // 奈落の大迷宮には誓約が無い（深さそのものを難しさにする）。出発したときの最深の記録を覚え、塗りかえたら石碑の知らせを出す
  const vows = abyss ? [] : vowPick;
  const cost = gateCost(vows, preps);
  if (s.money < cost) return null;
  const food = preps.includes('food');
  const delve: Delve = {
    ...(abyss ? { ...startAbyss(), from: s.tally.abyssBest, fromAt: s.tally.abyssAt } : startDelve(vows)),
    ...(food ? { maxHp: MAX_HP + FOOD_HP, hp: MAX_HP + FOOD_HP } : {}),
    ...(preps.includes('map') ? { mapped: true } : {}),
    ...(vows.length ? { stake: VOW_STAKE * vows.length } : {}),
  };
  return { save: { ...s, money: s.money - cost }, delve };
}

/**
 * 階のあいだに出す扉。迷宮の地図を持っていれば、次の階の扉（ahead）も決めておき、次の階ではそれをそのまま出す。
 * 次が迷宮の主の階なら、次の扉は無い
 */
export function doorsFor(d: Delve, rng: () => number = Math.random): { doors: Room[]; ahead?: Room[]; eliteRule?: BossRule } {
  // この階の扉がもう決まっていれば（読み込み直し・応急手当で描き直し）、見えている次の扉と強敵のルールもそのまま
  if (d.doors) return { doors: d.doors, ...(d.ahead ? { ahead: d.ahead } : {}), ...(d.eliteRule ? { eliteRule: d.eliteRule } : {}) };
  const doors = d.ahead ?? pickDoors(d, rng);
  // 強敵の部屋があれば、ルールをここで決めて扉のカードに見せる（Ring of Pain の、進む前に相手が見える。2026-12-12、ユーザー）
  const elite = doors.includes('elite') ? { eliteRule: eliteRuleFor(d, rng) } : { eliteRule: undefined };
  // 先が見えないときは ahead を消す（前の階で見えていたこの階の扉が残ると、「地下10階の扉は」と無い扉を見せていた）
  if (!d.mapped || isLordFloor({ ...d, floor: d.floor + 1 })) return { doors, ahead: undefined, ...elite };
  return { doors, ahead: pickDoors({ ...d, floor: d.floor + 1 }, rng), ...elite };
}

// ===== 迷宮の画面で知らせる変化（src/delveFx.ts が使う） =====
/** 次に戦う階の効き目の名前（増えたときに出す） */
const NEXT_NAMES: Record<keyof NonNullable<Delve['next']>, string> = {
  trap: '本番環境の罠', pair: 'ペアテストの仲間', review: 'レビューのお礼', flaky: 'フレーキーなテストを隔離', stub: 'スタブ',
};
/** 前に見せた潜りから、いまの潜りへの変化：HP・預かりの賞金の増減と、増えた効き目の名前 */
export function delveChanges(prev: Delve, now: Delve): { hp: number; money: number; added: string[] } {
  const keys = Object.keys(NEXT_NAMES) as (keyof typeof NEXT_NAMES)[];
  return {
    hp: now.hp - prev.hp,
    money: now.money - prev.money,
    added: [
      ...keys.filter(k => now.next?.[k] && !prev.next?.[k]).map(k => NEXT_NAMES[k]),
      ...((now.debt ?? 0) > (prev.debt ?? 0) ? ['技術的負債'] : []),
    ],
  };
}
