// テストプレイの記録（2026-12-16、ユーザー）：遊んだあとで、どこで詰まったか・試算（src/gameSim.ts）と合っていたかを確かめるため、
// 1問ごとの答え・戦いの勝ち負け・節目・画面のエラー・その場のメモを残す。いろいろな端末で遊ぶので、端末ごとに束にして
// 置き場の D1 へ送り（src/online.ts の sendPlaylog、Worker の POST /playlog）、まとめて読む。送るまでは送る箱（OUTBOX_KEY）に置く。
// 端末の中にも同じ記録を残し、?playlog の画面（src/playlogView.ts）で数と書き出しを見られる。?playlog で開くとオンになり、オフのあいだは何も書かない
import type { BattleState, Response } from './battle';
import type { BattleKind } from './battleView';
import type { AudioNote } from './audio';
import type { Save } from './progress';
import { ownedCards } from './cards';
import { writesFrozen } from './stale';

export const LOG_KEY = 'qa-isekai-quest/playlog';
export const LOG_ON_KEY = 'qa-isekai-quest/playlog-on';
const DROPPED_KEY = 'qa-isekai-quest/playlog-dropped';
/** 置き場へまだ送っていない行（送れたら頭から消す） */
export const OUTBOX_KEY = 'qa-isekai-quest/playlog-outbox';
/** 端末の印（置き場で、どの端末の記録か分ける） */
export const DEVICE_KEY = 'qa-isekai-quest/playlog-device';
/**
 * 最後に付けた行の通し番号。ページを閉じるときの送り（keepalive）は、置き場が受け取っても返事を受けられず、次に開いたときに
 * 同じ行を送り直す。置き場は端末ごとに受け取り済みの番号を覚えていて、送り直された行を捨てる（Worker の postPlaylog）
 */
export const SEQ_KEY = 'qa-isekai-quest/playlog-seq';
/** 送る箱の大きさの上限（文字数）。つながらないまま溜まったら、古い行から消す */
const OUTBOX_MAX_CHARS = 400_000;
/**
 * 1回に送る行の数と大きさ（置き場は1回 64K字・200行まで受け取る）。ページが隠れるときの fetch の keepalive は 64KB までなので、
 * 日本語が1字3バイトでも収まる字数にする
 */
export const BATCH_MAX = 200;
const BATCH_CHARS = 20_000;
/** 記録の大きさの上限（文字数）。1問の記録が約250字なので、約6000問ぶん。記録（セーブ）を置く場所を食いつぶさないように */
export const LOG_MAX_CHARS = 1_500_000;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** 戦いの場所：戦いの種類と敵の呼び名 */
export type BattleCtx = { kind: BattleKind; enemy: string };

/**
 * 1行ぶんの記録。at はミリ秒の時刻。seq は端末の中の通し番号（書き足すときに付ける。前の版の行には無い）。
 * answer：q 問題の ID・ok 正解か・to 時間切れか・sec かかった秒・lim 本当の制限時間・pace ふつうの時間・tac 作戦・
 *   hp と ehp 答えたあとの自分と敵の HP・dmg 受けたダメージ・streak 連続正解・vows 誓約・res 選んだ答え（時間切れは無い）
 * battle：n 答えた数・ok 正解数
 * audio：音が鳴らなかった・止まったときの様子（中身は src/audio.ts の AudioNote）。screen はそのときの画面
 */
export type LogEntry = { at: number; seq?: number } & (
  | { t: 'open'; build: string; view: string }
  | ({ t: 'answer'; q: string; ok: boolean; to: boolean; sec: number; lim: number; pace: number; tac: string; hp: number; dmg: number; ehp: number; streak: number; vows?: string[]; res?: Response } & BattleCtx)
  | ({ t: 'battle'; won: boolean; hp: number; n: number; ok: number } & BattleCtx)
  | ({ t: 'step' } & Step)
  | { t: 'error'; msg: string; where?: string; stack?: string; screen?: string }
  | { t: 'memo'; text: string; screen?: string; q?: string; rank?: string; points?: number; cards?: number }
  | ({ t: 'audio'; screen?: string } & AudioNote)
);

/** 節目：ランクが上がった・地域のボスを倒した・最後のルートコーズを倒した・真のエンディングを見た・カードの枚数・ギルドへ帰った */
export type Step =
  | { what: 'rank'; to: string }
  | { what: 'boss'; genre: string }
  | { what: 'final' }
  | { what: 'trueEnding' }
  | { what: 'cards'; n: number }
  | { what: 'home'; genre: string; stage: number };

