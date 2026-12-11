// 深い迷宮（50階。10階ごとに主）の試算を表で出す。使い方: node scripts/run-ts.mjs scripts/abyss-sim.ts [回数]
import { PLAYERS, summarize, type Variant } from '../src/dungeonSim';

const runs = Number(process.argv[3] ?? 500);
const pct = (x: number) => `${Math.round(x * 100)}%`;
const n1 = (x: number) => (Number.isNaN(x) ? '-' : x.toFixed(1));
// 比べたい強さの式があれば、ここに足す（例：['主の攻撃 25+階/2', { abyss: true, enemy: (f, lord) => (lord ? { hp: 110 + 5 * (f - 10), attack: 25 + f / 2 } : { hp: 30 + 5 * f, attack: 10 + f }) }]）
const VARIANTS: [string, Variant][] = [
  ['今の決まり', { abyss: true }],
];
for (const [label, v] of VARIANTS) {
  console.log(`\n■ ${label}（${runs}回ずつ）`);
  console.log('遊び手 | 踏破 | 倒れた階の中央値 | 主にたどり着く（倒す） 10 / 20 / 30 / 40 / 50 | 主の問題数 | 答えた数 | 貢献度 | 預かりの最大 | 遺物');
  for (const p of PLAYERS) {
    const s = summarize(p, runs, 1, v);
    const lords = s.lords.map(l => `${pct(l.reach)}(${pct(l.win)})`).join(' / ');
    const lq = s.lords.map(l => n1(l.questions)).join('/');
    const depth = Number.isFinite(s.medianDepth) ? `${s.medianDepth}階` : '踏破';
    console.log([s.player, pct(s.clearRate), depth, lords, lq, n1(s.questions), Math.round(s.points), `${Math.round(s.peakMoney)}G`, n1(s.relics)].join(' | '));
  }
}
