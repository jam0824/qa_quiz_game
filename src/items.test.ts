import { describe, it, expect } from 'vitest';
import { ITEMS, ITEM_IDS, PACK, SELL_PRICE, SLOTS, buyPack, buySlot, drawItem, sellItems, slotPrice, useItem, fallWithInsurance, startArrange, moveCard, leftInTray, toSell, finishArrange, fillEmpty, autoArrange, usableInBattle, battleHand } from './items';
import { newSave, startRun, winStage, MAX_HP, type Save } from './progress';
import { cardOf } from './cards';

const rich = (over: Partial<Save> = {}): Save => ({ ...newSave('a'), money: 1000, ...over });
/** いつも同じ値を返す乱数 */
const fixed = (v: number) => () => v;

describe('道具のカード', () => {
  it('7種類あり、どれにも名前・効き目・絵がある', () => {
    expect(ITEM_IDS).toHaveLength(7);
    for (const id of ITEM_IDS) {
      expect(ITEMS[id].name, id).not.toBe('');
      expect(ITEMS[id].effect, id).not.toBe('');
      expect(ITEMS[id].image, id).toBe(`items/${id}.webp`);
    }
  });

  it('効き目の文は、使う場面を言い直さない（使う場面はカードの札に出ている）', () => {
    for (const id of ITEM_IDS) expect(ITEMS[id].effect, id).not.toMatch(/^(戦闘中に使う|連戦で敵を倒したあとに使う|持っているだけで効く|連戦の途中でギルドへ帰るときに使う)。/);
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

  it('使った枚数を記録に数える（条件つきのカードの判定に使う）', () => {
    const s = useItem(useItem(rich({ items: ['cut', 'retry'] }), 'cut'), 'retry');
    expect(s.tally.itemsUsed).toBe(2);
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
    expect(r.save.huntCards).toEqual([best.source]);
  });

  it('保険で守るのはカード1枚だけ。預かりの賞金は持ち帰れない', () => {
    const run = winStage(startRun('basic'), MAX_HP, 10);
    const r = fallWithInsurance(rich({ money: 0, items: ['insurance'] }), run);
    expect(r.kept).toBeDefined();
    expect(r.save.money).toBe(0);
  });

  it('保険を持っていなければ、何も持ち帰れない', () => {
    const r = fallWithInsurance(rich({ items: ['cut'] }), lootRun());
    expect(r.kept).toBeUndefined();
    expect(r.save.huntCards).toEqual([]);
  });

  it('新しく拾ったカードが無ければ、保険は減らない', () => {
    const r = fallWithInsurance(rich({ items: ['insurance'] }), startRun('basic'));
    expect(r.kept).toBeUndefined();
    expect(r.save.items).toEqual(['insurance']);
  });
});

describe('束を開けたあと：持ち枠・置き場・捨てる枠へ入れる', () => {
  // 持ち物2枚（切り分け・リトライ）に、束の3枚（デバッガ・保険・応急手当）が足された記録
  const opened = (over: Partial<Save> = {}) => rich({ money: 0, items: ['cut', 'retry', 'debugger', 'insurance', 'firstaid'], ...over });

  it('空き枠に全部入れる：置き場のカードを、空いた枠へ左から順に入れる', () => {
    const a = fillEmpty(startArrange(opened(), 3));
    expect(a.slots).toEqual(['cut', 'retry', 'debugger', 'insurance', 'firstaid']);
    expect(leftInTray(a)).toEqual([]);
  });

  it('空き枠に全部入れる：枠が足りなければ、入らなかったカードは置き場に残る', () => {
    const a = fillEmpty(startArrange(opened({ items: ['cut', 'retry', 'cut', 'retry', 'debugger', 'insurance', 'firstaid'] }), 3));
    expect(a.slots).toEqual(['cut', 'retry', 'cut', 'retry', 'debugger']);
    expect(a.tray).toEqual([null, 'insurance', 'firstaid']);
  });

  it('空き枠に束の全部が入るなら、はじめから空いた枠へ入れて、置き場は出さない', () => {
    const a = autoArrange(startArrange(opened(), 3));
    expect(a.slots).toEqual(['cut', 'retry', 'debugger', 'insurance', 'firstaid']);
    expect(a.tray).toEqual([]);
    expect(leftInTray(a)).toEqual([]);
  });

  it('空き枠が束の枚数より少なければ、置き場に並べたまま', () => {
    const a = startArrange(opened({ items: ['cut', 'retry', 'cut', 'debugger', 'insurance', 'firstaid'] }), 3);
    expect(autoArrange(a)).toBe(a);
  });

  it('今の持ち物は持ち枠に、束の3枚は置き場に並ぶ。空いた枠は空のまま', () => {
    const a = startArrange(opened(), 3);
    expect(a.slots).toEqual(['cut', 'retry', null, null, null]);
    expect(a.tray).toEqual(['debugger', 'insurance', 'firstaid']);
    expect(a.trash).toEqual([]);
  });

  it('置き場のカードを空いた枠へ入れると、置き場のその場所は空く', () => {
    const a = moveCard(startArrange(opened(), 3), { zone: 'tray', index: 1 }, { zone: 'slot', index: 4 });
    expect(a.slots).toEqual(['cut', 'retry', null, null, 'insurance']);
    expect(a.tray).toEqual(['debugger', null, 'firstaid']);
  });

  it('埋まっている枠へ入れると、入っていたカードと入れ替わる', () => {
    const a = moveCard(startArrange(opened(), 3), { zone: 'tray', index: 0 }, { zone: 'slot', index: 0 });
    expect(a.slots[0]).toBe('debugger');
    expect(a.tray[0]).toBe('cut');
  });

  it('枠どうしでも入れ替えられる', () => {
    const a = moveCard(startArrange(opened(), 3), { zone: 'slot', index: 0 }, { zone: 'slot', index: 1 });
    expect(a.slots.slice(0, 2)).toEqual(['retry', 'cut']);
  });

  it('捨てる枠へ入れられ、捨てる枠から空いた場所へ戻すこともできる', () => {
    let a = moveCard(startArrange(opened(), 3), { zone: 'slot', index: 0 }, { zone: 'trash', index: 0 });
    expect(a.slots[0]).toBeNull();
    expect(a.trash).toEqual(['cut']);
    a = moveCard(a, { zone: 'trash', index: 0 }, { zone: 'slot', index: 3 });
    expect(a.slots[3]).toBe('cut');
    expect(a.trash).toEqual([]);
  });

  it('捨てる枠のカードを埋まっている枠へ戻すと、入っていたカードが捨てる枠へ行く', () => {
    let a = moveCard(startArrange(opened(), 3), { zone: 'tray', index: 0 }, { zone: 'trash', index: 0 });
    a = moveCard(a, { zone: 'trash', index: 0 }, { zone: 'slot', index: 1 });
    expect(a.slots[1]).toBe('debugger');
    expect(a.trash).toEqual(['retry']);
  });

  it('空の場所から動かしても、同じ場所へ動かしても何も変わらない', () => {
    const a = startArrange(opened(), 3);
    expect(moveCard(a, { zone: 'slot', index: 4 }, { zone: 'slot', index: 0 })).toBe(a);
    expect(moveCard(a, { zone: 'slot', index: 0 }, { zone: 'slot', index: 0 })).toBe(a);
  });

  it('置き場に残したカードも、捨てる枠のカードと同じく売る', () => {
    let a = startArrange(opened(), 3);
    a = moveCard(a, { zone: 'tray', index: 0 }, { zone: 'slot', index: 2 }); // デバッガだけ持ち枠へ
    a = moveCard(a, { zone: 'slot', index: 0 }, { zone: 'trash', index: 0 }); // 切り分けを捨てる
    expect(leftInTray(a)).toEqual(['insurance', 'firstaid']);
    expect(toSell(a)).toEqual(['cut', 'insurance', 'firstaid']);
    const s = finishArrange(opened(), a);
    expect(s.items).toEqual(['retry', 'debugger']);
    expect(s.money).toBe(SELL_PRICE * 3);
  });

  it('決めると、枠のカードが並べた順に持ち物になり、捨てたカード1枚につき賞金が入る', () => {
    let a = startArrange(opened({ items: ['cut', 'retry', 'cut', 'retry', 'cut', 'debugger', 'insurance', 'firstaid'] }), 3);
    expect(a.slots).toEqual(['cut', 'retry', 'cut', 'retry', 'cut']);
    a = moveCard(a, { zone: 'tray', index: 0 }, { zone: 'slot', index: 0 }); // デバッガを入れ、切り分けが置き場へ
    a = moveCard(a, { zone: 'tray', index: 0 }, { zone: 'trash', index: 0 });
    a = moveCard(a, { zone: 'tray', index: 1 }, { zone: 'trash', index: 0 });
    a = moveCard(a, { zone: 'tray', index: 2 }, { zone: 'trash', index: 0 });
    expect(leftInTray(a)).toEqual([]);
    const s = finishArrange(opened(), a);
    expect(s.items).toEqual(['debugger', 'retry', 'cut', 'retry', 'cut']);
    expect(s.money).toBe(SELL_PRICE * 3);
  });
});

describe('応急手当は、HP を持ち越す戦いの中でも使える（2026-12-19）', () => {
  it('地域の連戦・迷宮（クエストとボス）・最後のルートコーズでは、戦いの中で使える', () => {
    expect(usableInBattle('firstaid', 'quest')).toBe(true);
    expect(usableInBattle('firstaid', 'boss')).toBe(true);
    expect(usableInBattle('firstaid', 'final')).toBe(true);
  });

  it('手配書の1問勝負と闘技場では使えない。戦闘中のカードはこれまでどおり、保険とスナップショットは戦いの中では使えない', () => {
    expect(usableInBattle('firstaid', 'wanted')).toBe(false);
    expect(usableInBattle('firstaid', 'arena')).toBe(false);
    expect(usableInBattle('cut', 'quest')).toBe(true);
    expect(usableInBattle('insurance', 'final')).toBe(false);
    expect(usableInBattle('snapshot', 'quest')).toBe(false);
  });
});

describe('battleHand（戦闘の手札の並び）', () => {
  it('同じカードは1つにまとめ、枚数と最初の位置を持つ', () => {
    expect(battleHand(['debugger', 'cut', 'retry', 'debugger', 'cut', 'retry'], 'quest')).toEqual([
      { id: 'debugger', i: 0, n: 2 },
      { id: 'cut', i: 1, n: 2 },
      { id: 'retry', i: 2, n: 2 },
    ]);
  });
  it('戦闘で使えないカードは並べない（応急手当は並べる。手配書では並べない）', () => {
    expect(battleHand(['insurance', 'firstaid', 'cut'], 'quest')).toEqual([{ id: 'firstaid', i: 1, n: 1 }, { id: 'cut', i: 2, n: 1 }]);
    expect(battleHand(['insurance', 'firstaid', 'cut'], 'wanted')).toEqual([{ id: 'cut', i: 2, n: 1 }]);
  });
  it('持ち枠が6つでも、並ぶボタンは戦闘で使える種類の数（5つ）までになる', () => {
    for (const kind of ['quest', 'boss', 'final']) {
      const kinds = ITEM_IDS.filter(id => usableInBattle(id, kind));
      expect(kinds.length).toBeLessThanOrEqual(5);
      expect(battleHand([...kinds, ...kinds].slice(0, SLOTS.max), kind).length).toBeLessThanOrEqual(5);
    }
  });
});
