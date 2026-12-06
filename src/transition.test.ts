import { describe, it, expect } from 'vitest';
import { fadeFor, fxSetting, createTransition, FADE_OUT_MS, FADE_IN_MS, SLOW_FADE_OUT_MS, WHITE_HOLD_MS } from './transition';

// localStorage の代わりの入れ物
const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};

// 幕（画面をおおう黒や白の板）の代わり。出し入れを記録する
const fakeCurtain = (log: string[]) => {
  const classes = new Set<string>();
  return {
    dataset: {} as Record<string, string>,
    style: {} as Record<string, string>,
    classList: {
      add: (c: string) => { classes.add(c); log.push(`幕を出す`); },
      remove: (c: string) => { classes.delete(c); log.push(`幕を下げる`); },
      contains: (c: string) => classes.has(c),
    },
  };
};

describe('どの色で切り替えるか', () => {
  it('同じ画面の描き直し（地図で地域を選ぶなど）はフェードしない', () => {
    expect(fadeFor('map', 'map')).toBe('none');
    expect(fadeFor('book', 'book')).toBe('none');
  });

  it('白い空間・昇格・エンディングへは白でフェードする', () => {
    expect(fadeFor('title', 'void')).toBe('white');
    expect(fadeFor('exam', 'rankup')).toBe('white');
    expect(fadeFor('battle', 'ending')).toBe('white');
  });

  it('エンディングの中では、絵が替わるときに白でフェードし、同じ絵のまま台詞が進むときはフェードしない', () => {
    expect(fadeFor('battle', 'ending:bg_world_center.webp')).toBe('white');
    expect(fadeFor('ending:bg_world_center.webp', 'ending:ev_end_hill')).toBe('white');
    expect(fadeFor('ending:ev_end_hill', 'ending:ev_end_hill')).toBe('none');
    expect(fadeFor('ending:ev_true_design', 'ending:credits')).toBe('white');
  });

  it('オフィスで眠りに落ちて白い空間へ行くときだけは、ゆっくり白くフェードする', () => {
    expect(fadeFor('prologue', 'void')).toBe('slow-white');
  });

  it('それ以外の画面の切り替えは黒でフェードする', () => {
    expect(fadeFor('guild', 'map')).toBe('black');
    expect(fadeFor('battle', 'result')).toBe('black');
    expect(fadeFor(undefined, 'title')).toBe('black');
  });
});

describe('演出を切るかどうか', () => {
  it('何も指定が無ければ演出あり', () => {
    expect(fxSetting('', memory())).toBe(true);
  });

  it('URL に ?fx=off を付けると切れて、次に開いたときも切れたまま', () => {
    const store = memory();
    expect(fxSetting('?fx=off', store)).toBe(false);
    expect(fxSetting('', store)).toBe(false);
  });

  it('?fx=on で元に戻る', () => {
    const store = memory();
    fxSetting('?fx=off', store);
    expect(fxSetting('?fx=on', store)).toBe(true);
    expect(fxSetting('', store)).toBe(true);
  });
});

describe('画面の切り替え', () => {
  const instant = () => Promise.resolve();

  it('黒のときは、幕を出してから中身を入れ替え、そのあと幕を下げる', async () => {
    const log: string[] = [];
    const curtain = fakeCurtain(log);
    const t = createTransition(curtain, { enabled: () => true, sleep: instant });
    await t.run('black', () => log.push('入れ替え'));
    expect(log).toEqual(['幕を出す', '入れ替え', '幕を下げる']);
    expect(curtain.dataset.color).toBe('black');
  });

  it('白のときは白い幕を使う', async () => {
    const curtain = fakeCurtain([]);
    await createTransition(curtain, { enabled: () => true, sleep: instant }).run('white', () => {});
    expect(curtain.dataset.color).toBe('white');
  });

  it('ふつうの切り替えは、すぐ閉じてすぐ開く', async () => {
    const waits: number[] = [];
    await createTransition(fakeCurtain([]), { enabled: () => true, sleep: async ms => void waits.push(ms) }).run('black', () => {});
    expect(waits).toEqual([FADE_OUT_MS, FADE_IN_MS]);
  });

  it('ゆっくりの白は、時間をかけて白くし、真っ白のまま少し止めてから入れ替える', async () => {
    const log: string[] = [];
    const waits: number[] = [];
    const curtain = fakeCurtain(log);
    const t = createTransition(curtain, { enabled: () => true, sleep: async ms => void waits.push(ms) });
    await t.run('slow-white', () => log.push(`入れ替え（幕は${curtain.dataset.speed === 'slow' ? 'ゆっくり' : 'ふつう'}）`));
    expect(log).toEqual(['幕を出す', '入れ替え（幕はゆっくり）', '幕を下げる']);
    expect(curtain.dataset.color).toBe('white');
    expect(waits).toEqual([SLOW_FADE_OUT_MS, WHITE_HOLD_MS, FADE_IN_MS]);
    expect(SLOW_FADE_OUT_MS).toBeGreaterThanOrEqual(1000);
    expect(SLOW_FADE_OUT_MS).toBeLessThanOrEqual(2000);
    expect(WHITE_HOLD_MS).toBe(500);
  });

  it('ゆっくりの白のあとの切り替えは、ふつうの速さに戻る', async () => {
    const waits: number[] = [];
    const curtain = fakeCurtain([]);
    const t = createTransition(curtain, { enabled: () => true, sleep: async ms => void waits.push(ms) });
    await t.run('slow-white', () => {});
    waits.length = 0;
    await t.run('black', () => {});
    expect(curtain.dataset.speed).not.toBe('slow');
    expect(waits).toEqual([FADE_OUT_MS, FADE_IN_MS]);
  });

  it('演出を切っていると、幕を出さずにすぐ入れ替える', async () => {
    const log: string[] = [];
    const t = createTransition(fakeCurtain(log), { enabled: () => false, sleep: instant });
    const done = t.run('black', () => log.push('入れ替え'));
    expect(log).toEqual(['入れ替え']);
    await done;
    expect(log).toEqual(['入れ替え']);
  });

  it('フェードしない切り替え（none）も、すぐ入れ替える', () => {
    const log: string[] = [];
    void createTransition(fakeCurtain(log), { enabled: () => true, sleep: instant }).run('none', () => log.push('入れ替え'));
    expect(log).toEqual(['入れ替え']);
  });

  it('切り替えている間は busy になり、終わると戻る（そのあいだのボタンの二度押しを防ぐ）', async () => {
    let release!: () => void;
    const t = createTransition(fakeCurtain([]), { enabled: () => true, sleep: () => new Promise<void>(r => (release = r)) });
    const done = t.run('black', () => {});
    expect(t.busy).toBe(true);
    const tick = () => new Promise(r => setTimeout(r, 0));
    await tick();
    release(); // 幕が閉じた
    await tick();
    expect(t.busy).toBe(true);
    release(); // 幕が開いた
    await done;
    expect(t.busy).toBe(false);
  });

  it('続けて呼ぶと、前の切り替えが終わってから次を始める', async () => {
    const log: string[] = [];
    const t = createTransition(fakeCurtain(log), { enabled: () => true, sleep: instant });
    await Promise.all([t.run('black', () => log.push('1つめ')), t.run('black', () => log.push('2つめ'))]);
    expect(log).toEqual(['幕を出す', '1つめ', '幕を下げる', '幕を出す', '2つめ', '幕を下げる']);
  });
});
