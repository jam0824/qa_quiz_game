import { describe, it, expect } from 'vitest';
import { newSave, MAX_HP } from './progress';
import type { ItemId } from './items';
import {
  DUNGEON_FLOORS, floorConfig, startDelve, winFloor, delveCleared, rewardOptions, takeReward, bankDelve, HEAL_REWARD, floorMoney,
} from './dungeon';

describe('地下迷宮の階', () => {
  it('10階まで。降りるほど敵が硬く、攻撃が痛い', () => {
    expect(DUNGEON_FLOORS).toBe(10);
    expect(floorConfig(1)).toMatchObject({ enemyMaxHp: 35, enemyAttack: 12 });
    expect(floorConfig(9)).toMatchObject({ enemyMaxHp: 75, enemyAttack: 28 });
    expect(floorConfig(3).intents).toBe(true);
  });

  it('10階は迷宮の主', () => {
    expect(floorConfig(10)).toMatchObject({ enemyMaxHp: 110, enemyAttack: 30 });
  });

  it('1階から、HP満タン・預かりの賞金0で降りる', () => {
    expect(startDelve()).toEqual({ floor: 1, hp: MAX_HP, money: 0 });
  });

  it('倒すと、残ったHPのまま次の階へ。10階を倒すと終わり', () => {
    const d = winFloor(startDelve(), 64);
    expect(d).toMatchObject({ floor: 2, hp: 64 });
    expect(delveCleared(d)).toBe(false);
    expect(delveCleared({ floor: 11, hp: 1, money: 0 })).toBe(true);
  });

  it('倒した階で出た問題を、降りているあいだ覚えておく', () => {
    const d = winFloor(winFloor(startDelve(), 64, ['a']), 50, ['b', 'c']);
    expect(d.asked).toEqual(['a', 'b', 'c']);
  });

  it('連続正解の数を次の階へ持ちこす（地域の連戦と同じ）', () => {
    const d = winFloor(winFloor(startDelve(), 64, ['a'], 4), 50, ['b'], 7);
    expect(d.streak).toBe(7);
    expect(winFloor(d, 40, [], 0).streak).toBe(0);
  });

  it('いちばん深く倒した階を記録に残す（浅い階では下がらない）', () => {
    let s = newSave('a');
    s = bankDelve(s, { floor: 6, hp: 10, money: 0 });
    expect(s.tally.dungeonBest).toBe(5);
    s = bankDelve(s, { floor: 3, hp: 10, money: 0 });
    expect(s.tally.dungeonBest).toBe(5);
  });
});

describe('階のあいだのごほうび', () => {
  it('HP回復・賞金・道具のカードから1つ選べる。持ち枠が埋まっていたら道具のカードは選べない', () => {
    expect(rewardOptions(newSave('a'))).toEqual(['heal', 'money', 'item']);
    const items: ItemId[] = ['cut', 'cut', 'cut', 'cut', 'cut'];
    expect(rewardOptions({ ...newSave('a'), items })).toEqual(['heal', 'money']);
  });

  it('HP回復は最大を超えない', () => {
    const d = { floor: 3, hp: 90, money: 0 };
    expect(HEAL_REWARD).toBe(25);
    expect(takeReward(newSave('a'), d, 'heal').delve.hp).toBe(MAX_HP);
    expect(takeReward(newSave('a'), { ...d, hp: 40 }, 'heal').delve.hp).toBe(65);
  });

  it('賞金は倒した階×10を預かりに足す（帰るまで自分のものにならない）', () => {
    const s = newSave('a');
    const r = takeReward(s, { floor: 4, hp: 50, money: 20 }, 'money');
    expect(floorMoney(3)).toBe(30);
    expect(r.delve.money).toBe(50);
    expect(r.save.money).toBe(0);
  });

  it('道具のカードは持ち枠に1枚入る', () => {
    const r = takeReward(newSave('a'), { floor: 2, hp: 50, money: 0 }, 'item', () => 0);
    expect(r.save.items).toHaveLength(1);
    expect(r.item).toBe(r.save.items[0]);
  });

  it('地上へ帰ると、預かりの賞金を受け取る', () => {
    const s = bankDelve({ ...newSave('a'), money: 7 }, { floor: 4, hp: 50, money: 60 });
    expect(s.money).toBe(67);
  });
});
