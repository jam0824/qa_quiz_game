// 昇格試験で、答えたあとに受付（ミーナ）が言う一言を選ぶ（2026-12-13、ユーザー）。
// ミーナは試験官だが、つい応援してしまう。答えを見る前には何も言わない（答えが透けないように）。
// 1問に1つだけ言う。合格・不合格までの残りで場面を分け、上にある場面ほど先に選ぶ
import type { ClerkLine } from './uiArt';
import { pickLine } from './lines';
import { EXAM_CHEER, EXAM_START } from './examLines';

export const EXAM_SCENES = ['pass', 'fail', 'reach', 'brink', 'brinkSave', 'streak', 'recover', 'timeout', 'correct', 'miss'] as const;
export type ExamScene = (typeof EXAM_SCENES)[number];

/** 答えたあとの試験の様子 */
export type ExamAnswered = {
  /** 試験の問題数と合格ライン */
  questions: number;
  pass: number;
  /** 正解した数と答えた数（いま答えた問題を入れて） */
  correct: number;
  answered: number;
  lastCorrect: boolean;
  timedOut: boolean;
  /** 続けて正解している数（いま答えた問題を入れて） */
  streak: number;
  /** 1つ前の問題に正解したか（いまの問題が1問目なら null） */
  prevCorrect: boolean | null;
};

/** 連続正解を言う数 */
const STREAK_FROM = 3;

export function examScene(c: ExamAnswered): ExamScene {
  const need = c.pass - c.correct;
  // あと何問まちがえられるか（0 なら崖っぷち、負なら不合格）
  const slack = c.questions - c.pass - (c.answered - c.correct);
  if (c.lastCorrect) {
    if (need <= 0) return 'pass';
    if (need === 1) return 'reach';
    if (slack === 0) return 'brinkSave';
    if (c.streak >= STREAK_FROM) return 'streak';
    if (c.prevCorrect === false) return 'recover';
    return 'correct';
  }
  if (slack < 0) return 'fail';
  if (slack === 0) return 'brink';
  return c.timedOut ? 'timeout' : 'miss';
}

type Pick = (key: string, list: readonly ClerkLine[]) => ClerkLine;
const defaultPick: Pick = (key, list) => pickLine(`exam.${key}`, list);

/** 答えたあとの一言 */
export function examCheer(c: ExamAnswered, pick: Pick = defaultPick): ClerkLine {
  const scene = examScene(c);
  const [text, mood] = pick(scene, EXAM_CHEER[scene]);
  return [text.replace(/\{n\}/g, String(c.streak)), mood];
}

/** 試験を始めるときの一言。exam は試験の名前（「Dランク昇格試験」） */
export function examStart(exam: string, pick: Pick = defaultPick): ClerkLine {
  const [text, mood] = pick('start', EXAM_START);
  return [text.replace(/\{exam\}/g, exam), mood];
}
