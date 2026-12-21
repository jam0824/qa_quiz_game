import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  LOG_KEY, LOG_ON_KEY, OUTBOX_KEY, DEVICE_KEY, SEQ_KEY, logOn, setLogOn, appendLog, readLog, clearLog, droppedCount, exportLog,
  answerEntry, battleEntry, steps, summarize, takeBatch, dropSent, deviceId, pendingCount, logNow, audioLogger, type LogEntry,
} from './playlog';
import { answerQuestion, chooseTactic, createBattle, timeoutQuestion, DEFAULT_CONFIG } from './battle';
import { newSave } from './progress';
import { questionsFor } from './pool';
import { correctResponse, wrongResponse } from './dungeonSim';
import { isGameStateKey } from './stale';
import type { QuizQuestion } from './questions';

/** localStorage の代わり（入れた値をそのまま持つ） */
const memStore = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    m,
  };
};

const memo = (at: number, text = 'メモ'): LogEntry => ({ t: 'memo', at, text });

describe('記録をとるかの切りかえ', () => {
  it('はじめは記録をとらない', () => {
    expect(logOn(memStore())).toBe(false);
  });

  it('オンにすると記録をとり、オフにすると止まる', () => {
    const s = memStore();
    setLogOn(s, true);
    expect(logOn(s)).toBe(true);
    setLogOn(s, false);
    expect(logOn(s)).toBe(false);
  });

  it('オフのあいだは書き足さない', () => {
    const s = memStore();
    expect(appendLog(s, memo(1))).toBe(false);
    expect(readLog(s)).toEqual([]);
  });

  it('記録の置き場は遊びの状態として扱わない（書いても、ほかのタブが読み込み直さない）', () => {
    expect(isGameStateKey(LOG_KEY)).toBe(false);
    expect(isGameStateKey(LOG_ON_KEY)).toBe(false);
  });
});

describe('記録を書き足す・読む', () => {
  it('書いた順に読める', () => {
    const s = memStore();
    setLogOn(s, true);
    appendLog(s, memo(1, 'ひとつめ'));
    appendLog(s, memo(2, 'ふたつめ'));
    expect(readLog(s).map(e => e.at)).toEqual([1, 2]);
  });

  it('壊れた行は飛ばして、残りを読む', () => {
    const s = memStore();
    setLogOn(s, true);
    appendLog(s, memo(1));
    s.setItem(LOG_KEY, `${s.getItem(LOG_KEY)}{こわれた\n`);
    appendLog(s, memo(3));
    expect(readLog(s).map(e => e.at)).toEqual([1, 3]);
  });

  it('上限を超えたら古いものから消し、消した数を覚える', () => {
    const s = memStore();
    setLogOn(s, true);
    const one = JSON.stringify({ ...memo(1), seq: 1 }).length + 1;
    for (let i = 1; i <= 5; i++) appendLog(s, memo(i), one * 3);
    expect(readLog(s).map(e => e.at)).toEqual([3, 4, 5]);
    expect(droppedCount(s)).toBe(2);
  });

  it('書けなかったら（置き場がいっぱい）例外を出さずに false を返す', () => {
    const s = memStore();
    setLogOn(s, true);
    const full = { ...s, setItem: (k: string, v: string) => (k === LOG_KEY ? (() => { throw new Error('QuotaExceededError'); })() : s.setItem(k, v)) };
    expect(appendLog(full, memo(1))).toBe(false);
  });

  it('消すと空になり、消した数も0に戻る', () => {
    const s = memStore();
    setLogOn(s, true);
    const one = JSON.stringify(memo(1)).length + 1;
    for (let i = 1; i <= 3; i++) appendLog(s, memo(i), one);
    clearLog(s);
    expect(readLog(s)).toEqual([]);
    expect(droppedCount(s)).toBe(0);
    expect(logOn(s)).toBe(true);
  });

  it('書き出しは JSON で、版・書き出した時刻・消した数・全部の記録を持つ', () => {
    const s = memStore();
    setLogOn(s, true);
    appendLog(s, memo(1));
    const out = JSON.parse(exportLog(s, 'abc123', 99));
    expect(out).toEqual({ build: 'abc123', exportedAt: 99, dropped: 0, entries: [{ ...memo(1), seq: 1 }] });
  });
});

