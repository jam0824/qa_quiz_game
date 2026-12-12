// 闘技場だけに出す問題をまとめる（2026-12-12）。本編・地下迷宮・書庫の問題の山（pool.ts の ALL_QUESTIONS）には入れない
// - いまある問題をもとに、別の角度から問う4択（並べ替え・組み合わせから、2つ選ぶ問題から、書庫の逆引き、解説の紛らわしい誤答から）
// - ISTQB 用語集（日本語版）にあって、書庫ではまだ問うていない用語の4択と、その逆引き（用語 → 説明）。出典は用語集のその用語のページ（sourceUrl）
// 1回目（2026-12-12）の束と、2回目の束（ファイル名の末尾が数字のもの・multiPick・glossaryMore・glossaryReverse）
import type { QuizQuestion } from '../questions';
import { ORDER_MATCH_VARIANTS } from './orderMatch';
import { TERMS_REVERSE_VARIANTS } from './termsReverse';
import { FROM_EXPLAIN_VARIANTS } from './fromExplain';
import { GLOSSARY_QUESTIONS } from './glossary';
import { GLOSSARY_SECURITY } from './glossarySecurity';
import { GLOSSARY_MANAGEMENT } from './glossaryManagement';
import { GLOSSARY_DATA } from './glossaryData';
import { GLOSSARY_USABILITY } from './glossaryUsability';
import { ORDER_MATCH_1 } from './orderMatch1';
import { ORDER_MATCH_2 } from './orderMatch2';
import { ORDER_MATCH_3 } from './orderMatch3';
import { ORDER_MATCH_4 } from './orderMatch4';
import { MULTI_PICK_1 } from './multiPick1';
import { MULTI_PICK_2 } from './multiPick2';
import { FROM_EXPLAIN_1 } from './fromExplain1';
import { FROM_EXPLAIN_2 } from './fromExplain2';
import { TERMS_REVERSE_1 } from './termsReverse1';
import { TERMS_REVERSE_2 } from './termsReverse2';
import { GLOSSARY_MORE_2 } from './glossaryMore2';
import { GLOSSARY_MORE_3 } from './glossaryMore3';
import { GLOSSARY_MORE_4 } from './glossaryMore4';
import { GLOSSARY_MORE_5 } from './glossaryMore5';
import { GLOSSARY_REVERSE } from './glossaryReverse';

/**
 * base：もとにした問題の id（同じ大会に並べない）。group：同じ大会に1問までの仲間。sourceUrl：出典のページ（用語集）。
 * apart：同じ大会に並べない相手の id（本編の問題とは group を分け合えないので。片方の解説がもう片方の答えを言っている組など）
 */
export type ArenaOnlyQuestion = QuizQuestion & { base?: string; group?: string; sourceUrl?: string; apart?: string[] };

export const ARENA_ONLY_QUESTIONS: ArenaOnlyQuestion[] = [
  ...ORDER_MATCH_VARIANTS,
  ...TERMS_REVERSE_VARIANTS,
  ...FROM_EXPLAIN_VARIANTS,
  ...GLOSSARY_QUESTIONS,
  ...GLOSSARY_SECURITY,
  ...GLOSSARY_MANAGEMENT,
  ...GLOSSARY_DATA,
  ...GLOSSARY_USABILITY,
  ...ORDER_MATCH_1,
  ...ORDER_MATCH_2,
  ...ORDER_MATCH_3,
  ...ORDER_MATCH_4,
  ...MULTI_PICK_1,
  ...MULTI_PICK_2,
  ...FROM_EXPLAIN_1,
  ...FROM_EXPLAIN_2,
  ...TERMS_REVERSE_1,
  ...TERMS_REVERSE_2,
  ...GLOSSARY_MORE_2,
  ...GLOSSARY_MORE_3,
  ...GLOSSARY_MORE_4,
  ...GLOSSARY_MORE_5,
  ...GLOSSARY_REVERSE,
];
