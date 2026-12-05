/** 結果の表の値（「+ 60」「40（+15）」など）を、数と前後の字に分ける。数が無ければ undefined */
export function splitCount(value: string): { before: string; n: number; after: string } | undefined {
  const m = /\d{1,3}(?:,\d{3})+|\d+/.exec(value);
  if (!m) return undefined;
  return { before: value.slice(0, m.index), n: Number(m[0].replace(/,/g, '')), after: value.slice(m.index + m[0].length) };
}

/** 数え上げの途中の数。t は 0〜1 の進み具合で、はじめは速く、終わりはゆっくり増える */
export function countAt(n: number, t: number): number {
  const p = Math.min(1, Math.max(0, t));
  return Math.round(n * (1 - (1 - p) ** 3));
}
