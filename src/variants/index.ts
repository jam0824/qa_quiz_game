// 闘技場だけに出す問題をまとめる（2026-12-12）。本編・地下迷宮・書庫の問題の山（pool.ts の ALL_QUESTIONS）には入れない
// - いまある問題をもとに、別の角度から問う4択（並べ替え・組み合わせから、書庫の逆引き、解説の紛らわしい誤答から）
// - ISTQB 用語集（日本語版）にあって、書庫ではまだ問うていない用語の4択。出典は用語集のその用語のページ（sourceUrl）
import type { QuizQuestion } from '../questions';
import { ORDER_MATCH_VARIANTS } from './orderMatch';
import { TERMS_REVERSE_VARIANTS } from './termsReverse';
import { FROM_EXPLAIN_VARIANTS } from './fromExplain';
import { GLOSSARY_QUESTIONS } from './glossary';
import { GLOSSARY_SECURITY } from './glossarySecurity';
import { GLOSSARY_MANAGEMENT } from './glossaryManagement';
import { GLOSSARY_DATA } from './glossaryData';
import { GLOSSARY_USABILITY } from './glossaryUsability';

/** base：もとにした問題の id（同じ大会に並べない）。group：同じ大会に1問までの仲間。sourceUrl：出典のページ（用語集） */
export type ArenaOnlyQuestion = QuizQuestion & { base?: string; group?: string; sourceUrl?: string };

export const ARENA_ONLY_QUESTIONS: ArenaOnlyQuestion[] = [
  ...ORDER_MATCH_VARIANTS,
  ...TERMS_REVERSE_VARIANTS,
  ...FROM_EXPLAIN_VARIANTS,
  ...GLOSSARY_QUESTIONS,
  ...GLOSSARY_SECURITY,
  ...GLOSSARY_MANAGEMENT,
  ...GLOSSARY_DATA,
  ...GLOSSARY_USABILITY,
];
