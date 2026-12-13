import { describe, it, expect } from 'vitest';
import { newSave } from './progress';
import {
  RELICS, RELIC_IDS, startDelve, startAbyss, relicChoices, chestRelic, gainRelic, dropRelic, roomConfig, winFloor, delveMaxHp,
  HAMMER_HP, REFACTOR_HAMMER_HP, REGRESSION_SUITE_HEAL, EXHAUSTIVE_HP, shopRelicPrice, SHOP_RELIC_PRICES, shopOffers, buyShopRelic,
  DELVE_TOOLS, TOOL_IDS, TOOL_PRICE, TOOL_SLOTS, buyShopTool, useStub, rerollDoors, spendTool, STUB_CUT,
  RARITY_WEIGHT, RELIC_SLOTS, relicsFull, type Delve, type RelicId,
} from './dungeon';
import { takeRelic } from './dungeonSim';
import { RELIC_SETS, SET_IDS, setsOf, completesSet, RARITY_NAMES } from './relicSets';

const at = (over: Partial<Delve> = {}): Delve => ({ ...startDelve(), ...over });
const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]; };
const count = <T extends string>(xs: T[]) => xs.reduce((m, x) => ({ ...m, [x]: (m[x] ?? 0) + 1 }), {} as Record<T, number>);

describe('遺物のレア度', () => {
  it('遺物は18種類。ふつう6・珍しい8・伝説4で、どれにも名前・効き目・絵・レア度がある', () => {
    expect(RELIC_IDS).toHaveLength(18);
    expect(count(RELIC_IDS.map(r => RELICS[r].rarity))).toEqual({ common: 6, rare: 8, legend: 4 });
    for (const r of RELIC_IDS) expect(RELICS[r].image, r).toBe(`dungeon/relic_${r}.webp`);
    expect(RARITY_NAMES).toEqual({ common: 'ふつう', rare: '珍しい', legend: '伝説' });
  });

  it('呪いの遺物は伝説にしない', () => {
    for (const r of RELIC_IDS) if (RELICS[r].curse) expect(RELICS[r].rarity, r).not.toBe('legend');
  });

  it('入口で持ちこむ遺物には、伝説は並ばない', () => {
    for (let i = 0; i < 200; i++) {
      for (const r of relicChoices(at(), Math.random, 3, 'start')) expect(RELICS[r].rarity).not.toBe('legend');
    }
  });

  it('強敵の3択は、宝箱より伝説が出やすい', () => {
    let elite = 0;
    let chest = 0;
    for (let i = 0; i < 3000; i++) {
      if (RELICS[relicChoices(at({ floor: 5 }), Math.random, 1, 'elite')[0]].rarity === 'legend') elite++;
      if (RELICS[chestRelic(at({ floor: 5 }))!].rarity === 'legend') chest++;
    }
    expect(RARITY_WEIGHT.elite.legend).toBeGreaterThan(RARITY_WEIGHT.chest.legend);
    expect(elite).toBeGreaterThan(chest * 1.5);
  });

  it('深い階ほど、伝説が出やすい', () => {
    let shallow = 0;
    let deep = 0;
    for (let i = 0; i < 3000; i++) {
      if (RELICS[relicChoices({ ...startAbyss(), floor: 2 }, Math.random, 1, 'elite')[0]].rarity === 'legend') shallow++;
      if (RELICS[relicChoices({ ...startAbyss(), floor: 42 }, Math.random, 1, 'elite')[0]].rarity === 'legend') deep++;
    }
    expect(deep).toBeGreaterThan(shallow * 1.5);
  });

  it('並ぶ遺物はちがうもので、持っている遺物と、外したい遺物は並ばない', () => {
    const d = at({ relics: ['harness', 'log'] });
    for (let i = 0; i < 100; i++) {
      const offers = relicChoices(d, Math.random, 3, 'elite', ['mock']);
      expect(new Set(offers).size).toBe(3);
      for (const r of ['harness', 'log', 'mock'] as RelicId[]) expect(offers).not.toContain(r);
    }
  });

  it('宝箱は呪いの遺物を出さない', () => {
    const d = at({ relics: RELIC_IDS.filter(r => !RELICS[r].curse && r !== 'mock') });
    for (let i = 0; i < 50; i++) expect(chestRelic(d)).toBe('mock');
  });

  it('行商人の遺物の値段は、レア度で変わる（ふつう < 珍しい < 伝説）', () => {
    expect(SHOP_RELIC_PRICES.common).toBeLessThan(SHOP_RELIC_PRICES.rare);
    expect(SHOP_RELIC_PRICES.rare).toBeLessThan(SHOP_RELIC_PRICES.legend);
    expect(shopRelicPrice('gate')).toBe(SHOP_RELIC_PRICES.legend);
    const d = at({ money: SHOP_RELIC_PRICES.legend - 1, shop: { items: [], relic: 'gate', sold: [] } });
    expect(buyShopRelic(d)).toBeNull();
    const bought = buyShopRelic({ ...d, money: SHOP_RELIC_PRICES.legend })!;
    expect(bought.relics).toEqual(['gate']);
    expect(bought.money).toBe(0);
  });
});

