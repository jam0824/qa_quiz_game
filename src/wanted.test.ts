import { describe, it, expect } from 'vitest';
import { BOUNTY, HARD_QUESTIONS, defeatBounty, ownWanted, payBounties, refillGuildWanted } from './wanted';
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
  it('最後に答えたときまちがえた問題が手配書になる。新しくまちがえた順に並ぶ', () => {
    const s = recordAnswers(s0(), [{ id: 'fl-1', correct: false }, { id: 'fl-2', correct: true }, { id: 'fl-3', correct: false }]);
    expect(ownWanted(s)).toEqual(['fl-3', 'fl-1']);
  });

  it('あとで正解すると討伐になり、控えめな賞金が入る', () => {
    const s = recordAnswers(s0(), [{ id: 'fl-1', correct: false }]);
    const r = payBounties(s, [{ id: 'fl-1', correct: true }], () => 0);
    expect(r.save.money).toBe(BOUNTY.own);
    expect(r.hunted).toEqual([{ id: 'fl-1', kind: 'own', bounty: BOUNTY.own }]);
  });

  it('わざとまちがえて正解し直すより、敵を1体倒すほうが稼げる', () => {
    expect(BOUNTY.own).toBeLessThan(defeatBounty('quest', 1));
  });

  it('同じ戦いで何度正解しても、賞金は1回だけ', () => {
    const s = recordAnswers(s0(), [{ id: 'fl-1', correct: false }]);
    const r = payBounties(s, [{ id: 'fl-1', correct: true }, { id: 'fl-1', correct: true }], () => 0);
    expect(r.save.money).toBe(BOUNTY.own);
  });

  it('はじめて答える問題や、まちがえたままの問題では賞金は入らない', () => {
    const s = recordAnswers(s0(), [{ id: 'fl-1', correct: false }]);
    const r = payBounties(s, [{ id: 'fl-1', correct: false }, { id: 'fl-2', correct: true }], () => 0);
    expect(r.save.money).toBe(0);
    expect(r.hunted).toEqual([]);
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
    expect(BOUNTY.guild).toBeGreaterThan(BOUNTY.own);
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
