import { describe, it, expect } from 'vitest';
import * as AL from './arenaLines';
import {
  chooseReaction, lastQuestionLine, STREAK_MILESTONES, speaker, CLOSE_GAP, NEW_TITLE, PROMOTE, LINES_PER_SCENE, REACT_FASTEST_OTHER, REACT_QUICKEST_ME,
  FINAL_END_ME_CLOSE, FINAL_END_OTHER, FINAL_START, FINAL_END_ME_REVERSAL, FINAL_END_OTHER_REVERSAL, LAST_FINAL_OPEN, FINAL_REST, type ReactionCtx,
} from './arenaLines';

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
    // 自分がまちがえたときは、ほかの人の首位交代を言う（自分が正解したら、自分を褒める。32回目）
    expect(chooseReaction(base({ leaderChanged: true, meRank: 3, meCorrect: false }))).toBe('lead');
  });

  it('自分がいちばん速く正解しても、遅ければ「目にも止まらぬ早押し」とは言わない', () => {
    expect(chooseReaction(base({ fastest: { me: true, ratio: 0.2 } }))).toBe('fast-me');
    expect(chooseReaction(base({ fastest: { me: true, ratio: 0.6 } }))).toBe('quick-me');
  });

  it('自分がまちがえても、まだ追いつけるなら「挽回できる」', () => {
    expect(chooseReaction(base({ meCorrect: false, meRank: 6, standings: [300, 280, 260, 250, 240, 200, 150, 100] }))).toBe('miss-me');
  });

  it('最後の問題でまちがえたら「挽回できる」とは言わない', () => {
    expect(chooseReaction(base({ index: 7, meCorrect: false, meRank: 6 }))).not.toBe('miss-me');
  });

  it('残りの問題を全部取っても追いつけないなら「挽回できる」とは言わない', () => {
    // 決勝の5問目（残り1問、1問の最高150点）で、トップと200点差
    expect(chooseReaction(base({ kind: 'final', index: 4, count: 6, seats: 4, meCorrect: false, meRank: 2, standings: [500, 300, 200, 100] }))).toBe('miss-me-late');
  });

  it('予選の最後の問題のあとは、境目の争いでなく予選の終わりを言う（「次の1問が勝負」と言わない）', () => {
    expect(chooseReaction(base({ index: 7, meRank: 5, standings: [400, 380, 360, 330, 320, 200, 150, 100] }))).toBe('prelim-end');
  });

  it('決勝の最後の問題のあとは、決着を言う（「追いかけろ」と言わない）', () => {
    const last = { kind: 'final' as const, index: 5, count: 6, seats: 4 };
    expect(chooseReaction(base({ ...last, meRank: 1, leaderChanged: false, standings: [741, 737, 500, 400] }))).toBe('final-end-me');
    expect(chooseReaction(base({ ...last, meRank: 2, leaderChanged: false, standings: [741, 737, 500, 400] }))).toBe('final-end-other');
  });

  it('決勝の最後の問題でトップが入れ替わったら、逆転の決着を言う（逆転した人に「逃げ切り」と言っていた。27回目）', () => {
    const last = { kind: 'final' as const, index: 5, count: 6, seats: 4, leaderChanged: true };
    expect(chooseReaction(base({ ...last, meRank: 1, standings: [652, 607, 500, 400] }))).toBe('final-end-me-reversal');
    expect(chooseReaction(base({ ...last, meRank: 2, standings: [626, 572, 500, 400] }))).toBe('final-end-other-reversal');
    // トップが前と同じなら、ふつうの決着
    expect(chooseReaction(base({ ...last, leaderChanged: false, meRank: 1, standings: [652, 607, 500, 400] }))).toBe('final-end-me');
    expect(chooseReaction(base({ ...last, leaderChanged: false, meRank: 2, standings: [652, 607, 500, 400] }))).toBe('final-end-other');
  });

  it('逆転でない決着の台詞に、逆転と合わない・最後の問題の前に決まっていたときと合わない言い方を入れない', () => {
    for (const [text] of [...FINAL_END_ME_CLOSE, ...FINAL_END_OTHER]) expect(text).not.toMatch(/最後の1問で/);
    for (const [text] of [...FINAL_END_ME_REVERSAL, ...FINAL_END_OTHER_REVERSAL]) expect(text).not.toMatch(/逃げ切|崩れず|譲らず/);
  });

  it('自分が1位のときにまちがえても「追い上げられる」と言わない', () => {
    expect(chooseReaction(base({ meCorrect: false, meRank: 1, correctCount: 6 }))).toBe('miss-me-top');
  });

  it('予選で決勝に残れる順位（4位まで）にいるときにまちがえたら、「まだ決勝圏内」と言う', () => {
    expect(chooseReaction(base({ meCorrect: false, meRank: 3, correctCount: 6 }))).toBe('miss-me-in');
  });

  it('全体のトップでない人に「リード」と言わない（いちばん速い人の台詞にリードを含めない）', () => {
    for (const [text] of REACT_FASTEST_OTHER) expect(text).not.toMatch(/リード|抜け出/);
  });

  // 29回目のプレイテスト：1大会に何度も出る場面なのに6本しかなく、「今日も指がよく動いています！」が6大会で6〜10回出た（5人）
  it('ほかの人がいちばんに正解した台詞は、1大会に何度も出るので16本以上あり、口ぐせのような決まり文句を言わない', () => {
    expect(REACT_FASTEST_OTHER.length).toBeGreaterThanOrEqual(16);
    for (const [text] of REACT_FASTEST_OTHER) expect(text).not.toMatch(/今日も|いつも|指/);
    // 秒数を言うときは、だれの秒数か分かるように名前と並べる（「12.7秒！ ○○に先を越されました」は自分の秒数に読めた）
    for (const [text] of REACT_FASTEST_OTHER) if (text.includes('{sec}')) expect(text).toMatch(/\{who\}[^！？]*\{sec\}秒|\{sec\}秒[^！？]*\{who\}/);
  });

  it('遅めにいちばんに正解したときの台詞は「最速」「慎重」「じっくり」を言わない（褒め方が中で食い違っていた）', () => {
    for (const [text] of REACT_QUICKEST_ME) expect(text).not.toMatch(/最速|慎重|じっくり|正確さで/);
  });

  it('半分より多くの人がまちがえた問題でだけ「難しかった」と言う', () => {
    expect(chooseReaction(base({ meCorrect: false, correctCount: 2, meRank: 5 }))).toBe('miss-hard');
    expect(chooseReaction(base({ meCorrect: false, correctCount: 6, meRank: 5 }))).not.toBe('miss-hard');
  });

  it('予選の終わりごろ、自分が決勝の境目（4位・5位）で競っていたら、境目の争いを実況する', () => {
    expect(chooseReaction(base({ index: 6, meRank: 5, meCorrect: false, standings: [400, 380, 360, 330, 320, 200, 150, 100] }))).toBe('border');
    expect(chooseReaction(base({ index: 2, meRank: 5, meCorrect: false, standings: [400, 380, 360, 330, 320, 200, 150, 100] }))).not.toBe('border');
    // 自分が正解したら、境目の争いより自分を褒める（33回目）
    expect(chooseReaction(base({ index: 6, meRank: 5, standings: [400, 380, 360, 330, 320, 200, 150, 100] }))).toMatch(/^correct-me/);
  });
});