export const logOn = (store: Store): boolean => store.getItem(LOG_ON_KEY) === '1';

export function setLogOn(store: Store, on: boolean) {
  if (on) store.setItem(LOG_ON_KEY, '1');
  else store.removeItem(LOG_ON_KEY);
}

export const droppedCount = (store: Store): number => Number(store.getItem(DROPPED_KEY)) || 0;

/** 1行書き足す（通し番号を付ける）。オフ・古いページ（src/stale.ts）・置き場がいっぱいのときは書かずに false。上限を超えたら古い行から消す */
export function appendLog(store: Store, entry: LogEntry, max = LOG_MAX_CHARS): boolean {
  if (!logOn(store) || writesFrozen()) return false;
  try {
    const seq = (Number(store.getItem(SEQ_KEY)) || 0) + 1;
    store.setItem(SEQ_KEY, String(seq));
    const line = JSON.stringify({ ...entry, seq }) + '\n';
    const box = capped((store.getItem(OUTBOX_KEY) ?? '') + line, OUTBOX_MAX_CHARS);
    store.setItem(OUTBOX_KEY, box.text);
    const log = capped((store.getItem(LOG_KEY) ?? '') + line, max);
    store.setItem(LOG_KEY, log.text);
    if (log.dropped) store.setItem(DROPPED_KEY, String(droppedCount(store) + log.dropped));
    return true;
  } catch {
    return false;
  }
}

/** 1行ずつの文を、上限の字数に収まるまで頭の行から消す */
function capped(text: string, max: number): { text: string; dropped: number } {
  let dropped = 0;
  while (text.length > max) {
    const cut = text.indexOf('\n');
    if (cut < 0 || cut === text.length - 1) break;
    text = text.slice(cut + 1);
    dropped++;
  }
  return { text, dropped };
}

const boxLines = (store: Store) => (store.getItem(OUTBOX_KEY) ?? '').split('\n').filter(Boolean);

/** 送る箱にある行の数 */
export const pendingCount = (store: Store): number => boxLines(store).length;

/** 送る箱の頭から、1回に送るぶんを取る。count は箱の頭から使った行の数（壊れた行も数える。送れたら dropSent に渡す） */
export function takeBatch(store: Store, max = BATCH_MAX): { entries: LogEntry[]; count: number } {
  const entries: LogEntry[] = [];
  let count = 0;
  let chars = 0;
  for (const line of boxLines(store)) {
    if (entries.length >= max || (entries.length && chars + line.length > BATCH_CHARS)) break;
    count++;
    try {
      entries.push(JSON.parse(line));
      chars += line.length;
    } catch {
      // 壊れた行は送らずに捨てる
    }
  }
  return { entries, count };
}

/** 送れた行を、送る箱の頭から消す（送っているあいだに足された行は残る） */
export function dropSent(store: Store, count: number) {
  const rest = boxLines(store).slice(count);
  if (rest.length) store.setItem(OUTBOX_KEY, rest.join('\n') + '\n');
  else store.removeItem(OUTBOX_KEY);
}

/** 端末の印（無ければ作る） */
export function deviceId(store: Store): string {
  const had = store.getItem(DEVICE_KEY);
  if (had && /^[0-9a-f-]{36}$/.test(had)) return had;
  const id = crypto.randomUUID();
  store.setItem(DEVICE_KEY, id);
  return id;
}

/**
 * ゲームの中から書く（ブラウザの localStorage へ）。記録をとっていないときは、記録を作る処理（関数で渡す）も動かさない。
 * 記録のせいでゲームが止まらないよう、作るところも含めて何が起きても例外を出さない
 */
export function logNow(make: LogEntry | (() => LogEntry | LogEntry[])) {
  try {
    if (!logOn(localStorage)) return;
    const got = typeof make === 'function' ? make() : make;
    for (const e of Array.isArray(got) ? got : [got]) appendLog(localStorage, e);
  } catch {
    // localStorage が使えないブラウザでは記録しない
  }
}

/** 1回の読み込みで残す音の様子の数（鳴らない状態が続いても、記録が埋まらないように） */
export const AUDIO_NOTES_MAX = 100;

/**
 * 音の様子（src/audio.ts の onAudioNote）を記録へ書く受け取り手。そのときの画面を付ける。記録をとっているあいだに、1回の読み込みで max 件まで
 * （iPad で、勝ったあとの結果の曲が鳴らないことがあり、手がかりを残すため。2026-12-21、ユーザー）
 */
