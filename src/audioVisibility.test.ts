// ゲームが見えていないあいだ（ほかのアプリ・タブへ切り替えた、画面を消した）は音を止める（2026-12-14、ユーザー）
// ブラウザの Audio と AudioContext は偽物にして、止めたか・続きから鳴らしたかを見る
import { describe, it, expect, beforeAll } from 'vitest';

class FakeAudio extends EventTarget {
  static made: FakeAudio[] = [];
  paused = true;
  volume = 1;
  loop = false;
  plays = 0;
  constructor(public src: string) {
    super();
    FakeAudio.made.push(this);
  }
  /** 鳴り始める前に pause されると、本物と同じく play() の約束が破れる（AbortError） */
  private starting: { ok: () => void; ng: (e: Error) => void } | null = null;
  play() {
    this.paused = false;
    this.plays++;
    return new Promise<void>((ok, ng) => {
      this.starting = { ok, ng };
      setTimeout(() => {
        this.starting = null;
        ok();
      }, 0);
    });
  }
  pause() {
    this.paused = true;
    this.starting?.ng(new Error('AbortError'));
    this.starting = null;
  }
}
class FakeContext {
  static last: FakeContext;
  state = 'running';
  constructor() {
    FakeContext.last = this;
  }
  suspend() {
    this.state = 'suspended';
    return Promise.resolve();
  }
  resume() {
    this.state = 'running';
    return Promise.resolve();
  }
  decodeAudioData() {
    return Promise.reject(new Error('使わない'));
  }
}

let A: typeof import('./audio');
beforeAll(async () => {
  Object.assign(globalThis, {
    Audio: FakeAudio,
    AudioContext: FakeContext,
    requestAnimationFrame: (cb: () => void) => setTimeout(cb, 0),
    fetch: () => Promise.reject(new Error('読まない')),
  });
  A = await import('./audio');
  A.unlockAudio();
});
const tick = () => new Promise(r => setTimeout(r, 20));

describe('ゲームが見えていないあいだは音を止める', () => {
  it('隠れたら流れている曲を止め、効果音の出どころも止める。見えたら同じ曲を続きから鳴らす', async () => {
    A.playMusic('guild');
    await tick();
    const el = FakeAudio.made.at(-1)!;
    expect(el.paused).toBe(false);

    A.setPageHidden(true);
    expect(el.paused).toBe(true);
    expect(FakeContext.last.state).toBe('suspended');

    A.setPageHidden(false);
    await tick();
    // 新しく作り直さず、同じ曲を続きから
    expect(FakeAudio.made.at(-1)).toBe(el);
    expect(el.paused).toBe(false);
    expect(FakeContext.last.state).toBe('running');
  });

  it('隠れているあいだに曲が替わっても鳴らさず、見えたときに新しい曲を鳴らす', async () => {
    A.setPageHidden(true);
    const before = FakeAudio.made.length;
    A.playMusic('map');
    await tick();
    expect(FakeAudio.made.length).toBe(before);

    A.setPageHidden(false);
    await tick();
    const el = FakeAudio.made.at(-1)!;
    expect(el.src).toContain(A.MUSIC.map.file);
    expect(el.paused).toBe(false);
  });

  it('1回だけ流れる曲（勝ったときの曲）が流れ終わったあとは、見えてももう一度鳴らさない', async () => {
    A.playMusic('victory');
    await tick();
    const el = FakeAudio.made.at(-1)!;
    expect(el.src).toContain(A.MUSIC.victory.file);
    // 流れ終わって止まった
    el.pause();
    const plays = el.plays;
    A.setPageHidden(true);
    A.setPageHidden(false);
    await tick();
    expect(el.plays).toBe(plays);
    expect(el.paused).toBe(true);
  });

  it('音楽を切っていたら、見えても鳴らさない', async () => {
    A.setAudioPrefs({ bgm: false, se: true });
    // 切ったときは 0.5秒かけて小さくしてから止める
    await new Promise(r => setTimeout(r, 700));
    A.setPageHidden(true);
    A.setPageHidden(false);
    await tick();
    expect(FakeAudio.made.filter(a => !a.paused)).toHaveLength(0);
    A.setAudioPrefs({ bgm: true, se: true });
  });

  it('曲が替わって鳴り始める前に隠れても、見えたら新しい曲が聞こえる大きさで鳴る', async () => {
    A.playMusic('guild');
    await tick();
    // 地図へ移った直後（新しい曲の play() が終わる前）に、ほかのアプリへ切り替えた
    A.playMusic('map');
    A.setPageHidden(true);
    A.setPageHidden(false);
    await new Promise(r => setTimeout(r, 700));
    const el = FakeAudio.made.at(-1)!;
    expect(el.src).toContain(A.MUSIC.map.file);
    expect(el.paused).toBe(false);
    expect(el.volume).toBeCloseTo(A.MUSIC.map.volume);
  });

  it('曲が替わって前の曲が小さくなっていく途中で隠れたら、前の曲もその場で止める', async () => {
    A.playMusic('guild');
    await new Promise(r => setTimeout(r, 700));
    const old = FakeAudio.made.at(-1)!;
    expect(old.src).toContain(A.MUSIC.guild.file);
    A.playMusic('map');
    expect(old.paused).toBe(false);
    A.setPageHidden(true);
    expect(old.paused).toBe(true);
    A.setPageHidden(false);
    await tick();
    // 見えても、消えていく途中だった前の曲は鳴らし直さない
    expect(old.paused).toBe(true);
  });

  it('音楽を切って曲が小さくなっていく途中で隠れたら、その場で止める', async () => {
    A.playMusic('guild');
    await new Promise(r => setTimeout(r, 700));
    const el = FakeAudio.made.at(-1)!;
    A.setAudioPrefs({ bgm: false, se: true });
    A.setPageHidden(true);
    expect(el.paused).toBe(true);
    A.setPageHidden(false);
    await tick();
    expect(FakeAudio.made.filter(a => !a.paused)).toHaveLength(0);
    A.setAudioPrefs({ bgm: true, se: true });
  });
});