describe('最後の問題の前の台詞', () => {
  it('予選の最後の問題では「これで決まります」と言わない（決勝がある）', () => {
    expect(lastQuestionLine('prelim', [300, 200, 100], 1)).toBe('prelim-last');
  });

  it('決勝で逆転がありえるなら「逆転もありえる」', () => {
    expect(lastQuestionLine('final', [500, 400, 300, 200], 2)).toBe('final-open');
  });

  it('決勝で自分が1位に届かない点差なら「逆転もありえる」とは言わない（ひとつ上には届くなら「順位を上げにいこう」）', () => {
    expect(lastQuestionLine('final', [500, 300, 200, 100], 3)).toBe('final-locked-other');
    // 2位で1位と200点差：ひとつ上（1位）にも届かない
    expect(lastQuestionLine('final', [500, 300, 200, 100], 2)).toBe('final-locked-last');
  });

  it('決勝で自分が逃げ切りなら「優勝が見えた」', () => {
    expect(lastQuestionLine('final', [500, 300, 200, 100], 1)).toBe('final-locked-me');
  });
});

describe('最後の問題の前（届かない差）', () => {
  it('決勝で自分が1位に届かず、ひとつ上の順位にも届かないなら「順位を上げにいこう」と言わない', () => {
    // 4位：1位まで300、3位まで164（1問の最高150）
    expect(lastQuestionLine('final', [484, 400, 348, 184], 4)).toBe('final-locked-last');
  });
});

describe('「わずか」の基準（27回目：30点・75点・150点とばらばらだった）', () => {
  it('「わずか」「あとほんの少し」は、決着の台詞と同じ30点差まで', () => {
    expect(CLOSE_GAP).toBe(30);
    expect(AL.marginTier(30)).toBe('close');
    expect(AL.marginTier(31)).toBe('clear');
  });

  it('最後の問題の前の台詞は、点差を見ないで出すので「わずか」と言わない（80〜131点差で言っていた）', () => {
    for (const [text] of LAST_FINAL_OPEN) expect(text).not.toMatch(/わずか/);
  });

  it('3位・4位の台詞に「次は表彰台の上へ」と言わない（3位は表彰台に乗っている）', () => {
    for (const [text] of FINAL_REST) expect(text).not.toMatch(/表彰台/);
  });
});

describe('名前の呼び方', () => {
  it('ルートコーズの名前は「」で囲み、文が崩れないようにする（「性能はリリース後に」が正解）', () => {
    expect(speaker('性能はリリース後に', true)).toBe('「性能はリリース後に」');
    expect(speaker('りん', false)).toBe('りん');
  });
});

