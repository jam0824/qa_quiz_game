// 用語の1行の意味を、棚（分野）ごとのファイルからまとめる。並びは世界地図の地域と同じ。
// 同じ用語を2つのファイルに書かない（glossary.test.ts で確かめる）
import { MEANINGS_BASIC } from './basic';
import { MEANINGS_MGMT } from './mgmt';
import { MEANINGS_DESIGN } from './design';
import { MEANINGS_TECH } from './tech';
import { MEANINGS_AUTO } from './auto';
import { MEANINGS_AGILE } from './agile';
import { MEANINGS_AI } from './ai';
import { MEANINGS_DOMAIN } from './domain';

export const MEANING_FILES: Record<string, string>[] = [
  MEANINGS_BASIC, MEANINGS_MGMT, MEANINGS_DESIGN, MEANINGS_TECH, MEANINGS_AUTO, MEANINGS_AGILE, MEANINGS_AI, MEANINGS_DOMAIN,
];

export const MEANINGS: Record<string, string> = Object.assign({}, ...MEANING_FILES);
