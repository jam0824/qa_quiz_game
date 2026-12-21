// 音の様子をテストプレイの記録に残す（2026-12-21、ユーザー）。iPad で、勝ったあとの結果の曲が鳴らないことがあり、
// play() の失敗は捨てていて手がかりが無かったので、断られた・鳴り始めた・勝手に止まった・効果音の AudioContext の状態を残す。
// ブラウザの Audio と AudioContext は偽物にして、こちらが止めたのか・ブラウザが止めたのかを見分けられるかを見る。
// 同じ偽物で、曲を鳴らし始める音量（iPad で、鳴り始めたのに聞こえなかった件）も見る
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { AudioNote } from './audio';

/** 次の play() の結果：ok すぐ鳴る・refuse 断られる・hang 鳴り始めないまま */
let nextPlay: 'ok' | 'refuse' | 'hang' = 'ok';

const domError = (name: string) => Object.assign(new Error(name), { name });

class FakeAudio extends EventTarget {
  static made: FakeAudio[] = [];
  paused = true;
  ended = false;
  currentTime = 1.23;
  volume = 1;
  loop = false;
  error: { code: number } | null = null;
  private pending: { ok: () => void; ng: (e: Error) => void } | null = null;
  constructor(public src: string) {
    super();
    FakeAudio.made.push(this);
  }
  play() {
    if (nextPlay === 'refuse') return Promise.reject(domError('NotAllowedError'));
    const mode = nextPlay;
    this.paused = false;
    return new Promise<void>((ok, ng) => {
      this.pending = { ok, ng };
      if (mode === 'ok') setTimeout(() => {
        this.pending?.ok();
        this.pending = null;
      }, 0);
    });
  }
  /** 止める（ゲームが止めても、ブラウザが止めても同じ。本物と同じく pause を出し、鳴り始める前なら play() を AbortError で破る） */
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event('pause'));
    this.pending?.ng(domError('AbortError'));
    this.pending = null;
  }
  /** 1回だけの曲が流れ終わった */
  finish() {
    this.ended = true;
    this.pause();
    this.dispatchEvent(new Event('ended'));
  }
  fail(code: number) {
    this.error = { code };
    this.dispatchEvent(new Event('error'));
  }
}

class FakeContext {
  static last: FakeContext;
  state = 'suspended';
  onstatechange: (() => void) | null = null;
  destination = {};
  constructor() {
    FakeContext.last = this;
  }
  to(state: string) {
    this.state = state;
    this.onstatechange?.();
  }
  resume() {
    this.to('running');
    return Promise.resolve();
  }
  suspend() {
    this.to('suspended');
    return Promise.resolve();
  }
  decodeAudioData() {
    return Promise.resolve({ duration: 0.1 });
  }
  createBufferSource() {
    return { buffer: null, connect: (n: unknown) => n, start: () => undefined };
  }
  createGain() {
    return { gain: { value: 1 }, connect: (n: unknown) => n };
  }
}

/** localStorage の代わり */
const memStore = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

const tick = (ms = 20) => new Promise(r => setTimeout(r, ms));

// 曲の大きさを変える途中（fade）は、テストが終わったあとも進むので、ずっと置いておく
Object.assign(globalThis, { requestAnimationFrame: (cb: () => void) => setTimeout(cb, 0) });

let A: typeof import('./audio');
let notes: AudioNote[];

/** 音の仕組みを読み込み直し、受け取る先をつないで、最初の操作のあと（鳴らせる状態）にする。badFile は読めない効果音のファイル */
async function start(badFile = '') {
  vi.resetModules();
  FakeAudio.made = [];
  nextPlay = 'ok';
  vi.stubGlobal('Audio', FakeAudio);
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('fetch', (url: string) => badFile && url.includes(badFile)
    ? Promise.reject(new TypeError('Load failed'))
    : Promise.resolve({ arrayBuffer: () => Promise.resolve(new ArrayBuffer(8)) }));
  A = await import('./audio');
  // 前のテストの読み込みに残った知らせが混ざらないよう、このテストの入れ物にだけ入れる
  const got: AudioNote[] = [];
  notes = got;
  A.onAudioNote(n => got.push(n));
  A.unlockAudio();
  await tick();
}

beforeEach(() => start());
afterEach(() => vi.unstubAllGlobals());