describe('遺物の組（2つそろうと効く）', () => {
  it('組は7つ。どれも2つの遺物の組で、名前と効き目があり、同じ遺物を2つの組に使わない', () => {
    expect(SET_IDS).toHaveLength(7);
    const used = SET_IDS.flatMap(id => RELIC_SETS[id].pair);
    expect(new Set(used).size).toBe(used.length);
    for (const id of SET_IDS) {
      expect(RELIC_SETS[id].name, id).toBeTruthy();
      expect(RELIC_SETS[id].effect, id).toBeTruthy();
      for (const r of RELIC_SETS[id].pair) expect(RELIC_IDS, id).toContain(r);
    }
  });

  it('伝説の遺物と珍しい遺物を、それぞれどこかの組に入れる（組の片方が珍しいと、そろったときにうれしい）', () => {
    const used = SET_IDS.flatMap(id => RELIC_SETS[id].pair);
    expect(used.some(r => RELICS[r].rarity === 'legend')).toBe(true);
    expect(used.filter(r => RELICS[r].rarity === 'rare').length).toBeGreaterThanOrEqual(3);
  });

  it('2つそろった組だけ数える', () => {
    expect(setsOf(['log'])).toEqual([]);
    expect(setsOf(['log', 'rca', 'mock'])).toEqual(['incident']);
    expect(setsOf(['harness', 'assertion', 'ci', 'smoke'])).toEqual(expect.arrayContaining(['automation', 'pipeline']));
  });

  it('並んだ遺物を取ると組がそろうかを教える', () => {
    expect(completesSet(['log'], 'rca')).toBe('incident');
    expect(completesSet(['log'], 'mock')).toBeUndefined();
    expect(completesSet([], 'rca')).toBeUndefined();
  });

  it('組の片方を持っていると、もう片方が並びやすい', () => {
    let partner = 0;
    let plain = 0;
    for (let i = 0; i < 3000; i++) {
      if (relicChoices(at({ relics: ['log'] }), Math.random, 1, 'elite')[0] === 'rca') partner++;
      if (relicChoices(at({ relics: ['mock'] }), Math.random, 1, 'elite')[0] === 'rca') plain++;
    }
    expect(partner).toBeGreaterThan(plain * 1.4);
  });

  it('そろった組は、戦いの決まりに渡す', () => {
    expect(roomConfig(at({ relics: ['harness', 'assertion'] })).relics?.sets).toEqual(['automation']);
    expect(roomConfig(at({ relics: ['harness'] })).relics?.sets).toBeUndefined();
  });

  it('継続的リファクタリング（槌＋回帰テストスイート）：槌で増える最大HPが、階ごとに5から8になる', () => {
    expect(REFACTOR_HAMMER_HP).toBeGreaterThan(HAMMER_HP);
    const one = winFloor(at({ relics: ['hammer'] }), 100);
    const both = winFloor(at({ relics: ['hammer', 'regression'] }), 100);
    expect(delveMaxHp(one)).toBe(100 + HAMMER_HP);
    expect(delveMaxHp(both)).toBe(100 + REFACTOR_HAMMER_HP);
  });

  it('炎上案件（デスマーチ＋全数テスト）は、部屋の1問勝負の時間にも効く', () => {
    expect(roomConfig(at({ relics: ['deathmarch', 'exhaustive'] })).relics?.sets).toEqual(['blaze']);
  });
});

