import { describe, it, expect } from 'vitest';
import { BOUNTY, HARD_QUESTIONS, defeatBounty, lastOne, ownWanted, payBounties, refillGuildWanted, waitingWanted } from './wanted';
import { ARENA_ONLY_QUESTIONS } from './variants';
import { newSave, recordAnswers, type Save } from './progress';
import { difficulty } from './difficulty';
import { ALL_QUESTIONS } from './pool';
import { openToPlayer } from './forms';

const s0 = (over: Partial<Save> = {}): Save => ({ ...newSave('a'), ...over });

describe('敵を倒したときの賞金', () => {
  it('クエストの敵は★が多いほど多く、ルートコーズはさらに多い', () => {
    expect(defeatBounty('quest', 2)).toBeGreaterThan(defeatBounty('quest', 1));
    expect(defeatBounty('boss')).toBeGreaterThan(defeatBounty('quest', 4));
    expect(defeatBounty('final')).toBeGreaterThan(defeatBounty('boss'));
  });

  it('誓約を1つ立てるごとに、賞金が20%ずつ増える', () => {
    expect(defeatBounty('quest', 2, 2)).toBe(Math.round(defeatBounty('quest', 2) * 1.4));
    expect(defeatBounty('boss', 4, 5)).toBe(defeatBounty('boss') * 2);
  });
});

describe('自分の手配書', () => {
  const D = 20000;
  const missedOn = (day: number, ...ids: string[]) => recordAnswers(s0(), ids.map(id => ({ id, correct: false })), day);
  /** 戦いのあとと同じく、賞金を払ってから答えを記録する */
  const play = (s: Save, day: number, answers: { id: string; correct: boolean }[]) => {
    const r = payBounties(s, answers, () => 0, day);
    return { ...r, save: recordAnswers(r.save, answers, day) };
  };

  it('まちがえた問題は、その日は貼られず、翌日から貼られる', () => {
    const s = missedOn(D, 'fl-1');
    expect(ownWanted(s, D)).toEqual([]);
    expect(waitingWanted(s, D)).toBe(1);
    expect(ownWanted(s, D + 1)).toEqual(['fl-1']);
    expect(waitingWanted(s, D + 1)).toBe(0);
  });

  it('新しくまちがえた順に並ぶ', () => {
    expect(ownWanted(missedOn(D, 'fl-1', 'fl-3'), D + 1)).toEqual(['fl-3', 'fl-1']);
  });

  it('闘技場だけの問題は、まちがえても貼らない', () => {
    expect(ownWanted(missedOn(D, ARENA_ONLY_QUESTIONS[0].id), D + 1)).toEqual([]);
  });

  it('貼られた手配書に正解すると、あと1回になって翌日まで外れる。賞金はまだ入らない', () => {
    const r = play(missedOn(D, 'fl-1'), D + 1, [{ id: 'fl-1', correct: true }]);
    expect(r.hunted).toEqual([]);
    expect(r.nearly).toEqual(['fl-1']);
    expect(r.save.money).toBe(0);
    expect(ownWanted(r.save, D + 1)).toEqual([]);
    expect(ownWanted(r.save, D + 2)).toEqual(['fl-1']);
    expect(lastOne(r.save, 'fl-1')).toBe(true);
  });

  it('別の日にもう一度正解すると討伐になり、賞金が入る', () => {
    const first = play(missedOn(D, 'fl-1'), D + 1, [{ id: 'fl-1', correct: true }]);
    const r = play(first.save, D + 2, [{ id: 'fl-1', correct: true }]);
    expect(r.hunted).toEqual([{ id: 'fl-1', kind: 'own', bounty: BOUNTY.own }]);
    expect(r.nearly).toEqual([]);
    expect(r.save.money).toBe(BOUNTY.own);
    expect(ownWanted(r.save, D + 9)).toEqual([]);
    expect(waitingWanted(r.save, D + 2)).toBe(0);
  });

  it('まだ貼られていない問題に正解しても、数に入らない（まちがえた日に解き直しても討伐に近づかない）', () => {
    const same = play(missedOn(D, 'fl-1'), D, [{ id: 'fl-1', correct: true }]);
    expect(same.nearly).toEqual([]);
    expect(ownWanted(same.save, D + 1)).toEqual(['fl-1']);
    expect(lastOne(same.save, 'fl-1')).toBe(false);
  });

  it('あと1回のときにまちがえると、はじめからやり直しで、また翌日に貼られる', () => {
    const first = play(missedOn(D, 'fl-1'), D + 1, [{ id: 'fl-1', correct: true }]);
    const miss = play(first.save, D + 2, [{ id: 'fl-1', correct: false }]);
    expect(ownWanted(miss.save, D + 2)).toEqual([]);
    expect(ownWanted(miss.save, D + 3)).toEqual(['fl-1']);
    const again = play(miss.save, D + 3, [{ id: 'fl-1', correct: true }]);
    expect(again.hunted).toEqual([]);
    expect(again.nearly).toEqual(['fl-1']);
  });

  it('同じ戦いでまちがえてから正解しても、討伐にならない（聞き返すボス）', () => {
    const first = play(missedOn(D, 'fl-1'), D + 1, [{ id: 'fl-1', correct: true }]);
    const r = play(first.save, D + 2, [{ id: 'fl-1', correct: false }, { id: 'fl-1', correct: true }]);
    expect(r.hunted).toEqual([]);
    expect(r.save.money).toBe(0);
    expect(ownWanted(r.save, D + 3)).toEqual(['fl-1']);
  });

  it('同じ戦いで何度正解しても、1回分にしか数えない', () => {
    const r = play(missedOn(D, 'fl-1'), D + 1, [{ id: 'fl-1', correct: true }, { id: 'fl-1', correct: true }]);
    expect(r.hunted).toEqual([]);
    expect(r.nearly).toEqual(['fl-1']);
  });

  it('はじめて答える問題に正解しても、賞金は入らない', () => {
    const r = play(s0(), D, [{ id: 'fl-2', correct: true }]);
    expect(r.save.money).toBe(0);
    expect(r.hunted).toEqual([]);
    expect(r.nearly).toEqual([]);
  });

  it('討伐までに別の日の正解が2回要るので、ギルドの手配書より賞金を高くする', () => {
    expect(BOUNTY.own).toBeGreaterThan(BOUNTY.guild);
  });
});

