import { describe, it, expect } from 'vitest';
import {
  newSave,
  canTakeExam,
  nextRank,
  applyQuest,
  applyExam,
  bossUnlocked,
  finalUnlocked,
  examGenres,
  recordAnswers,
  countAnswers,
  applyFinal,
  restAtInn,
  MAX_HP,
  loadSave,
  storeSave,
  EXAM_POINTS,
  type Save,
} from './progress';
import { REGIONS } from './content';
import { questionsFor } from './pool';

const quest = (over: Partial<Parameters<typeof applyQuest>[1]> = {}) => ({
  questId: 'basic-1', genre: 'basic' as const, won: true, points: 90, answered: 8, correct: 6, boss: false, hpLeft: 100, ...over,
});

// localStorage の代わりの入れ物
const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};

describe('はじめの状態', () => {
  it('名前を入れて始めると、Fランク・貢献度0・何も達成していない', () => {
    const s = newSave('テスト太郎');
    expect(s.name).toBe('テスト太郎');
    expect(s.rank).toBe('F');
    expect(s.points).toBe(0);
    expect(s.clearedQuests).toEqual([]);
    expect(s.bosses).toEqual([]);
    expect(s.finalDefeated).toBe(false);
  });
});

describe('クエストの結果', () => {
  it('勝つと貢献度が増え、クエストが達成済みになる', () => {
    const s = applyQuest(newSave('a'), quest());
    expect(s.points).toBe(90);
    expect(s.clearedQuests).toEqual(['basic-1']);
  });

  it('負けても正解した分の貢献度は増えるが、達成にはならない', () => {
    const s = applyQuest(newSave('a'), quest({ won: false, points: 30 }));
    expect(s.points).toBe(30);
    expect(s.clearedQuests).toEqual([]);
  });

  it('同じクエストを何度達成しても、達成済みは1つだけ', () => {
    const s = applyQuest(applyQuest(newSave('a'), quest()), quest());
    expect(s.clearedQuests).toEqual(['basic-1']);
    expect(s.points).toBe(180);
  });

  it('ジャンルごとに答えた数と正解数を数える（昇格試験に出すジャンルを決めるのに使う）', () => {
    const s = applyQuest(applyQuest(newSave('a'), quest()), quest({ answered: 4, correct: 1 }));
    expect(s.stats.basic).toEqual({ answered: 12, correct: 7 });
    expect(s.stats.mgmt).toEqual({ answered: 0, correct: 0 });
  });

  it('ボスに勝つと、その地域のボスを倒したことになる', () => {
    const s = applyQuest(newSave('a'), quest({ questId: 'basic-boss', boss: true }));
    expect(s.bosses).toEqual(['basic']);
  });

  it('元のデータは書き換えない', () => {
    const s0 = newSave('a');
    applyQuest(s0, quest());
    expect(s0.points).toBe(0);
  });
});

describe('HP（クエストのあいだは回復しない）', () => {
  it('はじめは満タン', () => {
    expect(newSave('a').hp).toBe(MAX_HP);
  });

  it('クエストに勝つと、減ったHPのまま次へ持ち越す', () => {
    const s = applyQuest(newSave('a'), quest({ hpLeft: 50 }));
    expect(s.hp).toBe(50);
    expect(applyQuest(s, quest({ questId: 'basic-2', hpLeft: 25 })).hp).toBe(25);
  });

  it('ボスに勝ったときも持ち越す', () => {
    expect(applyQuest(newSave('a'), quest({ questId: 'basic-boss', boss: true, hpLeft: 34 })).hp).toBe(34);
  });

  it('負けると（ギルドへ戻されて）満タンに戻る', () => {
    const hurt = applyQuest(newSave('a'), quest({ hpLeft: 25 }));
    expect(applyQuest(hurt, quest({ won: false, hpLeft: 0 })).hp).toBe(MAX_HP);
  });

  it('宿屋に泊まると満タンに戻る', () => {
    const hurt = applyQuest(newSave('a'), quest({ hpLeft: 25 }));
    expect(restAtInn(hurt).hp).toBe(MAX_HP);
  });

  it('最後のルートコーズも、勝てば持ち越し、負ければ満タンに戻る', () => {
    const hurt = applyQuest(newSave('a'), quest({ hpLeft: 70 }));
    expect(applyFinal(hurt, true, 300, [], 40).hp).toBe(40);
    expect(applyFinal(hurt, false, 30, [], 0).hp).toBe(MAX_HP);
  });

  it('HPを記録していなかった前の保存データは、満タンで読み込む', () => {
    const store = memory();
    const { hp: _hp, ...old } = newSave('a');
    store.setItem('qa-isekai-quest/save', JSON.stringify(old));
    expect(loadSave(store)?.hp).toBe(MAX_HP);
  });
});

describe('答えた問題の記録（同じ問題ばかり出さないため）', () => {
  it('答えた問題ごとに、答えた順番と、正解したかを記録する', () => {
    const s = recordAnswers(newSave('a'), [{ id: 'q1', correct: true }, { id: 'q2', correct: false }]);
    expect(s.seen.q1).toEqual({ n: 1, ok: true });
    expect(s.seen.q2).toEqual({ n: 2, ok: false });
  });

  it('同じ問題にもう一度答えると、新しい順番と結果で上書きする', () => {
    let s = recordAnswers(newSave('a'), [{ id: 'q1', correct: false }, { id: 'q2', correct: true }]);
    s = recordAnswers(s, [{ id: 'q1', correct: true }]);
    expect(s.seen.q1).toEqual({ n: 3, ok: true });
  });

  it('昇格試験の回答も、ジャンルごとの答えた数と正解数に数える（昇格試験に出すジャンルを決めるのに使う）', () => {
    const s = countAnswers(newSave('a'), [{ genre: 'ai', correct: true }, { genre: 'ai', correct: false }, { genre: 'basic', correct: true }]);
    expect(s.stats.ai).toEqual({ answered: 2, correct: 1 });
    expect(s.stats.basic).toEqual({ answered: 1, correct: 1 });
  });

  it('記録の無い古い保存データも読み込め、記録は空から始まる', () => {
    const store = memory();
    const { seen: _drop, ...old } = newSave('古い');
    store.setItem('qa-isekai-quest/save', JSON.stringify(old));
    expect(loadSave(store)?.seen).toEqual({});
  });
});