describe('新しい遺物の、迷宮の側の効き目', () => {
  it('回帰テストスイート：階を突破するたびに HP が回復する（最大HPまで。倒れていれば回復しない）', () => {
    expect(winFloor(at({ relics: ['regression'] }), 50).hp).toBe(50 + REGRESSION_SUITE_HEAL);
    expect(winFloor(at({ relics: ['regression'] }), 98).hp).toBe(100);
    expect(winFloor(at({ relics: ['regression'] }), 0).hp).toBe(0);
  });

  it('戦いの遺物（カナリア・CI・ゲート・ルートコーズ分析・ピラミッド）は、戦いの決まりに渡す', () => {
    const c = roomConfig(at({ relics: ['canary', 'ci', 'gate', 'rca', 'pyramid'] }));
    expect(c.relics).toMatchObject({ canary: true, ci: true, gate: true, rca: true, pyramid: true });
  });

  // 53回目のプレイテスト：使い終えた品質ゲートを手放すと、また候補に出た。取っても使えない
  it('品質ゲートを使い終えたら、手放しても候補に並ばない（強敵・宝箱・行商人）', () => {
    const d = at({ gateUsed: true, relics: RELIC_IDS.filter(r => r !== 'gate' && r !== 'mock') });
    for (let i = 0; i < 30; i++) {
      expect(relicChoices(d, Math.random, 3, 'elite')).toEqual(['mock']);
      expect(chestRelic(d)).toBe('mock');
    }
  });

  it('品質ゲートは、潜りで一度使ったらもう渡さない', () => {
    expect(roomConfig(at({ relics: ['gate'], gateUsed: true })).relics?.gate).toBeUndefined();
  });
});

describe('遺物の持ち枠', () => {
  it('遺物は8つまで。道具のカードの持ち枠とは別', () => {
    expect(RELIC_SLOTS).toBe(8);
    const seven = at({ relics: ['harness', 'log', 'lamp', 'mock', 'smoke', 'budget', 'ci'] });
    expect(relicsFull(seven)).toBe(false);
    expect(relicsFull(gainRelic(seven, 'canary'))).toBe(true);
  });

  it('試算の遊び手：枠がいっぱいなら、組に入っていないいちばん低いレア度の遺物を手放して、それより良いものだけ取る', () => {
    const full = at({ relics: ['harness', 'assertion', 'log', 'mock', 'smoke', 'budget', 'hammer', 'toggle'] });
    // 伝説は取る。手放すのは、組（ハーネス＋アサーション）に入っていない、ふつうの遺物
    const got = takeRelic(full, 'pyramid')!;
    expect(got.relics).toHaveLength(8);
    expect(got.relics).toContain('pyramid');
    expect(got.relics).toEqual(expect.arrayContaining(['harness', 'assertion']));
    // ふつうの遺物どうしは、組がそろうときだけ取る
    expect(takeRelic(full, 'canary')).toBeNull();
    expect(takeRelic({ ...full, relics: ['harness', 'assertion', 'lamp', 'mock', 'smoke', 'budget', 'hammer', 'toggle'] }, 'canary')!.relics).toContain('canary');
  });
});

