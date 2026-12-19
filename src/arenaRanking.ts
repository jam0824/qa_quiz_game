// 闘技場のランキング：組ごとに、その組で出した決勝の最高点を並べる（2026-12-13 決めた。docs/decisions.md の「闘技場」）。
// 載るのは、いまその組か、それより上の組にいる人。上がった人は「昇格」として残し、下へ落ちた人は外す（戻れば前の最高点で載り直す）
import { LEAGUES, LEAGUE_IDS, contestant, type ArenaRecord, type LeagueId } from './arena';
import type { TitleId } from './arenaTitles';

/** ランキングに並べる1人（NPC・本物の転生者・自分） */
export type Ranker = {
  name: string;
  /** いまの組 */
  league: LeagueId;
  wearing: TitleId | null;
  bestBy: ArenaRecord['bestBy'];
  me: boolean;
};
export type RankingRow = { ranker: Ranker; points: number; at: number; promoted: boolean };

/**
 * NPC の決まった最高点：その組の席の顔ぶれで大会を400回組んだときの、決勝の点のいちばん高い値（2026-12-13 に arena.ts の npcAnswer で数えた）。
 * どの組のいちばん上も、決勝の全問を制限時間の4分の1で正解すれば抜ける（arenaRanking.test.ts）
 */
export const NPC_BESTS: Record<LeagueId, Record<string, number>> = {
  unit: {
    'ペアワイズ': 742, 'みかん': 723, '静的解析おじさん': 714, '夜勤のQA': 693, '見習いテスター': 690, 'ぽんず': 684,
    'チェックリスト係': 679, 'はじめてのQA': 649, '転生したて': 644, 'ひよこ': 616, 'ログ読み': 588,
  },
  integration: {
    'ウサコ': 753, '大田': 739, '境界値マニア': 730, 'リグレ職人': 727, '名無しの転生者': 723, 'きゅん': 720,
    '探索の旅人': 719, 'ペアワイズ': 719, '静的解析おじさん': 681,
  },
  system: {
    'AIが言うなら正しい': 763, 'テストはあとでいっか': 762, 'りん': 745, 'デシジョン姫': 742, '確認したつもり': 738,
    '実機は使っていません': 728, '言葉がそろっていない': 724, '自動化すれば全部解決': 720, 'ベロシティを上げろ': 709, '大田': 708,
    '計画は頭の中': 706, 'テストベースはどこ': 706, 'リグレ職人': 699, '性能はリリース後に': 654, 'ウサコ': 597,
  },
};
/** NPC が最高点を出した時刻（リリースの前）。同じ点なら NPC が上になる */
const NPC_AT = new Date(2026, 10, 20).getTime();

const order = (l: LeagueId) => LEAGUE_IDS.indexOf(l);

/** 組 league のランキング：その組の最高点があり、いまその組以上にいる人を、点の高い順・同じなら先に出した順で */
export function rankingRows(league: LeagueId, others: Ranker[], me: Ranker | null): RankingRow[] {
  const npcs: RankingRow[] = LEAGUES[league].seats.map(id => {
    const name = contestant(id).name;
    return { ranker: { name, league, wearing: null, bestBy: {}, me: false }, points: NPC_BESTS[league][name], at: NPC_AT, promoted: false };
  });
  const people = [...others, ...(me ? [me] : [])].flatMap(r => {
    const best = r.bestBy[league];
    return best && order(r.league) >= order(league) ? [{ ranker: r, points: best.points, at: best.at, promoted: order(r.league) > order(league) }] : [];
  });
  // 点も時刻も同じなら、自分を後にする（並んだだけで抜いたように見せない）
  return [...npcs, ...people].sort((a, b) => b.points - a.points || a.at - b.at || Number(a.ranker.me) - Number(b.ranker.me));
}

/** 自分が組 league のランキングに載っていないときの一言（載っていれば null） */
export function rankingNote(league: LeagueId, rec: ArenaRecord): string | null {
  const best = rec.bestBy[league];
  const name = LEAGUES[league].name;
  if (!best) return `${name}の決勝に進むと載る`;
  if (order(rec.league) < order(league)) return `${name}に戻ると、最高点 ${best.points}点 で載る`;
  return null;
}
