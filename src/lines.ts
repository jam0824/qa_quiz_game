// 女神などの台詞を、場面ごとに「全部を一度ずつ出すまで同じものを出さない」で選ぶ。
// 何度も潜ると同じ台詞ばかりになり（22回目のプレイテスト）、問題とちがって台詞はたくさん用意できるので、くり返し遊んでもかぶらないようにする。
// どこまで出したかは記録（セーブ）とは別に覚えておく（ページを開き直しても続きから。消えても困らない）
import type { GoddessLine } from './goddess';

const KEY = 'qa-isekai-quest/lines';
type Store = Pick<Storage, 'getItem' | 'setItem'>;
/** 場面ごとの、まだ出していない台詞の番号と、最後に出した番号 */
type Bags = Record<string, { left: number[]; last: number }>;

function load(store: Store): Bags {
  try {
    const raw = store.getItem(KEY);
    const v = raw ? JSON.parse(raw) : {};
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

/** list から1つ選ぶ。key は場面の名前（同じ場面で同じ key を使う） */
export function pickLine<T>(key: string, list: readonly T[], o: { rng?: () => number; store?: Store } = {}): T {
  const rng = o.rng ?? Math.random;
  const store = o.store ?? globalThis.localStorage;
  if (list.length <= 1 || !store) return list[0];
  const bags = load(store);
  const bag = bags[key];
  // 台詞の数が変わったら、範囲の外の番号は捨てる。残りが無ければ、最後に出したもの以外で詰め直す
  let left = (Array.isArray(bag?.left) ? bag.left : []).filter(i => Number.isInteger(i) && i >= 0 && i < list.length);
  const last = typeof bag?.last === 'number' ? bag.last : -1;
  if (!left.length) left = list.map((_, i) => i).filter(i => i !== last);
  const at = Math.min(left.length - 1, Math.floor(rng() * left.length));
  const index = left[at];
  bags[key] = { left: left.filter((_, i) => i !== at), last: index };
  try {
    store.setItem(KEY, JSON.stringify(bags));
  } catch {
    // 覚えておけなくても、選ぶことはできる
  }
  return list[index];
}

/** 地下迷宮の女神の台詞を、場面ごとに「全部を一度ずつ出すまで同じものを出さない」で選ぶ（dungeonLines.ts）。連戦・手配書・試験は qline（questLines.ts） */
export const dline = <T>(key: string, list: readonly T[]): T => pickLine(`dungeon.${key}`, list);
export const qline = <T>(key: string, list: readonly T[]): T => pickLine(`quest.${key}`, list);
/** 台詞の後ろに、改行して決まった知らせ（ボスのルールなど）を足す */
export const withNote = ([text, mood]: GoddessLine, note: string): GoddessLine => [note ? `${text}<br>${note}` : text, mood];
/** でたらめに1つ選ぶ（同じものが続いてもよいとき） */
export const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)];