describe('曲の様子', () => {
  it('曲の play() が断られたら、曲の名前と理由と、押した直後とみなされていたかを残す', async () => {
    vi.stubGlobal('navigator', { userActivation: { isActive: false } });
    nextPlay = 'refuse';
    A.playMusic('victory');
    await tick();
    expect(notes).toContainEqual({ what: 'blocked', id: 'victory', err: 'NotAllowedError', act: false });
  });

  it('曲が鳴り始めたら、play() から鳴り始めるまでの時間を残す', async () => {
    A.playMusic('victory');
    await tick();
    const played = notes.find(n => n.what === 'played');
    expect(played).toMatchObject({ what: 'played', id: 'victory' });
    expect(played && 'ms' in played && played.ms).toBeGreaterThanOrEqual(0);
  });

  it('こちらが止めていないのに曲が止まったら（ブラウザが止めた）、どこまで流れていたかを残す', async () => {
    vi.stubGlobal('navigator', { userActivation: { isActive: false } });
    A.playMusic('guild');
    await tick();
    FakeAudio.made.at(-1)!.pause();
    expect(notes).toContainEqual({ what: 'paused', id: 'guild', sec: 1.2, act: false });
  });

  it('こちらが止めたとき（曲が替わった・隠れた）と、1回だけの曲が流れ終わったときは、止まったと残さない', async () => {
    A.playMusic('guild');
    await tick();
    // ギルドの曲は小さくしてから止める
    A.playMusic('map');
    await tick(700);
    // 隠れたら地図の曲を止め、見えたら続きから
    A.setPageHidden(true);
    A.setPageHidden(false);
    await tick();
    A.playMusic('victory');
    await tick(700);
    FakeAudio.made.at(-1)!.finish();
    expect(notes.filter(n => n.what === 'paused')).toEqual([]);
  });

  it('鳴り始める前にこちらが止めたら（画面を移った）、断られたとは残さず、止めるまでの時間を残す', async () => {
    nextPlay = 'hang';
    A.playMusic('victory');
    await tick();
    nextPlay = 'ok';
    A.playMusic('map');
    await tick(700);
    expect(notes.filter(n => n.what === 'blocked')).toEqual([]);
    const cut = notes.find(n => n.what === 'cut');
    expect(cut).toMatchObject({ what: 'cut', id: 'victory' });
    expect(cut && 'ms' in cut && cut.ms).toBeGreaterThanOrEqual(400);
  });

  it('曲を読めない・鳴らせないときは、エラーの番号を残す', async () => {
    A.playMusic('battle');
    await tick();
    FakeAudio.made.at(-1)!.fail(4);
    expect(notes).toContainEqual({ what: 'mediaError', id: 'battle', code: 4 });
  });
});

describe('曲の鳴らし始め（iPad の WebKit）', () => {
  it('音量0ではなく聞き分けられないほど小さい音量から鳴らし始め、鳴り始めたら決めた大きさまで上げる', async () => {
    // 音量0の曲は、WebKit が「音を出せない曲」と扱う。iPad では、鳴り始めたのに聞こえないままだった（iPhone は音量を変えられず、最初から1で鳴る）
    nextPlay = 'hang';
    A.playMusic('victory');
    const waiting = FakeAudio.made.at(-1)!;
    expect(waiting.volume).toBeGreaterThan(0);
    expect(waiting.volume).toBeLessThanOrEqual(0.02);

    nextPlay = 'ok';
    A.playMusic('map');
    await tick(700);
    expect(FakeAudio.made.at(-1)!.volume).toBeCloseTo(A.MUSIC.map.volume);
  });
});

describe('効果音の様子', () => {
  it('AudioContext の状態が変わったら残す（ゲームが見えていないあいだは hidden を付ける）', async () => {
    FakeContext.last.to('interrupted');
    expect(notes).toContainEqual({ what: 'ctx', state: 'interrupted' });
    A.setPageHidden(true);
    expect(notes).toContainEqual({ what: 'ctx', state: 'suspended', hidden: true });
    A.setPageHidden(false);
    await tick();
    expect(notes.at(-1)).toEqual({ what: 'ctx', state: 'running' });
  });

  it('AudioContext が動いていないときに効果音を鳴らそうとしたら、状態が変わるまで1回だけ残す', async () => {
    FakeContext.last.to('suspended');
    A.playSe('select');
    A.playSe('correct');
    const stopped = () => notes.filter(n => n.what === 'seStopped');
    expect(stopped()).toEqual([{ what: 'seStopped', id: 'select', state: 'suspended' }]);
    FakeContext.last.to('running');
    A.playSe('select');
    expect(stopped()).toHaveLength(1);
    FakeContext.last.to('interrupted');
    A.playSe('hit');
    expect(stopped()).toEqual([{ what: 'seStopped', id: 'select', state: 'suspended' }, { what: 'seStopped', id: 'hit', state: 'interrupted' }]);
  });

  it('効果音を読めなかったら、音の名前と理由を残す', async () => {
    await start('select.wav');
    expect(notes).toContainEqual({ what: 'seLoad', id: 'select', err: 'TypeError' });
  });
});

describe('受け取る先', () => {
  it('受け取る先が例外を出しても、曲は鳴る', async () => {
    A.onAudioNote(() => {
      throw new Error('こわれた');
    });
    A.playMusic('map');
    await tick();
    expect(FakeAudio.made.at(-1)!.paused).toBe(false);
  });
});

describe('統合テスト：テストプレイの記録へ', () => {
  it('音の様子を、そのときの画面を付けて記録に書く', async () => {
    const P = await import('./playlog');
    const store = memStore();
    P.setLogOn(store, true);
    vi.stubGlobal('localStorage', store);
    A.onAudioNote(P.audioLogger(() => 'result'));
    nextPlay = 'refuse';
    A.playMusic('victory');
    await tick();
    expect(P.readLog(store)).toContainEqual(expect.objectContaining({ t: 'audio', what: 'blocked', id: 'victory', err: 'NotAllowedError', screen: 'result' }));
  });
});
