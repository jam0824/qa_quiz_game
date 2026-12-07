// ギルド名簿：ほかの転生者と自分を、タブごとの決まりで並べる
import type { Rank } from './progress';

export type Member = { name: string; rank: Rank; points: number; cards: number; me: boolean };
/** 貢献度／カードの収集率／殿堂入り（カードを全部集めた人） */
export type RosterTab = 'points' | 'cards' | 'fame';

// ほかの転生者（いまは決まった顔ぶれ。記録の保存先ができたら差し替える）。
// 決まった顔ぶれには、カードを全部集めた人を入れない：殿堂入りの一番乗りを、プレイヤーが狙えるようにする。
// Sランクも置かない（届かない相手がいると離れてしまうため）。一番上の A でも S の昇格試験（4500）の手前にする。
// 20人にして、名簿は上位10人だけを出す（はじめのうちは、自分は上位10人の外に出る）。C より上は6人だけで、ほかは D 以下
export const OTHERS: Member[] = ([
  ['りん', 'A', 4380, 88], ['デシジョン姫', 'A', 3960, 70], ['太田', 'B', 3650, 52], ['ウサコ', 'B', 3410, 74],
  ['リグレ職人', 'B', 3260, 45], ['きゅん', 'C', 2840, 38],
  ['境界値マニア', 'D', 2230, 31], ['探索の旅人', 'D', 1940, 34], ['名無しの転生者', 'D', 1620, 20], ['ペアワイズ', 'D', 1380, 24], ['静的解析おじさん', 'D', 1090, 17],
  ['ぽんず', 'E', 870, 15], ['みかん', 'E', 640, 9], ['はじめてのQA', 'E', 540, 11], ['夜勤のQA', 'E', 360, 7], ['チェックリスト係', 'E', 210, 6],
  ['ログ読み', 'F', 90, 4], ['見習いテスター', 'F', 60, 3], ['転生したて', 'F', 40, 2], ['ひよこ', 'F', 20, 1],
] as const).map(([name, rank, points, cards]) => ({ name, rank, points, cards, me: false }));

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
  const rest = others.filter(o => o.cards < total).sort((a, b) => b.cards - a.cards || b.points - a.points);
  if (done) return [me, ...rest];
  return [...rest, me].sort((a, b) => b.cards - a.cards || b.points - a.points || meLast(a, b));
}

/**
 * 名簿に出す行：上位 limit 人と、自分がその外にいるときだけ自分の行（no は本当の順位）。
 * gap は、上位と自分のあいだに人がいて、区切り（⋮）を出すとき（11位ちょうどなら出さない）
 */
export function rosterTop(rows: Member[], limit: number): { top: { no: number; member: Member }[]; me?: { no: number; member: Member }; gap?: boolean } {
  const ranked = rows.map((member, i) => ({ no: i + 1, member }));
  const mine = ranked.find(x => x.member.me);
  return { top: ranked.slice(0, limit), ...(mine && mine.no > limit ? { me: mine, gap: mine.no > limit + 1 } : {}) };
}
