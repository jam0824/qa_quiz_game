// 敵の絵の filter：iPad・iPhone の WebKit（iPad の Chrome も中身は WebKit）で、攻撃が当たったときの白（.enemy.hit）が外れずに残った（2026-12-21、ユーザー）。
// 待機の揺れで動いている敵の絵は合成レイヤーになり、filter を Core Animation が描く。WebKit は filter が drop-shadow だけに戻ると、
// 前に載せた色のフィルター（brightness・saturate）を外さない（PlatformCAFiltersCocoa.mm の setFiltersOnLayer）。
// Windows のブラウザでは起きないので、CSS の形で見張る
import { describe, it, expect } from 'vitest';

// Vitest は CSS を空の文字として読み込む（?raw でも）ので、Node の fs で読む。@types/node は入れていないので、使う形だけ書く
type Fs = { readFileSync(path: URL, encoding: 'utf8'): string };
const fs = (globalThis as unknown as { process: { getBuiltinModule(id: 'node:fs'): Fs } }).process.getBuiltinModule('node:fs');
// style.css から注釈（/* … */）を除いたもの
const css = fs.readFileSync(new URL('./style.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** 選択子がちょうど sel の規則にある filter の値（無ければ null） */
function filterOf(sel: string): string | null {
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (m[1].trim() !== sel) continue;
    const f = /(?:^|;)\s*filter\s*:\s*([^;]+)/.exec(m[2]);
    if (f) return f[1].trim();
  }
  return null;
}

/** drop-shadow(…) だけを並べた値か（中の rgba(…) のかっこも含めて読む） */
const shadowOnly = (v: string) => /^(?:drop-shadow\((?:[^()]|\([^()]*\))*\)\s*)+$/.test(v.trim());

describe('敵の絵の filter（WebKit で、当たったときの白が残らないように）', () => {
  it('ふだんも当たったときも、影（drop-shadow）のほかに色のフィルターを持つ', () => {
    for (const sel of ['.enemy', '.enemy.hit']) {
      const v = filterOf(sel);
      expect(v, sel).not.toBeNull();
      expect(v, sel).toContain('drop-shadow');
      expect(shadowOnly(v!), `${sel}: ${v}`).toBe(false);
    }
  });

  it('読み方の確かめ：drop-shadow だけの値は見分け、色のフィルターが混ざった値は見分けない', () => {
    expect(shadowOnly('drop-shadow(0 6px 8px rgba(0, 0, 0, .22))')).toBe(true);
    expect(shadowOnly('drop-shadow(0 0 2px #fff) drop-shadow(0 6px 8px rgba(0, 0, 0, .22))')).toBe(true);
    expect(shadowOnly('brightness(1) drop-shadow(0 6px 8px rgba(0, 0, 0, .22))')).toBe(false);
    expect(shadowOnly('brightness(3) saturate(0) drop-shadow(0 6px 8px rgba(0, 0, 0, .22))')).toBe(false);
  });
});
