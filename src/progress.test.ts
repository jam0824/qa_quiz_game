import { describe, it, expect } from 'vitest';
import {
  newSave,
  canTakeExam,
  nextRank,
  applyBattle,
  applyExam,
  startRun,
  runEnemy,
  winStage,
  runCleared,
  bankRun,
  healRun,
  snapshotRun,
  resumeRun,
  clearResume,
  finalUnlocked,
  examGenres,
  recordAnswers,
  countAnswers,
  MAX_HP,
  loadSave,
  storeSave,
  EXAM_POINTS,
  type Save,
} from './progress';
import { REGIONS } from './content';
import { questionsFor } from './pool';

const quest = (over: Partial<Parameters<typeof applyBattle>[1]> = {}) => ({
  genre: 'basic' as const, won: true, points: 90, answered: 8, correct: 6, ...over,
});
/** 地域の連戦で、最初から n 体を倒したところ */
const runTo = (genre: Save['bosses'][number], n: number) => {
  let run = startRun(genre);
  for (let i = 0; i < n; i++) run = winStage(run, MAX_HP);
  return run;
};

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

describe('戦いの結果', () => {
  it('勝っても負けても、正解した分の貢献度が増える', () => {
    expect(applyBattle(newSave('a'), quest()).points).toBe(90);
    expect(applyBattle(newSave('a'), quest({ won: false, points: 30 })).points).toBe(30);
  });

  it('戦いに勝っただけでは、カードはまだ自分のものにならない（ギルドへ持ち帰るまで）', () => {
    expect(applyBattle(newSave('a'), quest()).clearedQuests).toEqual([]);
  });

  it('ジャンルごとに答えた数と正解数を数える（昇格試験に出すジャンルを決めるのに使う）', () => {
    const s = applyBattle(applyBattle(newSave('a'), quest()), quest({ answered: 4, correct: 1 }));
    expect(s.stats.basic).toEqual({ answered: 12, correct: 7 });
    expect(s.stats.mgmt).toEqual({ answered: 0, correct: 0 });
  });

  it('元のデータは書き換えない', () => {
    const s0 = newSave('a');
    applyBattle(s0, quest());
    expect(s0.points).toBe(0);
  });
});

describe('地域の連戦', () => {
  const basic = REGIONS.find(r => r.genre === 'basic')!;

  it('出発すると、地域の最初のクエストの敵から始まり、拾ったカードは無い', () => {
    const run = startRun('basic');
    expect(runEnemy(run)).toBe(basic.quests[0].id);
    expect(run.loot).toEqual([]);
  });

  it('敵を倒すたびに次の敵へ進み、倒した敵のカードを拾う', () => {
    const run = runTo('basic', 2);
    expect(runEnemy(run)).toBe(basic.quests[2].id);
    expect(run.loot).toEqual([basic.quests[0].id, basic.quests[1].id]);
  });

  it('4つのクエストのあとはルートコーズ。倒すと連戦が終わる', () => {
    expect(runEnemy(runTo('basic', 4))).toBe(basic.boss.id);
    expect(runCleared(runTo('basic', 4))).toBe(false);
    expect(runCleared(runTo('basic', 5))).toBe(true);
  });

  it('ギルドへ持ち帰ると、拾ったカードが自分のものになる', () => {
    const s = bankRun(newSave('a'), runTo('basic', 2));
    expect(s.clearedQuests).toEqual([basic.quests[0].id, basic.quests[1].id]);
  });

  it('同じ敵のカードを何度持ち帰っても、1枚のまま', () => {
    const s = bankRun(bankRun(newSave('a'), runTo('basic', 1)), runTo('basic', 2));
    expect(s.clearedQuests).toEqual([basic.quests[0].id, basic.quests[1].id]);
  });

  it('ルートコーズを倒して持ち帰ると、その地域のボスを倒したことになる', () => {
    expect(bankRun(newSave('a'), runTo('basic', 4)).bosses).toEqual([]);
    expect(bankRun(newSave('a'), runTo('basic', 5)).bosses).toEqual(['basic']);
  });

  it('次に出発するときは、また地域の最初から', () => {
    bankRun(newSave('a'), runTo('basic', 3));
    expect(runEnemy(startRun('basic'))).toBe(basic.quests[0].id);
  });

  it('元の連戦は書き換えない', () => {
    const run = startRun('basic');
    winStage(run, 50);
    expect(run).toEqual({ genre: 'basic', stage: 0, loot: [], hp: MAX_HP });
  });
});

