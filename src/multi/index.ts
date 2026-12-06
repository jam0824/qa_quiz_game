// 「2つ選べ」の問題。ジャンルごとのファイルをまとめる（言の葉の書庫には出さないので、書庫の分は無い）
import type { QuizQuestion } from '../questions';
import { MULTI_BASIC } from './basic';
import { MULTI_MGMT } from './mgmt';
import { MULTI_DESIGN } from './design';
import { MULTI_TECH } from './tech';
import { MULTI_AUTO } from './auto';
import { MULTI_AGILE } from './agile';
import { MULTI_AI } from './ai';
import { MULTI_DOMAIN } from './domain';

export const MULTI_QUESTIONS: QuizQuestion[] = [
  ...MULTI_BASIC,
  ...MULTI_MGMT,
  ...MULTI_DESIGN,
  ...MULTI_TECH,
  ...MULTI_AUTO,
  ...MULTI_AGILE,
  ...MULTI_AI,
  ...MULTI_DOMAIN,
];
