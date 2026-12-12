import { describe, it, expect } from 'vitest';
import { newSave } from './progress';
import { battleConfigFor } from './content';
import { tutorialPending, firstQuestConfig, routeTalkDue, heardRouteTalk, ROUTE_LINES, routeStand, unseenNotes, seeNotes, examClerkLine, EXAM_FIRST_LINE, EXAM_CHEER, EXAM_CHEER_BY_RANK } from './lessons';
import { COACH } from './coach';
import type { ClerkLine } from './uiArt';

const s0 = () => newSave('a');

describe('最初の依頼', () => {
  it('最初の依頼は予告も作戦も反撃もない、基本だけの戦い（戦いのルールは、戦いの中でその場の案内が教える。src/coach.test.ts）', () => {
    const c = firstQuestConfig(battleConfigFor('quest', 1, '入門'));
    expect(c.intents).toBe(false);
  });
});

describe('連戦の決まり（はじめて連戦に出るときだけ、女神が話す）', () => {
  it('まだ連戦に出発したことがなければ話す', () => {
    expect(routeTalkDue(s0())).toBe(true);
  });

  it('一度出発したら、もう話さない', () => {
    expect(routeTalkDue(heardRouteTalk(s0()))).toBe(false);
  });

  it('話した記録は1つだけつく（何度出発しても増えない）', () => {
    const s = heardRouteTalk(heardRouteTalk(s0()));
    expect(s.notified.filter(n => n === 'talk:route')).toHaveLength(1);
  });

  it('ボスを倒したことがあれば、記録が無くても話さない（前から遊んでいる人には出さない）', () => {
    expect(routeTalkDue({ ...s0(), bosses: ['basic'] })).toBe(false);
  });

  it('最初の台詞で、何を選べるのかを言う：クエストは、敵を1体討伐するたびに、帰るか進むかを選べる', () => {
    expect(ROUTE_LINES[0][0]).toBe('クエストは、敵を1体討伐するたびに、帰るか進むかを選べるよ。');
  });

  it('正解したターンの反撃で力尽きたときに持ち帰れることは、初めて力尽きたときにその場の案内で言うので、連戦の決まりでは言わない', () => {
    expect(COACH.exhaust.text).toContain('持ち帰れる');
    expect(ROUTE_LINES.filter(([text]) => text.includes('力尽きた'))).toEqual([]);
  });

  it('話している間は、女神の立ち絵を表の手前に出す（表は押せない）。最後の台詞で出発のボタンが出たら、立ち絵は消して会話の窓の顔にもどす', () => {
    const last = ROUTE_LINES.length - 1;
    expect(last).toBeGreaterThan(0);
    ROUTE_LINES.forEach(([, mood], i) => expect(routeStand(i), `${i + 1}番目の台詞`).toBe(i < last ? mood : undefined));
  });
});

describe('初めてのときだけ出す注（毎回出すと、何十回も同じ説明を読ませていた。2026-12-08）', () => {
  it('まだ見せていない注だけを返し、見せたら次からは返さない', () => {
    const s = s0();
    expect(unseenNotes(s, ['room:shop', 'room:chest'])).toEqual(['room:shop', 'room:chest']);
    const s1 = seeNotes(s, ['room:shop']);
    expect(unseenNotes(s1, ['room:shop', 'room:chest'])).toEqual(['room:chest']);
  });

  it('同じ注を2つ並べても1つとして数え、見せ済みなら記録を変えない', () => {
    const s1 = seeNotes(s0(), ['relic', 'relic']);
    expect(s1.notified.filter(k => k.endsWith('relic'))).toHaveLength(1);
    expect(seeNotes(s1, ['relic'])).toBe(s1);
  });
});

describe('昇格試験を受ける画面の、受付のひと言', () => {
  const first = (list: readonly ClerkLine[]) => list[0];
  const last = (list: readonly ClerkLine[]) => list[list.length - 1];
  const seen = () => seeNotes(s0(), ['exam']);
  const texts = (lines: readonly ClerkLine[]) => lines.map(([text]) => text);

  it('初めて受ける画面では、落ちても何も失わないことを言う', () => {
    expect(examClerkLine(s0(), 'E', first)).toBe(EXAM_FIRST_LINE);
    expect(EXAM_FIRST_LINE[0]).toContain('失いません');
  });

  it('一度見せたら、次からは励ましの台詞から選ぶ：どのランクでも言う台詞と、そのランクの試験だけの台詞を混ぜる', () => {
    expect(examClerkLine(seen(), 'E', first)).toEqual(EXAM_CHEER[0]('E'));
    expect(examClerkLine(seen(), 'S', last)).toBe(EXAM_CHEER_BY_RANK.S.at(-1));
    let offered: readonly ClerkLine[] = [];
    examClerkLine(seen(), 'C', list => (offered = list)[0]);
    expect(offered).toEqual([...EXAM_CHEER.map(line => line('C')), ...EXAM_CHEER_BY_RANK.C]);
  });

  it('昇格試験のある E〜SS のランクに、それぞれ8本ずつ、ほかのランクと重ならない台詞がある（同じランクで落ちて受け直しても、20本を出し切るまで同じ台詞が出ない）', () => {
    expect(Object.keys(EXAM_CHEER_BY_RANK)).toEqual(['E', 'D', 'C', 'B', 'A', 'S', 'SS']);
    const all = texts(Object.values(EXAM_CHEER_BY_RANK).flat());
    for (const lines of Object.values(EXAM_CHEER_BY_RANK)) expect(lines.length).toBeGreaterThanOrEqual(8);
    expect(new Set(all).size).toBe(all.length);
    expect(EXAM_CHEER.length).toBeGreaterThanOrEqual(12);
    // 同じランクで何度か落ちても一周しにくいよう、共通12本＋ランク別8本（2026-12-12。前は共通6本＋4本）
    for (const text of [...texts(EXAM_CHEER.map(l => l('C'))), ...all]) expect(text.length).toBeLessThanOrEqual(60);
  });

  it('励ましの台詞は、落ちたときの決まりを言わない', () => {
    for (const text of texts([...EXAM_CHEER.map(l => l('C')), ...Object.values(EXAM_CHEER_BY_RANK).flat()])) expect(text).not.toContain('失');
  });

  it('受けるランクを入れる台詞は、そのランクの名前で言う', () => {
    expect(EXAM_CHEER.some(line => line('B')[0].includes('Bランク'))).toBe(true);
  });

  it('励ましの台詞は、ミーナの表情を何通りも使う（笑顔だけにしない）', () => {
    const moods = new Set([...EXAM_CHEER.map(l => l('C')), ...Object.values(EXAM_CHEER_BY_RANK).flat()].map(([, mood]) => mood));
    expect(moods.size).toBeGreaterThanOrEqual(4);
  });
});

describe('最初の流れ（ギルドカードの説明から最初の依頼まで）', () => {
  it('最初の依頼を終えるまでは、「つづきから」で最初の流れに戻す（読み込み直すと、説明と最初の依頼が二度と出なかった。28回目）', () => {
    expect(tutorialPending(s0())).toBe(true);
    expect(tutorialPending({ ...s0(), clearedQuests: ['basic-1'] })).toBe(false);
  });
});
