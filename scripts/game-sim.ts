// ゲーム全体の試算を表で出す。使い方: node scripts/run-ts.mjs scripts/game-sim.ts [回数] [遊び手の名前,…] [答える数の上限]
// 例: node scripts/run-ts.mjs scripts/game-sim.ts 40 7割,9割 8000
import { SIM_PLAYERS, summarizeGame } from '../src/gameSim';
import { seededRng } from '../src/shared/rng';

const runs = Number(process.argv[3] ?? 30);
const names = (process.argv[4] ?? '7割').split(',');
const max = Number(process.argv[5] ?? 8000);
// ゲームの中で Math.random を使う所（問題の並び替えなど）も、回ごとに同じになるよう種から作る
const make = (seed: number) => {
  const rng = seededRng(seed);
  Math.random = rng;
  return rng;
};
type Q = { p10: number; mid: number; p90: number; reached: number } | null;
const fmt = (x: Q) => (x ? `${x.mid}（${x.p10}〜${x.p90}）${x.reached < 1 ? ` ${Math.round(x.reached * 100)}%` : ''}` : '届かず');

for (const name of names) {
  const p = SIM_PLAYERS.find(x => x.name === name);
  if (!p) throw new Error(`遊び手が無い：${name}`);
  const t = Date.now();
  const s = summarizeGame(p, runs, max, make);
  console.log(`\n■ ${name}（${runs}回、上限 ${max}問。正答率 ${Math.round(s.accuracy * 100)}%、${((Date.now() - t) / 1000).toFixed(0)}秒）`);
  console.log('数は「中央値（10%〜90%）」。届いた割合が100%でなければ後ろに出す');
  console.log('ランク | 上がったときに答えていた数 | カードの枚数');
  for (const k of ['E', 'D', 'C', 'B', 'A', 'S'] as const) console.log(`${k} | ${fmt(s.rankAt[k])} | ${fmt(s.cardsAtRank[k])}`);
  console.log(`最後のルートコーズ | ${fmt(s.finalAt)}`);
  console.log(`正解のカード39枚 | ${fmt(s.allAnswerAt)}`);
  console.log(`知恵の半月（50%） | ${fmt(s.halfMoonAt)}`);
  console.log(`満ちる知恵の泉 | ${fmt(s.fountainAt)}`);
  console.log(`119枚 | ${fmt(s.completeAt)}`);
  // 届かなかった回で、最後まで残ったカード
  const miss = new Map<string, number>();
  for (const r of s.runs) for (const m of r.missing) miss.set(m, (miss.get(m) ?? 0) + 1);
  if (miss.size) console.log(`残ったカード（回数）：${[...miss].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([n, c]) => `${n} ${c}`).join('・')}`);
  const last = new Map<string, number>();
  for (const r of s.runs) if (r.completeAt !== null) for (const n of r.lastCards) last.set(n, (last.get(n) ?? 0) + 1);
  if (last.size) console.log(`最後にそろった5枚に入った回数：${[...last].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([n, c]) => `${n} ${c}`).join('・')}`);
  // 500問ごとの、カードの枚数と習得率（中央値）
  const marks = [300, 400, 500, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 6000];
  const mid = (xs: number[]) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  console.log('答えた数 | カード | 習得率 | 所持金 | 買った手がかり | 貢献度 | そこまでの正答率 | ランク');
  for (const m of marks) {
    const pts = s.runs.map(r => r.timeline.find(x => x.answered === m)).filter(x => x);
    if (pts.length < s.runs.length / 2) break;
    const ranks = new Map<string, number>();
    for (const x of pts) ranks.set(x!.rank, (ranks.get(x!.rank) ?? 0) + 1);
    console.log(`${m} | ${mid(pts.map(x => x!.cards))} | ${Math.round(mid(pts.map(x => x!.mastery)) * 100)}% | ${mid(pts.map(x => x!.money))}G | ${mid(pts.map(x => x!.clues))} | ${mid(pts.map(x => x!.points))} | ${Math.round(mid(pts.map(x => x!.accuracy)) * 100)}% | ${[...ranks].map(([k, n]) => `${k}${n}`).join(' ')}`);
  }
}
