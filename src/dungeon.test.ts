import { describe, it, expect } from 'vitest';
import { newSave, MAX_HP } from './progress';
import { ALL_QUESTIONS, questionOf } from './pool';
import { related, tooClose } from './arena';
import { ARENA_ONLY_QUESTIONS } from './variants';
import { difficulty } from './difficulty';
import type { ItemId } from './items';
import {
  DUNGEON_FLOORS, floorConfig, startDelve, winFloor, delveCleared, rewardOptions, takeReward, bankDelve, HEAL_REWARD, floorMoney,
  ROOMS, RELICS, ROOM_IDS, RELIC_IDS, pickDoors, enterRoom, roomConfig, relicChoices, gainRelic, noteAnswers, delveMaxHp,
  restHeal, REST_HEAL, borrowDebt, debtMoney, delvePayout, enterTrap, hirePair, chestTrap, regressionResult, shopOffers, buyShopItem, buyShopRelic,
  SHOP_ITEM_PRICE, SHOP_RELIC_PRICES, eventsFor, genreChoices, ELITE_HP, DEBT_HP, HAMMER_HP, HAMMER_MAX_HP, LORD_REST, restBeforeLord,
  dungeonVowsOpen, rewardMoney, lordMoney,
  SHOP_FLOOR, SHOP_SELL_PRICE, sellShopItem, ELITE_RELICS, chestRelic, retryResult, RETRY_HEAL, RETRY_MISS_HEAL, keyQuestion,
  sectionOf, retryQuestion, PREPS, FOOD_HP, hammerFrom, VOW_STAKE, prepareDelve, doorsFor, noteClear,
  acceptReview, REVIEW_HP, outageResult, outageMoney, quarantine, FLAKY_SECONDS,
  ABYSS_FLOORS, LORD_EVERY, startAbyss, lastFloor, isLordFloor, abyssConfig, delveConfig,
  noteDepth, abyssOpen, pauseAbyss, spaceOut, SPACE_GAP, delveQuestions, blend, ABYSS_MIX_FLOOR, ABYSS_MIX_SHARE, DELVE_ITEMS, eliteSpare, ELITE_SPARE_HP, resumeAbyss, leavePause, lordOf, ABYSS_LORDS, DUNGEON_LORD, clearTitles, depthTitles, STRESS_FLOOR,
  eliteRuleFor, EXHAUSTIVE_HP, roomQuizConfig, type Delve, type RelicId, type Room,
} from './dungeon';

