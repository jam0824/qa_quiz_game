// 種から決まる乱数と、混ぜ方。ゲーム（闘技場の席と問題の並び・戦闘の選択肢・迷宮の試算）と Worker（ゴーストの席）で同じものを使う。
// 同じ種から同じ並びが出ることに頼っている所がある（闘技場の大会は種から組み直す）ので、ここの式は変えない

/** 種から決まる乱数（mulberry32）。同じ種なら同じ並びの数を返す */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 混ぜた写しを返す（元の配列は変えない）。後ろから順に、前のどれかと入れ替える */
export function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