describe('遺物を手放す', () => {
  it('手放すと、その遺物は無くなる。全数テストを手放すと、増えた最大HPも戻る', () => {
    const d = gainRelic(gainRelic(at({ hp: 80 }), 'exhaustive'), 'log');
    expect(delveMaxHp(d)).toBe(100 + EXHAUSTIVE_HP);
    const dropped = dropRelic(d, 'exhaustive');
    expect(dropped.relics).toEqual(['log']);
    expect(delveMaxHp(dropped)).toBe(100);
    expect(dropped.hp).toBe(100);
    expect(dropRelic(at({ hp: 40, relics: ['exhaustive'], maxHp: 150 }), 'exhaustive').hp).toBe(40);
  });

  it('アサーションを手放すと、数えはじめも消える（取り直すと、そこから数える）', () => {
    const d = dropRelic(gainRelic(at({ hits: 5 }), 'assertion'), 'assertion');
    expect(d.assertionFrom).toBeUndefined();
    expect(gainRelic({ ...d, hits: 9 }, 'assertion').assertionFrom).toBe(9);
  });
});

describe('迷宮だけの道具（行商人が売り、潜りのあいだだけ使える）', () => {
  it('道具は3種類で、名前・効き目・絵がある', () => {
    expect(TOOL_IDS).toEqual(['reestimate', 'refactor', 'stub']);
    for (const t of TOOL_IDS) expect(DELVE_TOOLS[t].image, t).toBe(`dungeon/tool_${t}.webp`);
  });

  it('行商人は道具を1つ並べ、預かりの賞金で買える。持てるのは2つまで', () => {
    expect(shopOffers(at(), seq(0.1, 0.5, 0.9, 0.3, 0.2)).tool).toBeDefined();
    const d = at({ money: TOOL_PRICE, shop: { items: [], tool: 'stub', sold: [] } });
    const got = buyShopTool(d)!;
    expect(got.tools).toEqual(['stub']);
    expect(got.money).toBe(0);
    expect(buyShopTool(got)).toBeNull();
    expect(buyShopTool({ ...d, money: TOOL_PRICE - 1 })).toBeNull();
    expect(buyShopTool({ ...d, tools: Array(TOOL_SLOTS).fill('refactor') })).toBeNull();
  });

  it('スタブ：次に戦う階の敵のHPがへり、戦ったら効き目は消える', () => {
    const d = useStub(at({ tools: ['stub'], floor: 3 }))!;
    expect(d.tools).toEqual([]);
    expect(roomConfig(d).enemyMaxHp).toBe(Math.round(roomConfig(at({ floor: 3 })).enemyMaxHp * (1 - STUB_CUT)));
    expect(winFloor(d, 80).next?.stub).toBeUndefined();
    expect(useStub(at({ tools: [] }))).toBeNull();
  });

  it('再見積り：この階の扉を引き直す（地図で見えている次の階の扉はそのまま）', () => {
    const d = at({ floor: 3, tools: ['reestimate'], doors: ['enemy', 'rest'], ahead: ['chest', 'shop'] });
    const r = rerollDoors(d, seq(0.99, 0.99))!;
    expect(r.tools).toEqual([]);
    expect(r.doors).toHaveLength(2);
    expect(r.doors).not.toEqual(['enemy', 'rest']);
    expect(r.ahead).toEqual(['chest', 'shop']);
    expect(rerollDoors(at({ doors: ['enemy', 'rest'] }))).toBeNull();
    // 53回目のプレイテスト：同じ2つの扉が並び順だけ替えて出た
    for (let i = 0; i < 50; i++) {
      const again = rerollDoors(at({ floor: 3, tools: ['reestimate'], doors: ['enemy', 'rest'] }))!;
      expect([...again.doors!].sort()).not.toEqual(['enemy', 'rest']);
    }
  });

  it('リファクタリング計画は、使うと1つ減る（手放して選び直す画面へ）', () => {
    expect(spendTool(at({ tools: ['refactor', 'stub'] }), 'refactor')!.tools).toEqual(['stub']);
    expect(spendTool(at({ tools: ['stub'] }), 'refactor')).toBeNull();
  });

  it('道具は潜りのものなので、記録の持ち物（道具のカード）には入らない', () => {
    const s = newSave('t');
    buyShopTool(at({ money: TOOL_PRICE, shop: { items: [], tool: 'stub', sold: [] } }));
    expect(s.items).toEqual([]);
  });
});
