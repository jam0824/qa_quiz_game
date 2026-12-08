// 手元の Worker（npm run dev）に、試しの転生者の記録を送る。名簿・石碑・闘技場のゴーストを手元で確かめるため。
// 使い方：worker で npm run dev を動かしたまま、node scripts/seed-local.mjs [Worker の URL]
const api = process.argv[2] ?? 'http://127.0.0.1:8799';

const genres = ['basic', 'mgmt', 'design', 'tech', 'auto', 'agile', 'ai', 'domain', 'terms'];
/** 正答率 rate で、ジャンルごとに answered 問ずつ答えた記録 */
const stats = (answered, rate) => Object.fromEntries(genres.map((g, i) => [g, [answered, Math.round(answered * Math.min(0.95, rate + ((i % 3) - 1) * 0.04))]]));

// [名前, ランク, 貢献度, カード, 迷宮（誓約・主の問題数）, 闘技場の組, 正答率, 速さの割合]
const people = [
  ['ベテランQA', 'S', 6200, 110, [5, 3], 'system', 0.86, 0.3],
  ['探索テスト勢', 'S', 5400, 96, [4, 4], 'integration', 0.8, 0.35],
  ['境界の番人', 'A', 4300, 70, [2, 6], 'unit', 0.74, 0.4],
  ['のんびり検証', 'A', 4100, 64, null, 'unit', 0.68, 0.5],
  ['テストの鬼', 'S', 4800, 88, [3, 5], 'unit', 0.78, 0.33],
  ['シフトレフト', 'S', 4700, 75, [1, 7], 'unit', 0.76, 0.38],
  ['見習い二号', 'D', 1300, 18, null, null, 0.66, 0],
  ['バカ', 'C', 2600, 30, null, null, 0.7, 0],
];

let n = 0;
for (const [name, rank, points, cards, dungeon, league, rate, pace] of people) {
  n++;
  const body = {
    ver: 1,
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    secret: n.toString(16).padStart(64, '0'),
    name, rank, points, cards,
    stats: stats(league ? 60 : 25, rate),
    ...(dungeon ? { dungeon: { vows: dungeon[0], lordQ: dungeon[1] } } : {}),
    ...(league ? { arena: { league, wearing: rank === 'S' ? 'first-win' : null, seenOk: [], seenNg: [], pace: { choice: [20, 20 * pace], ox: [8, 8 * pace * 0.8] } } } : {}),
  };
  const res = await fetch(`${api}/me`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) });
  console.log(name, res.status, await res.text());
}