describe('昇格試験とランク', () => {
  it('ランクはF→E→D→C→B→A→Sの順に上がる', () => {
    expect(nextRank('F')).toBe('E');
    expect(nextRank('A')).toBe('S');
    expect(nextRank('S')).toBeNull();
  });

  it('貢献度が次のランクのめやすに届くと、昇格試験を受けられる', () => {
    const s = newSave('a');
    expect(canTakeExam({ ...s, points: EXAM_POINTS.F! - 1 })).toBe(false);
    expect(canTakeExam({ ...s, points: EXAM_POINTS.F! })).toBe(true);
  });

  it('Sランクには昇格試験がない', () => {
    expect(canTakeExam({ ...newSave('a'), rank: 'S', points: 999999 })).toBe(false);
  });

  it('合格するとランクが1つ上がる。貢献度は減らない', () => {
    const s = applyExam({ ...newSave('a'), points: 120 }, true);
    expect(s.rank).toBe('E');
    expect(s.points).toBe(120);
  });

  it('不合格ならランクも貢献度も変わらない', () => {
    const s = applyExam({ ...newSave('a'), points: 120 }, false);
    expect(s.rank).toBe('F');
    expect(s.points).toBe(120);
  });

  it('受けられない状態で合格を渡しても、ランクは上がらない', () => {
    expect(applyExam(newSave('a'), true).rank).toBe('F');
  });

  it('試験の出題は、遊んだことのあるジャンルから。まだ何も遊んでいなければテストの基礎から', () => {
    expect(examGenres(newSave('a'))).toEqual(['basic']);
    const s = applyQuest(applyQuest(newSave('a'), quest()), quest({ questId: 'ai-1', genre: 'ai' }));
    expect(examGenres(s)).toEqual(['basic', 'ai']);
  });
});

describe('ボスが開く条件', () => {
  const clearAll = (genre: Save['bosses'][number]) => {
    const region = REGIONS.find(r => r.genre === genre)!;
    return region.quests.reduce((s, q) => applyQuest(s, quest({ questId: q.id, genre })), newSave('a'));
  };

  it('地域のボスは、その地域のクエストを全部達成すると開く', () => {
    const region = REGIONS.find(r => r.genre === 'basic')!;
    const almost = region.quests.slice(1).reduce((s, q) => applyQuest(s, quest({ questId: q.id })), newSave('a'));
    expect(bossUnlocked(almost, 'basic')).toBe(false);
    expect(bossUnlocked(clearAll('basic'), 'basic')).toBe(true);
  });

  it('最後のルートコーズは、8地域すべてのボスを倒すと開く', () => {
    const seven = { ...newSave('a'), bosses: REGIONS.slice(1).map(r => r.genre) };
    expect(finalUnlocked(seven)).toBe(false);
    expect(finalUnlocked({ ...seven, bosses: REGIONS.map(r => r.genre) })).toBe(true);
  });
});

describe('保存と読み込み', () => {

  it('保存したデータをそのまま読み込める', () => {
    const store = memory();
    const s = applyQuest(newSave('テスト太郎'), quest());
    storeSave(s, store);
    expect(loadSave(store)).toEqual(s);
  });

  it('保存が無いときは null を返す', () => {
    expect(loadSave(memory())).toBeNull();
  });

  it('壊れたデータは読み込まずに null を返す', () => {
    const store = memory();
    store.setItem('qa-isekai-quest/save', '{こわれた');
    expect(loadSave(store)).toBeNull();
    store.setItem('qa-isekai-quest/save', JSON.stringify({ version: 1, name: 'a' }));
    expect(loadSave(store)).toBeNull();
  });
});

describe('地域とクエストのデータ', () => {
  it('8地域があり、ジャンルが重ならない', () => {
    expect(REGIONS).toHaveLength(8);
    expect(new Set(REGIONS.map(r => r.genre)).size).toBe(8);
  });

  it('地域には難しさの目安があり、はじめに行くテストの基礎だけが「入門」', () => {
    for (const r of REGIONS) expect(['入門', '中級', '上級'], r.genre).toContain(r.level);
    expect(REGIONS.filter(r => r.level === '入門').map(r => r.genre)).toEqual(['basic']);
  });

  it('クエストとボスには、名前に合った問題（先に出す問題）が1つ以上あり、どれもその地域のジャンルの問題', () => {
    for (const r of REGIONS) {
      const ids = questionsFor(r.genre).map(q => q.id);
      for (const q of [...r.quests, r.boss]) {
        expect(q.focus.length, q.id).toBeGreaterThan(0);
        for (const f of q.focus) expect(ids, `${q.id} の ${f}`).toContain(f);
      }
    }
  });

  it('各地域に4つのクエストとボスがあり、IDが全体で重ならない', () => {
    const ids = REGIONS.flatMap(r => [...r.quests.map(q => q.id), r.boss.id]);
    for (const r of REGIONS) expect(r.quests, r.genre).toHaveLength(4);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
