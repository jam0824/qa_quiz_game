import { describe, it, expect } from 'vitest';
import { chooseReaction, lastQuestionLine, runnerUpLine, speaker, NEW_TITLE, PROMOTE, LINES_PER_SCENE, type ReactionCtx } from './arenaLines';

/** 予選の途中の1問：自分はふつうに正解、トップは前と同じ */
const base = (o: Partial<ReactionCtx> = {}): ReactionCtx => ({
  kind: 'prelim', index: 3, count: 8, seats: 8, correctCount: 5, meCorrect: true,
  fastest: { me: false, ratio: 0.3 }, standings: [300, 280, 260, 250, 240, 200, 150, 100], meRank: 3,
  leaderChanged: false, ...o,
});

describe('実況の台詞の選び方（画面の事実と食い違わない）', () => {
  it('全員まちがえたら「全員まちがい」', () => {
    expect(chooseReaction(base({ correctCount: 0, meCorrect: false, fastest: undefined }))).toBe('allmiss');
  });

  it('1問目では「トップが入れ替わった」と言わない（その前にトップはいない）', () => {
    expect(chooseReaction(base({ index: 0, leaderChanged: true }))).not.toMatch(/^lead/);
  });

  it('トップが同点で並んでいるときも「入れ替わった」と言わない', () => {
    expect(chooseReaction(base({ leaderChanged: true, standings: [300, 300, 260, 250, 240, 200, 150, 100] }))).not.toMatch(/^lead/);
  });

  it('2問目からトップが単独で入れ替わったら言う（自分か、ほかの人か）', () => {
    expect(chooseReaction(base({ leaderChanged: true, meRank: 1 }))).toBe('lead-me');
    expect(chooseReaction(base({ leaderChanged: true, meRank: 3 }))).toBe('lead');
  });

  it('自分がいちばん速く正解しても、遅ければ「目にも止まらぬ早押し」とは言わない', () => {
    expect(chooseReaction(base({ fastest: { me: true, ratio: 0.2 } }))).toBe('fast-me');
    expect(chooseReaction(base({ fastest: { me: true, ratio: 0.6 } }))).toBe('quick-me');
  });

  it('自分がまちがえても、まだ追いつけるなら「挽回できる」', () => {
    expect(chooseReaction(base({ meCorrect: false, meRank: 6, standings: [300, 280, 260, 250, 240, 200, 150, 100] }))).toBe('miss-me');
  });

  it('最後の問題でまちがえたら「挽回できる」とは言わない', () => {
    expect(chooseReaction(base({ index: 7, meCorrect: false, meRank: 6 }))).toBe('miss-me-late');
  });

  it('残りの問題を全部取っても追いつけないなら「挽回できる」とは言わない', () => {
    // 決勝の5問目（残り1問、1問の最高150点）で、トップと200点差
    expect(chooseReaction(base({ kind: 'final', index: 4, count: 6, seats: 4, meCorrect: false, meRank: 2, standings: [500, 300, 200, 100] }))).toBe('miss-me-late');
  });

  it('半分より多くの人がまちがえた問題でだけ「難しかった」と言う', () => {
    expect(chooseReaction(base({ meCorrect: false, correctCount: 2, meRank: 5 }))).toBe('miss-hard');
    expect(chooseReaction(base({ meCorrect: false, correctCount: 6, meRank: 5 }))).not.toBe('miss-hard');
  });

  it('予選の終わりごろ、自分が決勝の境目（4位・5位）で競っていたら、境目の争いを実況する', () => {
    expect(chooseReaction(base({ index: 6, meRank: 5, standings: [400, 380, 360, 330, 320, 200, 150, 100] }))).toBe('border');
    expect(chooseReaction(base({ index: 2, meRank: 5, standings: [400, 380, 360, 330, 320, 200, 150, 100] }))).not.toBe('border');
  });
});

describe('最後の問題の前の台詞', () => {
  it('予選の最後の問題では「これで決まります」と言わない（決勝がある）', () => {
    expect(lastQuestionLine('prelim', [300, 200, 100], 1)).toBe('prelim-last');
  });

  it('決勝で逆転がありえるなら「逆転もありえる」', () => {
    expect(lastQuestionLine('final', [500, 400, 300, 200], 2)).toBe('final-open');
  });

  it('決勝で自分が逆転できない点差なら「逆転もありえる」とは言わない', () => {
    expect(lastQuestionLine('final', [500, 300, 200, 100], 2)).toBe('final-locked-other');
  });

  it('決勝で自分が逃げ切りなら「優勝が見えた」', () => {
    expect(lastQuestionLine('final', [500, 300, 200, 100], 1)).toBe('final-locked-me');
  });
});

describe('準優勝の台詞', () => {
  it('1位との差が小さければ「あとほんの少し」、大きければ言わない', () => {
    expect(runnerUpLine(30)).toBe('close');
    expect(runnerUpLine(123)).toBe('far');
  });
});

describe('名前の呼び方', () => {
  it('ルートコーズの名前は「」で囲み、文が崩れないようにする（「性能はリリース後に」が正解）', () => {
    expect(speaker('性能はリリース後に', true)).toBe('「性能はリリース後に」');
    expect(speaker('りん', false)).toBe('りん');
  });
});

describe('台詞の数', () => {
  it('称号を手に入れたときと昇格の台詞は、かぶりにくいだけの数がある', () => {
    expect(NEW_TITLE.length).toBeGreaterThanOrEqual(10);
    expect(PROMOTE.length).toBeGreaterThanOrEqual(6);
  });

  it('大会中によく出る場面は、どれも6本以上ある', () => {
    for (const [scene, n] of Object.entries(LINES_PER_SCENE)) expect(n, scene).toBeGreaterThanOrEqual(6);
  });
});
