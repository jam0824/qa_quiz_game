// ギルド名簿：ほかの転生者と自分を、タブごとの決まりで並べる
import type { Rank } from './progress';

export type Member = { name: string; rank: Rank; points: number; cards: number; me: boolean };
/** 貢献度／カードの収集率／殿堂入り（カードを全部集めた人） */
export type RosterTab = 'points' | 'cards' | 'fame';

// ほかの転生者（いまは決まった顔ぶれ。記録の保存先ができたら差し替える）。
// 決まった顔ぶれには、カードを全部集めた人を入れない：殿堂入りの一番乗りを、プレイヤーが狙えるようにする。
// Sランクも置かない（届かない相手がいると離れてしまうため）。一番上の A でも S の昇格試験（11000）の手前にする
export const OTHERS: Member[] = ([
  ['りん', 'A', 10720, 88], ['デシジョン姫', 'A', 10180, 70], ['太田', 'B', 9350, 52], ['ウサコ', 'B', 8620, 74],
  ['リグレ職人', 'B', 8140, 45], ['きゅん', 'C', 6900, 38], ['名無しの転生者', 'D', 3200, 20], ['はじめてのQA', 'E', 620, 11], ['見習いテスター', 'F', 60, 3],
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
