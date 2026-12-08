import { describe, it, expect } from 'vitest';
import { newSave } from './progress';
import { DEFAULT_CONFIG, TACTICS, TACTIC_IDS } from './battle';
import { battleConfigFor } from './content';
import { lessonBefore, lessonAfter, learn, LESSONS, firstQuestConfig, routeTalkDue, heardRouteTalk, ROUTE_LINES, routeStand, unseenNotes, seeNotes } from './lessons';
import { MOODS } from './goddess';

const s0 = () => newSave('a');

describe('戦いのルールの講座（はじめて出会ったときに1回だけ）', () => {
  it('最初の依頼は予告も作戦も反撃もない、基本だけの戦い', () => {
    const c = firstQuestConfig(battleConfigFor('quest', 1, '入門'));
    expect(c.intents).toBe(false);
    expect(lessonBefore(s0(), c)).toBeNull();
  });

  it('敵が予告どおりに動く戦いがはじめてなら、その前に作戦・予告・反撃の講座を出す', () => {
    expect(lessonBefore(s0(), battleConfigFor('quest', 2, '入門'))).toBe('tactics');
    expect(lessonBefore(s0(), battleConfigFor('boss', 4, '入門'))).toBe('tactics');
  });

  it('一度受けた講座は、もう出さない', () => {
    expect(lessonBefore(learn(s0(), 'tactics'), battleConfigFor('quest', 2, '入門'))).toBeNull();
  });

  it('試験・手配書（予告のない戦い）の前には講座を出さない', () => {
    expect(lessonBefore(s0(), { ...DEFAULT_CONFIG, exam: { questions: 10, pass: 7 } })).toBeNull();
  });

  it('連続正解で難問がはじめて出た戦いのあとに、難問の講座を出す', () => {
    expect(lessonAfter(s0(), 0)).toBeNull();
    expect(lessonAfter(s0(), 1)).toBe('ramp');
    expect(lessonAfter(learn(s0(), 'ramp'), 2)).toBeNull();
  });

  it('同じ講座を二度覚えても、記録は1つ', () => {
    expect(learn(learn(s0(), 'ramp'), 'ramp').notified.filter(n => n === 'lesson:ramp')).toHaveLength(1);
  });

  it('作戦の講座は、作戦が3つ（守る・ふつう・攻める）あることだけ言う。効き目の数字は、戦闘中の作戦のボタンにいつも出ているので書かない', () => {
    const tactic = LESSONS.tactics.points.find(p => p.includes('作戦'))!;
    for (const id of TACTIC_IDS) expect(tactic).toContain(TACTICS[id].name);
    expect(tactic).toContain('3つ');
    expect(tactic).not.toMatch(/半分|3\/4|2倍/);
  });

  it('反撃でHPが尽きたら、力尽きて帰還する（拾ったものは持ち帰れる）ことは講座で言う', () => {
    expect(LESSONS.tactics.points.join('')).toContain('力尽きて帰還');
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

  it('正解したターンの反撃で力尽きたときに持ち帰れることは、予告と作戦の講座で話すので、連戦の決まりでは言わない', () => {
    expect(LESSONS.tactics.line).toContain('正解したターンの反撃で力尽きたとき');
    expect(ROUTE_LINES.filter(([text]) => text.includes('力尽きた'))).toEqual([]);
  });

  it('話している間は、女神の立ち絵を表の手前に出す（表は押せない）。最後の台詞で出発のボタンが出たら、立ち絵は消して会話の窓の顔にもどす', () => {
    const last = ROUTE_LINES.length - 1;
    expect(last).toBeGreaterThan(0);
    ROUTE_LINES.forEach(([, mood], i) => expect(routeStand(i), `${i + 1}番目の台詞`).toBe(i < last ? mood : undefined));
  });
});

describe('女神の講座の表情', () => {
  it('女神が話す講座は、台詞に合わせた表情で話す', () => {
    for (const l of Object.values(LESSONS)) expect(MOODS, l.title).toContain(l.mood);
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
