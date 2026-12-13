import { describe, it, expect } from 'vitest';
import { examScene, examCheer, examStart, EXAM_SCENES, type ExamAnswered } from './examCheer';
import * as EL from './examLines';
import { CLERK_MOODS } from './uiArt';

/** 10問・7問正解で合格の試験で、答えたあとの様子 */
const at = (o: Partial<ExamAnswered>): ExamAnswered => ({
  questions: 10, pass: 7, correct: 0, answered: 1, lastCorrect: false, timedOut: false, streak: 0, prevCorrect: null, ...o,
});

describe('昇格試験で、答えたあとにミーナが言う場面', () => {
  it('合格ラインに届いたら「合格」。続けて正解していても合格を言う', () => {
    expect(examScene(at({ correct: 7, answered: 7, lastCorrect: true, streak: 7, prevCorrect: true }))).toBe('pass');
  });

  it('まちがえて合格ラインに届かなくなったら「不合格」', () => {
    // 4問まちがえると、残りを全部正解しても7問に届かない
    expect(examScene(at({ correct: 3, answered: 7, lastCorrect: false }))).toBe('fail');
  });

  it('正解して、合格まであと1問になったら「あと1問」', () => {
    expect(examScene(at({ correct: 6, answered: 6, lastCorrect: true, streak: 6, prevCorrect: true }))).toBe('reach');
  });

  it('まちがえて、もう1問もまちがえられなくなったら「崖っぷち」', () => {
    // 3問まちがえた。あと1問まちがえると不合格
    expect(examScene(at({ correct: 4, answered: 7, lastCorrect: false, prevCorrect: true }))).toBe('brink');
    // 時間切れでも崖っぷちを言う
    expect(examScene(at({ correct: 4, answered: 7, lastCorrect: false, timedOut: true }))).toBe('brink');
  });

  it('もうまちがえられない状態で正解したら「ほっとする」', () => {
    expect(examScene(at({ correct: 5, answered: 8, lastCorrect: true, streak: 1, prevCorrect: true }))).toBe('brinkSave');
  });

  it('3問以上続けて正解したら「連続正解」', () => {
    expect(examScene(at({ correct: 3, answered: 3, lastCorrect: true, streak: 3, prevCorrect: true }))).toBe('streak');
    expect(examScene(at({ correct: 2, answered: 2, lastCorrect: true, streak: 2, prevCorrect: true }))).toBe('correct');
  });

  it('まちがえたあとに正解したら「立て直し」', () => {
    expect(examScene(at({ correct: 2, answered: 3, lastCorrect: true, streak: 1, prevCorrect: false }))).toBe('recover');
  });

  it('ほかに当たらなければ、正解・まちがい・時間切れ', () => {
    expect(examScene(at({ correct: 1, answered: 1, lastCorrect: true, streak: 1 }))).toBe('correct');
    expect(examScene(at({ correct: 0, answered: 1 }))).toBe('miss');
    expect(examScene(at({ correct: 0, answered: 1, timedOut: true }))).toBe('timeout');
  });

  it('SSの試験（15問・12問正解で合格）でも、まちがえられる数で同じに分ける', () => {
    const ss = (o: Partial<ExamAnswered>) => at({ questions: 15, pass: 12, ...o });
    expect(examScene(ss({ correct: 12, answered: 13, lastCorrect: true, streak: 5, prevCorrect: true }))).toBe('pass');
    expect(examScene(ss({ correct: 11, answered: 11, lastCorrect: true, streak: 11, prevCorrect: true }))).toBe('reach');
    expect(examScene(ss({ correct: 6, answered: 9, lastCorrect: false, prevCorrect: true }))).toBe('brink');
    expect(examScene(ss({ correct: 6, answered: 10, lastCorrect: false }))).toBe('fail');
  });
});

describe('ミーナの台詞', () => {
  it('場面ごとに、かぶりにくいだけの数がある（2026-12-13 に Codex の案で増やした）', () => {
    const min: Record<(typeof EXAM_SCENES)[number], number> = {
      pass: 20, fail: 16, reach: 17, brink: 17, brinkSave: 17, streak: 17, recover: 17, correct: 23, miss: 24, timeout: 14,
    };
    for (const s of EXAM_SCENES) expect(EL.EXAM_CHEER[s].length, s).toBeGreaterThanOrEqual(min[s]);
    expect(EL.EXAM_START.length).toBeGreaterThanOrEqual(16);
  });

  it('戦場の吹き出しに収まるよう、32字まで（{n} は2字、{exam} は9字と数える）', () => {
    const len = (t: string) => [...t.replace(/\{n\}/g, '00').replace(/\{exam\}/g, 'SSランク昇格試験')].length;
    for (const [t] of [...EL.EXAM_START, ...Object.values(EL.EXAM_CHEER).flat()]) expect(len(t), t).toBeLessThanOrEqual(32);
  });

  it('同じ台詞を2つ入れない・表情はミーナの絵があるものだけ', () => {
    const all = [...EL.EXAM_START, ...Object.values(EL.EXAM_CHEER).flat()];
    expect(new Set(all.map(([t]) => t)).size).toBe(all.length);
    for (const [, mood] of all) expect(CLERK_MOODS).toContain(mood);
  });

  it('始めの台詞は試験の名前を入れ、試験官の顔で言う', () => {
    const [text, mood] = examStart('Dランク昇格試験', () => EL.EXAM_START[0]);
    expect(text).toContain('Dランク昇格試験');
    expect(text).not.toContain('{exam}');
    expect(mood).toBe('exam');
    for (const [t, m] of EL.EXAM_START) expect(t, t).toContain('{exam}'), expect(m).toBe('exam');
  });

  it('連続正解の台詞の {n} は、続けて正解した数にする', () => {
    const line = examCheer(at({ correct: 4, answered: 4, lastCorrect: true, streak: 4, prevCorrect: true }), (_k, list) => list.find(([t]) => t.includes('{n}'))!);
    expect(line[0]).toContain('4問');
    expect(line[0]).not.toContain('{n}');
  });

  it('合格は大はしゃぎ、不合格は悔しがる顔で言う', () => {
    for (const [, m] of EL.EXAM_CHEER.pass) expect(m).toBe('hooray');
    for (const [, m] of EL.EXAM_CHEER.fail) expect(m).toBe('vexed');
    for (const [, m] of [...EL.EXAM_CHEER.reach, ...EL.EXAM_CHEER.brink]) expect(m).toBe('pray');
  });
});
