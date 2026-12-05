// 問題の型。問題そのものはジャンルごとのファイル（questions-<ジャンル>.ts）と、言の葉の書庫の棚ごとのファイル（terms/<棚>.ts）にある
import type { Question } from './battle';

/** terms は言の葉の書庫（全シラバスの用語を覚える地域）。ほかは地域ごとのジャンル */
export type GenreId = 'basic' | 'mgmt' | 'design' | 'tech' | 'auto' | 'agile' | 'ai' | 'domain' | 'terms';
/** 言の葉の書庫の棚。分野の地域と同じ分け方で、その地域が開くと棚も開く */
export type ShelfId = Exclude<GenreId, 'terms'>;
/** shelf と terms は書庫の問題だけ：どの棚の問題か、どのキーワードを問うか */
export type QuizQuestion = Question & { genre: GenreId; shelf?: ShelfId; terms?: string[] };
