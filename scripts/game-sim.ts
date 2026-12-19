// ゲーム全体の試算を表で出す。使い方: node scripts/run-ts.mjs scripts/game-sim.ts [回数] [遊び手の名前,…] [答える数の上限] [昇格に要るボスの数を変える]
// 例: node scripts/run-ts.mjs scripts/game-sim.ts 40 7割,9割 8000
// 例: node scripts/run-ts.mjs scripts/game-sim.ts 30 7割 8000 D:4,C:5,B:6 （2026-12-15 より前の決まり：上級を D→C で2体まとめて求める）
// 例: node scripts/run-ts.mjs scripts/game-sim.ts 30 7割 8000 - firstaid:28,snapshot:16 （束の出やすさを変えて試す。- は昇格の条件を変えない）
// 例: node scripts/run-ts.mjs scripts/game-sim.ts 30 7割 8000 - - between （応急手当を敵と敵のあいだだけで使う、12-19 より前の決まりで試す）
import { FIRST_AID_AT, SIM_PLAYERS, summarizeGame } from '../src/gameSim';
import { seededRng } from '../src/shared/rng';
import { EXAM_BOSSES, type Rank } from '../src/progress';
import { REGIONS } from '../src/content';
import { ITEMS, ITEM_IDS, type ItemId } from '../src/items';
// 束の出やすさを変えて試す（例：firstaid:28,snapshot:16）
const weights: Partial<Record<ItemId, number>> = Object.fromEntries((process.argv[7] ?? '').split(',').filter(x => x && x !== '-').map(kv => { const [k, v] = kv.split(':'); return [k, Number(v)]; }));

const firstAidInBattle = process.argv[8] !== 'between';
const runs = Number(process.argv[3] ?? 30);
const names = (process.argv[4] ?? '7割').split(',');
const max = Number(process.argv[5] ?? 8000);
// 試しに昇格の条件を変える（ゲームの決まりの表をこの実行の中だけ書きかえる）
for (const kv of (process.argv[6] ?? '').split(',').filter(x => x && x !== '-')) {
  const [k, v] = kv.split(':');
  EXAM_BOSSES[k as Rank] = Number(v);
}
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
  const s = summarizeGame(p, runs, max, make, 1, weights, firstAidInBattle);
  console.log(`\n■ ${name}（${runs}回、上限 ${max}問。正答率 ${Math.round(s.accuracy * 100)}%、${((Date.now() - t) / 1000).toFixed(0)}秒）`);
  console.log(`昇格に要る本筋のボス：${(['E', 'D', 'C', 'B', 'A'] as const).map(k => `${k}→${k === 'A' ? 'S' : String.fromCharCode(k.charCodeAt(0) - 1)} ${EXAM_BOSSES[k]}`).join('・')}`);
  console.log('数は「中央値（10%〜90%）」。届いた割合が100%でなければ後ろに出す');
  console.log(`束の出やすさ：${ITEM_IDS.map(id => `${ITEMS[id].name} ${weights[id] ?? ITEMS[id].weight}`).join('・')}`);
  const midTool = (k: 'firstaid' | 'snapshot' | 'firstaidInBattle') => [...s.runs.map(r => r.tools[k])].sort((a, b) => a - b)[Math.floor(s.runs.length / 2)];
  console.log(`応急手当：${firstAidInBattle ? '連戦の戦いの中でも' : '敵と敵のあいだだけ'}、HP ${FIRST_AID_AT} 以下で使う`);
  console.log(`使った数（中央値）：応急手当 ${midTool('firstaid')}（うち戦いの中 ${midTool('firstaidInBattle')}）・スナップショット ${midTool('snapshot')}`);
  console.log('ランク | 上がったときに答えていた数 | カードの枚数');
  for (const k of ['E', 'D', 'C', 'B', 'A', 'S'] as const) console.log(`${k} | ${fmt(s.rankAt[k])} | ${fmt(s.cardsAtRank[k])}`);
  // そのランクにいた問題数（回ごとに、次のランクに上がった数との差をとった中央値）
  const ranks = ['E', 'D', 'C', 'B', 'A', 'S'] as const;
  const stay = ranks.slice(0, -1).map((k, i) => {
    const d = s.runs.map(r => (r.rankAt[k] !== undefined && r.rankAt[ranks[i + 1]] !== undefined ? r.rankAt[ranks[i + 1]]! - r.rankAt[k]! : null)).filter((x): x is number => x !== null).sort((a, b) => a - b);
    return `${k} ${d.length ? d[Math.floor(d.length / 2)] : '-'}`;
  });
  console.log(`そのランクにいた問題数：${stay.join('・')}`);
  // 地域ごとの、ボスを初めて倒すまで（中央値。勝率は全部の回を合わせた、ボスに挑んだうち勝った割合）
  console.log('地域（ボスを初めて倒すまで） | 出発 | 続きから | クエストで負け（1〜4体目） | ボスの前で帰った | ボスに挑んだ | ボスの勝率 | この地域で答えた数 | 倒したときの全体の数');
  const midOf = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : '-');
  for (const g of ['basic', 'agile', 'mgmt', 'design', 'tech', 'auto', 'ai', 'domain', 'terms', 'final'] as const) {
    const logs = s.runs.map(r => r.regions[g]).filter((x): x is NonNullable<typeof x> => !!x && x.runs > 0);
    if (!logs.length) continue;
    const label = g === 'final' ? '最後のルートコーズ' : `${REGIONS.find(r => r.genre === g)!.label}（${REGIONS.find(r => r.genre === g)!.level}）`;
    const lost = [0, 1, 2, 3].map(i => midOf(logs.map(l => l.questLost[i]))).join('/');
    const tries = logs.reduce((n, l) => n + l.bossTries, 0);
    const wins = logs.filter(l => l.wonAt !== null).length;
    console.log(`${label} | ${midOf(logs.map(l => l.runs))} | ${midOf(logs.map(l => l.resumed))} | ${lost} | ${midOf(logs.map(l => l.wentHome))} | ${midOf(logs.map(l => l.bossTries))} | ${tries ? Math.round((wins / tries) * 100) : '-'}% | ${midOf(logs.map(l => l.questions))} | ${midOf(logs.filter(l => l.wonAt !== null).map(l => l.wonAt!))}`);
  }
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