describe('決勝の始まりの台詞', () => {
  it('どの台詞でも「全員0点から」を言う（予選の結果の画面の説明を外し、決勝が始まるときに言うことにした）', () => {
    for (const text of FINAL_START) expect(text).toMatch(/0点から/);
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

describe('最初の説明と、ほかの転生者の記録', () => {
  it('記録の置き場がある版だけ、記録がほかの人の大会に出ることを、お試しの前に知らせる', async () => {
    const { tutorialLines, TUTORIAL, TUTORIAL_GHOST } = await import('./arenaLines');
    expect(tutorialLines(false, true)).toEqual(TUTORIAL);
    const on = tutorialLines(true, true);
    expect(on).toHaveLength(TUTORIAL.length + 1);
    expect(on[on.length - 2]).toBe(TUTORIAL_GHOST);
    expect(on[on.length - 1]).toBe(TUTORIAL[TUTORIAL.length - 1]);
  });
});

describe('実況の言い方をそろえすぎない・事実と食い違わない（2026-12-08 の見直し）', () => {
  const lists = Object.values(AL).filter((v): v is AL.Line[] => Array.isArray(v) && Array.isArray(v[0]) && typeof v[0][0] === 'string');
  const texts = (...ls: AL.Line[][]) => ls.flat().map(([text]) => text);
  const count = (ts: string[], re: RegExp) => ts.filter(t => re.test(t)).length;

  it('「解説を読んで」は闘技場の台詞全体で1本まで（大会中に何度も言っていた）', () => {
    expect(count(texts(...lists), /解説/)).toBeLessThanOrEqual(1);
  });

  it('いちばんに正解した台詞は、全部が「名前＋秒数」の組み立てにならない', () => {
    const ts = texts(AL.REACT_QUICKEST_ME, AL.REACT_FASTEST_OTHER);
    expect(count(ts, /\{sec\}/)).toBeLessThanOrEqual(Math.floor(ts.length * 2 / 3));
    expect(count(ts, /\{sec\}秒で正解/)).toBeLessThanOrEqual(1);
  });

  it('自分がまちがえた4つの場面で、同じ出だしをくり返さない', () => {
    const ts = texts(AL.REACT_MISS_ME, AL.REACT_MISS_ME_LATE, AL.REACT_MISS_ME_TOP, AL.REACT_MISS_ME_IN);
    for (const re of [/痛い1問/, /ここは落と/, /取れず/, /惜しい/, /！ でもまだ/]) expect(count(ts, re), String(re)).toBeLessThanOrEqual(1);
  });

  it('全員まちがえた台詞は人数を言わない（決勝は4人）。難問の台詞は「ほとんど」と言わない（半分より多いだけでも出る）', () => {
    for (const t of texts(AL.REACT_ALL_MISS)) expect(t).not.toMatch(/\d人|８人/);
    for (const t of texts(AL.REACT_MISS_HARD)) expect(t).not.toMatch(/ほとんど/);
  });

  it('虹の称号の台詞は「初めて」と言わない（2つ目の虹の称号でも出る）', () => {
    for (const t of texts(AL.NEW_TITLE_RARE)) expect(t).not.toMatch(/初めて/);
  });

  it('予選で落ちたら、結果の画面では慰めをくり返さず、結果を見せる言葉から始める（予選の結果の画面で慰めている）', () => {
    expect(AL.resultOpening(1, true)).toBe('champion');
    expect(AL.resultOpening(2, true)).toBe('second');
    expect(AL.resultOpening(3, true)).toBe('rest');
    expect(AL.resultOpening(6, false)).toBe('out');
    for (const t of texts(AL.PRELIM_OUT_RESULT)) expect(t).not.toMatch(/でも|くやし|次は|次こそ|惜し/);
  });
});

// 30回目のプレイテスト：決勝 748対747 の1点差で負けても「わずかな差でした」だけで何点差か言わず、
// 予選の 597・596・588・584 の団子も、ふつうの「決勝進出です！」で流していた。僅差の山場を、点差の数字で盛り上げる
describe('僅差の山場を点差で言う', () => {
  it('点差の段階：0点は同点、5点までは「たった」、30点までは「わずか」、それより大きければふつう', () => {
    expect(AL.marginTier(0)).toBe('tie');
    expect(AL.marginTier(1)).toBe('neck');
    expect(AL.marginTier(AL.NECK_GAP)).toBe('neck');
    expect(AL.marginTier(AL.NECK_GAP + 1)).toBe('close');
    expect(AL.marginTier(CLOSE_GAP)).toBe('close');
    expect(AL.marginTier(CLOSE_GAP + 1)).toBe('clear');
  });

  it('決勝の決着：自分が2位で負けたときも、1位との点差の段階で言い分ける（3位以下はこれまでどおり）', () => {
    expect(AL.finalEndScene(1, [748, 747])).toBe('me-neck');
    expect(AL.finalEndScene(1, [700, 700])).toBe('me-tie');
    expect(AL.finalEndScene(1, [700, 680])).toBe('me-close');
    expect(AL.finalEndScene(1, [700, 600])).toBe('me-clear');
    expect(AL.finalEndScene(2, [748, 747])).toBe('other-neck');
    expect(AL.finalEndScene(2, [700, 700])).toBe('other-tie');
    expect(AL.finalEndScene(2, [700, 690])).toBe('other-close');
    expect(AL.finalEndScene(2, [700, 600])).toBe('other');
    expect(AL.finalEndScene(3, [748, 747, 700])).toBe('other');
  });

  it('予選の終わり：決勝の境目（4位と5位）との差が30点までなら、その点差を言う。上位4人がひしめいていたら大混戦と言う', () => {
    // 2位で通過、5位とは20点差
    expect(AL.prelimEndScene([620, 600, 590, 585, 580, 400, 300, 200], 2)).toEqual({ scene: 'in-close', gap: 20 });
    // 4位と5位が同点で、自分が4位
    expect(AL.prelimEndScene([620, 600, 590, 585, 585, 400, 300, 200], 4)).toEqual({ scene: 'in-tie', gap: 0 });
    // 5位で落ちた、4位とは3点差
    expect(AL.prelimEndScene([620, 600, 590, 585, 582, 400, 300, 200], 5)).toEqual({ scene: 'out-close', gap: 3 });
    // 29回目の団子：597・596・588・584 で2位、5位は離れている → 大混戦（1位と4位の差）
    expect(AL.prelimEndScene([597, 596, 588, 584, 450, 400, 300, 200], 2)).toEqual({ scene: 'in-pack', gap: 13 });
    // 離れていれば、これまでどおり
    expect(AL.prelimEndScene([800, 600, 500, 450, 300, 200, 100, 50], 1)).toEqual({ scene: 'in', gap: 500 });
    expect(AL.prelimEndScene([800, 600, 500, 450, 300, 200, 100, 50], 6)).toEqual({ scene: 'out', gap: 250 });
  });

  it('決勝の途中、自分が1位か2位で、トップ争いが10点差までなら、その競り合いを実況する（最後の問題の決着は別）', () => {
    const duel = { kind: 'final' as const, count: 6, seats: 4, index: 2, correctCount: 3, meCorrect: true, leaderChanged: false, fastest: { me: false, ratio: 0.3 } };
    expect(chooseReaction({ ...duel, standings: [400, 395, 200, 100], meRank: 2, meCorrect: false })).toBe('duel');
    expect(chooseReaction({ ...duel, standings: [400, 400, 200, 100], meRank: 1, meCorrect: false })).toBe('duel');
    // 自分が正解したら、自分を褒めながら点差を言う（33回目）
    expect(chooseReaction({ ...duel, standings: [400, 395, 200, 100], meRank: 1 })).toBe('correct-me-top-close');
    // 11点差なら、ふつうの実況
    expect(chooseReaction({ ...duel, standings: [400, 389, 200, 100], meRank: 1 })).toBe('correct-me-top');
    // 自分が3位なら言わない
    expect(chooseReaction({ ...duel, standings: [400, 395, 300, 100], meRank: 3 })).not.toBe('duel');
    // 自分がいちばんに正解したときは、その褒め言葉を先に
    expect(chooseReaction({ ...duel, standings: [400, 395, 200, 100], meRank: 1, fastest: { me: true, ratio: 0.1 } })).toBe('fast-me');
    // 予選では言わない（境目の争いは別の実況）
    expect(chooseReaction({ ...duel, kind: 'prelim', count: 8, seats: 8, standings: [400, 395, 200, 100, 0, 0, 0, 0], meRank: 1 })).not.toBe('duel');
  });

  it('点差の台詞は、どれも点差（同点なら決め手）を数字や言葉で入れる', () => {
    const withGap = [AL.FINAL_END_ME_NECK, AL.FINAL_END_OTHER_NECK, AL.FINAL_END_OTHER_CLOSE, AL.RUNNER_UP_NECK, AL.RUNNER_UP_CLOSE, AL.PRELIM_END_IN_CLOSE, AL.PRELIM_END_OUT_CLOSE, AL.PRELIM_END_IN_PACK, AL.REACT_DUEL];
    for (const list of withGap) for (const [text] of list) expect(text).toMatch(/\{gap\}点/);
    for (const list of [AL.FINAL_END_ME_TIE, AL.FINAL_END_OTHER_TIE, AL.RUNNER_UP_TIE, AL.PRELIM_END_IN_TIE, AL.PRELIM_END_OUT_TIE]) for (const [text] of list) expect(text).toMatch(/同点/);
    for (const list of [AL.FINAL_END_ME_TIE, AL.FINAL_END_OTHER_TIE, AL.RUNNER_UP_TIE]) for (const [text] of list) expect(text).toMatch(/\{by\}/);
    // 「たった」は5点差まで、「大接戦」「わずか」は30点差までの場面だけ
    for (const [text] of [...AL.FINAL_END_ME_CLEAR, ...AL.FINAL_END_OTHER, ...AL.RUNNER_UP_FAR, ...AL.PRELIM_END_IN, ...AL.PRELIM_END_OUT]) expect(text).not.toMatch(/たった|わずか|大接戦/);
  });

  it('同点の決め手は、正解の数が多ければ「正解の数」、同じなら「答えの速さ」', () => {
    expect(AL.tieBreakBy({ correct: 6, time: 40 }, { correct: 5, time: 20 })).toBe('正解の数');
    expect(AL.tieBreakBy({ correct: 6, time: 20 }, { correct: 6, time: 40 })).toBe('答えの速さ');
  });
});

// 30回目のプレイテスト：自分がいちばんに正解したときの台詞が6本で、6大会で各3回出た。
// 7.4秒（制限29秒）の速い正解にも「答えが出るのを待ってました！」と、遅かったように聞こえる台詞が出た
describe('自分がいちばんに正解したときの台詞', () => {
  it('速いとき・遅めのときとも14本以上ある', () => {
    expect(AL.REACT_FASTEST_ME.length).toBeGreaterThanOrEqual(14);
    expect(REACT_QUICKEST_ME.length).toBeGreaterThanOrEqual(14);
  });
  it('遅めのときの台詞は、遅かった・待たされたように聞こえる言い方をしない', () => {
    for (const [text] of REACT_QUICKEST_ME) expect(text).not.toMatch(/待って|待った|やっと|ようやく|ゆっくり|のんびり/);
  });
});

// 2026-12-08（30回目のあと）：闘技場はプレイヤーを気持ちよくするのがいちばん大事。褒める場面を足し、台詞を大きく増やす
describe('プレイヤーを褒める場面', () => {
  // 32回目：「全問正解」「ノーミス」系が1大会に3〜4回出てくどかった。節目を 3・7・12問 に減らし、間の問題は「正解」を褒める台詞で受ける
  it('続けて正解したら、3・7・12問目で連続正解を言う。ここまで全問正解なら（7問目から）全問正解を言う', () => {
    expect(STREAK_MILESTONES).toEqual([3, 7, 12]);
    expect(chooseReaction(base({ meStreak: 3 }))).toBe('streak-me');
    expect(chooseReaction(base({ meStreak: 7, perfect: true }))).toBe('perfect-me');
    expect(chooseReaction(base({ meStreak: 3, perfect: true }))).toBe('streak-me');
    expect(chooseReaction(base({ meStreak: 5 }))).not.toMatch(/streak|perfect/);
    // まちがえたら言わない
    expect(chooseReaction(base({ meStreak: 3, meCorrect: false, meRank: 2 }))).not.toMatch(/streak|perfect/);
    // トップに立ったときは、そちらを先に
    expect(chooseReaction(base({ meStreak: 3, leaderChanged: true, meRank: 1 }))).toBe('lead-me');
    // 連続正解は、いちばんに正解した褒め言葉より先に（めったに出ない節目なので）
    expect(chooseReaction(base({ meStreak: 7, fastest: { me: true, ratio: 0.1 } }))).toBe('streak-me');
  });

  it('予選で、5位以下から決勝圏内（4位まで）に上がったら言う（最後の問題のあとは予選の終わりを言う）', () => {
    expect(chooseReaction(base({ index: 4, prevMeRank: 5, meRank: 4 }))).toBe('rise-in');
    expect(chooseReaction(base({ index: 4, prevMeRank: 4, meRank: 3 }))).not.toBe('rise-in');
    expect(chooseReaction(base({ index: 7, prevMeRank: 5, meRank: 4 }))).toBe('prelim-end');
    expect(chooseReaction(base({ kind: 'final', count: 6, seats: 4, index: 2, prevMeRank: 3, meRank: 2, standings: [400, 300, 200, 100] }))).not.toBe('rise-in');
  });

  it('本物の転生者（ゴースト）を抜いたら言う', () => {
    expect(chooseReaction(base({ passedGhost: true }))).toBe('pass-ghost');
    expect(chooseReaction(base({ passedGhost: true, meCorrect: false, meRank: 5 }))).not.toBe('pass-ghost');
    // 1問目の前は全員0点で順位に意味が無いので、1問目では「抜いた」「浮上」と言わない
    expect(chooseReaction(base({ index: 0, passedGhost: true }))).not.toBe('pass-ghost');
    expect(chooseReaction(base({ index: 0, prevMeRank: 6, meRank: 2 }))).not.toBe('rise-in');
  });

  it('褒める場面の台詞は、くり返し遊んでもかぶりにくい本数がある', () => {
    const many: [string, AL.Line[], number][] = [
      ['REACT_LEAD_ME', AL.REACT_LEAD_ME, 20], ['REACT_FASTEST_ME', AL.REACT_FASTEST_ME, 24], ['REACT_QUICKEST_ME', REACT_QUICKEST_ME, 22],
      ['REACT_STREAK_ME', AL.REACT_STREAK_ME, 16], ['REACT_PERFECT_ME', AL.REACT_PERFECT_ME, 12], ['REACT_RISE_IN', AL.REACT_RISE_IN, 12], ['REACT_PASS_GHOST', AL.REACT_PASS_GHOST, 12],
      ['ENTRANCE_PLAYER', AL.ENTRANCE_PLAYER, 20], ['CHAMPION', AL.CHAMPION, 20], ['FINAL_END_ME_CLEAR', AL.FINAL_END_ME_CLEAR, 14], ['FINAL_END_ME_CLOSE', AL.FINAL_END_ME_CLOSE, 14],
      ['FINAL_END_ME_REVERSAL', AL.FINAL_END_ME_REVERSAL, 14], ['PROMOTE', AL.PROMOTE, 14], ['NEW_TITLE', AL.NEW_TITLE, 20], ['NEW_TITLE_RARE', AL.NEW_TITLE_RARE, 10],
      ['PRELIM_PASS', AL.PRELIM_PASS, 14], ['PRELIM_END_IN', AL.PRELIM_END_IN, 14], ['DEFENDED', AL.DEFENDED, 10], ['NEW_BEST', AL.NEW_BEST, 10], ['LOBBY', AL.LOBBY, 24],
    ];
    for (const [name, list, n] of many) expect(list.length, name).toBeGreaterThanOrEqual(n);
  });

  it('負けた・まちがえた場面も、落ちこませない励ましを用意する', () => {
    const many: [string, AL.Line[], number][] = [
      ['REACT_MISS_ME', AL.REACT_MISS_ME, 12], ['REACT_MISS_ME_LATE', AL.REACT_MISS_ME_LATE, 10], ['PRELIM_OUT', AL.PRELIM_OUT, 8], ['RUNNER_UP_FAR', AL.RUNNER_UP_FAR, 8],
      ['FINAL_REST', AL.FINAL_REST, 10], ['LOST_CHAMPION', AL.LOST_CHAMPION, 6], ['DEMOTE', AL.DEMOTE, 8],
    ];
    for (const [name, list, n] of many) expect(list.length, name).toBeGreaterThanOrEqual(n);
  });

  it('同じ場面の台詞に、同じ文が2本入っていない', () => {
    const lists = Object.entries(AL).filter((e): e is [string, AL.Line[]] => Array.isArray(e[1]) && Array.isArray(e[1][0]) && typeof e[1][0][0] === 'string');
    for (const [name, list] of lists) expect(new Set(list.map(([t]) => t)).size, name).toBe(list.length);
  });

  it('台詞で使う差し込み（{who} など）は、その場面で渡すものだけ', () => {
    const allowed: [AL.Line[], string[]][] = [
      [AL.REACT_STREAK_ME, ['who', 'n']], [AL.REACT_PERFECT_ME, ['who', 'n']], [AL.REACT_RISE_IN, ['who', 'rank']], [AL.REACT_PASS_GHOST, ['who', 'rival']],
      [AL.REACT_LEAD_ME, ['who']], [AL.REACT_FASTEST_ME, ['who', 'sec']], [REACT_QUICKEST_ME, ['who', 'sec']], [AL.ENTRANCE_PLAYER, ['title', 'name']],
      [AL.CHAMPION, ['name', 'league']], [AL.NEW_BEST, ['points']], [AL.PROMOTE, ['league', 'name']], [AL.PRELIM_PASS, ['name']],
    ];
    for (const [list, keys] of allowed) for (const [text] of list) for (const m of text.matchAll(/\{(\w+)\}/g)) expect(keys, text).toContain(m[1]);
  });
});

// 2026-12-08：闘技場は交換所の招待状で開くので、最後のルートコーズを倒す前にも入れる
describe('クリア前に入った人への台詞', () => {
  const hero = /最後のルートコーズ|世界を救|英雄/;
  it('最初の説明で「最後のルートコーズを倒した」と言うのは、倒した人にだけ', () => {
    expect(AL.tutorialLines(false, true).some(([t]) => hero.test(t))).toBe(true);
    for (const [t] of AL.tutorialLines(false, false)) expect(t).not.toMatch(hero);
    for (const [t] of AL.tutorialLines(true, false)) expect(t).not.toMatch(hero);
    expect(AL.tutorialLines(false, false)).toHaveLength(AL.TUTORIAL.length);
  });
  it('自分の入場の紹介で英雄と言う台詞は、倒した人の台詞に分ける（ほかの台詞だけでも20本ある）', () => {
    for (const [t] of AL.ENTRANCE_PLAYER) expect(t).not.toMatch(hero);
    for (const [t] of AL.ENTRANCE_PLAYER_HERO) expect(t).toMatch(hero);
    expect(AL.ENTRANCE_PLAYER.length).toBeGreaterThanOrEqual(20);
    expect(AL.entrancePlayerLines(true)).toEqual([...AL.ENTRANCE_PLAYER, ...AL.ENTRANCE_PLAYER_HERO]);
    expect(AL.entrancePlayerLines(false)).toEqual(AL.ENTRANCE_PLAYER);
  });
  it('本物の転生者（ゴースト）も、世界を救ったとは限らないので「英雄」「世界を救った」と言わない', () => {
    for (const [t] of [...AL.ENTRANCE_GHOST, ...AL.REACT_PASS_GHOST]) expect(t).not.toMatch(hero);
  });
});

// 31回目のプレイテスト：褒める台詞や点差の実況が、ほかの人の首位交代の台詞に負けた。決勝の1点差・9点差のトップ争いで点差を言わなかった
describe('自分のことを先に言う', () => {
  const final = { kind: 'final' as const, count: 6, seats: 4, index: 2, correctCount: 3, meCorrect: true, fastest: { me: false, ratio: 0.3 } };
  it('決勝で自分のいるトップ争いの首位が10点差までで入れ替わったら、点差つきで言う（自分が奪っても、奪われても）', () => {
    expect(chooseReaction({ ...final, standings: [474, 473, 300, 200], meRank: 1, leaderChanged: true })).toBe('duel-take');
    expect(chooseReaction({ ...final, standings: [372, 363, 300, 200], meRank: 2, leaderChanged: true, meCorrect: false })).toBe('duel-take');
    // 自分も正解したのに速さで抜かれたら、ほかの人の首位交代ではなく、自分の正解から言う（33回目）
    expect(chooseReaction({ ...final, standings: [372, 363, 300, 200], meRank: 2, leaderChanged: true })).toBe('correct-me-overtaken');
    // 差が大きければ、これまでどおり
    expect(chooseReaction({ ...final, standings: [474, 400, 300, 200], meRank: 1, leaderChanged: true })).toBe('lead-me');
  });
  it('ほかの人の首位交代より、自分の連続正解・浮上・ゴーストを抜いた・いちばんに正解を先に言う', () => {
    expect(chooseReaction(base({ leaderChanged: true, meRank: 3, meStreak: 7 }))).toBe('streak-me');
    expect(chooseReaction(base({ leaderChanged: true, meRank: 4, prevMeRank: 5 }))).toBe('rise-in');
    expect(chooseReaction(base({ leaderChanged: true, meRank: 3, passedGhost: true }))).toBe('pass-ghost');
    expect(chooseReaction(base({ leaderChanged: true, meRank: 3, fastest: { me: true, ratio: 0.1 } }))).toBe('fast-me');
    // 自分がまちがえていれば、首位交代を言う
    expect(chooseReaction(base({ leaderChanged: true, meRank: 3, meCorrect: false }))).toBe('lead');
  });
  it('首位が入れ替わった台詞（点差つき）は、点差と新しい首位を言う', () => {
    for (const [t] of AL.REACT_DUEL_TAKE) {
      expect(t).toMatch(/\{gap\}点/);
      expect(t).toMatch(/\{lead\}/);
    }
    expect(AL.REACT_DUEL_TAKE.length).toBeGreaterThanOrEqual(6);
  });
});

describe('事実と食い違わない台詞（31回目）', () => {
  it('最後の問題の前の「届かない」台詞で、首位の決着や全問正解を決めつけない（2問まちがえたあとに「全問正解で締めましょう」、19点差で「結果はほぼ見えました」）', () => {
    for (const [t] of [...AL.LAST_FINAL_LOCKED_LAST, ...AL.LAST_FINAL_LOCKED_OTHER]) expect(t).not.toMatch(/濃厚|全問正解|ほぼ見え/);
  });
  it('トップに立った台詞で「抜け出した」と言わない（4点差でも出た）', () => {
    for (const [t] of AL.REACT_LEAD_ME) expect(t).not.toMatch(/抜け出/);
  });
  it('逆転で負けた決着・準優勝のわずかな差も、点差を言う', () => {
    for (const [t] of AL.FINAL_END_OTHER_REVERSAL) expect(t).toMatch(/\{gap\}点/);
    for (const [t] of AL.RUNNER_UP_CLOSE) expect(t).toMatch(/わずか\{gap\}点|\{gap\}点.*わずか/);
  });
});

// 31回目のプレイテスト：正解の数で上回ったのに速さで予選落ち・全問正解で負けたときに、結果の画面がそこに触れなかった
describe('正しく答えたことを褒める', () => {
  it('予選の結果：全問正解・正解の数で決勝の人を上回った、を言い分ける', () => {
    expect(AL.prelimResultScene({ pass: true, place: 4, correct: 8, total: 8, finalistMinCorrect: 7 })).toBe('pass-perfect');
    expect(AL.prelimResultScene({ pass: true, place: 4, correct: 7, total: 8, finalistMinCorrect: 7 })).toBe('pass-edge');
    expect(AL.prelimResultScene({ pass: true, place: 2, correct: 7, total: 8, finalistMinCorrect: 6 })).toBe('pass');
    expect(AL.prelimResultScene({ pass: false, place: 5, correct: 8, total: 8, finalistMinCorrect: 8 })).toBe('out-perfect');
    expect(AL.prelimResultScene({ pass: false, place: 5, correct: 7, total: 8, finalistMinCorrect: 6 })).toBe('out-more');
    expect(AL.prelimResultScene({ pass: false, place: 5, correct: 5, total: 8, finalistMinCorrect: 6 })).toBe('out-edge');
    expect(AL.prelimResultScene({ pass: false, place: 7, correct: 5, total: 8, finalistMinCorrect: 6 })).toBe('out');
  });
  it('その台詞はくり返し遊べる本数があり、正解の数を言う', () => {
    for (const list of [AL.PRELIM_PASS_PERFECT, AL.PRELIM_OUT_PERFECT, AL.PRELIM_OUT_MORE, AL.PERFECT_NOT_WIN]) expect(list.length).toBeGreaterThanOrEqual(6);
    for (const [t] of AL.PRELIM_OUT_MORE) expect(t).toMatch(/\{n\}問/);
  });
});

// 32回目のプレイテスト：節目でない問題では、本人が首位で11問連続正解中でも「お見事！ 左寄せ職人、10.5秒で決めました！」とほかの人を褒めた。
// 惜しいのに寄り添わず（自分のミスで首位を明け渡した・1点差の5位）、負けた決着で「435点差の3位」と大きな差を言った
describe('プレイヤーびいき（32回目）', () => {
  it('自分が正解したら、いちばんでなくても自分を褒める（ほかの人の最速は言わない）', () => {
    expect(chooseReaction(base({ meRank: 1, standings: [300, 280, 260, 250, 240, 200, 150, 100] }))).toBe('correct-me-top');
    // ひとつ上の人と30点差まで：あと何点かを言う
    expect(chooseReaction(base({ meRank: 3, standings: [300, 280, 260, 250, 240, 200, 150, 100], aboveGap: 20, aboveGapBefore: 40 }))).toBe('correct-me-chase');
    // 差が広がった・変わらないときは「迫る」と言わない（8→14点で「詰めました！」と言っていた。33回目）
    expect(chooseReaction(base({ meRank: 3, standings: [300, 280, 260, 250, 240, 200, 150, 100], aboveGap: 20, aboveGapBefore: 8 }))).toBe('correct-me');
    expect(chooseReaction(base({ meRank: 3, standings: [300, 280, 260, 250, 240, 200, 150, 100], aboveGap: 20, aboveGapBefore: 20 }))).toBe('correct-me');
    expect(chooseReaction(base({ meRank: 6, standings: [400, 380, 360, 330, 320, 200, 150, 100], aboveGap: 120 }))).toBe('correct-me');
    // 1問目でも
    expect(chooseReaction(base({ index: 0, meRank: 2, aboveGap: 50 }))).toBe('correct-me');
  });
  it('自分のミスで首位を明け渡したら、惜しいと寄り添う', () => {
    expect(chooseReaction(base({ meCorrect: false, prevMeRank: 1, meRank: 2, leaderChanged: true, correctCount: 6 }))).toBe('miss-lost-lead');
  });
  it('2つ選ぶで1つは合っていたら、惜しいと寄り添う', () => {
    expect(chooseReaction(base({ meCorrect: false, meNear: true, meRank: 5, correctCount: 4 }))).toBe('miss-near');
  });
  it('まちがえても、ひとつ上の人と10点差までなら「惜しい、あと N点」', () => {
    expect(chooseReaction(base({ meCorrect: false, meRank: 5, aboveGap: 1, correctCount: 6 }))).toBe('miss-close');
    expect(chooseReaction(base({ meCorrect: false, meRank: 5, aboveGap: 40, correctCount: 6 }))).not.toBe('miss-close');
  });
  it('負けた決着の台詞（点差が30点を超えるとき）は、点差の数字を言わない', () => {
    for (const [t] of AL.FINAL_END_OTHER) expect(t).not.toMatch(/\{gap\}/);
  });
  it('自分を褒める・寄り添う台詞は、毎問出ても飽きにくい本数があり、渡すものだけ使う', () => {
    const lists: [string, AL.Line[], number, string[]][] = [
      ['REACT_CORRECT_ME', AL.REACT_CORRECT_ME, 30, ['who']],
      ['REACT_CORRECT_TOP', AL.REACT_CORRECT_TOP, 20, ['who']],
      ['REACT_CORRECT_CHASE', AL.REACT_CORRECT_CHASE, 16, ['who', 'rival', 'gap']],
      ['REACT_MISS_LOST_LEAD', AL.REACT_MISS_LOST_LEAD, 8, ['who', 'lead', 'gap']],
      ['REACT_MISS_NEAR', AL.REACT_MISS_NEAR, 8, ['who']],
      ['REACT_MISS_CLOSE', AL.REACT_MISS_CLOSE, 8, ['who', 'rival', 'gap']],
    ];
    for (const [name, list, n, keys] of lists) {
      expect(list.length, name).toBeGreaterThanOrEqual(n);
      for (const [t] of list) for (const m of t.matchAll(/\{(\w+)\}/g)) expect(keys, `${name}: ${t}`).toContain(m[1]);
    }
    for (const [t] of AL.REACT_CORRECT_CHASE) expect(t).toMatch(/\{gap\}点/);
    for (const [t] of AL.REACT_MISS_LOST_LEAD) expect(t).toMatch(/惜し/);
    for (const [t] of [...AL.REACT_MISS_NEAR, ...AL.REACT_MISS_CLOSE]) expect(t).toMatch(/惜し/);
    for (const [t] of AL.REACT_MISS_CLOSE) expect(t).toMatch(/\{gap\}点/);
  });
  it('意味がとりにくい・皮肉に聞こえる・事実と合わない言い回しを使わない', () => {
    const all = Object.values(AL).filter((v): v is AL.Line[] => Array.isArray(v) && Array.isArray(v[0]) && typeof v[0][0] === 'string').flat().map(([t]) => t);
    for (const t of all) {
      expect(t).not.toMatch(/まちがえても順位は動きます|似合ってますよ！$|1\.5倍の点が、すべてを決めます|ミスを見ていません|オールグリーンが見えてきました|更生した|境目の選手は、ここが勝負/);
      // 肩書きと名前のあいだに区切りを入れる（「本物の転生者左寄せ職人」が読みにくかった）
      expect(t).not.toMatch(/転生者\{rival\}|腕自慢\{rival\}/);
    }
  });
});

describe('勝ったとき・防衛戦・猶予（32回目）', () => {
  it('全問正解で優勝したら褒める台詞がある', () => {
    expect(AL.PERFECT_WIN.length).toBeGreaterThanOrEqual(8);
    for (const [t] of AL.PERFECT_WIN) expect(t).toMatch(/全問|14問|ノーミス|1問も|ひとつも/);
  });
  it('決勝の正解の数が優勝と同じで、速さで負けたときに褒める台詞がある', () => {
    expect(AL.SAME_CORRECT_LOST.length).toBeGreaterThanOrEqual(6);
    for (const [t] of AL.SAME_CORRECT_LOST) for (const m of t.matchAll(/\{(\w+)\}/g)) expect(['winner', 'n']).toContain(m[1]);
  });
  it('最終防衛線が外れた台詞は、誰の何が外れたかが分かる', () => {
    for (const [t] of AL.LOST_CHAMPION) expect(t).toMatch(/【最終防衛線】/);
  });
  it('最終防衛線を持つ人の入場は防衛戦と言い、「台風の目」のような挑戦者扱いをしない', () => {
    const lines = AL.entrancePlayerLines(true, true);
    expect(lines).toEqual(AL.ENTRANCE_PLAYER_CHAMPION);
    expect(lines.length).toBeGreaterThanOrEqual(10);
    for (const [t] of lines) {
      expect(t).not.toMatch(/台風の目|招待状を握りしめて/);
      for (const m of t.matchAll(/\{(\w+)\}/g)) expect(['title', 'name']).toContain(m[1]);
    }
    expect(lines.some(([t]) => /防衛/.test(t))).toBe(true);
    expect(AL.entrancePlayerLines(false, false)).toEqual(AL.ENTRANCE_PLAYER);
  });
  it('最初の説明で、上がったばかりの組の猶予を言う', () => {
    expect(AL.TUTORIAL.some(([t]) => /上がったばかり/.test(t))).toBe(true);
  });
});

describe('33回目：自分を先に・惜しい・事実と合わない言い方', () => {
  const final = { kind: 'final' as const, count: 6, seats: 4, index: 3, correctCount: 3, meCorrect: true, fastest: { me: false, ratio: 0.3 } };
  it('決勝で首位のまま正解し、2位と10点差までなら、首位を守ったことを点差つきで言う', () => {
    expect(chooseReaction({ ...final, standings: [400, 395, 300, 200], meRank: 1, leaderChanged: false })).toBe('correct-me-top-close');
    expect(chooseReaction({ ...final, standings: [400, 300, 250, 200], meRank: 1, leaderChanged: false })).toBe('correct-me-top');
    expect(chooseReaction({ ...final, standings: [400, 400, 250, 200], meRank: 1, leaderChanged: false })).toBe('correct-me-top');
  });
  it('決勝の最後の問題で首位から落ちたら「惜しい」の決着', () => {
    expect(chooseReaction({ ...final, index: 5, standings: [420, 392, 300, 200], meRank: 2, leaderChanged: true, meCorrect: false, prevMeRank: 1 })).toBe('final-end-lost-lead');
  });
  // 50回目のプレイテスト：14問全問正解で2位だったのに、決着が「逆転ーっ！！ 名無しの転生者がトップを…」と相手から始まった
  it('全問正解で優勝を逃した決着は、自分の全問正解から言う', () => {
    expect(chooseReaction({ ...final, index: 5, standings: [420, 392, 300, 200], meRank: 2, leaderChanged: true, perfect: true })).toBe('final-end-perfect-lost');
    expect(chooseReaction({ ...final, index: 5, standings: [420, 392, 300, 200], meRank: 2, leaderChanged: true, meCorrect: true, perfect: true, prevMeRank: 1 })).toBe('final-end-perfect-lost');
    expect(AL.FINAL_END_PERFECT_LOST.length).toBeGreaterThanOrEqual(6);
    for (const [t] of AL.FINAL_END_PERFECT_LOST) {
      for (const m of t.matchAll(/\{(\w+)\}/g)) expect(['who', 'winner', 'rank']).toContain(m[1]);
      expect(t.indexOf('{who}'), t).toBeLessThan(t.indexOf('{winner}'));
      expect(t).toMatch(/全問|14問|ノーミス|1問も|ひとつも/);
    }
  });
  // 50回目のプレイテスト：大会の1問目に「この問題も逃しません」「まるをもうひとつ！」と言った
  it('この大会で初めての正解には、前にも正解した前提の台詞を使わない', () => {
    for (const t of ['{who}、この問題も逃しません！', '{who}、まるをもうひとつ！']) expect(t).toMatch(AL.AGAIN_WORDS);
    expect(AL.REACT_CORRECT_ME.filter(([t]) => !AL.AGAIN_WORDS.test(t)).length).toBeGreaterThanOrEqual(20);
    expect(AL.REACT_CORRECT_TOP.filter(([t]) => !AL.AGAIN_WORDS.test(t)).length).toBeGreaterThanOrEqual(14);
  });
  // 50回目のプレイテスト：20秒近く迷った正解に「迷わず正解！」、決勝の残り1問で「次の大会で取り返しましょう！」、首位なのに「トップの背中が遠く」
  it('答えた速さ・残りの問題・順位と食い違う言い回しを使わない', () => {
    for (const [t] of [...AL.REACT_CORRECT_ME, ...AL.REACT_FASTEST_OTHER]) expect(t).not.toMatch(/迷わず/);
    for (const [t] of AL.REACT_MISS_ME_LATE) expect(t).not.toMatch(/次の大会/);
    for (const [t] of AL.REACT_CORRECT_TOP) expect(t).not.toMatch(/トップの背中/);
  });
  it('予選の最後の問題で決勝圏から落ちたら、点差が大きくても「惜しい」', () => {
    expect(AL.prelimEndScene([400, 380, 360, 330, 290, 200, 150, 100], 6, 4).scene).toBe('out-fell');
    expect(AL.prelimEndScene([400, 380, 360, 330, 290, 200, 150, 100], 6, 6).scene).toBe('out');
  });
  it('負けの決着・予選の終わりで競った台詞は、どれも「惜しい」と寄り添う', () => {
    for (const [t] of [...AL.FINAL_END_LOST_LEAD, ...AL.PRELIM_END_OUT_CLOSE, ...AL.PRELIM_END_OUT_TIE, ...AL.PRELIM_END_OUT_FELL]) expect(t).toMatch(/惜し/);
  });
  it('点差が30点を超える決着では、点差の数字を言わない台詞を使う', () => {
    for (const [t] of AL.FINAL_END_OTHER_REVERSAL_FAR) expect(t).not.toMatch(/\{gap\}/);
    expect(AL.REACT_MISS_LOST_LEAD.filter(([t]) => !t.includes('{gap}')).length).toBeGreaterThanOrEqual(5);
  });
  it('首位で迎える最後の問題では「逆転はまだありえます」と言わない', () => {
    expect(lastQuestionLine('final', [500, 400, 300, 200], 1)).toBe('final-open-me');
    for (const [t] of AL.LAST_FINAL_OPEN_ME) expect(t).not.toMatch(/逆転/);
    for (const [t] of AL.LAST_FINAL_LOCKED_LAST) expect(t).not.toMatch(/次の大会/);
  });
  it('予選で、正解の数が決勝に残った人と同じで落ちたら、同じ数だと言って慰める', () => {
    expect(AL.prelimResultScene({ pass: false, place: 5, correct: 7, total: 8, finalistMinCorrect: 7 })).toBe('out-same');
    for (const [t] of AL.PRELIM_OUT_SAME) expect(t).toMatch(/\{n\}/);
  });
  it('新しい台詞は、渡すものだけ使う', () => {
    const lists: [AL.Line[], string[]][] = [
      [AL.REACT_CORRECT_OVERTAKEN, ['who', 'lead', 'gap']], [AL.REACT_CORRECT_TOP_CLOSE, ['who', 'chase', 'gap']],
      [AL.FINAL_END_LOST_LEAD, ['who', 'winner', 'rank', 'gap']], [AL.FINAL_END_OTHER_REVERSAL_FAR, ['who', 'winner', 'rank']],
      [AL.PRELIM_END_OUT_FELL, ['who', 'rank']], [AL.LAST_FINAL_OPEN_ME, ['who']], [AL.PRELIM_OUT_SAME, ['n']],
    ];
    for (const [list, keys] of lists) {
      expect(list.length).toBeGreaterThanOrEqual(6);
      for (const [t] of list) for (const m of t.matchAll(/\{(\w+)\}/g)) expect(keys, t).toContain(m[1]);
    }
  });
});

// 2026-12-13、ユーザー：プレイヤーが答えるまでのあいだ、相手の○×を答えた瞬間に出す。そのあいだの実況は、ほかの人の実況ではなくプレイヤーへの声かけにする
describe('答えているあいだのプレイヤーへの声かけ', () => {
  const wait = (o: Partial<AL.WaitingCtx> = {}): AL.WaitingCtx => ({ others: 7, correct: 0, wrong: 0, elapsedRatio: 0.2, said: false, ...o });

  it('相手の最初の正解が早いうちに出たら「もう正解が出た」と声をかける', () => {
    expect(AL.waitingCheer(wait({ correct: 1, elapsedRatio: 0.2 }))).toBe('first');
    // 時間が半分を過ぎてからの最初の正解は言わない（毎問言うと、うるさくて問題を読むじゃまになる）
    expect(AL.waitingCheer(wait({ correct: 1, elapsedRatio: 0.6 }))).toBeNull();
  });

  it('自分以外がみんな正解したら、それを言う', () => {
    expect(AL.waitingCheer(wait({ correct: 7 }))).toBe('all');
  });

  it('×ばかり続いたら、難問だと言って落ち着かせる', () => {
    expect(AL.waitingCheer(wait({ wrong: 3, correct: 0 }))).toBe('hard');
    expect(AL.waitingCheer(wait({ wrong: 3, correct: 1, elapsedRatio: 0.7 }))).toBeNull();
  });

  it('1問に1回まで', () => {
    expect(AL.waitingCheer(wait({ correct: 7, said: true }))).toBeNull();
  });

  it('○×の問題では、相手の正解を「○」「まる」と言う声かけを使わない（選択肢の○と取り違える）', () => {
    // 56回目のプレイテスト：正解が×の問題で「えっ、もう○！？ つられて押さないで！」が「○を押すな」と読めた
    for (const scene of ['first', 'all', 'hard'] as const) {
      const ox = AL.waitLines(scene, true);
      expect(ox.length, scene).toBeGreaterThanOrEqual(15);
      for (const [t] of ox) expect(t, t).not.toMatch(/○|まる/);
      expect(AL.waitLines(scene, false).length, scene).toBeGreaterThan(ox.length - 1);
    }
    expect(AL.waitLines('first', false)).toBe(AL.WAIT_FIRST);
  });

  it('台詞はどれもプレイヤーの名前（{who}）を呼び、ほかの人の名前は出さない', () => {
    for (const list of [AL.WAIT_FIRST, AL.WAIT_ALL, AL.WAIT_HARD]) {
      expect(list.length).toBeGreaterThanOrEqual(30);
      for (const [t] of list) {
        expect(t, t).toContain('{who}');
        // 問題を読んでいる最中に出るので短く（名前は4字と数えて32字まで）。数字は画面と食い違うので出さない
        expect(t.replace('{who}', 'わわわわ').length, t).toBeLessThanOrEqual(32);
        expect(t, t).not.toMatch(/[0-9０-９]/);
        for (const m of t.matchAll(/\{(\w+)\}/g)) expect(m[1], t).toBe('who');
      }
    }
  });
});
