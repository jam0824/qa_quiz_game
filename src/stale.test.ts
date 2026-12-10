import { describe, it, expect, vi } from 'vitest';
import { isGameStateKey, watchStale } from './stale';

/** window の代わり：addEventListener で受けた関数を、名前ごとに持っておく */
function fakeWindow() {
  const listeners = new Map<string, ((e: Event) => void)[]>();
  return {
    addEventListener(type: string, fn: (e: Event) => void) {
      listeners.set(type, [...(listeners.get(type) ?? []), fn]);
    },
    fire: (type: string, e: object) => listeners.get(type)?.forEach(fn => fn(e as Event)),
  };
}

describe('古いページで記録を上書きしない', () => {
  it('遊びの状態を持つ置き場（記録・連戦の途中・大会の途中）だけを見張る', () => {
    expect(isGameStateKey('qa-isekai-quest/save')).toBe(true);
    expect(isGameStateKey('qa-isekai-quest/journey')).toBe(true);
    expect(isGameStateKey('qa-isekai-quest/arena-match')).toBe(true);
    // 全部消された（localStorage.clear）ときは key が null
    expect(isGameStateKey(null)).toBe(true);
    // 音・演出の設定や、台詞の出た順は、ほかのタブで変わっても遊びの記録は壊れない
    expect(isGameStateKey('qa-isekai-quest/fx')).toBe(false);
    expect(isGameStateKey('qa-isekai-quest/audio')).toBe(false);
    expect(isGameStateKey('qa-isekai-quest/lines')).toBe(false);
    expect(isGameStateKey('other-app/save')).toBe(false);
  });

  it('ほかのタブが記録を書きかえたら、読み込み直す（手元の古い記録で上書きしないように）', () => {
    const w = fakeWindow();
    const reload = vi.fn();
    watchStale(w, reload);
    w.fire('storage', { key: 'qa-isekai-quest/fx' });
    expect(reload).not.toHaveBeenCalled();
    w.fire('storage', { key: 'qa-isekai-quest/save' });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('ブラウザの「戻る」で古いページがそのまま戻ってきたら、読み込み直す', () => {
    const w = fakeWindow();
    const reload = vi.fn();
    watchStale(w, reload);
    // ふつうに開いたとき（persisted でない）は何もしない
    w.fire('pageshow', { persisted: false });
    expect(reload).not.toHaveBeenCalled();
    w.fire('pageshow', { persisted: true });
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
