import { describe, it, expect } from 'vitest';
import {
  routeMarks,
  newSave,
  canTakeExam,
  examUnlocked,
  nextRank,
  applyBattle,
  applyExam,
  startRun,
  runEnemy,
  winStage,
  defeatEnemy,
  DROP_PITY,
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
  EXAM_BOSSES,
  examNeeds,
  bossCountsForExam,
  examBossMarks,
  EXAM,
  EXAM_SS,
  examOf,
  visibleRanks,
  examTitles,
  EXAM_MIX,
  tallyBattle,
  regionCards,
  runStages,
  type Save,
} from './progress';
import type { ShelfId } from './questions';
import type { VowId } from './battle';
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
    expect(s.huntCards).toEqual([]);
    expect(s.huntMiss).toEqual({});
  });

  it('はじめは、図鑑でまだ見ていないカードが無い（はじめから持っているギルドカードもNEWにしない）', () => {
    expect(newSave('テスト太郎').unseenCards).toEqual([]);
  });
});

describe('記録（条件つきのカードの判定に使う）', () => {
  it('はじめは何も持たず、数はみな0。最初から開いている地域は知らせずみ', () => {
    const s = newSave('a');
    expect(s.keys).toEqual([]);
    expect(s.cards).toEqual([]);
    expect(s.trueEnding).toBe(false);
    expect(Object.values(s.tally).every(v => v === 0)).toBe(true);
    expect(s.notified).toEqual(['basic', 'agile', 'terms', 'shelf:basic', 'shelf:agile']);
  });

  it('言の葉の書庫の答えた数と正解数も、はじめは0', () => {
    expect(newSave('a').stats.terms).toEqual({ answered: 0, correct: 0 });
  });

  it('戦いの結果から、最大コンボ・ノーミスのボス撃破・ぎりぎりの勝ち・手配書の討伐数を数える', () => {
    let s = tallyBattle(newSave('a'), { kind: 'boss', won: true, hpLeft: 8, maxCombo: 6, perfect: true, hunts: 2, guildHunts: 1 });
    s = tallyBattle(s, { kind: 'quest', won: true, hpLeft: 50, maxCombo: 3, perfect: true, hunts: 1, guildHunts: 0 });
    expect(s.tally).toMatchObject({ maxCombo: 6, perfectBoss: 1, closeWin: 1, hunts: 3, guildHunts: 1 });
  });

  it('負けた戦い・手配書の1問勝負は、ぎりぎりの勝ちやノーミスに数えない', () => {
    let s = tallyBattle(newSave('a'), { kind: 'boss', won: false, hpLeft: 0, maxCombo: 2, perfect: false, hunts: 0, guildHunts: 0 });
    s = tallyBattle(s, { kind: 'wanted', won: true, hpLeft: 5, maxCombo: 1, perfect: true, hunts: 1, guildHunts: 1 });
    expect(s.tally).toMatchObject({ perfectBoss: 0, closeWin: 0, hunts: 1, guildHunts: 1 });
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

  it('ギルドへ持ち帰ると、拾ったカードが自分のものになる。倒した記録は持ち帰りでは変わらない', () => {
    const s = bankRun(newSave('a'), runTo('basic', 2));
    expect(s.huntCards).toEqual([basic.quests[0].id, basic.quests[1].id]);
    expect(s.clearedQuests).toEqual([]);
  });

  it('同じ敵のカードを何度持ち帰っても、1枚のまま', () => {
    const s = bankRun(bankRun(newSave('a'), runTo('basic', 1)), runTo('basic', 2));
    expect(s.huntCards).toEqual([basic.quests[0].id, basic.quests[1].id]);
  });

  it('ルートコーズを倒して持ち帰ると、その地域のボスを倒したことになる', () => {
    expect(bankRun(newSave('a'), runTo('basic', 4)).bosses).toEqual([]);
    expect(bankRun(newSave('a'), runTo('basic', 5)).bosses).toEqual(['basic']);
  });

  it('ルートコーズを倒しきれば、拾ったカードが無くてもボスを倒したことになる', () => {
    expect(bankRun(newSave('a'), { ...runTo('basic', 5), loot: [] }).bosses).toEqual(['basic']);
  });

  it('次に出発するときは、また地域の最初から', () => {
    bankRun(newSave('a'), runTo('basic', 3));
    expect(runEnemy(startRun('basic'))).toBe(basic.quests[0].id);
  });

  it('誓約は、ルートコーズと同じルールのもの（重ねても何も変わらない）を、倒した誓約の数に数えない（41回目のプレイテスト）', () => {
    // マネジメントのルートコーズは予告が見えない：「予告が見えない」は数えず、「痛手」だけ数える
    const mgmt = { ...runTo('mgmt', 5), vows: ['dark', 'pain'] as VowId[] };
    expect(bankRun(newSave('a'), mgmt).tally.vowBest).toBe(1);
    // 草原のルートコーズ（起き上がる）には、どの誓約も重ならない
    const basic5 = { ...runTo('basic', 5), vows: ['dark', 'pain'] as VowId[] };
    expect(bankRun(newSave('a'), basic5).tally.vowBest).toBe(2);
  });

  it('元の連戦は書き換えない', () => {
    const run = startRun('basic');
    winStage(run, 50);
    expect(run).toEqual({ genre: 'basic', stage: 0, loot: [], hp: MAX_HP, money: 0, fromStart: true });
  });
});

describe('敵を倒したときのカード（50%で落ちる）', () => {
  const basic = REGIONS.find(r => r.genre === 'basic')!;
  const [q1] = basic.quests;
  const hit = () => 0.1;
  const miss = () => 0.9;

  it('カードが落ちると拾い、その敵を倒した記録もつく', () => {
    const d = defeatEnemy(newSave('a'), startRun('basic'), { hp: 80 }, hit);
    expect(d.drop).toBe(true);
    expect(d.run.loot).toEqual([q1.id]);
    expect(d.save.clearedQuests).toEqual([q1.id]);
    expect(d.save.huntCards).toEqual([]); // 持ち帰るまでは自分のものではない
  });

  it('カードが落ちなくても、倒した記録はつき、連戦は次の敵へ進む', () => {
    const d = defeatEnemy(newSave('a'), startRun('basic'), { hp: 80, bounty: 10 }, miss);
    expect(d.drop).toBe(false);
    expect(d.run.loot).toEqual([]);
    expect(d.run).toMatchObject({ stage: 1, hp: 80, money: 10 });
    expect(d.save.clearedQuests).toEqual([q1.id]);
    expect(d.save.huntMiss).toEqual({ [q1.id]: 1 });
  });

  it('1回外れただけなら、次もまた外れることがある', () => {
    const d = defeatEnemy({ ...newSave('a'), huntMiss: { [q1.id]: 1 } }, startRun('basic'), { hp: 80 }, miss);
    expect(d.drop).toBe(false);
    expect(d.save.huntMiss).toEqual({ [q1.id]: 2 });
  });

  it(`${DROP_PITY}回続けて外れたら、次は必ず落ち、外れの回数は消える`, () => {
    const d = defeatEnemy({ ...newSave('a'), huntMiss: { [q1.id]: DROP_PITY } }, startRun('basic'), { hp: 80 }, () => 0.999);
    expect(d.drop).toBe(true);
    expect(d.save.huntMiss).toEqual({});
  });

  it('ルートコーズのカードは、持っていなければ必ず落ちる', () => {
    const d = defeatEnemy(newSave('a'), startRun('basic', 4), { hp: 80 }, () => 0.999);
    expect(d.drop).toBe(true);
    expect(d.run.loot).toEqual([basic.boss.id]);
    expect(d.save.clearedQuests).toEqual([basic.boss.id]);
  });

  it('必ず落とす指定（最初の依頼）なら、外れの乱数でも落ちる', () => {
    const d = defeatEnemy(newSave('a'), startRun('basic'), { hp: 80, sure: true }, () => 0.999);
    expect(d.drop).toBe(true);
    expect(d.run.loot).toEqual([q1.id]);
  });

  it('もう持っているカードは落ちず、外れにも数えない', () => {
    const d = defeatEnemy({ ...newSave('a'), huntCards: [q1.id] }, startRun('basic'), { hp: 80 }, hit);
    expect(d.drop).toBe(false);
    expect(d.run.loot).toEqual([]);
    expect(d.save.huntMiss).toEqual({});
  });

  it('同じ敵を何度倒しても、倒した記録は1つのまま', () => {
    const d = defeatEnemy({ ...newSave('a'), clearedQuests: [q1.id] }, startRun('basic'), { hp: 80 }, hit);
    expect(d.save.clearedQuests).toEqual([q1.id]);
  });
});

describe('地図に出す、地域のカードの数', () => {
  const basic = REGIONS.find(r => r.genre === 'basic')!;
  const [q1, q2, q3] = basic.quests;

  it('倒しただけでカードを持ち帰っていない敵は、数に入れない', () => {
    const s: Save = { ...newSave('a'), clearedQuests: [q1.id, q2.id, q3.id], huntCards: [q1.id] };
    expect(regionCards(s, 'basic')).toBe(1);
  });

  it('クエストの敵のカードだけを数える（ボスや、ほかの地域のカードは入れない）', () => {
    const s: Save = { ...newSave('a'), huntCards: [q1.id, q2.id, basic.boss.id, 'agile-1'] };
    expect(regionCards(s, 'basic')).toBe(2);
  });
});

describe('言の葉の書庫で、棚を選んでルートコーズを倒した記録（栞のカードに使う）', () => {
  const cleared = (shelves?: ShelfId[]) => ({ ...startRun('terms', 0, [], shelves), stage: runStages('terms').length });

  it('選んだ棚を、ルートコーズを倒して持ち帰ったときに記録する', () => {
    expect(bankRun(newSave('a'), cleared(['design', 'agile'])).shelfBosses).toEqual(['design', 'agile']);
  });

  it('同じ棚は2回記録しない', () => {
    const s = bankRun(newSave('a'), cleared(['design']));
    expect(bankRun(s, cleared(['design', 'ai'])).shelfBosses).toEqual(['design', 'ai']);
  });

  it('ルートコーズまで倒しきっていない、棚を選んでいない、書庫でない連戦は記録しない', () => {
    expect(bankRun(newSave('a'), { ...cleared(['design']), stage: 4 }).shelfBosses).toEqual([]);
    expect(bankRun(newSave('a'), cleared([])).shelfBosses).toEqual([]);
    expect(bankRun(newSave('a'), cleared()).shelfBosses).toEqual([]);
    expect(bankRun(newSave('a'), { ...startRun('basic'), stage: runStages('basic').length }).shelfBosses).toEqual([]);
  });
});

describe('連戦で拾う賞金（持ち帰るまで預かり）', () => {
  it('敵を倒した賞金は、連戦の預かりに貯まる', () => {
    const run = winStage(winStage(startRun('basic'), 90, 10), 80, 20);
    expect(run.money).toBe(30);
  });

  it('倒した戦いで出た問題を、連戦のあいだ覚えておく', () => {
    const run = winStage(winStage(startRun('basic'), 90, 10, ['a', 'b']), 80, 20, ['c']);
    expect(run.asked).toEqual(['a', 'b', 'c']);
  });

  it('ギルドへ持ち帰ると、預かりの賞金を受け取る', () => {
    const s = bankRun({ ...newSave('a'), money: 5 }, winStage(startRun('basic'), 90, 10));
    expect(s.money).toBe(15);
  });

  it('最初から出発した連戦かを覚えておく（続きからの出発は最初からではない）', () => {
    expect(startRun('basic').fromStart).toBe(true);
    expect(resumeRun(snapshotRun(newSave('a'), runTo('basic', 2)), 'basic').fromStart).toBe(false);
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
  it('ランクはF→E→D→C→B→A→Sの順に上がり、その上に隠しの SS がある', () => {
    expect(nextRank('F')).toBe('E');
    expect(nextRank('A')).toBe('S');
    expect(nextRank('S')).toBe('SS');
    expect(nextRank('SS')).toBeNull();
  });

  it('昇格試験のめやすは、周回しない人が本筋の区切り（2地域・4地域・技術・6地域・最後のルートコーズ）と少しの寄り道で届く値', () => {
    expect(EXAM_POINTS).toEqual({ F: 100, E: 1000, D: 2500, C: 3200, B: 3800, A: 4500, S: 4500, SS: null });
  });

  it('貢献度が次のランクのめやすに届くと、昇格試験を受けられる', () => {
    const s = newSave('a');
    expect(canTakeExam({ ...s, points: EXAM_POINTS.F! - 1 })).toBe(false);
    expect(canTakeExam({ ...s, points: EXAM_POINTS.F! })).toBe(true);
  });

  it('昇格試験は、上のランクの試験ほど「難しい」問題が多い（同じなら「ふつう」が多い）', () => {
    const next = ['E', 'D', 'C', 'B', 'A', 'S', 'SS'] as const;
    for (let i = 1; i < next.length; i++) {
      const [lo, hi] = [EXAM_MIX[next[i - 1]], EXAM_MIX[next[i]]];
      expect(hi.hard * 100 + hi.normal, next[i]).toBeGreaterThan(lo.hard * 100 + lo.normal);
    }
  });

  it('Cランクから上の昇格試験は、半分以上が「ふつう」か「難しい」問題。どの試験も問題数を超えない', () => {
    for (const r of ['C', 'B', 'A', 'S', 'SS'] as const) expect(EXAM_MIX[r].hard + EXAM_MIX[r].normal, r).toBeGreaterThanOrEqual(examOf(r).questions / 2);
    for (const r of ['E', 'D', 'C', 'B', 'A', 'S', 'SS'] as const) expect(EXAM_MIX[r].hard + EXAM_MIX[r].normal, r).toBeLessThanOrEqual(examOf(r).questions);
  });

  it('貢献度がめやすに届いて、昇格試験を受けられるようになった瞬間だけ、次のランクを返す（大きなポップアップで知らせる）', () => {
    const s = newSave('a');
    const before = { ...s, points: EXAM_POINTS.F! - 10 };
    expect(examUnlocked(before, { ...s, points: EXAM_POINTS.F! })).toBe('E');
    // まだ届いていない・前から受けられた・真のエンディングを見ていないSランク（試験がない）は知らせない
    expect(examUnlocked(before, { ...s, points: EXAM_POINTS.F! - 1 })).toBeNull();
    expect(examUnlocked({ ...s, points: EXAM_POINTS.F! }, { ...s, points: EXAM_POINTS.F! + 50 })).toBeNull();
    expect(examUnlocked({ ...s, rank: 'S', points: 0 }, { ...s, rank: 'S', points: 999999 })).toBeNull();
  });

  describe('昇格試験の条件：貢献度と、地域のボス', () => {
    const at = (rank: Save['rank'], points: number, bosses: Save['bosses'] = [], finalDefeated = false): Save => ({ ...newSave('a'), rank, points, bosses, finalDefeated });

    it('E→D は、はじめの2地域（テストの基礎・アジャイル）のボスを倒すまで受けられない。貢献度が届いていても', () => {
      expect(canTakeExam(at('E', 5000, ['basic']))).toBe(false);
      expect(canTakeExam(at('E', 5000, ['basic', 'agile']))).toBe(true);
    });

    it('ボスを倒していても、貢献度が届かなければ受けられない', () => {
      expect(canTakeExam(at('E', EXAM_POINTS.E! - 1, ['basic', 'agile']))).toBe(false);
    });

    it('本筋の地域のボスの数で決める：上級のボスを1ランクに1体ずつ（D→C は3体、C→B は4体、B→A は5体）。港町・水晶の森・書庫のボスは数えない', () => {
      expect(EXAM_BOSSES).toEqual({ F: 0, E: 2, D: 3, C: 4, B: 5, A: 6, S: 0, SS: 0 });
      expect(canTakeExam(at('D', 5000, ['basic', 'agile', 'domain', 'ai', 'terms']))).toBe(false);
      expect(canTakeExam(at('D', 5000, ['basic', 'agile', 'design']))).toBe(true);
      expect(canTakeExam(at('C', 5000, ['basic', 'agile', 'design']))).toBe(false);
      expect(canTakeExam(at('C', 5000, ['basic', 'agile', 'design', 'auto']))).toBe(true);
      expect(canTakeExam(at('B', 5000, ['basic', 'agile', 'design', 'mgmt', 'auto']))).toBe(true);
    });

    it('A→S は、最後のルートコーズを倒すまで受けられない', () => {
      const six = ['basic', 'agile', 'design', 'mgmt', 'tech', 'auto'] as Save['bosses'];
      expect(canTakeExam(at('A', 9999, six))).toBe(false);
      expect(canTakeExam(at('A', 9999, six, true))).toBe(true);
    });

    it('F→E にはボスの条件が無い', () => {
      expect(canTakeExam(at('F', EXAM_POINTS.F!))).toBe(true);
    });

    it('足りないもの（貢献度・ボスの数・最後のルートコーズ）を返す。真のエンディングを見ていないSランクと、SSランクは null', () => {
      expect(examNeeds(at('E', 700, ['basic']))).toEqual({ points: EXAM_POINTS.E! - 700, bosses: 1, final: false });
      expect(examNeeds(at('A', 9999, ['basic', 'agile', 'design', 'mgmt', 'tech', 'auto']))).toEqual({ points: 0, bosses: 0, final: true });
      expect(examNeeds(at('S', 0))).toBeNull();
      expect(examNeeds({ ...at('SS', 9999), trueEnding: true })).toBeNull();
    });

    it('名札の王冠：条件のボスの数と、そのうち倒した数（前のランクで倒したぶんも数える。本筋でない地域のボスは数えない）', () => {
      expect(examBossMarks(at('E', 0, ['basic']))).toEqual({ total: 2, beaten: 1 });
      expect(examBossMarks(at('D', 0, ['basic', 'agile', 'domain', 'ai', 'terms']))).toEqual({ total: 3, beaten: 2 });
    });

    it('地図：まだ倒していない地域のボスが、昇格試験のボスに数えるか（本筋の6地域だけ。ボスが足りているとき・倒した地域は null）', () => {
      const d = at('D', 0, ['basic', 'agile']);
      expect(bossCountsForExam(d, 'design')).toBe(true);
      expect(bossCountsForExam(d, 'domain')).toBe(false);
      expect(bossCountsForExam(d, 'ai')).toBe(false);
      expect(bossCountsForExam(d, 'terms')).toBe(false);
      expect(bossCountsForExam(d, 'basic')).toBeNull();
      expect(bossCountsForExam(at('D', 0, ['basic', 'agile', 'design', 'mgmt']), 'tech')).toBeNull();
      expect(bossCountsForExam(at('F', 0), 'basic')).toBeNull();
    });

    it('名札の王冠：条件より多く倒していても、倒した数は条件の数まで', () => {
      expect(examBossMarks(at('E', 0, ['basic', 'agile', 'design', 'mgmt']))).toEqual({ total: 2, beaten: 2 });
    });

    it('名札の王冠：A→S は最後のルートコーズを倒したかも返す', () => {
      const six = ['basic', 'agile', 'design', 'mgmt', 'tech', 'auto'] as Save['bosses'];
      expect(examBossMarks(at('A', 0, six))).toEqual({ total: 6, beaten: 6, final: false });
      expect(examBossMarks(at('A', 0, six, true))).toEqual({ total: 6, beaten: 6, final: true });
    });

    it('名札の王冠：ボスの条件が無い F と、試験の無い S では出さない', () => {
      expect(examBossMarks(at('F', 0))).toBeNull();
      expect(examBossMarks(at('S', 0))).toBeNull();
    });

    it('貢献度が先に届いていて、ボスを倒して条件がそろった瞬間にも知らせる', () => {
      expect(examUnlocked(at('E', 5000, ['basic']), at('E', 5100, ['basic', 'agile']))).toBe('D');
    });

    it('ボスを倒していなければ、合格を渡してもランクは上がらない', () => {
      expect(applyExam(at('E', 5000, ['basic']), true).rank).toBe('E');
      expect(applyExam(at('E', 5000, ['basic', 'agile']), true).rank).toBe('D');
    });
  });

  it('真のエンディングを見ていないSランクには、昇格試験がない（SS は隠しランク）', () => {
    expect(canTakeExam({ ...newSave('a'), rank: 'S', points: 999999 })).toBe(false);
  });

  describe('隠しランク SS', () => {
    const s = (trueEnding: boolean): Save => ({ ...newSave('a'), rank: 'S', points: 6000, finalDefeated: true, trueEnding });

    it('真のエンディングを見たSランクだけが、SSランクの昇格試験を受けられ、合格すると SS になる', () => {
      expect(canTakeExam(s(true))).toBe(true);
      expect(applyExam(s(true), true).rank).toBe('SS');
      expect(applyExam(s(false), true).rank).toBe('S');
    });

    it('SSランクには、もう昇格試験がない', () => {
      expect(canTakeExam({ ...s(true), rank: 'SS' })).toBe(false);
    });

    it('SSランクの試験は15問で12問正解。ほかのランクは10問で7問', () => {
      expect(examOf('SS')).toEqual(EXAM_SS);
      expect(EXAM_SS).toEqual({ questions: 15, pass: 12 });
      expect(examOf('S')).toEqual(EXAM);
    });

    it('SSランクの試験は、難しい10問・ふつう5問', () => {
      expect(EXAM_MIX.SS).toEqual({ hard: 10, normal: 5 });
    });

    it('SSランクの試験は、遊んだジャンルに関わらず、全部の分野（言の葉の書庫も）から出す', () => {
      expect(examGenres(s(true), 'SS')).toEqual(['basic', 'mgmt', 'design', 'tech', 'auto', 'agile', 'ai', 'domain', 'terms']);
      expect(examGenres(s(true), 'S')).toEqual(['basic']);
    });

    it('SSランクの試験に受かると、闘技場の称号「SS級テストオラクル」をもらう。ほかのランクではもらわない', () => {
      expect(examTitles('SS')).toEqual(['ss-oracle']);
      expect(examTitles('S')).toEqual([]);
    });

    it('SS になるまでは、昇格の画面のランクの並びに SS を出さない', () => {
      expect(visibleRanks('S')).toEqual(['F', 'E', 'D', 'C', 'B', 'A', 'S']);
      expect(visibleRanks('SS')).toEqual(['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS']);
    });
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

  it('試験の出題は、敵を倒したことのある地域のジャンルから。まだ何も倒していなければテストの基礎から', () => {
    expect(examGenres(newSave('a'))).toEqual(['basic']);
    expect(examGenres({ ...newSave('a'), clearedQuests: ['basic-1', 'ai-2'] })).toEqual(['basic', 'ai']);
  });

  it('ボスだけ倒した地域も、試験に入る', () => {
    expect(examGenres({ ...newSave('a'), clearedQuests: ['basic-1'], bosses: ['agile'] })).toEqual(['basic', 'agile']);
  });

  it('手配書・迷宮・闘技場・試験で答えただけのジャンルは、試験に入れない（その地域でまだ練習していない）', () => {
    // 62回目のプレイテスト：E ランクで手配書に答えた技術・自動化・AI・分野別が、D の試験に出た
    const s = countAnswers({ ...newSave('a'), clearedQuests: ['basic-1', 'agile-1'] }, [
      { genre: 'tech', correct: true }, { genre: 'auto', correct: false }, { genre: 'ai', correct: true }, { genre: 'domain', correct: false },
    ]);
    expect(examGenres(s)).toEqual(['basic', 'agile']);
  });

  it('言の葉の書庫で遊んでも、試験には用語の問題を出さない（シラバスの章の問題から出す）', () => {
    const s = { ...newSave('a'), clearedQuests: ['terms-1'] };
    expect(examGenres(s)).toEqual(['basic']);
    expect(examGenres({ ...s, clearedQuests: ['terms-1', 'mgmt-1'] })).toEqual(['mgmt']);
  });
});

describe('最後のルートコーズが開く条件', () => {
  it('最後のルートコーズは、ランクで開く6地域のボスを倒すと開く（港町と水晶の森は寄り道）', () => {
    const six: Save['bosses'] = ['basic', 'mgmt', 'design', 'tech', 'auto', 'agile'];
    expect(finalUnlocked({ ...newSave('a'), bosses: six })).toBe(true);
    expect(finalUnlocked({ ...newSave('a'), bosses: [...six.slice(1), 'ai', 'domain'] })).toBe(false);
  });
});

describe('保存と読み込み', () => {
  it('奈落の大迷宮で中断した潜りは読み込んでも残り、形の合わないものは捨てる', () => {
    const store = memory();
    const pause = { floor: 21, hp: 80, money: 120, abyss: true };
    store.setItem('qa-isekai-quest/save', JSON.stringify({ ...newSave('a'), abyssPause: pause }));
    expect(loadSave(store)!.abyssPause).toEqual(pause);
    store.setItem('qa-isekai-quest/save', JSON.stringify({ ...newSave('a'), abyssPause: { floor: 'x' } }));
    expect(loadSave(store)!.abyssPause).toBeUndefined();
    store.setItem('qa-isekai-quest/save', JSON.stringify({ ...newSave('a'), abyssPause: { floor: 21, hp: 80, money: 0 } }));
    expect(loadSave(store)!.abyssPause).toBeUndefined();
  });

  it('奈落の記録が無い前の保存データは、0から', () => {
    const store = memory();
    const old = newSave('a') as unknown as { tally: Record<string, number> };
    delete old.tally.abyssBest;
    delete old.tally.abyssAt;
    store.setItem('qa-isekai-quest/save', JSON.stringify(old));
    expect(loadSave(store)!.tally).toMatchObject({ abyssBest: 0, abyssAt: 0 });
  });

  it('賞金・道具・持ち枠を記録していなかった前の保存データは、賞金0・道具なし・5枠で読み込む', () => {
    const store = memory();
    const { money: _m, items: _i, slots: _s, guildWanted: _g, resume: _r, ...old } = newSave('a');
    store.setItem('qa-isekai-quest/save', JSON.stringify(old));
    expect(loadSave(store)).toMatchObject({ money: 0, items: [], slots: 5, guildWanted: [], resume: {} });
  });

  it('図鑑でまだ見ていないカードの記録が無い前の保存データは、見ていないカードが無いことにする（持っているカードが全部NEWにならない）', () => {
    const store = memory();
    const { unseenCards: _u, ...old } = { ...newSave('a'), huntCards: ['basic-1'] };
    store.setItem('qa-isekai-quest/save', JSON.stringify(old));
    expect(loadSave(store)!.unseenCards).toEqual([]);
  });

  it('復習の予定が無い前の保存データは、最後にまちがえた問題をすぐ自分の手配書に貼る', () => {
    const store = memory();
    const { reviews: _r, ...old } = { ...newSave('a'), seen: { 'fl-1': { n: 1, ok: false }, 'fl-2': { n: 2, ok: true } } };
    store.setItem('qa-isekai-quest/save', JSON.stringify(old));
    expect(loadSave(store)!.reviews).toEqual({ 'fl-1': { due: 0, streak: 0 } });
  });

  it('復習の予定は、日と回数が数のものだけを読み込む', () => {
    const store = memory();
    store.setItem('qa-isekai-quest/save', JSON.stringify({ ...newSave('a'), reviews: { a: { due: 3, streak: 1 }, b: { due: 'x', streak: 0 }, c: null } }));
    expect(loadSave(store)!.reviews).toEqual({ a: { due: 3, streak: 1 } });
  });

  it('図鑑でまだ見ていないカードの記録は、番号だけを読み込む', () => {
    const store = memory();
    store.setItem('qa-isekai-quest/save', JSON.stringify({ ...newSave('a'), unseenCards: [3, 'x', null, 7] }));
    expect(loadSave(store)!.unseenCards).toEqual([3, 7]);
  });

  it('栞の記録（shelfBosses）が無い前の保存データは、まだどの棚でもルートコーズを倒していないことにする', () => {
    const store = memory();
    const { shelfBosses: _b, ...old } = newSave('a');
    store.setItem('qa-isekai-quest/save', JSON.stringify(old));
    expect(loadSave(store)!.shelfBosses).toEqual([]);
  });

  it('持ち枠より多く道具を持ったまま閉じていたら、多い分は売ったことにして読み込む', () => {
    const store = memory();
    storeSave({ ...newSave('a'), items: ['cut', 'cut', 'retry', 'retry', 'snapshot', 'insurance', 'firstaid'] }, store);
    const s = loadSave(store)!;
    expect(s.items).toEqual(['cut', 'cut', 'retry', 'retry', 'snapshot']);
    expect(s.money).toBe(20);
  });


  it('討伐のカードを倒した記録と分ける前の保存データは、倒した敵のカードを持っていることにする', () => {
    const store = memory();
    const { huntCards: _h, huntMiss: _m, ...old } = { ...newSave('a'), clearedQuests: ['basic-1', 'basic-boss'] };
    store.setItem('qa-isekai-quest/save', JSON.stringify(old));
    expect(loadSave(store)).toMatchObject({ huntCards: ['basic-1', 'basic-boss'], huntMiss: {} });
  });

  it('鍵・記録・カードを記録していなかった前の保存データは、空で読み込む。遊んだ地域は知らせずみにする', () => {
    const store = memory();
    const { keys: _k, tally: _t, cards: _c, notified: _n, trueEnding: _e, ...old } = { ...newSave('a'), clearedQuests: ['ai-1'] };
    store.setItem('qa-isekai-quest/save', JSON.stringify(old));
    const s = loadSave(store)!;
    expect(s).toMatchObject({ keys: [], cards: [], trueEnding: false });
    expect(s.tally).toEqual(newSave('a').tally);
    expect(s.notified).toEqual(['basic', 'agile', 'ai']);
  });

  it('言の葉の書庫を足す前の保存データも読み込め、書庫の答えた数は0から始まる', () => {
    const store = memory();
    const { terms: _t, ...stats } = newSave('a').stats;
    store.setItem('qa-isekai-quest/save', JSON.stringify({ ...newSave('a'), stats }));
    expect(loadSave(store)?.stats.terms).toEqual({ answered: 0, correct: 0 });
  });

  it('書庫の討伐のカードを足す前の保存データは、もらったカードの番号を新しい番号に読み替える（No.042以降が5つずれた）', () => {
    const store = memory();
    const { cardOrder: _o, ...old } = { ...newSave('a'), cards: [43, 81, 82, 101, 104] };
    store.setItem('qa-isekai-quest/save', JSON.stringify(old));
    const s = loadSave(store)!;
    expect(s.cards).toEqual([48, 86, 87, 108, 111]);
    expect(s.cardOrder).toBe(4);
    // 読み替えたあとに保存し直しても、二度はずらさない
    storeSave(s, store);
    expect(loadSave(store)!.cards).toEqual([48, 86, 87, 108, 111]);
  });

  it('クロウから買うカード（No.090）を足す前の保存データは、No.090 以降の番号を1つずらす', () => {
    const store = memory();
    store.setItem('qa-isekai-quest/save', JSON.stringify({ ...newSave('a'), cards: [87, 89, 90, 106, 117], cardOrder: 2 }));
    const s = loadSave(store)!;
    expect(s.cards).toEqual([87, 89, 92, 108, 119]);
    expect(s.cardOrder).toBe(4);
    storeSave(s, store);
    expect(loadSave(store)!.cards).toEqual([87, 89, 92, 108, 119]);
  });

  it('闘技場の招待状（No.091）を足す前の保存データは、No.091 以降の番号を1つずらす', () => {
    const store = memory();
    store.setItem('qa-isekai-quest/save', JSON.stringify({ ...newSave('a'), cards: [89, 90, 91, 107, 118], cardOrder: 3 }));
    const s = loadSave(store)!;
    expect(s.cards).toEqual([89, 90, 92, 108, 119]);
    expect(s.cardOrder).toBe(4);
    storeSave(s, store);
    expect(loadSave(store)!.cards).toEqual([89, 90, 92, 108, 119]);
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
  it('分野の8地域と言の葉の書庫があり、ジャンルが重ならない', () => {
    expect(REGIONS).toHaveLength(9);
    expect(new Set(REGIONS.map(r => r.genre)).size).toBe(9);
    expect(REGIONS.find(r => r.genre === 'terms')?.place).toBe('言の葉の書庫');
  });

  it('地域には難しさの目安があり、はじめに行くテストの基礎だけが「入門」。書庫は「用語」', () => {
    for (const r of REGIONS) expect(['入門', '中級', '上級', '用語'], r.genre).toContain(r.level);
    expect(REGIONS.filter(r => r.level === '入門').map(r => r.genre)).toEqual(['basic']);
    expect(REGIONS.filter(r => r.level === '用語').map(r => r.genre)).toEqual(['terms']);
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

describe('誓約と連続正解（連戦のあいだ持ちこす）', () => {
  it('出発するときに選んだ誓約を、連戦のあいだ覚えておく', () => {
    expect(startRun('basic', 0, ['quick', 'pain']).vows).toEqual(['quick', 'pain']);
    expect(winStage(startRun('basic', 0, ['dark']), 90).vows).toEqual(['dark']);
    expect(resumeRun({ ...newSave('a'), resume: { basic: 2 } }, 'basic', ['blind'])).toMatchObject({ stage: 2, vows: ['blind'] });
  });

  it('言の葉の書庫では、出発するときに選んだ棚を連戦のあいだ覚えておく', () => {
    expect(startRun('terms', 0, [], ['basic', 'ai']).shelves).toEqual(['basic', 'ai']);
    expect(winStage(startRun('terms', 0, [], ['mgmt']), 90).shelves).toEqual(['mgmt']);
    expect(resumeRun({ ...newSave('a'), resume: { terms: 3 } }, 'terms', [], ['agile'])).toMatchObject({ stage: 3, shelves: ['agile'] });
    expect(startRun('basic').shelves).toBeUndefined();
  });

  it('戦いが終わったときの連続正解の数を、次の戦いへ持ちこす。渡さなければ前のまま', () => {
    const run = winStage(startRun('basic'), 90, 10, [], 4);
    expect(run.streak).toBe(4);
    expect(winStage(run, 80).streak).toBe(4);
  });

  it('誓約を立ててルートコーズを倒すと、立てた誓約の数のいちばん多い記録が残る', () => {
    const vowed = (n: number) => {
      let run = startRun('basic', 0, (['quick', 'dark', 'blind', 'pain'] as const).slice(0, n));
      for (let i = 0; i < 5; i++) run = winStage(run, MAX_HP);
      return run;
    };
    const s = bankRun(newSave('a'), vowed(2));
    expect(s.tally.vowBest).toBe(2);
    expect(bankRun(s, vowed(1)).tally.vowBest).toBe(2);
    expect(bankRun(s, vowed(3)).tally.vowBest).toBe(3);
  });

  it('ルートコーズまで倒していなければ、誓約の記録は増えない', () => {
    let run = startRun('basic', 0, ['quick']);
    for (let i = 0; i < 4; i++) run = winStage(run, MAX_HP);
    expect(bankRun(newSave('a'), run).tally.vowBest).toBe(0);
  });
});

describe('連戦の道のり（結果画面で、ボスまでの残りを見せる）', () => {
  it('倒した敵・次の敵・まだ先の敵を順に並べ、最後はボス', () => {
    expect(routeMarks(1, 5)).toEqual([
      { state: 'done', boss: false },
      { state: 'next', boss: false },
      { state: 'todo', boss: false },
      { state: 'todo', boss: false },
      { state: 'todo', boss: true },
    ]);
  });

  it('次がボスなら、ボスが「次」になる', () => {
    expect(routeMarks(4, 5).map(m => m.state)).toEqual(['done', 'done', 'done', 'done', 'next']);
    expect(routeMarks(4, 5)[4].boss).toBe(true);
  });
});
