// 地下迷宮の遺物の組（2つそろうと効く）とレア度の名前。遺物そのものは dungeon.ts の RELICS
import type { RelicId } from './dungeon';

/** 遺物のレア度：ふつう・珍しい・伝説（コレクションのカードの C〜SS とは別） */
export type Rarity = 'common' | 'rare' | 'legend';
export const RARITY_NAMES: Record<Rarity, string> = { common: 'ふつう', rare: '珍しい', legend: '伝説' };

export type RelicSetId = 'incident' | 'automation' | 'pipeline' | 'feedback' | 'tuning' | 'refactor' | 'blaze';

/**
 * 遺物の組：2つそろうと、片方の効き目が強くなる（D19。遺物はどれも独立に効き、そろうほど楽になるだけで、選ぶ理由が薄かった）。
 * テストの言葉として意味の通る2つを組にする。炎上案件は呪いの遺物2つの組で、得も損も強くなる
 */
export const RELIC_SETS: Record<RelicSetId, { name: string; pair: readonly [RelicId, RelicId]; effect: string }> = {
  incident: { name: '障害対応', pair: ['log', 'rca'], effect: 'まちがえた次の問題に正解すると、HPも10回復する' },
  automation: { name: 'テスト自動化', pair: ['harness', 'assertion'], effect: 'テストハーネスが、各階の最初の2問まで反撃を止める' },
  pipeline: { name: 'CIパイプライン', pair: ['ci', 'smoke'], effect: '継続的インテグレーションの回復が2倍になる' },
  feedback: { name: '早期フィードバック', pair: ['canary', 'lamp'], effect: 'カナリアリリースが、各階の最初の2回のまちがいまで効く' },
  tuning: { name: '性能チューニング', pair: ['profiler', 'budget'], effect: 'エラーバジェットの倍率が2倍になる' },
  refactor: { name: '継続的リファクタリング', pair: ['hammer', 'regression'], effect: '槌で増える最大HPが、階ごとに5から8になる' },
  blaze: { name: '炎上案件', pair: ['deathmarch', 'exhaustive'], effect: 'デスマーチのダメージが2倍、制限時間が7割になる' },
};
export const SET_IDS = Object.keys(RELIC_SETS) as RelicSetId[];

/** 持っている遺物で、2つそろった組 */
export const setsOf = (relics: readonly RelicId[] = []): RelicSetId[] =>
  SET_IDS.filter(id => RELIC_SETS[id].pair.every(r => relics.includes(r)));

/** その遺物を取ると、持っている遺物とそろう組（無ければ undefined） */
export const completesSet = (held: readonly RelicId[], r: RelicId): RelicSetId | undefined =>
  held.includes(r) ? undefined : SET_IDS.find(id => {
    const [a, b] = RELIC_SETS[id].pair;
    return (a === r && held.includes(b)) || (b === r && held.includes(a));
  });

/** その遺物の組の相方（組に入っていなければ undefined） */
export const partnerOf = (r: RelicId): RelicId | undefined => {
  const set = SET_IDS.find(id => RELIC_SETS[id].pair.includes(r));
  return set ? RELIC_SETS[set].pair.find(x => x !== r) : undefined;
};
