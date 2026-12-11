// まだ出していない知らせ（カードのポップアップ・大きな知らせ・昇格試験・道具・石碑）を、読み込み直しても残す。
// 知らせはメモリの列（app.ts の cardPops）に積んで、次に画面を描いたあとに1枚ずつ出す。読み込み直すと列ごと消え、
// 記録は正しいのに、手に入れたカードや「港町への道が開いた！」の知らせが二度と出なかった（40・42・44回目のプレイテスト）
import { CARDS } from './cards';
import { writesFrozen } from './stale';
import type { CardPop, NewsPop, ExamPop, ThingPop, StonePop, BadgePop } from './app';
import { TITLES } from './arenaTitles';

export type Pop = CardPop | NewsPop | ExamPop | ThingPop | StonePop | BadgePop;
/** 残す形：カードは番号だけにする（ほかはそのまま書ける値だけでできている） */
export type SavedPop = (Omit<CardPop, 'card'> & { cardNo: number }) | NewsPop | ExamPop | ThingPop | StonePop | BadgePop;

const KEY = 'qa-isekai-quest/pops';
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const toSaved = (p: Pop): SavedPop => {
  if (!('card' in p)) return p;
  const { card, ...rest } = p;
  return { ...rest, cardNo: card.no };
};

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** 残した形から戻す。形が合わない・無いカードなら null（その知らせは出さない） */
export function fromSaved(x: unknown): Pop | null {
  if (!isObj(x)) return null;
  if (typeof x.cardNo === 'number') {
    const card = CARDS.find(c => c.no === x.cardNo);
    if (!card || (x.mode !== 'got' && x.mode !== 'lost' && x.mode !== 'kept')) return null;
    const { cardNo: _no, ...rest } = x;
    return { ...rest, card } as CardPop;
  }
  if (typeof x.news === 'string' || typeof x.exam === 'string' || typeof x.got === 'string' || typeof x.stone === 'number') return x as Pop;
  if (typeof x.badge === 'string' && x.badge in TITLES) return x as Pop;
  return null;
}

/** 残した形の並びから戻す（戻せないものは落とす） */
export const restorePops = (list: readonly unknown[]): Pop[] => list.map(fromSaved).filter((p): p is Pop => p !== null);

/** 出していない知らせの列を残す（空なら消す）。古いページ（読み込み直す途中）からは書かない */
export function keepPops(pops: readonly Pop[], store: Store = localStorage) {
  if (writesFrozen()) return;
  try {
    if (pops.length) store.setItem(KEY, JSON.stringify(pops.map(toSaved)));
    else store.removeItem(KEY);
  } catch {
    // 残せなくても、知らせはそのまま出せる
  }
}

/** 残した知らせを読む（無い・壊れているなら空） */
export function loadPops(store: Pick<Store, 'getItem'> = localStorage): Pop[] {
  try {
    const list: unknown = JSON.parse(store.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? restorePops(list) : [];
  } catch {
    return [];
  }
}
