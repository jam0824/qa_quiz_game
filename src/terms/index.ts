// 言の葉の書庫の棚をまとめる。並びは世界地図の地域と同じ
import type { Shelf } from './types';
import { SHELF_BASIC } from './basic';
import { SHELF_MGMT } from './mgmt';
import { SHELF_DESIGN } from './design';
import { SHELF_TECH } from './tech';
import { SHELF_AUTO } from './auto';
import { SHELF_AGILE } from './agile';
import { SHELF_AI } from './ai';
import { SHELF_DOMAIN } from './domain';

export const SHELVES: Shelf[] = [SHELF_BASIC, SHELF_MGMT, SHELF_DESIGN, SHELF_TECH, SHELF_AUTO, SHELF_AGILE, SHELF_AI, SHELF_DOMAIN];
export const TERM_QUESTIONS = SHELVES.flatMap(s => s.questions);
