import { describe, it, expect } from 'vitest';
import { newSave } from './progress';
import { COACH, HOWTO, coachDue, coachLearn, howtoOpen, type CoachId } from './coach';
import { MOODS } from './goddess';

const s0 = () => newSave('a');

describe('その場の案内（講座の窓の代わりに、仕組みが初めて出た場面で1つずつ指し示す）', () => {
  it('いちばん最初の問題の前に、残り時間の円と選択肢を指す', () => {
    expect(coachDue(s0(), 'ask')).toEqual(['timer', 'choices']);
  });

  it('一度案内したものは、もう出さない', () => {
    const s = coachLearn(s0(), ['timer', 'choices']);
    expect(coachDue(s, 'ask')).toEqual([]);
  });

  it('初めて正解したら攻撃と解説、初めてまちがえたら受けるダメージと解説（解説は1回だけ）', () => {
    expect(coachDue(s0(), 'correct')).toEqual(['attack', 'explain']);
    expect(coachDue(s0(), 'wrong')).toEqual(['damage', 'explain']);
    const s = coachLearn(s0(), ['attack', 'explain']);
    expect(coachDue(s, 'wrong')).toEqual(['damage']);
  });

  it('予告してくる敵との初めての戦いでは、作戦を選ぶ前に女神のひと言・予告・次の問題の札・作戦を順に指す', () => {
    expect(coachDue(s0(), 'tactic')).toEqual(['tacticsIntro', 'intent', 'preview', 'tactics']);
  });

  it('難問は、難問の札が出たとき（解く前）に教える（講座が難問のあとに出ていた。7回目から何度も）', () => {
    expect(coachDue(s0(), 'ramp')).toEqual(['ramp']);
    expect(coachDue(s0(), 'rampMiss')).toEqual(['rampReset']);
  });

  it('初めてクリティカルが出たら、クリティカルの決まりを数字まで言う（強敵に勝つ方法が分からなかった。23回目）', () => {
    expect(coachDue(s0(), 'critical')).toEqual(['critical']);
    expect(COACH.critical.text).toMatch(/4割/);
  });

  it('正解したのに反撃を受けたとき、正解のターンの反撃で力尽きたときに、それぞれ教える', () => {
    expect(coachDue(s0(), 'counter')).toEqual(['counter']);
    expect(coachDue(s0(), 'exhausted')).toEqual(['exhaust']);
  });

  it('前の作りで講座を受けた記録なら、その講座で話したことの案内は済んだことにする', () => {
    const tactics = { ...s0(), notified: ['lesson:tactics'] };
    expect(coachDue(tactics, 'tactic')).toEqual([]);
    expect(coachDue(tactics, 'counter')).toEqual([]);
    expect(coachDue(tactics, 'exhausted')).toEqual([]);
    const ramp = { ...s0(), notified: ['lesson:ramp'] };
    expect(coachDue(ramp, 'ramp')).toEqual([]);
    expect(coachDue(ramp, 'rampMiss')).toEqual([]);
  });

  it('前の作りで依頼を1つでも済ませた記録なら、戦い方の基本（残り時間・攻撃・ダメージ・解説）の案内は済んだことにする', () => {
    // 適性検査の答えは記録に残らないので、依頼を済ませたかで見る
    const played = { ...s0(), clearedQuests: ['basic-0'] };
    for (const scene of ['ask', 'correct', 'wrong'] as const) expect(coachDue(played, scene)).toEqual([]);
    // 作戦や難問は、まだ出会っていなければ案内する
    expect(coachDue(played, 'tactic')).toEqual(['tacticsIntro', 'intent', 'preview', 'tactics']);
  });

  it('新しい作りで遊んでいる人は、依頼を済ませても、まだ出会っていない基本の案内（まちがえたときなど）は出す', () => {
    const s = { ...coachLearn(s0(), ['timer', 'choices', 'attack', 'explain']), clearedQuests: ['basic-0'] };
    expect(coachDue(s, 'wrong')).toEqual(['damage']);
  });

  it('案内は1行（長くても2行）：どれも40字以内', () => {
    for (const [id, c] of Object.entries(COACH) as [CoachId, (typeof COACH)[CoachId]][]) {
      expect(c.text.replace(/<[^>]+>/g, '').length, id).toBeLessThanOrEqual(40);
    }
  });

  it('どの案内の表情も、女神の表情にある', () => {
    for (const [id, c] of Object.entries(COACH)) expect(MOODS, id).toContain(c.mood);
  });

  it('同じ案内を二度覚えても、記録は1つ', () => {
    const s = coachLearn(coachLearn(s0(), ['timer']), ['timer']);
    expect(s.notified.filter(k => k === 'coach:timer')).toHaveLength(1);
  });
});

describe('遊び方の本（案内したものを、画面の絵＋2行で見返せる）', () => {
  it('女神のひと言を除く、どの案内もどこかのページに入っている', () => {
    const covered = new Set(HOWTO.flatMap(p => p.coaches));
    for (const id of Object.keys(COACH) as CoachId[]) if (id !== 'tacticsIntro') expect(covered.has(id), id).toBe(true);
  });

  it('ページは、そのページの案内を1つでも済ませたら開く（まだなら見出しだけ伏せる）', () => {
    expect(howtoOpen(s0())).toEqual([]);
    const s = coachLearn(s0(), ['timer']);
    expect(howtoOpen(s)).toEqual(['time']);
  });

  it('どのページも2行まで、1行40字以内', () => {
    for (const p of HOWTO) {
      expect(p.lines.length, p.id).toBeLessThanOrEqual(2);
      for (const l of p.lines) expect(l.replace(/<[^>]+>/g, '').length, p.id).toBeLessThanOrEqual(40);
    }
  });

  it('前の作りで講座を受けた記録でも、その講座のページは開く', () => {
    expect(howtoOpen({ ...s0(), notified: ['lesson:tactics'] })).toEqual(expect.arrayContaining(['tactics', 'counter']));
  });
});
