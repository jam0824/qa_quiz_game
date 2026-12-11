// 敵の絵：public/assets/enemies/<敵のID>.webp（ふだん）・<ID>_attack.webp（攻撃）・<ID>_hurt.webp（やられ）
// 敵のIDは、クエストの敵とボスはクエストのID（basic-1、basic-boss）、ほかは final-boss（第2形態は final-boss2）・special-<鍵>・dungeon-lord・dungeon-chest
import type { GenreId } from './questions';
import { REGIONS, FINAL_BOSS, FINAL_PHASE2 } from './content';
import { SPECIALS } from './unlock';
import { ABYSS_LORDS } from './dungeon';

export type Pose = 'idle' | 'attack' | 'hurt';

/** 絵のある敵の全部のID */
export const ENEMY_IDS: string[] = [
  ...REGIONS.flatMap(r => [...r.quests.map(q => q.id), r.boss.id]),
  FINAL_BOSS.id,
  // 最後のルートコーズの第2形態（content.ts の FINAL_PHASE2）
  FINAL_PHASE2.art,
  ...SPECIALS.map(x => `special-${x.key}`),
  'dungeon-lord',
  // 地下迷宮の宝箱（1問勝負の部屋で、敵の位置に出す。攻撃＝罠、やられ＝開いた絵）
  'dungeon-chest',
  // 奈落の大迷宮の主（10・20・30・40・50階）
  ...ABYSS_LORDS.map(l => l.art),
];

/** 敵の絵の場所（assets からの道筋） */
export const enemyArt = (id: string, pose: Pose = 'idle') => `enemies/${id}${pose === 'idle' ? '' : `_${pose}`}.webp`;

/** 手配書のバグの絵：その問題の地域のクエストの敵から、問題のIDで決まる1体（毎回同じ敵になる） */
export function wantedArtId(questionId: string, genre: GenreId): string {
  const quests = REGIONS.find(r => r.genre === genre)!.quests;
  const hash = [...questionId].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  return quests[hash % quests.length].id;
}
