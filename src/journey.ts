// 連戦の途中の記録：ページを読み込み直したり、ブラウザを閉じたりしても、連戦（地域・地下迷宮）・最後のルートコーズ・手配書・特別依頼の戦いの続きから再開するため。
// 預かりの賞金・拾ったカード・HP・戦いの途中（いま出ている問題まで）を残す。ギルドへ戻る（帰る・倒れる・倒しきる）と消す。
// 記録（Save）とは別に置く：連戦が終われば要らなくなるもので、記録の形を変えずに済むため
import type { Run } from './progress';
import type { Delve, RelicId } from './dungeon';
import type { BattleSnap, Response } from './battle';
import type { GenreId } from './questions';
import { REGIONS } from './content';
import type { SavedPop } from './popStore';
import { writesFrozen } from './stale';

/** 戦いの途中：戦いの状態と、画面の側で持っている記録（答えた問題・難問の数・直前の答え） */
export type BattleSave = {
  state: BattleSnap;
  /** この戦いで答えた問題（戦いが終わったときに、まとめて記録へ足す） */
  answers: { id: string; genre: GenreId; correct: boolean }[];
  /** 連続正解で前へ出した難問の数 */
  ramped: number;
  /** 直前の答え（解説の「あなたの答え」に使う） */
  lastResponse: Response | null;
  /** この戦いでもう使った、1回だけのもの（読み込み直しで使い直せないように） */
  used?: Once[];
  /** いまの問題の問題文が出て、時計が動き出した時刻（Date.now()）。作戦を選ぶあいだ・答えたあとは無い */
  asking?: number;
  /** いまの問題の作戦を選び終えた（問題文を打ち出している途中。時計はまだ動いていない） */
  chose?: boolean;
  /** いまの問題で押せなくした選択肢（切り分け・ペアテストの仲間）。読み込み直しても戻らない（戻すと、使ったカードだけ減った） */
  cut?: number[];
  /** いまの問題で切り分けを使った（同じ問題で2枚目は使えない） */
  cutUsed?: boolean;
  /** いまの問題の時計をデバッガで止めた */
  frozen?: boolean;
  /** いまの問題で、リトライ・レビューで答え直したときに外した選択肢 */
  wrong?: number[];
};

/** いまの問題で使った道具の効き目（無い・壊れた値は、何も効いていないことにする） */
export type QuestionItems = { cut: number[]; cutUsed: boolean; frozen: boolean; wrong: number[] };
const indices = (v: unknown): number[] => (Array.isArray(v) ? v.filter((i): i is number => Number.isInteger(i) && i >= 0) : []);
/**
 * 保存した戦いの問題の山を、IDから戻す（無くなった問題は除く）。問題を引き直す戦い（昇格試験）で、読み込み直す前と同じ問題で続けるため
 * （引き直していたころは、保存していた問題が見つからず、第1問からやり直しになって正解が消えた。53回目のプレイテスト）
 */
export function savedQuestions<Q>(b: BattleSave | undefined, find: (id: string) => Q | undefined): Q[] {
  return (b?.state.pool ?? []).map(find).filter((x): x is Q => x !== undefined);
}

export const questionItems = (b: BattleSave | undefined): QuestionItems => ({
  cut: indices(b?.cut), cutUsed: b?.cutUsed === true, frozen: b?.frozen === true, wrong: indices(b?.wrong),
});

/**
 * 問題文が出ていた戦いを読み込み直したとき、問題文が出てから何秒たったか（出ていなければ null）。
 * 読み込み直すと作戦を選び直せて時間も最初からになり、問題を見てから作戦を決め直せた（24回目のプレイテスト）。
 * 閉じていたあいだも時計は進む（閉じて考える時間を作れないように）
 */
export const askedFor = (b: BattleSave | undefined, now = Date.now()): number | null =>
  b?.asking ? Math.max(0, (now - b.asking) / 1000) : b?.chose ? 0 : null;

/**
 * 閉じていたあいだに、出ていた問題の制限時間が切れたか（デバッガで時計を止めた問題は切れない）。
 * 続きから戦うと、その問題は時間切れになる。再開の画面で何も言わずにいたので、押したとたんに時間切れになって驚かせた（40回目のプレイテスト）
 */
export const timedOutWhileAway = (b: BattleSave | undefined, now = Date.now()): boolean => {
  const asked = askedFor(b, now);
  return !!b && asked !== null && b.state.phase === 'question' && !questionItems(b).frozen && asked >= b.state.current.timeLimit;
};

/** 戦いで1回だけ使えるもの：レビューの答え直し（地下迷宮のイベント）・フィーチャートグル（遺物） */
export type Once = 'review' | 'toggle';
/** 1回だけのものが、この戦いでまだ使えるか。offered はこの戦いで使えるはずか、resume は読み込み直す前の戦いの途中 */
export const stillHas = (offered: boolean, key: Once, resume?: BattleSave) => offered && !resume?.used?.includes(key);

