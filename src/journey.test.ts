import { describe, it, expect } from 'vitest';
import { storeJourney, loadJourney, clearJourney, stillHas, askedFor, questionItems, timedOutWhileAway, savedQuestions, type Journey } from './journey';
import { startRun, winStage } from './progress';
import { startDelve } from './dungeon';
import { createBattle, snapshotBattle, DEFAULT_CONFIG, type Question } from './battle';

/** localStorage の代わり（読み込み直しても残る入れ物） */
const memoryStore = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), raw: m };
};

const q: Question = { id: 'basic-x', type: 'choice', text: '問題', choices: ['A', 'B'], answer: 0, explain: '', source: '' };
const battle = () => ({ state: snapshotBattle(createBattle([q], DEFAULT_CONFIG, () => 0.5)), answers: [{ id: 'basic-y', genre: 'basic' as const, correct: true }], ramped: 1, lastResponse: null });

describe('連戦の途中の記録', () => {
  it('地域の連戦（敵と敵のあいだ）を保存して読み込むと、同じ連戦が戻る', () => {
    const store = memoryStore();
    const run = winStage(startRun('basic', 0, ['quick']), 70, 15, ['basic-1'], 3);
    storeJourney({ kind: 'region', run }, store);
    expect(loadJourney(store)).toEqual({ kind: 'region', run });
  });

  it('戦いの途中も保存できる（戦いの状態・答えた問題・最初の依頼か）', () => {
    const store = memoryStore();
    const j: Journey = { kind: 'region', run: startRun('basic'), first: true, battle: battle() };
    storeJourney(j, store);
    expect(loadJourney(store)).toEqual(j);
  });

  it('地下迷宮の途中も保存できる（戦い・ごほうび選び・階のあいだ）', () => {
    const store = memoryStore();
    for (const j of [
      { kind: 'dungeon', step: 'battle', delve: startDelve(), enemy: 'basic-2', battle: battle() },
      { kind: 'dungeon', step: 'reward', delve: { floor: 3, hp: 60, money: 30 } },
      { kind: 'dungeon', step: 'between', delve: { floor: 3, hp: 60, money: 30, asked: ['a'] } },
    ] as Journey[]) {
      storeJourney(j, store);
      expect(loadJourney(store)).toEqual(j);
    }
  });

  it('地下迷宮の分かれ道の途中も保存できる（部屋の中・遺物選び。扉・遺物・部屋の中身もそのまま）', () => {
    const store = memoryStore();
    const delve = { floor: 4, hp: 60, money: 30, relics: ['log'], doors: ['rest', 'shop'], room: 'shop', shop: { items: ['cut'], relic: 'lamp', sold: [0] }, missed: ['a'], debt: 1 };
    for (const j of [
      { kind: 'dungeon', step: 'room', delve },
      { kind: 'dungeon', step: 'relic', delve, offers: ['harness', 'hammer'] },
    ] as Journey[]) {
      storeJourney(j, store);
      expect(loadJourney(store)).toEqual(j);
    }
    storeJourney({ kind: 'dungeon', step: 'relic', delve } as unknown as Journey, store);
    expect(loadJourney(store)).toBeNull();
  });

  it('戦いで1回だけ使えるもの（レビューの答え直し・フィーチャートグル）は、使ったあとに読み込み直しても戻らない', () => {
    const store = memoryStore();
    const j: Journey = { kind: 'dungeon', step: 'battle', delve: startDelve(), enemy: 'basic-2', battle: { ...battle(), used: ['review'] } };
    storeJourney(j, store);
    const back = loadJourney(store);
    const resume = back?.kind === 'dungeon' && back.step === 'battle' ? back.battle : undefined;
    expect(stillHas(true, 'review', resume)).toBe(false);
    expect(stillHas(true, 'toggle', resume)).toBe(true);
    expect(stillHas(false, 'toggle', resume)).toBe(false);
    expect(stillHas(true, 'review')).toBe(true);
  });

  it('問題文が出ていた戦いは、出てから何秒たったかを返す（読み込み直しても制限時間は最初からにならない）', () => {
    expect(askedFor({ ...battle(), asking: 10_000 }, 25_000)).toBe(15);
    expect(askedFor(battle(), 25_000)).toBeNull();
    // 作戦を選び終えて、問題文を打ち出している途中なら、時間はまだ進んでいない（0秒）
    expect(askedFor({ ...battle(), chose: true }, 25_000)).toBe(0);
    expect(askedFor(undefined, 25_000)).toBeNull();
  });

  it('最後のルートコーズとの戦いの途中も保存できる（読み込み直しても、戦いが消えない）', () => {
    const store = memoryStore();
    const j: Journey = { kind: 'final', battle: battle() };
    storeJourney(j, store);
    expect(loadJourney(store)).toEqual(j);
    // 戦いの中身が壊れていたら読まない
    store.raw.set('qa-isekai-quest/journey', '{"kind":"final","battle":{"state":null,"answers":[]}}');
    expect(loadJourney(store)).toBeNull();
    store.raw.set('qa-isekai-quest/journey', '{"kind":"final"}');
    expect(loadJourney(store)).toBeNull();
  });

  it('手配書・特別依頼の戦いの途中も保存できる（読み込み直して「一度きり」を挑み直したり、使ったカードだけ減ったりしない）', () => {
    const store = memoryStore();
    const wanted: Journey = { kind: 'wanted', id: 'B-01', battle: battle() };
    storeJourney(wanted, store);
    expect(loadJourney(store)).toEqual(wanted);
    const special: Journey = { kind: 'special', key: 'mgmt', battle: battle() };
    storeJourney(special, store);
    expect(loadJourney(store)).toEqual(special);
    // どの問題・どの依頼かが分からない、戦いの中身が無いときは読まない
    store.raw.set('qa-isekai-quest/journey', JSON.stringify({ kind: 'wanted', battle: battle() }));
    expect(loadJourney(store)).toBeNull();
    store.raw.set('qa-isekai-quest/journey', JSON.stringify({ kind: 'special', key: 3, battle: battle() }));
    expect(loadJourney(store)).toBeNull();
    store.raw.set('qa-isekai-quest/journey', '{"kind":"wanted","id":"B-01"}');
    expect(loadJourney(store)).toBeNull();
  });

  it('昇格試験の途中も保存できる（合格ラインに届いたあとに読み込み直すと、合格も答えた記録も消えた。41回目のプレイテスト）', () => {
    const store = memoryStore();
    const j: Journey = { kind: 'exam', battle: battle() };
    storeJourney(j, store);
    expect(loadJourney(store)).toEqual(j);
    store.raw.set('qa-isekai-quest/journey', '{"kind":"exam"}');
    expect(loadJourney(store)).toBeNull();
  });

  it('初めてのエンディングの途中（流している場面と、見終えたあとの知らせ）を保存できる（40回目のプレイテスト）', () => {
    const store = memoryStore();
    const j: Journey = { kind: 'ending', step: 12, pops: [{ cardNo: 47, mode: 'got' }, { news: '世界の中心が静かになった', image: 'x.png' }] };
    storeJourney(j, store);
    expect(loadJourney(store)).toEqual(j);
    store.raw.set('qa-isekai-quest/journey', '{"kind":"ending","pops":[]}');
    expect(loadJourney(store)).toBeNull();
  });

  it('閉じていたあいだに出ていた問題の時間が切れたかを返す（再開の画面で先に知らせる。40回目のプレイテスト）', () => {
    const b = battle();
    const limit = b.state.current.timeLimit;
    // 問題文が出てから制限時間より長くたった
    expect(timedOutWhileAway({ ...b, asking: 1000 }, 1000 + (limit + 1) * 1000)).toBe(true);
    // まだ残っている
    expect(timedOutWhileAway({ ...b, asking: 1000 }, 1000 + (limit - 1) * 1000)).toBe(false);
    // 問題文がまだ出ていない（作戦を選ぶ前）・デバッガで止めた問題は切れない
    expect(timedOutWhileAway(b, 999_999_999)).toBe(false);
    expect(timedOutWhileAway({ ...b, asking: 1000, frozen: true }, 1000 + (limit + 1) * 1000)).toBe(false);
  });

  it('いまの問題で使った道具の効き目（切り分けで消した選択肢・デバッガで止めた時計・リトライで外した答え）を読み戻せる', () => {
    expect(questionItems({ ...battle(), cut: [1, 3], cutUsed: true, frozen: true, wrong: [2] })).toEqual({ cut: [1, 3], cutUsed: true, frozen: true, wrong: [2] });
    // 何も使っていなければ、何も効いていない
    expect(questionItems(battle())).toEqual({ cut: [], cutUsed: false, frozen: false, wrong: [] });
    expect(questionItems(undefined)).toEqual({ cut: [], cutUsed: false, frozen: false, wrong: [] });
    // 形の合わない値は捨てる（壊れた記録で、押せない選択肢が増えたりしないように）
    const broken = { ...battle(), cut: [1, 'x', -1, 2.5, 4], cutUsed: 'yes', frozen: 1, wrong: 'no' } as unknown as Parameters<typeof questionItems>[0];
    expect(questionItems(broken)).toEqual({ cut: [1, 4], cutUsed: false, frozen: false, wrong: [] });
  });

  it('消すと、もう読み込めない', () => {
    const store = memoryStore();
    storeJourney({ kind: 'region', run: startRun('basic') }, store);
    clearJourney(store);
    expect(loadJourney(store)).toBeNull();
  });

  it('無い・壊れた・形の合わない記録は読み込まない', () => {
    const store = memoryStore();
    expect(loadJourney(store)).toBeNull();
    for (const bad of ['{', 'null', '{"kind":"region"}', '{"kind":"region","run":{"genre":"nowhere","stage":0,"loot":[],"hp":100,"money":0}}',
      '{"kind":"dungeon","step":"battle","delve":{"floor":1,"hp":100,"money":0}}', '{"kind":"dungeon","step":"fly","delve":{"floor":1,"hp":100,"money":0}}',
      '{"kind":"region","run":{"genre":"basic","stage":0,"loot":[],"hp":100,"money":0},"battle":{"state":null,"answers":[]}}']) {
      store.raw.set('qa-isekai-quest/journey', bad);
      expect(loadJourney(store), bad).toBeNull();
    }
  });
});

// 53回目のプレイテスト：昇格試験の途中で読み込み直すと、問題を引き直していたので保存していた問題が見つからず、第1問からやり直しになった
describe('読み込み直したときの問題の山', () => {
  it('保存した戦いの問題の山を、IDから戻す（無くなった問題は除く）', () => {
    const q2: Question = { ...q, id: 'basic-z' };
    const b = { ...battle(), state: snapshotBattle(createBattle([q, q2], DEFAULT_CONFIG, () => 0.5)) };
    const found = savedQuestions(b, id => (id === 'basic-z' ? undefined : q));
    expect(found.map(x => x.id)).toEqual(['basic-x']);
    expect(savedQuestions(b, id => ({ ...q, id })).map(x => x.id).sort()).toEqual(['basic-x', 'basic-z']);
  });

  it('保存した戦いが無ければ空', () => {
    expect(savedQuestions(undefined, () => q)).toEqual([]);
  });
});