describe('置き場へ送る箱（端末ごとにまとめて D1 へ送る）', () => {
  it('書き足した行は、送る箱にも入る', () => {
    const s = memStore();
    setLogOn(s, true);
    appendLog(s, memo(1));
    appendLog(s, memo(2));
    expect(pendingCount(s)).toBe(2);
    expect(takeBatch(s).entries.map(e => e.at)).toEqual([1, 2]);
  });

  it('送れた数だけ箱の頭から消し、送っているあいだに足された行は残す', () => {
    const s = memStore();
    setLogOn(s, true);
    appendLog(s, memo(1));
    appendLog(s, memo(2));
    const b = takeBatch(s);
    appendLog(s, memo(3));
    dropSent(s, b.count);
    expect(takeBatch(s).entries.map(e => e.at)).toEqual([3]);
  });

  it('1回に送るのは決めた行数まで', () => {
    const s = memStore();
    setLogOn(s, true);
    for (let i = 1; i <= 5; i++) appendLog(s, memo(i));
    expect(takeBatch(s, 3).entries.map(e => e.at)).toEqual([1, 2, 3]);
  });

  it('端末で記録を消しても、送る箱は消さない（まだ送っていない行をなくさない）', () => {
    const s = memStore();
    setLogOn(s, true);
    appendLog(s, memo(1));
    clearLog(s);
    expect(pendingCount(s)).toBe(1);
  });

  it('端末の印は一度作ったら同じものを使う', () => {
    const s = memStore();
    const id = deviceId(s);
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(deviceId(s)).toBe(id);
    expect(s.getItem(DEVICE_KEY)).toBe(id);
  });

  it('送る箱の置き場は遊びの状態として扱わない', () => {
    expect(isGameStateKey(OUTBOX_KEY)).toBe(false);
    expect(isGameStateKey(SEQ_KEY)).toBe(false);
  });

  it('行ごとに通し番号を付け、送れたと分からずに送り直すときも同じ番号のまま（置き場が重なりを捨てられる）', () => {
    const s = memStore();
    setLogOn(s, true);
    appendLog(s, memo(1));
    appendLog(s, memo(2));
    expect(takeBatch(s).entries.map(e => e.seq)).toEqual([1, 2]);
    appendLog(s, memo(3));
    expect(takeBatch(s).entries.map(e => e.seq)).toEqual([1, 2, 3]);
  });

  it('端末で記録を消しても、通し番号は1に戻らない', () => {
    const s = memStore();
    setLogOn(s, true);
    appendLog(s, memo(1));
    clearLog(s);
    appendLog(s, memo(2));
    expect(readLog(s).map(e => e.seq)).toEqual([2]);
  });
});

describe('1問ごとの記録（本物の戦闘とつなぐ）', () => {
  const qs = questionsFor('basic').filter(q => q.type === 'choice');
  const ctx = { kind: 'quest' as const, enemy: '仕様です' };

  it('正解した問題の ID・正解か・かかった秒数・作戦・答えたあとのHPを残す', () => {
    let b = createBattle(qs, { ...DEFAULT_CONFIG, vows: ['tough'] }, () => 0.5);
    b = chooseTactic(b, 'attack');
    const q = b.current.question;
    const res = correctResponse(q as QuizQuestion);
    b = answerQuestion(b, res, 3.456);
    const e = answerEntry(b, ctx, res, 3.456, 1000);
    expect(e).toMatchObject({
      t: 'answer', at: 1000, kind: 'quest', enemy: '仕様です', q: q.id, ok: true, to: false, sec: 3.5,
      lim: b.current.timeLimit, tac: 'attack', hp: b.playerHp, ehp: b.enemyHp, streak: 1, vows: ['tough'], res,
    });
  });

  it('まちがえたら受けたダメージを残す', () => {
    let b = createBattle(qs, DEFAULT_CONFIG, () => 0.5);
    const res = wrongResponse(b.current.question as QuizQuestion);
    b = answerQuestion(b, res, 5);
    const e = answerEntry(b, ctx, res, 5, 1);
    expect(e).toMatchObject({ ok: false, to: false, dmg: 100 - b.playerHp });
    expect((e as { dmg: number }).dmg).toBeGreaterThan(0);
  });

  it('時間切れは to が true で、秒数は制限時間', () => {
    let b = createBattle(qs, DEFAULT_CONFIG, () => 0.5);
    b = timeoutQuestion(b);
    const e = answerEntry(b, ctx, null, b.current.timeLimit, 1);
    expect(e).toMatchObject({ ok: false, to: true, sec: Math.round(b.current.timeLimit * 10) / 10 });
    expect(e).not.toHaveProperty('res');
  });

  it('戦いの終わりに、勝ったか・残りHP・答えた数・正解数を残す', () => {
    let b = createBattle(qs, DEFAULT_CONFIG, () => 0.5);
    b = answerQuestion(b, correctResponse(b.current.question as QuizQuestion), 2);
    expect(battleEntry(b, ctx, true, 5)).toEqual({ t: 'battle', at: 5, kind: 'quest', enemy: '仕様です', won: true, hp: b.playerHp, n: 1, ok: 1 });
  });
});