export function audioLogger(screen: () => string | undefined, max = AUDIO_NOTES_MAX): (n: AudioNote) => void {
  let count = 0;
  return n => logNow(() => {
    if (++count > max) return [];
    const s = screen();
    return { t: 'audio', at: Date.now(), ...n, ...(s ? { screen: s } : {}) };
  });
}

/** 貯めた記録を古い順に。壊れた行は飛ばす */
export function readLog(store: Store): LogEntry[] {
  const out: LogEntry[] = [];
  for (const line of (store.getItem(LOG_KEY) ?? '').split('\n')) {
    if (!line) continue;
    try {
      out.push(JSON.parse(line));
    } catch {
      // 書いている途中で閉じた行などは読まない
    }
  }
  return out;
}

/** 端末の記録を消す（送る箱は消さない：まだ送っていない行をなくさないため） */
export function clearLog(store: Store) {
  store.removeItem(LOG_KEY);
  store.removeItem(DROPPED_KEY);
}

/** 書き出す中身（JSON）：ゲームの版・書き出した時刻・上限で消した行の数・全部の記録 */
export const exportLog = (store: Store, build: string, now: number): string =>
  JSON.stringify({ build, exportedAt: now, dropped: droppedCount(store), entries: readLog(store) });

const tenth = (n: number) => Math.round(n * 10) / 10;

/** 答えたあと（answerQuestion・timeoutQuestion のあと）の戦いの状態から、1問ぶんの記録を作る。res は選んだ答え（時間切れは null） */
export function answerEntry(state: BattleState, ctx: BattleCtx, res: Response | null, sec: number, at: number): LogEntry {
  const r = state.lastResult!;
  const p = state.current;
  const vows = state.config.vows ?? [];
  return {
    t: 'answer', at, kind: ctx.kind, enemy: ctx.enemy, q: p.question.id, ok: r.correct, to: r.timedOut, sec: tenth(sec),
    lim: tenth(p.timeLimit), pace: tenth(p.paceLimit), tac: state.tactic, hp: state.playerHp, dmg: r.damageToPlayer, ehp: state.enemyHp, streak: state.streak,
    ...(vows.length ? { vows: [...vows] } : {}), ...(res && !r.timedOut ? { res } : {}),
  };
}

export const battleEntry = (state: BattleState, ctx: BattleCtx, won: boolean, at: number): LogEntry => ({
  t: 'battle', at, kind: ctx.kind, enemy: ctx.enemy, won, hp: state.playerHp, n: state.answeredCount, ok: state.correctCount,
});

/** 記録の前と後を比べて、節目を拾う（記録を書くところ＝ src/app.ts の persist で呼ぶ） */
export function steps(before: Save, after: Save): Step[] {
  const out: Step[] = [];
  if (after.rank !== before.rank) out.push({ what: 'rank', to: after.rank });
  for (const g of after.bosses) if (!before.bosses.includes(g)) out.push({ what: 'boss', genre: g });
  if (after.finalDefeated && !before.finalDefeated) out.push({ what: 'final' });
  if (after.trueEnding && !before.trueEnding) out.push({ what: 'trueEnding' });
  const n = ownedCards(after).length;
  if (n !== ownedCards(before).length) out.push({ what: 'cards', n });
  return out;
}

/** 遊んだ時間に数える間の長さ。これより長く空いたら、休んでいたとして数えず、別の回にする */
const IDLE_MS = 5 * 60_000;

export type Summary = {
  from?: number; to?: number; minutes: number; sessions: number;
  answers: number; correct: number; timeouts: number; won: number; lost: number; errors: number; memos: number;
};

export function summarize(log: LogEntry[]): Summary {
  let ms = 0;
  let sessions = log.length ? 1 : 0;
  for (let i = 1; i < log.length; i++) {
    const gap = log[i].at - log[i - 1].at;
    if (gap > IDLE_MS) sessions++;
    else if (gap > 0) ms += gap;
  }
  const answers = log.filter(e => e.t === 'answer');
  const battles = log.filter(e => e.t === 'battle');
  return {
    from: log[0]?.at, to: log.at(-1)?.at, minutes: Math.round(ms / 60_000), sessions,
    answers: answers.length, correct: answers.filter(e => e.ok).length, timeouts: answers.filter(e => e.to).length,
    won: battles.filter(e => e.won).length, lost: battles.filter(e => !e.won).length,
    errors: log.filter(e => e.t === 'error').length, memos: log.filter(e => e.t === 'memo').length,
  };
}
