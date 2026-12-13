// ギルド名簿：ほかの転生者と自分を、タブごとの決まりで並べる
import type { Rank } from './progress';

/**
 * dungeon は地下迷宮の踏破の記録（誓約の数と、迷宮の主を倒した問題数）。踏破していなければ無い。
 * abyss は奈落の大迷宮で倒したいちばん深い階と、そこに初めて着いた時刻（ミリ秒）。潜っていなければ無い
 */
export type Member = {
  name: string; rank: Rank; points: number; cards: number; me: boolean;
  dungeon?: { vows: number; lordQ: number };
  abyss?: { best: number; at: number };
};
/** 貢献度／カードの収集率／殿堂入り（カードを全部集めた人）／地下迷宮の踏破／奈落の大迷宮の深さ */
export type RosterTab = 'points' | 'cards' | 'fame' | 'dungeon' | 'abyss';

/**
 * ほかの転生者の地下迷宮の踏破の記録（入口の石碑と名簿の「迷宮」に出す）。上位の人ほど誓約が多い。
 * いちばん上でも誓約は4つ：5つ全部立てて踏破すれば、プレイヤーが一番になれる（慣れた人が潜り直す目標にする。2026-12-08）
 */
const DUNGEON: Record<string, { vows: number; lordQ: number }> = {
  'りん': { vows: 4, lordQ: 5 }, 'デシジョン姫': { vows: 3, lordQ: 4 }, '大田': { vows: 2, lordQ: 6 }, 'ウサコ': { vows: 3, lordQ: 7 },
  'リグレ職人': { vows: 1, lordQ: 5 }, 'きゅん': { vows: 0, lordQ: 7 }, '探索の旅人': { vows: 1, lordQ: 8 }, '境界値マニア': { vows: 0, lordQ: 9 },
};

/**
 * ほかの転生者の奈落の大迷宮の記録（奈落の石碑と名簿の「奈落」に出す）。10階の迷宮を踏破した人だけが潜っている。
 * いちばん深くても34階：慣れた人（試算で倒れる階の中央値が39階）なら抜ける。着いた時刻はみな11月（同じ階なら先に着いた NPC が上）
 */
const ABYSS: Record<string, number> = {
  'りん': 34, 'デシジョン姫': 27, 'ウサコ': 22, '大田': 18, 'リグレ職人': 15, '探索の旅人': 13, '境界値マニア': 12, 'きゅん': 11,
};
const ABYSS_AT = new Date(2026, 10, 20).getTime();

// ほかの転生者の決まった顔ぶれ（NPC）。記録の置き場から取った本物の転生者は、画面の側でこれに足す（rosterView.ts の others）。
// 決まった顔ぶれには、カードを全部集めた人を入れない：殿堂入りの一番乗りを、プレイヤーが狙えるようにする。
// Sランクも置かない（届かない相手がいると離れてしまうため）。一番上の A でも S の昇格試験（4500）の手前にする。
// 20人にして、名簿は上位10人だけを出す（はじめのうちは、自分は上位10人の外に出る）。C より上は6人だけで、ほかは D 以下
export const OTHERS: Member[] = ([
  ['りん', 'A', 4380, 88], ['デシジョン姫', 'A', 3960, 70], ['大田', 'B', 3650, 52], ['ウサコ', 'B', 3410, 74],
  ['リグレ職人', 'B', 3260, 45], ['きゅん', 'C', 2840, 38],
  ['境界値マニア', 'D', 2230, 31], ['探索の旅人', 'D', 1940, 34], ['名無しの転生者', 'D', 1620, 20], ['ペアワイズ', 'D', 1380, 24], ['静的解析おじさん', 'D', 1090, 17],
  ['ぽんず', 'E', 870, 15], ['みかん', 'E', 640, 9], ['はじめてのQA', 'E', 540, 11], ['夜勤のQA', 'E', 360, 7], ['チェックリスト係', 'E', 210, 6],
  ['ログ読み', 'F', 90, 4], ['見習いテスター', 'F', 60, 3], ['転生したて', 'F', 40, 2], ['ひよこ', 'F', 20, 1],
] as const).map(([name, rank, points, cards], i) => ({
  name, rank, points, cards, me: false,
  ...(DUNGEON[name] ? { dungeon: DUNGEON[name] } : {}),
  ...(ABYSS[name] ? { abyss: { best: ABYSS[name], at: ABYSS_AT + i * 3_600_000 } } : {}),
}));

/**
 * タブに載せる人を、上から順に返す。total はカードの総数。
 * - 貢献度：全員を貢献度の高い順
 * - 収集率：全部集めた人は殿堂入りへ移すので載せない。ただし自分は全部集めても残し、一番上に置く
 * - 殿堂入り：全部集めた人を貢献度の高い順。自分が全部集めていたら、一番上に置く
 */
export function rosterRows(tab: RosterTab, others: Member[], me: Member, total: number): Member[] {
  const done = me.cards >= total;
  // 同じ値なら、ほかの転生者を先に出す（自分が並んだだけで抜いたように見せない）
  const meLast = (a: Member, b: Member) => Number(a.me) - Number(b.me);
  if (tab === 'fame') {
    const fame = others.filter(o => o.cards >= total).sort((a, b) => b.points - a.points);
    return done ? [me, ...fame] : fame;
  }
  if (tab === 'points') return [...others, me].sort((a, b) => b.points - a.points || meLast(a, b));
  // 奈落：潜った人だけを、深い順、同じ階なら先に着いた順（踏破しなくても載る。ほとんどの人は途中で倒れるため）
  if (tab === 'abyss') {
    return [...others, me].filter(m => m.abyss).sort((a, b) => b.abyss!.best - a.abyss!.best || a.abyss!.at - b.abyss!.at || meLast(a, b));
  }
  // 迷宮：踏破した人だけを、誓約の多い順、同じなら迷宮の主を倒した問題数の少ない順
  if (tab === 'dungeon') {
    return [...others, me].filter(m => m.dungeon).sort((a, b) => b.dungeon!.vows - a.dungeon!.vows || a.dungeon!.lordQ - b.dungeon!.lordQ || meLast(a, b));
  }
  const rest = others.filter(o => o.cards < total).sort((a, b) => b.cards - a.cards || b.points - a.points);
  if (done) return [me, ...rest];
  return [...rest, me].sort((a, b) => b.cards - a.cards || b.points - a.points || meLast(a, b));
}

/**
 * 名簿に出す行：上位 limit 人と、自分がその外にいるときだけ自分の行（no は本当の順位）。
 * gap は、上位と自分のあいだに人がいて、区切り（⋮）を出すとき（11位ちょうどなら出さない）
 */
export const rosterTop = (rows: Member[], limit: number) => topWithMe(rows, limit, m => m.me);

/** 上位 limit 人と、その外にいる自分の行（rosterTop と闘技場のランキングで使う） */
export function topWithMe<T>(rows: T[], limit: number, isMe: (x: T) => boolean): { top: { no: number; member: T }[]; me?: { no: number; member: T }; gap?: boolean } {
  const ranked = rows.map((member, i) => ({ no: i + 1, member }));
  const mine = ranked.find(x => isMe(x.member));
  return { top: ranked.slice(0, limit), ...(mine && mine.no > limit ? { me: mine, gap: mine.no > limit + 1 } : {}) };
}