describe('地下迷宮の階', () => {
  it('10階まで。降りるほど敵が硬く、攻撃が痛い', () => {
    expect(DUNGEON_FLOORS).toBe(10);
    expect(floorConfig(1)).toMatchObject({ enemyMaxHp: 35, enemyAttack: 11 });
    expect(floorConfig(9)).toMatchObject({ enemyMaxHp: 75, enemyAttack: 19 });
    expect(floorConfig(3).intents).toBe(true);
  });

  it('10階は迷宮の主', () => {
    expect(floorConfig(10)).toMatchObject({ enemyMaxHp: 110, enemyAttack: 30 });
  });

  it('9階を突破しただけではHPは増えない（ごほうびの回復が上限で無駄にならないように）', () => {
    expect(winFloor({ floor: 9, hp: 40, money: 0 }, 40).hp).toBe(40);
  });

  it('迷宮の主の手前の休憩所で、HPが回復する（最大HPまで、1回だけ）', () => {
    const at10 = winFloor({ floor: 9, hp: 40, money: 0 }, 40);
    const rested = restBeforeLord(at10);
    expect(rested.hp).toBe(40 + LORD_REST);
    expect(restBeforeLord(rested).hp).toBe(40 + LORD_REST);
    expect(restBeforeLord({ ...at10, hp: 90 }).hp).toBe(MAX_HP);
    expect(restBeforeLord({ floor: 8, hp: 40, money: 0 }).hp).toBe(40);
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

const at = (over: Partial<ReturnType<typeof startDelve>> = {}) => ({ ...startDelve(), ...over });
const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]; };

describe('地下迷宮の分かれ道', () => {
  it('部屋は7種類、遺物は18種類。どれにも名前・説明・絵がある', () => {
    expect(ROOM_IDS).toHaveLength(7);
    expect(RELIC_IDS).toHaveLength(18);
    for (const r of ROOM_IDS) expect(ROOMS[r].image, r).toBe(`dungeon/room_${r}.webp`);
    for (const r of RELIC_IDS) expect(RELICS[r].image, r).toBe(`dungeon/relic_${r}.webp`);
  });

  it('部屋と遺物の絵のファイルがそろっている', () => {
    const files = new Set(Object.keys(import.meta.glob('../public/assets/dungeon/*.webp')).map(f => f.replace('../public/assets/', '')));
    for (const r of ROOM_IDS) expect(files.has(ROOMS[r].image), r).toBe(true);
    for (const r of RELIC_IDS) expect(files.has(RELICS[r].image), r).toBe(true);
  });

  it('扉は2つで、ちがう部屋', () => {
    for (let i = 0; i < 20; i++) {
      const [a, b] = pickDoors(at({ floor: 3, money: 100 }), seq(i / 20, (i * 7 % 20) / 20));
      expect(a).not.toBe(b);
    }
  });

  it('預かりの賞金が無くても、行商人の扉は出る（店ではカードを売れるので）', () => {
    const doors = Array.from({ length: 40 }, (_, i) => pickDoors(at({ floor: 3, money: 0 }), seq(i / 40, ((i * 13) % 40) / 40))).flat();
    expect(doors).toContain('shop');
  });

  it('5階では、片方の扉が必ず行商人（ほかの階は出やすさのとおり）', () => {
    for (let i = 0; i < 40; i++) {
      const [a, b] = pickDoors(at({ floor: SHOP_FLOOR, money: 0 }), seq(i / 40, ((i * 13) % 40) / 40));
      expect([a, b]).toContain('shop');
      expect(a).not.toBe(b);
    }
  });

  it('この潜りでまちがえた問題が無ければ、回帰の部屋のイベントは出ない', () => {
    expect(eventsFor(at())).not.toContain('regression');
    expect(eventsFor(at({ missed: ['q1'] }))).toContain('regression');
  });

  it('同じ潜りでは、まだ起きていないイベントを先に出す（全部起きたら、また全部から）', () => {
    let d = at({ missed: ['q1'] });
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      const e = enterRoom(d, 'event', () => 0);
      seen.push(e.event!);
      d = winFloor(e, e.hp);
    }
    expect(new Set(seen).size).toBe(4);
    expect(enterRoom(d, 'event', () => 0).event).toBeDefined();
  });

  it('強敵は、HPが多く、ボスのルールが1つ付く', () => {
    const d = enterRoom(at({ floor: 4 }), 'elite', () => 0);
    const c = roomConfig(d);
    expect(c.enemyMaxHp).toBe(Math.round(floorConfig(4).enemyMaxHp * ELITE_HP));
    expect(c.rule).toBeDefined();
  });

  it('技術的負債を借りると、賞金がすぐ入り、このあとの階の敵が硬くなる（借りるほど硬い）', () => {
    const d = borrowDebt(at({ floor: 3, money: 10 }));
    expect(d.money).toBe(10 + debtMoney(3));
    const c = roomConfig({ ...d, floor: 5 });
    expect(c.enemyMaxHp).toBe(Math.round(floorConfig(5).enemyMaxHp * (1 + DEBT_HP)));
    expect(roomConfig({ ...borrowDebt(d), floor: 5 }).enemyMaxHp).toBe(Math.round(floorConfig(5).enemyMaxHp * (1 + DEBT_HP * 2)));
  });

  it('技術的負債で借りた分は、預かりの賞金を持ち帰るときに返す（足りなければ0まで）', () => {
    const d = borrowDebt(borrowDebt(at({ floor: 3, money: 10 })));
    expect(d.borrowed).toBe(debtMoney(3) * 2);
    expect(delvePayout({ ...d, money: d.money + 25 })).toBe(10 + 25);
    expect(delvePayout({ ...d, money: 5 })).toBe(0);
    expect(delvePayout(at({ money: 40 }))).toBe(40);
    const s = bankDelve({ ...newSave('a'), money: 7 }, { ...d, money: d.money + 25 });
    expect(s.money).toBe(7 + 10 + 25);
  });

  it('本番環境の罠に入ると、次に戦う階は予告が見えず、その階のごほうびの賞金が2倍', () => {
    const d = enterTrap(at({ floor: 3 }));
    expect(roomConfig({ ...d, floor: 4, room: 'enemy' }).trap).toBe(true);
    const won = winFloor({ ...d, floor: 4, room: 'enemy' }, 80);
    expect(roomConfig(won).trap).toBeFalsy();
    expect(takeReward(newSave('a'), won, 'money').delve.money).toBe(floorMoney(4) * 2);
  });

  it('レビューの誘いを受けると、HPが10減り、次に戦う階で最初のまちがいを1回だけ答え直せる（倒れはしない）', () => {
    const d = acceptReview(at({ floor: 3, hp: 50 }));
    expect(d.hp).toBe(50 - REVIEW_HP);
    expect(d.next?.review).toBe(true);
    expect(acceptReview(at({ hp: 5 })).hp).toBe(1);
    expect(winFloor({ ...d, room: 'enemy' }, 40).next?.review).toBeFalsy();
  });

  it('テスト環境の故障：直すのを手伝って正解なら賞金、まちがえたらHPが10減る（倒れはしない）', () => {
    expect(outageResult(at({ floor: 4, money: 10 }), true).money).toBe(10 + outageMoney(4));
    expect(outageMoney(4)).toBe(30 + 10 * 4);
    expect(outageResult(at({ floor: 4, hp: 50 }), false).hp).toBe(40);
    expect(outageResult(at({ hp: 5 }), false).hp).toBe(1);
  });

  it('フレーキーなテストを隔離すると、次に戦う階はどの問題も制限時間+5秒、そのかわりその階のごほうびの賞金は半分', () => {
    const d = quarantine(at({ floor: 3 }));
    expect(roomConfig({ ...d, floor: 4, room: 'enemy' }).extraTime).toBe(FLAKY_SECONDS);
    const won = winFloor({ ...d, floor: 4, room: 'enemy' }, 80);
    expect(roomConfig(won).extraTime).toBeUndefined();
    expect(takeReward(newSave('a'), won, 'money').delve.money).toBe(floorMoney(4) / 2);
  });

  it('誓約「予告が見えない」を立てていたら、本番環境の罠は出ない（予告はもう見えないので、危険が増えずに賞金だけ2倍になっていた）', () => {
    expect(eventsFor(at({ vows: ['dark'] }))).not.toContain('trap');
    expect(eventsFor(at({ vows: ['quick'] }))).toContain('trap');
  });

  it('イベントは7種類（回帰の部屋は、まちがえた問題があるときだけ）。「なにかの気配」の扉は出やすくした', () => {
    expect(eventsFor(at({ missed: ['q1'] })).sort()).toEqual(['debt', 'flaky', 'outage', 'pair', 'regression', 'review', 'trap']);
    expect(ROOMS.event.weight).toBe(20);
  });

  it('罠は、戦わない部屋をはさんでも次に戦う階まで残る', () => {
    const d = winFloor({ ...enterTrap(at({ floor: 3 })), room: 'rest' }, 80);
    expect(roomConfig({ ...d, room: 'enemy' }).trap).toBe(true);
  });

  it('ペアテストの仲間は、預かりの賞金の2割を分け前に取り、次に戦う階だけついてくる', () => {
    const d = hirePair(at({ money: 100 }));
    expect(d.money).toBe(80);
    expect(d.next?.pair).toBe(true);
    expect(winFloor({ ...d, room: 'enemy' }, 80).next?.pair).toBeFalsy();
  });

  it('休憩所で休むとHPが回復する（最大HPを超えない）', () => {
    expect(restHeal(at({ hp: 40 })).hp).toBe(40 + REST_HEAL);
    expect(restHeal(at({ hp: MAX_HP - 5 })).hp).toBe(MAX_HP);
  });

  it('この潜りでまちがえた問題と、正解した数を覚える（正解し直した問題は外す）', () => {
    let d = noteAnswers(at(), [{ id: 'a', correct: false }, { id: 'b', correct: true }]);
    expect(d.missed).toEqual(['a']);
    expect(d.hits).toBe(1);
    d = noteAnswers(d, [{ id: 'a', correct: true }]);
    expect(d.missed).toEqual([]);
    expect(d.hits).toBe(2);
  });

  it('この潜りで答えた数と、もらった貢献度も数える（踏破の画面に、主の1戦ぶんでなく潜り全体の数字を出すため）', () => {
    let d = noteAnswers(at(), [{ id: 'a', correct: false }, { id: 'b', correct: true }], 30);
    d = noteAnswers(d, [{ id: 'c', correct: true }], 15);
    expect(d).toMatchObject({ hits: 2, answered: 3, earned: 45 });
  });

  it('回帰の部屋：正解すればHPが回復してその問題は外れ、まちがえると少しダメージ（罠では倒れない）', () => {
    const d = at({ hp: 50, missed: ['a', 'b'] });
    expect(regressionResult(d, 'a', true)).toMatchObject({ hp: 70, missed: ['b'] });
    expect(regressionResult({ ...d, hp: 5 }, 'a', false).hp).toBe(1);
  });

  it('宝箱の罠は、その階の敵の攻撃ぶん減る。罠では倒れない', () => {
    expect(chestTrap(at({ floor: 3, hp: 50 })).hp).toBe(50 - floorConfig(3).enemyAttack);
    expect(chestTrap(at({ floor: 3, hp: 3 })).hp).toBe(1);
  });
});

describe('地下迷宮の遺物', () => {
  it('選べる遺物は、まだ持っていないものから2つまで', () => {
    const got = relicChoices(at({ relics: ['harness', 'log', 'lamp', 'toggle'] }), () => 0);
    expect(got).toHaveLength(2);
    expect(got.every(r => !['harness', 'log', 'lamp', 'toggle'].includes(r))).toBe(true);
    expect(relicChoices(at({ relics: [...RELIC_IDS] }), () => 0)).toEqual([]);
  });

  it('遺物は潜りのあいだだけ持つ（迷宮の状態に入り、記録には入らない）', () => {
    expect(gainRelic(at(), 'log').relics).toEqual(['log']);
  });

  it('リファクタリングの槌：階を突破するたびに最大HPとHPが5ふえる', () => {
    const d = winFloor(gainRelic(at({ hp: 60 }), 'hammer'), 60);
    expect(delveMaxHp(d)).toBe(MAX_HP + HAMMER_HP);
    expect(d.hp).toBe(60 + HAMMER_HP);
  });

  it('リファクタリングの槌の効き目は、槌で増えた分だけ数える（携帯食の +10 まで槌の効き目に見えていた。22回目から）', () => {
    const fed = { ...at({ hp: MAX_HP + FOOD_HP, maxHp: MAX_HP + FOOD_HP }) };
    const once = winFloor(gainRelic(fed, 'hammer'), 100);
    const twice = winFloor(once, 100);
    expect(delveMaxHp(twice)).toBe(MAX_HP + FOOD_HP + HAMMER_HP * 2);
    expect(hammerFrom(twice)).toBe(MAX_HP + FOOD_HP);
    // 槌を持つ前の階は数えない。上限で増えなかった階も数えない
    expect(hammerFrom(gainRelic(at(), 'hammer'))).toBe(MAX_HP);
    const top = winFloor(winFloor(gainRelic(at({ hp: 150, maxHp: 198 }), 'hammer'), 150), 152);
    expect(hammerFrom(top)).toBe(198);
  });

  it('リファクタリングの槌で増える最大HPは200まで（深い迷宮で50階ぶん増え続けていた）', () => {
    expect(HAMMER_MAX_HP).toBe(200);
    const near = winFloor(gainRelic(at({ hp: 150, maxHp: 198 }), 'hammer'), 150);
    expect(delveMaxHp(near)).toBe(200);
    expect(near.hp).toBe(152);
    const top = winFloor(near, 152);
    expect(delveMaxHp(top)).toBe(200);
    expect(top.hp).toBe(152);
  });

  it('戦いの遺物は、戦いの決まりに渡す', () => {
    let d = at({ hits: 7, room: 'enemy' });
    for (const r of ['harness', 'assertion', 'log', 'lamp'] as const) d = gainRelic(d, r);
    expect(roomConfig(d).relics).toEqual({ harness: true, assertion: 0, log: true, lamp: true, sets: ['automation'] });
    // ハーネスとアサーションは組「テスト自動化」なので、組も渡る
    expect(roomConfig({ ...d, maxHp: 120 }).playerMaxHp).toBe(120);
  });

  it('アサーションは、手に入れてから正解した数だけ効く（拾う前の正解はさかのぼらない）', () => {
    let d = gainRelic(at({ hits: 25, room: 'enemy' }), 'assertion');
    expect(roomConfig(d).relics?.assertion).toBe(0);
    d = noteAnswers(d, [{ id: 'a', correct: true }, { id: 'b', correct: true }, { id: 'c', correct: false }]);
    expect(roomConfig(d).relics?.assertion).toBe(2);
  });
});

describe('地下迷宮の商人', () => {
  it('道具のカードは3枚ともちがう（同じカードが並ばない）', () => {
    for (let i = 0; i < 20; i++) expect(new Set(shopOffers(at(), seq(i / 20, 0.1, 0.1, 0.1, 0.5, 0.9)).items).size).toBe(3);
  });

  it('道具のカード3枚と、まだ持っていない遺物1つを並べる', () => {
    const o = shopOffers(at(), () => 0);
    expect(o.items).toHaveLength(3);
    expect(o.relic).toBeDefined();
    expect(shopOffers(at({ relics: [...RELIC_IDS] }), () => 0).relic).toBeUndefined();
  });

  it('預かりの賞金で買う。足りない・持ち枠が埋まっている・売り切れなら買えない', () => {
    const s = newSave('a');
    const d = at({ money: SHOP_ITEM_PRICE + 5, shop: { items: ['cut', 'retry', 'firstaid'] as ItemId[], sold: [] } });
    const bought = buyShopItem(s, d, 1)!;
    expect(bought.save.items).toContain('retry');
    expect(bought.delve.money).toBe(5);
    expect(bought.delve.shop!.sold).toEqual([1]);
    expect(buyShopItem(bought.save, { ...bought.delve, money: 999 }, 1)).toBeNull();
    expect(buyShopItem(s, { ...d, money: SHOP_ITEM_PRICE - 1 }, 0)).toBeNull();
    expect(buyShopItem({ ...s, items: Array(s.slots).fill('cut') as ItemId[] }, d, 0)).toBeNull();
  });

  it('持っている道具のカードを売ると、預かりの賞金が入る（記録の持ち物から減る）', () => {
    const s = { ...newSave('a'), items: ['cut', 'retry'] as ItemId[] };
    const got = sellShopItem(s, at({ money: 5 }), 1)!;
    expect(got.save.items).toEqual(['cut']);
    expect(got.delve.money).toBe(5 + SHOP_SELL_PRICE);
    expect(sellShopItem(s, at(), 2)).toBeNull();
  });

  it('値段：道具のカード30G・遺物はレア度で50G・70G・100G、売るのは20G', () => {
    expect([SHOP_ITEM_PRICE, SHOP_SELL_PRICE]).toEqual([30, 20]);
    expect(SHOP_RELIC_PRICES).toEqual({ common: 50, rare: 70, legend: 100 });
  });

  it('遺物も預かりの賞金で買える', () => {
    const d = at({ money: SHOP_RELIC_PRICES.common, shop: { items: [], relic: 'lamp', sold: [] } });
    const got = buyShopRelic(d)!;
    expect(got.relics).toEqual(['lamp']);
    expect(got.money).toBe(0);
    expect(buyShopRelic(got)).toBeNull();
  });
});

describe('分野の扉', () => {
  it('開いている分野から3つまで選べる', () => {
    expect(genreChoices(['basic', 'agile', 'ai', 'mgmt'], () => 0)).toHaveLength(3);
    expect(genreChoices(['basic'], () => 0)).toEqual(['basic']);
  });

  it('選んだ分野は、その階の問題に使う（戦いの決まりではなく、問題の山で絞る）', () => {
    const d = { ...enterRoom(at({ floor: 3 }), 'genre', () => 0), genre: 'ai' as const };
    expect(d.genre).toBe('ai');
    expect(winFloor(d, 80).genre).toBeUndefined();
  });
});

describe('地下迷宮の誓約（一度踏破すると、出発の前に選べる）', () => {
  it('一度10階を倒すまでは選べない', () => {
    expect(dungeonVowsOpen(newSave('a'))).toBe(false);
    const s = newSave('a');
    expect(dungeonVowsOpen({ ...s, tally: { ...s.tally, dungeonBest: 9 } })).toBe(false);
    expect(dungeonVowsOpen({ ...s, tally: { ...s.tally, dungeonBest: 10 } })).toBe(true);
  });

  it('立てた誓約は、どの階の戦いにも効く', () => {
    const d = startDelve(['pain', 'tough']);
    expect(d.vows).toEqual(['pain', 'tough']);
    expect(roomConfig(d).vows).toEqual(['pain', 'tough']);
    expect(roomConfig({ ...d, floor: 10 }).vows).toEqual(['pain', 'tough']);
    expect(startDelve()).toEqual({ floor: 1, hp: MAX_HP, money: 0 });
    expect(roomConfig(startDelve()).vows).toBeUndefined();
  });

  it('誓約を立てても、ごほうびと踏破の賞金の額は変わらない（誓約の得は賭け金に一本化した）', () => {
    const plain = { floor: 5, hp: 50, money: 0 };
    expect(rewardMoney({ ...plain, vows: ['pain', 'tough'] })).toBe(rewardMoney(plain));
    expect(lordMoney({ ...plain, vows: ['quick'] })).toBe(floorMoney(DUNGEON_FLOORS));
    // 9階で本番環境の罠・フレーキーなテストを受けたら、迷宮の主の賞金も2倍・半分（イベントの説明どおり）
    const lord = winFloor({ ...plain, floor: DUNGEON_FLOORS, next: { flaky: true } }, 50);
    expect(lordMoney(lord)).toBe(floorMoney(DUNGEON_FLOORS) / 2);
    expect(lordMoney(winFloor({ ...plain, floor: DUNGEON_FLOORS, next: { trap: true } }, 50))).toBe(floorMoney(DUNGEON_FLOORS) * 2);
  });
});

describe('地下迷宮の入口：準備と誓約の賭け金', () => {
  const rich = { ...newSave('a'), money: 500 };

  it('準備は、ギルドの所持金で買う（遺物120G・迷宮の地図50G・携帯食40G）', () => {
    expect([PREPS.relic.price, PREPS.map.price, PREPS.food.price]).toEqual([120, 50, 40]);
    const got = prepareDelve(rich, [], ['map', 'food'])!;
    expect(got.save.money).toBe(500 - 50 - 40);
    expect(got.delve).toMatchObject({ floor: 1, mapped: true, maxHp: MAX_HP + FOOD_HP, hp: MAX_HP + FOOD_HP });
  });

  it('何も買わず、誓約も立てなければタダ（今までどおり）', () => {
    const got = prepareDelve(rich, [], [])!;
    expect(got.save.money).toBe(500);
    expect(got.delve).toEqual(startDelve());
  });

  it('誓約1つにつき50Gを賭ける。足りなければ出発できない', () => {
    const got = prepareDelve(rich, ['pain', 'tough'], [])!;
    expect(got.save.money).toBe(500 - VOW_STAKE * 2);
    expect(got.delve.stake).toBe(VOW_STAKE * 2);
    expect(prepareDelve({ ...rich, money: 99 }, ['pain', 'tough'], [])).toBeNull();
    expect(prepareDelve({ ...rich, money: 100 }, ['pain'], ['relic'])).toBeNull();
  });

  it('賭け金は踏破したら倍で返る。帰ったり力尽きたりしたら返らない', () => {
    const d = { ...startDelve(['pain']), stake: VOW_STAKE, money: 30 };
    expect(bankDelve(newSave('a'), d).money).toBe(newSave('a').money + 30);
    expect(bankDelve(newSave('a'), { ...d, floor: DUNGEON_FLOORS + 1 }, true).money).toBe(newSave('a').money + 30 + VOW_STAKE * 2);
  });

  it('迷宮の地図：今の階の扉と、次の階の扉が見える（次の階へ進むと、見えていた扉がそのまま出る）', () => {
    const d = { ...at({ floor: 3 }), mapped: true };
    const now = doorsFor(d, seq(0.1, 0.5, 0.9, 0.3));
    expect(now.doors).toHaveLength(2);
    expect(now.ahead).toHaveLength(2);
    const next = winFloor({ ...d, doors: now.doors, ahead: now.ahead }, 80);
    expect(doorsFor(next, seq(0.7)).doors).toEqual(now.ahead);
    // 同じ階で描き直しても、見えている次の扉は変わらない
    expect(doorsFor({ ...d, doors: now.doors, ahead: now.ahead }, seq(0.99)).ahead).toEqual(now.ahead);
    // 地図が無ければ、次の階は見えない
    expect(doorsFor(at({ floor: 3 }), seq(0.1, 0.5)).ahead).toBeUndefined();
    // 次が迷宮の主の階なら、次の扉は無い
    expect(doorsFor({ ...d, floor: DUNGEON_FLOORS - 1 }, seq(0.1, 0.5)).ahead).toBeUndefined();
    // 8階で見えていた9階の扉を9階で使ったら、その先（迷宮の主の階）の扉は見せない（前の階の ahead が残り、「地下10階の扉は」と出ていた。24回目のプレイテスト）
    const ninth = { ...d, floor: DUNGEON_FLOORS - 1, ahead: now.ahead };
    const shown = { ...ninth, ...doorsFor(ninth, seq(0.1, 0.5)) };
    expect(shown.doors).toEqual(now.ahead);
    expect(shown.ahead).toBeUndefined();
  });
});

describe('踏破の記録（入口の石碑とギルド名簿）', () => {
  it('踏破したときの誓約の数を、いちばん多いときで残す。同じ数なら、迷宮の主を倒した問題数の少ないほう', () => {
    let s = newSave('a');
    s = noteClear(s, { floor: 11, hp: 10, money: 0, vows: ['pain', 'tough'] }, 6);
    expect([s.tally.dungeonVows, s.tally.dungeonLordQ]).toEqual([2, 6]);
    s = noteClear(s, { floor: 11, hp: 10, money: 0, vows: ['pain', 'dark'] }, 4);
    expect([s.tally.dungeonVows, s.tally.dungeonLordQ]).toEqual([2, 4]);
    s = noteClear(s, { floor: 11, hp: 10, money: 0, vows: ['pain'] }, 2);
    expect([s.tally.dungeonVows, s.tally.dungeonLordQ]).toEqual([2, 4]);
    s = noteClear(s, { floor: 11, hp: 10, money: 0, vows: ['pain', 'dark', 'quick'] }, 9);
    expect([s.tally.dungeonVows, s.tally.dungeonLordQ]).toEqual([3, 9]);
  });

  it('誓約なしで踏破しても、主の問題数は残る（石碑に載る）', () => {
    const s = noteClear(newSave('a'), { floor: 11, hp: 10, money: 0 }, 5);
    expect([s.tally.dungeonVows, s.tally.dungeonLordQ]).toEqual([0, 5]);
  });
});

describe('強敵と宝箱のごほうびの差', () => {
  it('強敵を倒すと、遺物を3つから選べる', () => {
    expect(ELITE_RELICS).toBe(3);
    const got = relicChoices(at(), () => 0, ELITE_RELICS);
    expect(got).toHaveLength(3);
    expect(new Set(got).size).toBe(3);
  });

  it('宝箱の遺物は1つで、選べない（まだ持っていないものから）', () => {
    expect(chestRelic(at({ relics: RELIC_IDS.filter(r => r !== 'toggle') }), () => 0.5)).toBe('toggle');
    expect(chestRelic(at({ relics: [...RELIC_IDS] }), () => 0)).toBeUndefined();
  });

  it('宝箱の鍵の問題に○×は出さない（当てずっぽうで半分当たるので）', () => {
    const ox = { id: 'ox', type: 'choice', text: 'x', choices: ['○', '×'], answer: 0, explain: '', genre: 'basic' } as const;
    const four = { id: 'c4', type: 'choice', text: 'y', choices: ['a', 'b', 'c', 'd'], answer: 0, explain: '', genre: 'basic' } as const;
    expect(keyQuestion([ox, four] as never, [])?.id).toBe('c4');
    expect(keyQuestion([ox, four] as never, ['c4'])?.id).toBe('c4');
  });

  it('宝箱の鍵の問題は「ふつう」か「難しい」から出す（易しい1問で遺物が確実に取れていたので）', () => {
    const choice4 = (lv: string) => ALL_QUESTIONS.find(q => q.type === 'choice' && q.choices.length === 4 && difficulty(q.id) === lv)!;
    const easy = choice4('easy');
    const hard = choice4('hard');
    expect(keyQuestion([easy, hard], [])?.id).toBe(hard.id);
    for (const q of ALL_QUESTIONS.slice(0, 300)) {
      const k = keyQuestion([q, hard], []);
      expect(difficulty(k!.id)).not.toBe('easy');
    }
  });
});

describe('休憩所の解き直し', () => {
  it('正解でHP+40、まちがえてもHP+15（休むのは+30）', () => {
    expect([RETRY_HEAL, RETRY_MISS_HEAL, REST_HEAL]).toEqual([40, 15, 30]);
    const d = at({ hp: 40, missed: ['q1', 'q2'] });
    expect(retryResult(d, 'q2', true)).toMatchObject({ hp: 80, missed: ['q1'] });
    expect(retryResult(d, 'q2', false)).toMatchObject({ hp: 55, missed: ['q1', 'q2'] });
    expect(retryResult(at({ hp: 90, missed: ['q1'] }), 'q1', true).hp).toBe(MAX_HP);
  });
});

describe('休憩所の解き直しは、同じ節の別の問題', () => {
  const q = (id: string, source: string, choices = ['a', 'b', 'c', 'd']) => ({ id, type: 'choice', text: id, choices, answer: 0, explain: '', genre: 'basic', source }) as never;
  const S = 'Foundation Level（CTFL）v4.0 1.3 テストの原則（p.18〜19）';
  const S2 = 'Foundation Level（CTFL）v4.0 1.4 テストの活動（p.20）';
  const S3 = 'Foundation Level（CTFL）v4.0 2.1 開発ライフサイクル（p.30）';

  it('出典の、シラバス・版・節までを同じ節とみなす', () => {
    expect(sectionOf(S)).toBe('Foundation Level（CTFL）v4.0 1.3');
    expect(sectionOf('Expert Level テストマネジメント（CTEL-TM）2011 5.7 組織全体（p.41）')).toBe('Expert Level テストマネジメント（CTEL-TM）2011 5.7');
    expect(sectionOf('アジャイルテスト担当者（CTFL-AT）2014 1 アジャイルソフトウェア開発 キーワード（p.8）')).toBe('アジャイルテスト担当者（CTFL-AT）2014 1');
  });

  it('まちがえた問題と同じ節の、別の問題を出す（さっき解説を読んだ問題そのものは出さない）', () => {
    const missed = q('m', S);
    const pool = [missed, q('a', S2), q('b', S), q('c', S3)];
    expect(retryQuestion(missed, pool, [])?.id).toBe('b');
  });

  it('同じ節に無ければ同じ章、それも無ければまちがえた問題そのもの。○×は出さない', () => {
    const missed = q('m', S);
    expect(retryQuestion(missed, [missed, q('ox', S, ['○', '×']), q('a', S2), q('c', S3)], [])?.id).toBe('a');
    expect(retryQuestion(missed, [missed, q('c', S3)], [])?.id).toBe('m');
  });

  it('この潜りでまだ出ていない問題を先に出す', () => {
    const missed = q('m', S);
    expect(retryQuestion(missed, [missed, q('b', S), q('b2', S)], ['b'])?.id).toBe('b2');
  });
});
describe('深い迷宮（50階。10階ごとに主）', () => {
  const at = (floor: number, extra: Partial<ReturnType<typeof startAbyss>> = {}) => ({ ...startAbyss(), floor, ...extra });

  it('50階まで降り、10・20・30・40・50階が主の階', () => {
    expect(ABYSS_FLOORS).toBe(50);
    expect(LORD_EVERY).toBe(10);
    expect(lastFloor(startAbyss())).toBe(50);
    expect([10, 20, 30, 40, 50].every(f => isLordFloor(at(f)))).toBe(true);
    expect([1, 9, 11, 15, 49].some(f => isLordFloor(at(f)))).toBe(false);
  });

  it('50階を倒しきるまでは踏破にならない', () => {
    expect(delveCleared(at(11))).toBe(false);
    expect(delveCleared(at(50))).toBe(false);
    expect(delveCleared(at(51))).toBe(true);
  });

  it('10階の迷宮は今までどおり（10階で主、10階を倒せば踏破）', () => {
    const d = startDelve();
    expect(lastFloor(d)).toBe(10);
    expect(isLordFloor({ ...d, floor: 10 })).toBe(true);
    expect(isLordFloor({ ...d, floor: 9 })).toBe(false);
    expect(delveConfig({ ...d, floor: 4 })).toEqual(floorConfig(4));
  });

  it('ふつうの階は、降りるほど敵が硬く、攻撃が痛い', () => {
    const plain = Array.from({ length: ABYSS_FLOORS }, (_, i) => i + 1).filter(f => f % LORD_EVERY !== 0).map(abyssConfig);
    for (let i = 1; i < plain.length; i++) {
      expect(plain[i].enemyMaxHp).toBeGreaterThan(plain[i - 1].enemyMaxHp);
      expect(plain[i].enemyAttack).toBeGreaterThanOrEqual(plain[i - 1].enemyAttack);
    }
  });

  it('10階の主は今の迷宮の主と同じ強さ、50階の主は HP 347・攻撃 80', () => {
    expect(abyssConfig(10)).toMatchObject({ enemyMaxHp: floorConfig(10).enemyMaxHp, enemyAttack: floorConfig(10).enemyAttack });
    expect(abyssConfig(50)).toMatchObject({ enemyMaxHp: 347, enemyAttack: 80 });
    expect(abyssConfig(9)).toMatchObject({ enemyMaxHp: floorConfig(9).enemyMaxHp, enemyAttack: floorConfig(9).enemyAttack });
  });

  // 48回目のプレイテスト：深い階のふつうの敵に6〜9問かかってだれ、40階の主（HP 260）が40階の強敵（約320）より弱かった
  it('21階から、ふつうの敵の HP の増え方を1階 +3 に緩める（40階で 190）', () => {
    expect(abyssConfig(20 - 1).enemyMaxHp).toBe(30 + 5 * 19);
    expect(abyssConfig(21).enemyMaxHp).toBe(133);
    expect(abyssConfig(39).enemyMaxHp).toBe(187);
  });

  it('20〜50階の主は、手前の階の強敵より硬い', () => {
    for (const f of [20, 30, 40, 50]) expect(abyssConfig(f).enemyMaxHp).toBeGreaterThan(Math.round(abyssConfig(f - 1).enemyMaxHp * ELITE_HP));
  });

  it('主は、その手前の階の敵より硬く、深い主ほど強い', () => {
    for (const f of [10, 20, 30, 40, 50]) {
      expect(abyssConfig(f).enemyMaxHp).toBeGreaterThan(abyssConfig(f - 1).enemyMaxHp);
      expect(abyssConfig(f).enemyAttack).toBeGreaterThan(abyssConfig(f - 1).enemyAttack);
    }
    for (const f of [20, 30, 40, 50]) expect(abyssConfig(f).enemyMaxHp).toBeGreaterThan(abyssConfig(f - LORD_EVERY).enemyMaxHp);
  });

  it('戦いの決まり・宝箱の罠は、深い迷宮の強さで決まる', () => {
    expect(roomConfig(at(23)).enemyMaxHp).toBe(abyssConfig(23).enemyMaxHp);
    expect(roomConfig(at(23)).enemyAttack).toBe(abyssConfig(23).enemyAttack);
    expect(chestTrap(at(23, { hp: 100 })).hp).toBe(100 - abyssConfig(23).enemyAttack);
  });

  it('どの主の手前でも休憩所で HP+30（1つの区切りで1回）', () => {
    const d = restBeforeLord(at(20, { hp: 40 }));
    expect(d.hp).toBe(40 + LORD_REST);
    expect(restBeforeLord(d).hp).toBe(40 + LORD_REST);
    expect(restBeforeLord(at(19, { hp: 40 })).hp).toBe(40);
  });

  it('主を倒すと最大HPまで全回復し、次の主の手前でもまた休める', () => {
    const won = winFloor(at(20, { hp: 30, lordRested: true }), 12);
    expect(won.floor).toBe(21);
    expect(won.hp).toBe(delveMaxHp(won));
    expect(won.lordRested).toBeUndefined();
    expect(restBeforeLord({ ...won, floor: 30, hp: 50 }).hp).toBe(50 + LORD_REST);
  });

  it('主に負けたら全回復しない', () => {
    expect(winFloor(at(20, { hp: 30 }), 0).hp).toBe(0);
  });

  it('ふつうの階を倒しても全回復しない', () => {
    expect(winFloor(at(14, { hp: 80 }), 33).hp).toBe(33);
  });

  it('10階の迷宮では、主を倒しても全回復しない（今までどおり）', () => {
    expect(winFloor({ ...startDelve(), floor: 10, hp: 30 }, 12).hp).toBe(12);
  });

  it('行商人は、区切りごとに5階目（5・15・25・35・45階）で片方の扉に必ず出る', () => {
    for (const f of [5, 15, 25, 35, 45]) {
      for (let seed = 0; seed < 20; seed++) {
        let x = seed / 20;
        const rng = () => (x = (x * 9301 + 0.49297) % 1);
        expect(pickDoors(at(f), rng)).toContain('shop');
      }
    }
  });

  it('賞金は10階の値で止まる（ごほうび100G・技術的負債と故障は130G）。10階までは今までどおり', () => {
    expect(floorMoney(9)).toBe(90);
    expect(floorMoney(37)).toBe(floorMoney(10));
    expect(rewardMoney(at(38))).toBe(100);
    expect(rewardMoney(at(38, { doubled: true }))).toBe(200);
    expect(debtMoney(37)).toBe(debtMoney(10));
    expect(outageMoney(37)).toBe(outageMoney(10));
    expect(debtMoney(4)).toBe(70);
  });

  it('次が主の階なら、地図があっても先の扉を見せない', () => {
    expect(doorsFor(at(19, { mapped: true })).ahead).toBeUndefined();
    expect(doorsFor(at(17, { mapped: true })).ahead).toBeDefined();
  });
});
describe('奈落の大迷宮：開く条件・記録・中断・主・称号', () => {
  const at = (floor: number, extra: Partial<ReturnType<typeof startAbyss>> = {}) => ({ ...startAbyss(), floor, ...extra });

  it('10階の迷宮を踏破すると開く', () => {
    const s = newSave('t');
    expect(abyssOpen(s)).toBe(false);
    expect(abyssOpen({ ...s, tally: { ...s.tally, dungeonBest: 9 } })).toBe(false);
    expect(abyssOpen({ ...s, tally: { ...s.tally, dungeonBest: 10 } })).toBe(true);
  });

  it('奈落で降りた階は、10階の迷宮とは別に、いちばん深い階と着いた時刻を記録する', () => {
    const s = newSave('t');
    const d1 = noteDepth(s, at(24), 1000);
    expect(d1.tally.abyssBest).toBe(23);
    expect(d1.tally.abyssAt).toBe(1000);
    expect(d1.tally.dungeonBest).toBe(0);
    // 浅い階や同じ階では塗りかえない（先に着いた人が上なので、時刻も残す）
    expect(noteDepth(d1, at(24), 2000).tally.abyssAt).toBe(1000);
    expect(noteDepth(d1, at(12), 2000).tally.abyssBest).toBe(23);
    expect(noteDepth(d1, at(30), 3000).tally).toMatchObject({ abyssBest: 29, abyssAt: 3000 });
  });

  it('10階の迷宮の記録は今までどおり', () => {
    expect(noteDepth(newSave('t'), { ...startDelve(), floor: 7 }).tally).toMatchObject({ dungeonBest: 6, abyssBest: 0 });
  });

  it('主を倒したところで中断し、あとで同じ所から続ける', () => {
    const d = at(21, { hp: 120, maxHp: 130, money: 340, relics: ['log'] });
    const paused = pauseAbyss(newSave('t'), d);
    expect(paused.abyssPause).toEqual(d);
    const back = resumeAbyss(paused)!;
    expect(back.delve).toEqual(d);
    expect(back.save.abyssPause).toBeUndefined();
    expect(resumeAbyss(newSave('t'))).toBeNull();
  });

  it('中断した潜りをやめると、預かりの賞金を受け取って記録を消す', () => {
    const s = pauseAbyss({ ...newSave('t'), money: 50 }, at(31, { money: 300, borrowed: 100 }));
    const left = leavePause(s);
    expect(left.money).toBe(50 + 200);
    expect(left.abyssPause).toBeUndefined();
    expect(left.tally.abyssBest).toBe(30);
  });

  it('主は10階ごとに5体。10階の迷宮の主は今までどおり', () => {
    expect(ABYSS_LORDS).toHaveLength(5);
    expect(new Set(ABYSS_LORDS.map(l => l.name)).size).toBe(5);
    expect(lordOf(at(20))).toBe(ABYSS_LORDS[1]);
    expect(lordOf(at(50))).toBe(ABYSS_LORDS[4]);
    expect(lordOf({ ...startDelve(), floor: 10 })).toBe(DUNGEON_LORD);
  });

  it('奈落の入口：準備は10階の迷宮と同じく買え、誓約は立てない。出発したときの最深の記録を覚える', () => {
    const s = { ...newSave('t'), money: 500, tally: { ...newSave('t').tally, abyssBest: 17 } };
    const got = prepareDelve(s, ['pain'], ['food', 'map'], true)!;
    expect(got.delve).toMatchObject({ abyss: true, floor: 1, mapped: true, maxHp: MAX_HP + FOOD_HP, from: 17 });
    expect(got.delve.vows).toBeUndefined();
    expect(got.delve.stake).toBeUndefined();
    expect(got.save.money).toBe(500 - PREPS.food.price - PREPS.map.price);
  });

  it('称号：奈落を50階まで倒すと五十階の覇者、10階の迷宮を踏破すると探索的テスト、誓約5つで踏破すると誓約の覇者も', () => {
    expect(clearTitles(at(51))).toEqual(['abyss-king']);
    expect(clearTitles(at(50))).toEqual([]);
    const all = ['quick', 'dark', 'blind', 'pain', 'tough'] as const;
    expect(clearTitles({ ...startDelve([...all]), floor: 11 })).toEqual(['explorer', 'vow-master']);
    expect(clearTitles({ ...startDelve(['pain']), floor: 11 })).toEqual(['explorer']);
    expect(clearTitles({ ...startDelve(), floor: 11 })).toEqual(['explorer']);
    expect(clearTitles({ ...startDelve([...all]), floor: 10 })).toEqual([]);
  });

  it('称号：奈落の大迷宮で地下25階まで突破するとストレステスト', () => {
    const s = newSave('t');
    expect(depthTitles({ ...s, tally: { ...s.tally, abyssBest: STRESS_FLOOR } })).toEqual(['stress-test']);
    expect(depthTitles({ ...s, tally: { ...s.tally, abyssBest: STRESS_FLOOR - 1 } })).toEqual([]);
    expect(STRESS_FLOOR).toBe(25);
    // 地下25階を倒すと、記録が25階になって取れる
    expect(depthTitles(noteDepth(s, at(STRESS_FLOOR + 1)))).toEqual(['stress-test']);
    // 10階の迷宮の深さでは取れない
    expect(depthTitles({ ...s, tally: { ...s.tally, dungeonBest: 30 } })).toEqual([]);
  });
});
describe('46回目のプレイテストの中：迷宮で効かないカード・遺物がそろったあとの強敵', () => {
  const seq = (seed: number) => { let x = seed; return () => (x = (x * 9301 + 49297) % 233280) / 233280; };

  it('迷宮の行商人とごほうびには、連戦でしか効かない保険とスナップショットを出さない', () => {
    expect(DELVE_ITEMS).not.toContain('insurance');
    expect(DELVE_ITEMS).not.toContain('snapshot');
    for (let i = 0; i < 200; i++) {
      for (const id of shopOffers({ floor: 3, hp: 80, money: 100 }, seq(i)).items) expect(DELVE_ITEMS).toContain(id);
      const got = takeReward(newSave('a'), { floor: 3, hp: 80, money: 0 }, 'item', seq(i + 1000));
      expect(DELVE_ITEMS).toContain(got.item);
    }
  });

  it('遺物を全部持っていたら、強敵のごほうびは遺物のかわりに HP +50（最大HPまで）', () => {
    expect(ELITE_SPARE_HP).toBe(50);
    const all = [...RELIC_IDS];
    expect(eliteSpare({ floor: 22, hp: 60, money: 0, relics: all, maxHp: 200 }).hp).toBe(110);
    expect(eliteSpare({ floor: 22, hp: 180, money: 0, relics: all, maxHp: 200 }).hp).toBe(200);
  });
});
describe('1回の潜りで、近すぎる問題の間を空ける（46回目のプレイテストの中）', () => {
  // related：同じ節・片方の答えがもう片方の問題文や解説に出る・同じ話題（闘技場の大会と同じ決まり）
  const pool = ALL_QUESTIONS.filter(q => q.genre === 'ai');

  it('直近に出た問題と近い問題は、後ろへ回す', () => {
    const recent = pool.slice(0, 5);
    const out = spaceOut(pool.slice(5), recent.map(q => q.id));
    const firstFar = out.findIndex(q => recent.some(r => related(r, q)));
    const anyFar = pool.slice(5).some(q => !recent.some(r => related(r, q)));
    if (anyFar) expect(firstFar === -1 || out.slice(0, firstFar).every(q => !recent.some(r => related(r, q)))).toBe(true);
    expect(recent.some(r => related(r, out[0]))).toBe(false);
  });

  it('並べた先頭どうしも、間 SPACE_GAP のあいだは近くならない（近くない問題が残っているあいだ）', () => {
    expect(SPACE_GAP).toBe(40);
    const out = spaceOut(ALL_QUESTIONS, []);
    const head = out.slice(0, 30);
    for (let i = 0; i < head.length; i++) for (let j = Math.max(0, i - SPACE_GAP); j < i; j++) expect(related(head[j], head[i]), `${head[j].id} と ${head[i].id}`).toBe(false);
  });

  it('近くない問題が無くなったら、元の並びのまま出す（問題が尽きない）', () => {
    const one = pool.slice(0, 3);
    expect(spaceOut(one, one.map(q => q.id)).map(q => q.id).sort()).toEqual(one.map(q => q.id).sort());
  });

  it('闘技場だけの問題の、もとの問題とは間を空ける（もとの問題の解説で、作りかえた問題の答えが分かる）', () => {
    // 節も言葉も重ならず、related だけでは近いと分からない組
    const variant = ARENA_ONLY_QUESTIONS.find(q => q.base && questionOf(q.base) && !related(questionOf(q.base)!, q))!;
    const base = questionOf(variant.base!)!;
    expect(tooClose(base, variant)).toBe(true);
    const others = ALL_QUESTIONS.filter(q => !tooClose(q, base) && !tooClose(q, variant)).slice(0, 5);
    const out = spaceOut([variant, ...others], [base.id]);
    expect(out[0].id).not.toBe(variant.id);
  });

  it('宝箱の鍵の問題も、直近の問題と近いものは選ばない', () => {
    const recent = ALL_QUESTIONS.slice(0, 10);
    const key = keyQuestion(ALL_QUESTIONS, recent.map(q => q.id))!;
    expect(recent.some(r => related(r, key))).toBe(false);
  });
});
describe('奈落の主のボスのルール（46回目のプレイテストの中：主が弱い）', () => {
  const at = (floor: number) => ({ ...startAbyss(), floor });

  it('奈落の主は、名前に合ったボスのルールを1つずつ持ち、主の戦いに渡す', () => {
    expect(ABYSS_LORDS.map(l => l.rule)).toEqual(['enrage', 'liar', 'armor', 'hurry', 'revive']);
    for (const f of [10, 20, 30, 40, 50]) expect(roomConfig(at(f)).rule).toBe(lordOf(at(f)).rule);
  });

  it('ふつうの階と、10階の迷宮の主にはルールを付けない', () => {
    expect(roomConfig(at(19)).rule).toBeUndefined();
    expect(roomConfig({ ...startDelve(), floor: 10 }).rule).toBeUndefined();
  });
});

// 2026-12-12、ユーザー：奈落の深いところでは、闘技場に足した問題（闘技場だけの問題）も出す
describe('奈落の深いところで、闘技場だけの問題も混ぜる', () => {
  const at = (floor: number, abyss = true) => ({ floor, hp: 100, money: 0, ...(abyss ? { abyss: true as const } : {}) });
  const only = new Set(ARENA_ONLY_QUESTIONS.map(q => q.id));
  const share = (qs: readonly { id: string }[]) => qs.filter(q => only.has(q.id)).length;

  it('2体目の主を倒したあとの21階から、3割を混ぜる', () => {
    expect(ABYSS_MIX_FLOOR).toBe(21);
    expect(ABYSS_MIX_SHARE).toBe(0.3);
    const head = delveQuestions(at(21), ALL_QUESTIONS, ARENA_ONLY_QUESTIONS).slice(0, 20);
    expect(share(head)).toBeGreaterThanOrEqual(4);
    expect(share(head)).toBeLessThanOrEqual(8);
  });

  it('20階まで・10階の迷宮では混ぜない', () => {
    expect(share(delveQuestions(at(20), ALL_QUESTIONS, ARENA_ONLY_QUESTIONS))).toBe(0);
    expect(share(delveQuestions(at(9, false), ALL_QUESTIONS, ARENA_ONLY_QUESTIONS))).toBe(0);
  });

  it('混ぜ方：はじめから終わりまで、どこで切っても割合どおりに散らす（片方が尽きたら残りをそのまま）', () => {
    const out = blend(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'], ['X', 'Y', 'Z', 'W'], 0.3);
    expect(out.slice(0, 10).filter(x => x === x.toUpperCase()).length).toBe(3);
    expect(out.slice(0, 4).filter(x => x === x.toUpperCase()).length).toBe(1);
    expect(out.length).toBe(14);
    expect(blend(['a'], ['X', 'Y'], 0.3)).toEqual(['a', 'X', 'Y']);
  });

  it('潜りで出た問題は、闘技場だけの問題でも後ろへ回す', () => {
    const first = delveQuestions(at(21), ALL_QUESTIONS, ARENA_ONLY_QUESTIONS).find(q => only.has(q.id))!;
    const again = delveQuestions({ ...at(22), asked: [first.id] }, ALL_QUESTIONS, ARENA_ONLY_QUESTIONS);
    expect(again.slice(0, 40).map(q => q.id)).not.toContain(first.id);
  });
});

// 48回目のプレイテスト：30階の主の決まり「クリティカルでないと半減」が、直前の29階の強敵とまったく同じだった
describe('奈落では、主の決まりを同じ区切りの強敵に付けない', () => {
  it('21〜29階の強敵には、30階の主の決まり（armor）が出ない', () => {
    const lordRule = lordOf({ abyss: true, floor: 30 }).rule;
    for (let i = 0; i < 40; i++) {
      const got = enterRoom({ floor: 25, hp: 100, money: 0, abyss: true }, 'elite', () => i / 40);
      expect(got.rule).not.toBe(lordRule);
    }
  });

  it('10階の迷宮の強敵は、これまでどおり全部の決まりから選ぶ', () => {
    const rules = new Set(Array.from({ length: 40 }, (_, i) => enterRoom({ floor: 5, hp: 100, money: 0 }, 'elite', () => i / 40).rule));
    expect(rules.has('armor')).toBe(true);
  });
});

describe('新しい遺物4つ（48回目のプレイテストのあと。遺物が29階でそろっていた）', () => {
  it('遺物は18種類（呪いの遺物2つを含む）', () => {
    expect(RELIC_IDS).toHaveLength(18);
    for (const r of ['profiler', 'mock', 'smoke', 'budget'] as const) expect(RELICS[r]).toBeDefined();
  });

  it('プロファイラ：クリティカルになる時間が、制限時間の4割から5割にのびる', () => {
    const d = { floor: 5, hp: 100, money: 0 };
    expect(roomConfig(d).criticalRatio).toBe(0.4);
    expect(roomConfig(gainRelic(d, 'profiler')).criticalRatio).toBe(0.5);
  });

  it('モックオブジェクト・スモークテスト・エラーバジェットは、戦いの決まりに渡す', () => {
    const d = ['mock', 'smoke', 'budget'].reduce((x, r) => gainRelic(x, r as RelicId), { floor: 5, hp: 100, money: 0 } as Delve);
    expect(roomConfig(d).relics).toMatchObject({ mock: true, smoke: true, budget: true });
  });
});

// Ring of Pain の「進む前に相手が見える」にならって、強敵のルールを扉を出すときに決め、扉のカードに見せる（47回目の不慣れ：扉の段階では強敵のルールが分からない）
describe('強敵のルールは扉を出すときに決める', () => {
  const at = (floor: number) => ({ floor, hp: 100, money: 0, abyss: true as const });

  it('扉に強敵の部屋があれば、そのルールを決めて残す。部屋に入ると同じルールになる', () => {
    let d: Delve | null = null;
    for (let i = 0; i < 50 && !d; i++) {
      const got = { ...at(23), ...doorsFor(at(23)) };
      if (got.doors.includes('elite')) d = got;
    }
    expect(d!.eliteRule).toBeDefined();
    expect(enterRoom(d!, 'elite', () => 0.99).rule).toBe(d!.eliteRule);
  });

  it('扉に強敵が無ければ決めない。階を進むと前の階のルールは消える', () => {
    const plain = { ...at(23), doors: ['enemy', 'rest'] as Room[] };
    expect(doorsFor(plain).eliteRule).toBeUndefined();
    expect(winFloor({ ...at(23), doors: ['elite', 'rest'] as Room[], eliteRule: 'armor', room: 'elite' }, 80).eliteRule).toBeUndefined();
  });

  it('扉で決めるルールにも、その区切りの主の決まりは付けない', () => {
    const lordRule = lordOf(at(30)).rule;
    for (let i = 0; i < 40; i++) expect(eliteRuleFor(at(25), () => i / 40)).not.toBe(lordRule);
  });
});

// Ring of Pain の呪いの装備にならって、得と損がセットの遺物を足した（2026-12-12、ユーザー。遺物は得しか無く、そろうほど楽になっていた）
describe('呪いの遺物（デスマーチ・全数テスト）', () => {
  const d = { floor: 25, hp: 80, money: 0, abyss: true as const };

  it('遺物は18種類で、呪いの遺物には損の説明がある', () => {
    expect(RELIC_IDS).toHaveLength(18);
    expect(RELICS.deathmarch.curse).toBeTruthy();
    expect(RELICS.exhaustive.curse).toBeTruthy();
    expect(RELICS.harness.curse).toBeUndefined();
  });

  it('デスマーチは戦いの決まりに渡す', () => {
    expect(roomConfig(gainRelic(d, 'deathmarch')).relics).toMatchObject({ deathmarch: true });
  });

  it('全数テスト：手に入れると最大HPとHPが50ふえ、クリティカルが出なくなる', () => {
    const got = gainRelic(d, 'exhaustive');
    expect(delveMaxHp(got)).toBe(MAX_HP + EXHAUSTIVE_HP);
    expect(got.hp).toBe(80 + EXHAUSTIVE_HP);
    expect(roomConfig(got).criticalRatio).toBe(0);
    // 2回は効かない
    expect(gainRelic(got, 'exhaustive')).toBe(got);
  });
});

// 49回目のプレイテスト：遺物の残りが呪いの遺物1つだと、それしか並ばず断れなかった（宝箱は選べないので、そもそも出さない）
describe('呪いの遺物は断れる', () => {
  it('宝箱からは呪いの遺物が出ない（残りが呪いの遺物だけなら空）', () => {
    const allButCursed = RELIC_IDS.filter(r => !RELICS[r].curse);
    expect(chestRelic({ floor: 5, hp: 100, money: 0, relics: allButCursed }, () => 0)).toBeUndefined();
    for (let i = 0; i < 20; i++) {
      const r = chestRelic({ floor: 5, hp: 100, money: 0 }, () => i / 20);
      expect(r && RELICS[r].curse).toBeFalsy();
    }
  });
});

// 49回目のプレイテスト：全数テスト（クリティカルが出ない）を持っていても、宝箱・休憩所・回帰の部屋の問題では「クリティカル！」と出た
describe('部屋の1問勝負にも、クリティカルと時間の遺物が効く', () => {
  const d = { floor: 5, hp: 100, money: 0 };
  it('ふだんは1問勝負の決まりのまま', () => {
    expect(roomQuizConfig(d)).toMatchObject({ oneShot: true, enemyAttack: 0, criticalRatio: 0.4 });
  });
  it('全数テストならクリティカルが出ず、プロファイラなら5割、デスマーチなら時間が縮む', () => {
    expect(roomQuizConfig(gainRelic(d, 'exhaustive')).criticalRatio).toBe(0);
    expect(roomQuizConfig(gainRelic(d, 'profiler')).criticalRatio).toBe(0.5);
    expect(roomQuizConfig(gainRelic(d, 'deathmarch')).relics).toMatchObject({ deathmarch: true });
  });
});
