// 忘れられた地下迷宮：全部のジャンルから出る10階の連戦。古い地図で開く
// HPは持ち越し。1階倒すごとにごほうびを1つ選び、「地上へ帰る」か「さらに降りる」かを決める。
// 賞金は帰るまで預かりで、倒れるとなくなる。毎回1階から（スナップショットは使えない）
import { DEFAULT_CONFIG, type BattleConfig } from './battle';
import { MAX_HP, type Save } from './progress';
import { drawItem, type ItemId } from './items';

export const DUNGEON_FLOORS = 10;
/** ごほうびのHP回復の量 */
export const HEAL_REWARD = 25;
/** ごほうびの賞金：倒した階×10 */
export const floorMoney = (floor: number) => floor * 10;

/** 10階の主 */
export const DUNGEON_LORD = {
  name: '迷宮の主「本番で確かめれば十分」',
  line: 'この迷宮……ワタシが「あとで消す」って言って、消し忘れた試作品の山だ……！',
  taunts: ['本番で確かめれば十分！', '利用者がテストしてくれます！'],
};

/** n階の敵の強さ。降りるほど硬く、攻撃が痛い。10階は迷宮の主 */
export function floorConfig(floor: number): BattleConfig {
  if (floor >= DUNGEON_FLOORS) return { ...DEFAULT_CONFIG, intents: true, enemyMaxHp: 110, enemyAttack: 30, clearBonus: 150 };
  return { ...DEFAULT_CONFIG, intents: true, enemyMaxHp: 30 + 5 * floor, enemyAttack: 10 + 2 * floor, clearBonus: 10 + 5 * floor };
}

/**
 * 迷宮にもぐっているあいだの状態。floor は次に戦う階、asked は降りているあいだに出た問題のID（同じ問題を出さないため）、
 * streak は前の階が終わったときの連続正解の数（地域の連戦と同じく、次の階へ持ちこす）
 */
export type Delve = { floor: number; hp: number; money: number; asked?: string[]; streak?: number };

export const startDelve = (): Delve => ({ floor: 1, hp: MAX_HP, money: 0 });
export const winFloor = (d: Delve, hpLeft: number, asked: string[] = [], streak?: number): Delve => ({
  ...d, floor: d.floor + 1, hp: Math.max(0, Math.min(MAX_HP, hpLeft)), asked: [...(d.asked ?? []), ...asked],
  ...(streak !== undefined ? { streak } : {}),
});
/** 10階まで倒しきったか */
export const delveCleared = (d: Delve) => d.floor > DUNGEON_FLOORS;

export type Reward = 'heal' | 'money' | 'item';
/** 選べるごほうび。持ち枠が埋まっていたら道具のカードは選べない */
export const rewardOptions = (s: Save): Reward[] => (s.items.length < s.slots ? ['heal', 'money', 'item'] : ['heal', 'money']);

/** ごほうびを受け取る。d は次の階へ進んだあとの状態（倒した階は d.floor - 1） */
export function takeReward(s: Save, d: Delve, r: Reward, rng: () => number = Math.random): { save: Save; delve: Delve; item?: ItemId } {
  if (r === 'heal') return { save: s, delve: { ...d, hp: Math.min(MAX_HP, d.hp + HEAL_REWARD) } };
  if (r === 'money') return { save: s, delve: { ...d, money: d.money + floorMoney(d.floor - 1) } };
  if (s.items.length >= s.slots) return { save: s, delve: d };
  const item = drawItem(rng);
  return { save: { ...s, items: [...s.items, item] }, delve: d, item };
}

/** 倒した階の深さを記録する（浅い階では下がらない）。倒れても、そこまで降りた記録は残る */
export const noteDepth = (s: Save, d: Delve): Save =>
  d.floor - 1 > s.tally.dungeonBest ? { ...s, tally: { ...s.tally, dungeonBest: d.floor - 1 } } : s;

/** 地上へ帰る：預かりの賞金を受け取る */
export const bankDelve = (s: Save, d: Delve): Save => ({ ...noteDepth(s, d), money: s.money + d.money });