describe('節目（記録の前と後を比べる）', () => {
  it('何も変わらなければ節目は無い', () => {
    const s = newSave('テスト');
    expect(steps(s, s)).toEqual([]);
  });

  it('ランク・ボス・最後のルートコーズ・真のエンディング・カードの枚数の変化を拾う', () => {
    const before = newSave('テスト');
    const after = { ...before, rank: 'E' as const, bosses: ['basic' as const], finalDefeated: true, trueEnding: true, huntCards: ['q-basic-1'] };
    const got = steps(before, after);
    expect(got).toContainEqual({ what: 'rank', to: 'E' });
    expect(got).toContainEqual({ what: 'boss', genre: 'basic' });
    expect(got).toContainEqual({ what: 'final' });
    expect(got).toContainEqual({ what: 'trueEnding' });
    expect(got.find(g => g.what === 'cards')).toBeDefined();
  });
});

describe('まとめ（?playlog の画面に出す数）', () => {
  const ans = (at: number, ok: boolean, to = false): LogEntry => ({ t: 'answer', at, kind: 'quest', enemy: 'x', q: 'q', ok, to, sec: 1, lim: 20, pace: 20, tac: 'normal', hp: 100, dmg: 0, ehp: 10, streak: 0 });

  it('答えた数・正解・時間切れ・勝ち負け・エラー・メモを数える', () => {
    const MIN = 60_000;
    const log: LogEntry[] = [
      { t: 'open', at: 0, build: '', view: '' },
      ans(1 * MIN, true), ans(2 * MIN, false, true), ans(3 * MIN, true),
      { t: 'battle', at: 3 * MIN, kind: 'quest', enemy: 'x', won: true, hp: 1, n: 3, ok: 2 },
      { t: 'error', at: 4 * MIN, msg: 'x' },
      memo(5 * MIN),
    ];
    expect(summarize(log)).toMatchObject({ answers: 3, correct: 2, timeouts: 1, won: 1, lost: 0, errors: 1, memos: 1, minutes: 5, sessions: 1 });
  });

  it('5分より長く空いたところは遊んだ時間に数えず、別の回として数える', () => {
    const MIN = 60_000;
    const log: LogEntry[] = [ans(0, true), ans(2 * MIN, true), ans(60 * MIN, true), ans(61 * MIN, true)];
    expect(summarize(log)).toMatchObject({ minutes: 3, sessions: 2 });
  });
});

describe('ゲームの中から書く（logNow）', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('記録をとっていなければ、記録を作る関数を呼ばない（ふつうのプレイヤーの戦闘に響かない）', () => {
    vi.stubGlobal('localStorage', memStore());
    const make = vi.fn(() => memo(1));
    logNow(make);
    expect(make).not.toHaveBeenCalled();
  });

  it('記録を作る関数が例外を出しても、外へ出さない', () => {
    const s = memStore();
    setLogOn(s, true);
    vi.stubGlobal('localStorage', s);
    expect(() => logNow(() => { throw new Error('こわれた'); })).not.toThrow();
    logNow(() => [memo(1), memo(2)]);
    expect(readLog(s).map(e => e.at)).toEqual([1, 2]);
  });
});

describe('音の様子（src/audio.ts の AudioNote）', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('そのときの画面を付けて書く。画面が無ければ付けない', () => {
    const s = memStore();
    setLogOn(s, true);
    vi.stubGlobal('localStorage', s);
    let screen: string | undefined = 'result';
    const log = audioLogger(() => screen);
    log({ what: 'blocked', id: 'victory', err: 'NotAllowedError' });
    screen = undefined;
    log({ what: 'ctx', state: 'interrupted' });
    const got = readLog(s);
    expect(got[0]).toMatchObject({ t: 'audio', what: 'blocked', id: 'victory', err: 'NotAllowedError', screen: 'result' });
    expect(got[1]).toMatchObject({ t: 'audio', what: 'ctx', state: 'interrupted' });
    expect(got[1]).not.toHaveProperty('screen');
  });

  it('1回の読み込みで残すのは決めた数まで（鳴らない状態が続いても、記録が埋まらないように）', () => {
    const s = memStore();
    setLogOn(s, true);
    vi.stubGlobal('localStorage', s);
    const log = audioLogger(() => undefined, 2);
    for (let i = 0; i < 5; i++) log({ what: 'ctx', state: 'suspended' });
    expect(readLog(s)).toHaveLength(2);
  });

  it('記録をとっていないあいだは数えない（あとでオンにしても、決めた数まで残せる）', () => {
    const s = memStore();
    vi.stubGlobal('localStorage', s);
    const log = audioLogger(() => undefined, 2);
    for (let i = 0; i < 5; i++) log({ what: 'ctx', state: 'suspended' });
    setLogOn(s, true);
    for (let i = 0; i < 5; i++) log({ what: 'ctx', state: 'running' });
    expect(readLog(s)).toHaveLength(2);
  });
});
