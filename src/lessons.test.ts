import { describe, it, expect } from 'vitest';
import { newSave } from './progress';
import { battleConfigFor } from './content';
import { firstQuestConfig, routeTalkDue, heardRouteTalk, ROUTE_LINES, routeStand, unseenNotes, seeNotes } from './lessons';
import { COACH } from './coach';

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