describe('スナップショット（続きから再開）', () => {
  it('帰るときに残しておくと、次の出発はその続きの敵から始まる', () => {
    const s = snapshotRun(newSave('a'), runTo('basic', 2));
    const run = resumeRun(s, 'basic');
    expect(run.stage).toBe(2);
    expect(run.loot).toEqual([]);
    expect(run.hp).toBe(MAX_HP);
  });

  it('残していなければ、最初から', () => {
    expect(resumeRun(newSave('a'), 'basic').stage).toBe(0);
  });

  it('続きから出発したら、残しておいた続きは消える（次に帰るときに、また使えば残せる）', () => {
    const s = clearResume(snapshotRun(newSave('a'), runTo('basic', 2)), 'basic');
    expect(resumeRun(s, 'basic').stage).toBe(0);
  });

  it('地域ごとに残せる', () => {
    const s = snapshotRun(snapshotRun(newSave('a'), runTo('basic', 2)), runTo('ai', 3));
    expect(resumeRun(s, 'basic').stage).toBe(2);
    expect(resumeRun(s, 'ai').stage).toBe(3);
  });
});

describe('HP（連戦のあいだは回復しない）', () => {
  it('応急手当で回復できる。最大は超えない', () => {
    const run = winStage(startRun('basic'), 40);
    expect(healRun(run, 30).hp).toBe(70);
    expect(healRun(run, 999).hp).toBe(MAX_HP);
  });

  it('出発するときは満タン（ギルドに戻ると全回復するため）', () => {
    expect(startRun('basic').hp).toBe(MAX_HP);
  });

  it('敵を倒すと、減ったHPのまま次の敵へ進む', () => {
    const run = winStage(winStage(startRun('basic'), 50), 25);
    expect(run.hp).toBe(25);
  });

  it('HPは0〜最大のあいだに収める', () => {
    expect(winStage(startRun('basic'), 999).hp).toBe(MAX_HP);
    expect(winStage(startRun('basic'), -5).hp).toBe(0);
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
    const s = applyBattle(applyBattle(newSave('a'), quest()), quest({ genre: 'ai' }));
    expect(examGenres(s)).toEqual(['basic', 'ai']);
  });
});

describe('最後のルートコーズが開く条件', () => {
  it('最後のルートコーズは、8地域すべてのボスを倒すと開く', () => {
    const seven = { ...newSave('a'), bosses: REGIONS.slice(1).map(r => r.genre) };
    expect(finalUnlocked(seven)).toBe(false);
    expect(finalUnlocked({ ...seven, bosses: REGIONS.map(r => r.genre) })).toBe(true);
  });
});

describe('保存と読み込み', () => {
  it('賞金・道具・持ち枠を記録していなかった前の保存データは、賞金0・道具なし・5枠で読み込む', () => {
    const store = memory();
    const { money: _m, items: _i, slots: _s, guildWanted: _g, resume: _r, ...old } = newSave('a');
    store.setItem('qa-isekai-quest/save', JSON.stringify(old));
    expect(loadSave(store)).toMatchObject({ money: 0, items: [], slots: 5, guildWanted: [], resume: {} });
  });

  it('持ち枠より多く道具を持ったまま閉じていたら、多い分は売ったことにして読み込む', () => {
    const store = memory();
    storeSave({ ...newSave('a'), items: ['cut', 'cut', 'retry', 'retry', 'snapshot', 'insurance', 'firstaid'] }, store);
    const s = loadSave(store)!;
    expect(s.items).toEqual(['cut', 'cut', 'retry', 'retry', 'snapshot']);
    expect(s.money).toBe(20);
  });


  it('保存したデータをそのまま読み込める', () => {
    const store = memory();
    const s = applyBattle(newSave('テスト太郎'), quest());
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
