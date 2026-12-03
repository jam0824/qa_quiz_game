import { describe, it, expect } from 'vitest';
import { ITEMS, ITEM_IDS, PACK, SELL_PRICE, SLOTS, buyPack, buySlot, drawItem, sellItems, slotPrice, useItem, fallWithInsurance } from './items';
import { newSave, startRun, winStage, MAX_HP, type Save } from './progress';
import { cardOf } from './cards';

const rich = (over: Partial<Save> = {}): Save => ({ ...newSave('a'), money: 1000, ...over });
/** いつも同じ値を返す乱数 */
const fixed = (v: number) => () => v;

describe('道具のカード', () => {
  it('6種類あり、どれにも名前・効き目・絵がある', () => {
    expect(ITEM_IDS).toHaveLength(6);
    for (const id of ITEM_IDS) {
      expect(ITEMS[id].name, id).not.toBe('');
      expect(ITEMS[id].effect, id).not.toBe('');
      expect(ITEMS[id].image, id).toBe(`items/${id}.webp`);
    }
  });

  it('絵のファイルがそろっている', () => {
    const files = Object.keys(import.meta.glob('../public/assets/items/*.webp')).map(f => f.replace('../public/assets/', ''));
    for (const id of ITEM_IDS) expect(files).toContain(ITEMS[id].image);
  });

  it('束から出るカードは、乱数しだいでどの種類も出る', () => {
    const got = new Set(Array.from({ length: 100 }, (_, i) => drawItem(fixed(i / 100))));
    expect([...got].sort()).toEqual([...ITEM_IDS].sort());
  });
});

describe('持ち枠', () => {
  it('はじめは5枠で、賞金は0、道具は持っていない', () => {
    const s = newSave('a');
    expect(s.slots).toBe(SLOTS.start);
    expect(SLOTS.start).toBe(5);
    expect(s.money).toBe(0);
    expect(s.items).toEqual([]);
  });

  it('賞金で1枠ずつ広げられ、だんだん高くなる。8枠より先は広げられない', () => {
    expect(slotPrice(5)).toBeLessThan(slotPrice(6)!);
    expect(slotPrice(6)).toBeLessThan(slotPrice(7)!);
    expect(slotPrice(SLOTS.max)).toBeNull();
    let s = rich({ money: 5000 });
    for (let i = 0; i < 3; i++) s = buySlot(s)!;
    expect(s.slots).toBe(8);
    expect(buySlot(s)).toBeNull();
  });

  it('賞金が足りなければ広げられない', () => {
    expect(buySlot(rich({ money: slotPrice(5)! - 1 }))).toBeNull();
    expect(buySlot(rich({ money: slotPrice(5)! }))?.money).toBe(0);
  });
});

describe('束を買う', () => {
  it('賞金を払うと、カードが3枚出て持ち物に入る', () => {
    const r = buyPack(rich(), fixed(0))!;
    expect(r.drawn).toHaveLength(PACK.size);
    expect(r.save.items).toEqual(r.drawn);
    expect(r.save.money).toBe(1000 - PACK.price);
  });

  it('賞金が足りなければ買えない', () => {
    expect(buyPack(rich({ money: PACK.price - 1 }), fixed(0))).toBeNull();
  });

  it('枠が足りなくても、いったん全部入る（あとで手放すカードを選ぶ）', () => {
    const s = rich({ items: ['cut', 'cut', 'cut', 'cut'] });
    expect(buyPack(s, fixed(0))!.save.items).toHaveLength(7);
  });
});

describe('売る・使う', () => {
  it('選んだカードを手放すと、1枚につき少しの賞金になる', () => {
    const s = sellItems(rich({ money: 0, items: ['cut', 'retry', 'snapshot'] }), [0, 2]);
    expect(s.items).toEqual(['retry']);
    expect(s.money).toBe(SELL_PRICE * 2);
  });

  it('使うと、その種類のカードが1枚だけ減る', () => {
    expect(useItem(rich({ items: ['cut', 'retry', 'cut'] }), 'cut').items).toEqual(['retry', 'cut']);
  });

  it('持っていないカードは使えない（何も変わらない）', () => {
    const s = rich({ items: ['retry'] });
    expect(useItem(s, 'cut')).toBe(s);
  });
});

describe('保険（倒れたとき）', () => {
  const lootRun = () => winStage(winStage(startRun('basic'), MAX_HP), MAX_HP); // basic-1, basic-2 を拾った

  it('保険を持っていれば1枚使い、拾ったカードのうちレア度がいちばん高い1枚を持ち帰る（同じなら、あとで拾ったほう）', () => {
    const r = fallWithInsurance(rich({ items: ['insurance', 'cut'] }), lootRun());
    const [first, second] = [cardOf('basic-1')!, cardOf('basic-2')!];
    const best = second.rarity >= first.rarity ? second : first;
    expect(r.kept?.no).toBe(best.no);
    expect(r.save.items).toEqual(['cut']);
    expect(r.save.clearedQuests).toEqual([best.source]);
  });

  it('保険を持っていなければ、何も持ち帰れない', () => {
    const r = fallWithInsurance(rich({ items: ['cut'] }), lootRun());
    expect(r.kept).toBeUndefined();
    expect(r.save.clearedQuests).toEqual([]);
  });

  it('新しく拾ったカードが無ければ、保険は減らない', () => {
    const r = fallWithInsurance(rich({ items: ['insurance'] }), startRun('basic'));
    expect(r.kept).toBeUndefined();
    expect(r.save.items).toEqual(['insurance']);
  });
});
