import { describe, it, expect } from 'vitest';
import { newSave } from './progress';
import { DEFAULT_CONFIG, TACTICS } from './battle';
import { battleConfigFor } from './content';
import { lessonBefore, lessonAfter, learn, LESSONS, firstQuestConfig } from './lessons';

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

  it('連続正解で難問がはじめて出た戦いのあとに、Kレベルの講座を出す', () => {
    expect(lessonAfter(s0(), 0)).toBeNull();
    expect(lessonAfter(s0(), 1)).toBe('ramp');
    expect(lessonAfter(learn(s0(), 'ramp'), 2)).toBeNull();
  });

  it('同じ講座を二度覚えても、記録は1つ', () => {
    expect(learn(learn(s0(), 'ramp'), 'ramp').notified.filter(n => n === 'lesson:ramp')).toHaveLength(1);
  });

  it('作戦の講座は、守るの作戦の説明と食い違わない（正解のときの反撃も半分）', () => {
    expect(TACTICS.guard.counter).toBe(0.5);
    expect(LESSONS.tactics.points.join('')).not.toContain('反撃なし');
    expect(LESSONS.tactics.points.join('')).toContain('反撃も半分');
    expect(LESSONS.tactics.points.join('')).toContain('力尽きて帰還');
  });
});
