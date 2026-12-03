// 問題の型。問題そのものはジャンルごとのファイル（questions-<ジャンル>.ts）にある
import type { Question } from './battle';

export type GenreId = 'basic' | 'mgmt' | 'design' | 'tech' | 'auto' | 'agile' | 'ai' | 'domain';
export type QuizQuestion = Question & { genre: GenreId };