describe('ギルドの手配書', () => {
  it('手配書にする問題は、言の葉の書庫を除く「ふつう」「難しい」問題', () => {
    const tough = ALL_QUESTIONS.filter(q => q.genre !== 'terms' && difficulty(q.id) !== 'easy').map(q => q.id);
    expect(HARD_QUESTIONS.length).toBeGreaterThan(100);
    expect(new Set(HARD_QUESTIONS)).toEqual(new Set(tough));
  });

  it('まだ答えていない難しい問題から、3枚貼られる', () => {
    const s = refillGuildWanted(s0(), () => 0);
    expect(s.guildWanted).toHaveLength(3);
    for (const id of s.guildWanted) expect(HARD_QUESTIONS).toContain(id);
  });

  it('答えたことのある問題は貼らない', () => {
    // まだ出せない答え方の問題は、答えていなくても貼らないので、出せる問題だけで数える
    const open = HARD_QUESTIONS.filter(id => openToPlayer(s0(), ALL_QUESTIONS.find(q => q.id === id)!));
    const answered = open.slice(0, open.length - 2);
    const s = recordAnswers(s0(), answered.map(id => ({ id, correct: true })));
    expect(refillGuildWanted(s, () => 0).guildWanted.sort()).toEqual(open.slice(-2).sort());
  });

  it('ギルドの手配書の問題に正解すると、高い賞金が入り、新しい手配書が貼られる', () => {
    const s = refillGuildWanted(s0(), () => 0);
    const target = s.guildWanted[0];
    const r = payBounties(s, [{ id: target, correct: true }], () => 0);
    expect(r.save.money).toBe(BOUNTY.guild);
    expect(r.hunted).toEqual([{ id: target, kind: 'guild', bounty: BOUNTY.guild }]);
    expect(r.save.guildWanted).not.toContain(target);
    expect(r.save.guildWanted).toHaveLength(3);
  });

  it('ギルドの手配書の問題をまちがえると、その手配書ははがされ、別の手配書が貼られる（賞金は入らない）', () => {
    const s = refillGuildWanted(s0(), () => 0);
    const missed = s.guildWanted[0];
    const r = payBounties(s, [{ id: missed, correct: false }], () => 0);
    expect(r.save.guildWanted).not.toContain(missed);
    expect(r.save.guildWanted).toHaveLength(3);
    expect(r.save.money).toBe(0);
  });

  it('まちがえたギルドの手配書の問題は、翌日から自分の手配書に貼られる', () => {
    const s = refillGuildWanted(s0(), () => 0);
    const missed = s.guildWanted[0];
    const r = payBounties(s, [{ id: missed, correct: false }], () => 0, 20000);
    expect(ownWanted(r.save, 20000)).toEqual([]);
    expect(ownWanted(r.save, 20001)).toEqual([missed]);
  });

  it('ギルドの手配書は、1問で連戦の★1の敵2体分より多くは稼げない', () => {
    expect(BOUNTY.guild).toBeLessThanOrEqual(defeatBounty('quest', 1) * 2);
  });
});

describe('ギルドの手配書と答え方の解禁', () => {
  it('まだ出せない地域の「2つ選べ」と、草原の1周目の草原の計算の問題は貼らない', () => {
    const s = newSave('a');
    for (let i = 0; i < 40; i++) {
      for (const id of refillGuildWanted(s, () => i / 40).guildWanted) {
        expect(openToPlayer(s, ALL_QUESTIONS.find(q => q.id === id)!), id).toBe(true);
      }
    }
  });
});
