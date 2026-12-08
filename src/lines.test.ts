import { describe, expect, it } from 'vitest';
import { pickLine } from './lines';
import * as DL from './dungeonLines';
import * as QL from './questLines';

const memoryStore = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('台詞を、かぶらないように選ぶ', () => {
  it('同じ場面の台詞は、全部を一度ずつ出すまで同じものを出さない', () => {
    const store = memoryStore();
    const list = ['a', 'b', 'c', 'd', 'e'];
    const got = Array.from({ length: 5 }, () => pickLine('k', list, { store }));
    expect(new Set(got).size).toBe(5);
  });

  it('一巡したあとも、最後に出した台詞をすぐには出さない', () => {
    const store = memoryStore();
    const list = ['a', 'b', 'c'];
    let last = '';
    for (let i = 0; i < 30; i++) {
      const now = pickLine('k', list, { store, rng: () => 0 });
      expect(now).not.toBe(last);
      last = now;
    }
  });

  it('場面ごとに別々に数える', () => {
    const store = memoryStore();
    const a = Array.from({ length: 3 }, () => pickLine('x', ['1', '2', '3'], { store }));
    const b = Array.from({ length: 3 }, () => pickLine('y', ['1', '2', '3'], { store }));
    expect(new Set(a).size).toBe(3);
    expect(new Set(b).size).toBe(3);
  });

  it('台詞の数が変わっても（足した・減らした）、壊れずに選べる', () => {
    const store = memoryStore();
    for (let i = 0; i < 4; i++) pickLine('k', ['a', 'b', 'c', 'd'], { store });
    expect(['a', 'b']).toContain(pickLine('k', ['a', 'b'], { store }));
  });

  it('覚えておく場所が使えなくても選べる', () => {
    const broken = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } };
    expect(['a', 'b']).toContain(pickLine('k', ['a', 'b'], { store: broken }));
  });
});

describe('地下迷宮の女神の台詞', () => {
  it('よく出る場面ほど多く用意する（10回潜ってもかぶらない程度）', () => {
    // 1回の潜りで3〜5回出る場面は25本以上、0.5〜1.5回の場面は12本以上、それより少ない場面は10本以上
    const at = (n: number, ...ls: (readonly unknown[])[]) => ls.map(l => [l, n] as const);
    const rules = [
      ...at(25, DL.REWARD_INTRO, DL.REWARD_HEALED, DL.REWARD_MONEY, DL.REWARD_ITEM),
      ...at(12, DL.REST_INTRO_RETRY, DL.REST_INTRO, DL.RESTED, DL.RETRY_WON, DL.RETRY_LOST, DL.CHEST_INTRO, DL.CHEST_SKIP, DL.CHEST_TRAP,
        DL.CHEST_RELIC, DL.ELITE_WON, DL.RELIC_GOT, DL.GENRE_INTRO, DL.EVENT_DECLINED),
      ...at(10, DL.SHOP_LEAVE, DL.LORD_FRONT, DL.GATE_FIRST, DL.GATE_OPEN, DL.REWARD_INTRO_DOUBLED, DL.REWARD_INTRO_HALVED, ...Object.values(DL.EVENT_TEXT), ...Object.values(DL.EVENT_TAKEN), DL.REGRESSION_WON, DL.REGRESSION_LOST,
        DL.OUTAGE_WON, DL.OUTAGE_LOST,
        DL.DELVE_CLEARED, DL.DELVE_FALLEN, DL.DELVE_EXHAUSTED),
    ];
    // 店を出るときは、どちらでも言える台詞と合わせて選ぶので、合わせて15本以上
    rules.push(...at(7, DL.SHOP_LEAVE_TRADED, DL.SHOP_LEAVE_BROWSED));
    // 持ち物や選び方で分ける、出る回数の少ない場面
    rules.push(...at(6, DL.TRAP_LAMP_TEXT, DL.TRAP_LAMP_TAKEN, DL.FLAKY_LEFT));
    for (const [l, n] of rules) expect(l.length).toBeGreaterThanOrEqual(n);
    // 全部の場面を数えている（場面を足したら、ここにも足す）
    const all = Object.values(DL).flatMap(v => (Array.isArray(v) ? [v] : Object.values(v)));
    expect(rules.length).toBe(all.length);
  });

  it('同じ場面に、同じ台詞が2つ入っていない', () => {
    const all = Object.values(DL).flatMap(v => (Array.isArray(v) ? [v] : Object.values(v))) as (readonly unknown[])[];
    for (const list of all) {
      const texts = list.map(x => JSON.stringify(typeof x === 'function' ? (x as (...a: unknown[]) => unknown)('X', 'Y') : x));
      expect(new Set(texts).size).toBe(texts.length);
    }
  });

  it('イベントの説明には、呼ぶ側の数字が入る', () => {
    for (const f of DL.EVENT_TEXT.debt) expect(f('70G')).toContain('70G');
    for (const f of DL.EVENT_TEXT.pair) expect(f('8G')).toContain('8G');
    for (const f of DL.EVENT_TEXT.regression) expect(f(20, 10)).toMatch(/20[\s\S]*10/);
    for (const f of DL.EVENT_TEXT.review) expect(f(10)).toContain('10');
    for (const f of DL.EVENT_TEXT.outage) expect(f('70G', 10)).toMatch(/70G[\s\S]*10/);
    for (const f of DL.EVENT_TEXT.flaky) expect(f(5)).toContain('+5秒');
    for (const f of DL.OUTAGE_WON) expect(f('70G')[0]).toContain('70G');
    for (const f of DL.OUTAGE_LOST) expect(f(33)[0]).toContain('33');
  });
});

describe('地域の連戦・手配書・ボス・試験の女神の台詞', () => {
  it('よく出る場面ほど多く用意する（10回遊んでもかぶらない程度）', () => {
    const at = (n: number, ...ls: (readonly unknown[])[]) => ls.map(l => [l, n] as const);
    const rules = [
      ...at(30, QL.QUEST_WON),
      ...at(20, QL.QUEST_WON_SHAKY, QL.QUEST_WON_HURT),
      ...at(18, QL.WANTED_WON_GUILD, QL.WANTED_WON_OWN, QL.WANTED_LOST_LEAD),
      ...at(15, QL.QUEST_FALLEN),
      ...at(10, QL.QUEST_EXHAUSTED, QL.BOSS_NEXT, QL.BOSS_NEXT_HURT, QL.BOSS_FALLEN),
      ...at(8, QL.FINAL_FALLEN, QL.EXAM_FAILED_CLOSE, QL.EXAM_FAILED),
    ];
    for (const [l, n] of rules) expect(l.length).toBeGreaterThanOrEqual(n);
    expect(rules.length).toBe(Object.keys(QL).length);
  });

  it('同じ場面に、同じ台詞が2つ入っていない', () => {
    for (const list of Object.values(QL) as (readonly unknown[])[]) {
      const texts = list.map(x => JSON.stringify(typeof x === 'function' ? (x as (n: number) => unknown)(42) : x));
      expect(new Set(texts).size).toBe(texts.length);
    }
  });

  it('ボスの手前で HP が少ないときの台詞は、残りのHPを言う', () => {
    for (const f of QL.BOSS_NEXT_HURT) expect(f(37)[0]).toContain('37');
  });
});
