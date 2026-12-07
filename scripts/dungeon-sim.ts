// 地下迷宮の試算を表で出す。使い方: node scripts/run-ts.mjs scripts/dungeon-sim.ts [回数]
import { PLAYERS, summarize, type Variant } from '../src/dungeonSim';

const runs = Number(process.argv[3] ?? 2000);
const pct = (x: number) => `${Math.round(x * 100)}%`;
const n1 = (x: number) => (Number.isNaN(x) ? '-' : x.toFixed(1));
// 比べたい決まりがあれば、ここに足す（例：['敵の攻撃 10+2×階', { attack: f => 10 + 2 * f }]）
const VARIANTS: [string, Variant][] = [['今の決まり', {}]];
for (const [label, v] of VARIANTS) {
  console.log(`\n■ ${label}（${runs}回ずつ）`);
  console.log('遊び手 | 踏破 | 主まで | 戦い | 主の前HP | 主の問題数 | 踏破時のHP | 遺物 | 倒れた階');
  for (const p of PLAYERS) {
    const s = summarize(p, runs, 1, v);
    const fell = Object.entries(s.fellAt).map(([f, n]) => `${f}階${pct(n / runs)}`).join(' ');
    console.log([s.player, pct(s.clearRate), pct(s.reachLordRate), n1(s.battles), `${n1(s.lordStartHp)}/${n1(s.lordStartMax)}`, n1(s.lordQuestions), n1(s.hpLeft), n1(s.relics), fell].join(' | '));
  }
}
