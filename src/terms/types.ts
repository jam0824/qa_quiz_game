// 言の葉の書庫：棚（シラバスの群）ごとのキーワードと、キーワードを覚える問題の型
import type { QuizQuestion, ShelfId } from '../questions';

/** シラバスの章の頭に載っているキーワード（シラバスは、これらの用語の定義を K1：記憶 としている） */
export type ShelfKeywords = {
  /** 出典のシラバス名（syllabusPdf.ts の名前と同じ） */
  syllabus: string;
  /** 章（例：'1 テストの基礎'） */
  chapter: string;
  /** キーワードの一覧が載っているページ（そのページに印刷されている番号） */
  page: number;
  /** その章のキーワード（日本語版シラバスの訳語のまま） */
  terms: string[];
};

export type Shelf = {
  shelf: ShelfId;
  keywords: ShelfKeywords[];
  /** 問題にしなかったキーワードと、その理由（テストの基礎の棚と同じ意味の重複など） */
  skipped: { term: string; reason: string }[];
  questions: QuizQuestion[];
};
