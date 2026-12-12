// 闘技場の問題を増やすために、いまある問題をもとに作り込んだ4択の問題（2026-12-12。まだどこからも読み込んでいない）
// base はもとにした問題の id。同じ大会に並べない・答えた記録を分け合う、に使う
import type { ChoiceQuestion } from '../battle';
import type { GenreId, ShelfId } from '../questions';

export type Variant = ChoiceQuestion & { genre: GenreId; shelf?: ShelfId; terms?: string[]; base: string };

/**
 * ISTQB 用語集にあり、書庫ではまだ問うていない用語の問題（闘技場だけに出す）。もとの問題は無いので base は持たない。
 * 用語集を出典にするときは source を「ISTQB用語集 v4.8.2 用語名」にし、sourceUrl にその用語のページを入れる
 */
export type GlossaryQuestion = ChoiceQuestion & {
  genre: 'terms'; shelf: ShelfId; terms: string[]; sourceUrl?: string;
  /** 同じ大会に1問までにする仲間（互いの解説や問題文で選択肢が消えてしまう、言い分けの問題どうし。例：'quality-views'） */
  group?: string;
};