export type Journey =
  /** 地域の連戦。battle が無ければ、敵と敵のあいだ（帰るか進むかを選ぶところ）。first は最初の依頼 */
  | { kind: 'region'; run: Run; first?: boolean; battle?: BattleSave }
  /**
   * 地下迷宮：ごほうびを選ぶところ（delve は倒した次の階へ進んだあと）・階のあいだ（次の部屋の扉を選ぶところ）・
   * 部屋の中（休憩所・行商人・宝箱・イベント・分野の扉。delve.room の部屋）
   */
  | { kind: 'dungeon'; step: 'reward' | 'between' | 'room'; delve: Delve }
  /** 地下迷宮：強敵のあと、遺物を選ぶところ。offers は選べる遺物、reward なら選んだあとにふつうのごほうびも選ぶ */
  | { kind: 'dungeon'; step: 'relic'; delve: Delve; offers: RelicId[]; reward?: boolean; start?: boolean; drop?: RelicId }
  /** 地下迷宮の戦いの途中。enemy は絵と名前に使ったクエストの敵のID（読み込み直しで敵が替わらないように） */
  | { kind: 'dungeon'; step: 'battle'; delve: Delve; enemy: string; battle: BattleSave }
  /** 最後のルートコーズとの戦いの途中（読み込み直すと戦いごと消え、負けそうなときに逃げられた。40回目のプレイテスト） */
  | { kind: 'final'; battle: BattleSave }
  /**
   * 手配書（id は問題）・特別依頼（key は依頼）の戦いの途中。読み込み直すと戦いごと消え、ギルドの手配書（挑戦は一度きり）を
   * 答えを見てから挑み直せた。道具のカードを使ったあとだと、カードだけ減った（41回目のプレイテスト）
   */
  | { kind: 'wanted'; id: string; battle: BattleSave }
  | { kind: 'special'; key: string; battle: BattleSave }
  /** 昇格試験の途中（合格ラインに届いたあとに読み込み直すと、合格も答えた記録も消えた。41回目のプレイテスト） */
  | { kind: 'exam'; battle: BattleSave }
  /**
   * 初めて最後のルートコーズを倒したあとのエンディングの途中。step は流している場面の番号、pops は見終えたあとに出す知らせ。
   * 読み込み直すと、エンディングの残りと、手に入れたカードの知らせが二度と出なかった（40回目のプレイテスト）
   */
  | { kind: 'ending'; step: number; pops: SavedPop[] };

const KEY = 'qa-isekai-quest/journey';
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function storeJourney(j: Journey, store: Pick<Storage, 'setItem'> = localStorage) {
  // 古いページ（読み込み直す途中）からは書かない（src/stale.ts）
  if (writesFrozen()) return;
  store.setItem(KEY, JSON.stringify(j));
}

export function clearJourney(store: Pick<Storage, 'removeItem'> = localStorage) {
  if (writesFrozen()) return;
  store.removeItem(KEY);
}

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const okRun = (r: unknown) =>
  isObj(r) && REGIONS.some(x => x.genre === r.genre) && num(r.stage) && Array.isArray(r.loot) && num(r.hp) && num(r.money);
const okDelve = (d: unknown) => isObj(d) && num(d.floor) && num(d.hp) && num(d.money);
const okBattle = (b: unknown) => isObj(b) && isObj(b.state) && Array.isArray(b.answers) && num(b.ramped);

/** 連戦の途中の記録を読む。無い・壊れている・形が合わないときは null（その連戦は再開できない） */
export function loadJourney(store: Pick<Store, 'getItem'> = localStorage): Journey | null {
  try {
    const raw = store.getItem(KEY);
    if (!raw) return null;
    const j = JSON.parse(raw);
    if (!isObj(j)) return null;
    if (j.kind === 'region') return okRun(j.run) && (j.battle === undefined || okBattle(j.battle)) ? (j as Journey) : null;
    if (j.kind === 'final' || j.kind === 'exam') return okBattle(j.battle) ? (j as Journey) : null;
    if (j.kind === 'ending') return num(j.step) && Array.isArray(j.pops) ? (j as Journey) : null;
    if (j.kind === 'wanted') return typeof j.id === 'string' && okBattle(j.battle) ? (j as Journey) : null;
    if (j.kind === 'special') return typeof j.key === 'string' && okBattle(j.battle) ? (j as Journey) : null;
    if (j.kind !== 'dungeon' || !okDelve(j.delve)) return null;
    if (j.step === 'reward' || j.step === 'between') return j as Journey;
    if (j.step === 'room') return isObj(j.delve) && typeof j.delve.room === 'string' ? (j as Journey) : null;
    if (j.step === 'relic') return Array.isArray(j.offers) ? (j as Journey) : null;
    return j.step === 'battle' && typeof j.enemy === 'string' && okBattle(j.battle) ? (j as Journey) : null;
  } catch {
    return null;
  }
}
