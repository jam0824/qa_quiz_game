// 二度押しの止め：二度目の押しが、同じ場所に入れかわりで出てきた別のボタンに当たらないようにする。
// 「次の問題へ」のすぐあとに出る作戦や答え・確かめの窓の「払う」・閉じた窓の後ろのボタン・次の階の扉などに、
// 二度押しや連打の二度目が当たり、見ないまま選んだり払ったりした（41〜45回目のプレイテスト）。
// 窓や画面ごとに止めを足してもきりがなかったので、押しの場所と、前と違うボタンかどうかで止める。キーボードの操作は止めない
/** 二度押しとみなす間（ミリ秒）。Windows のダブルクリックの既定と同じ。screen.ts の止め（holdClicks）も同じ間を使う */
export const HOLD_MS = 500;

/** 押し：時刻（ミリ秒）・場所・押したボタンの見分け（data-act など。ボタンでなければ空） */
export type Press = { t: number; x: number; y: number; key: string };
/** ほぼ同じ場所とみなす距離（指の太さくらい） */
const NEAR_PX = 32;

/**
 * 押しを止めるか（stray）と、次に比べる押し（last）。止めた押しは、時刻だけを進める（連打が続くあいだは止め続け、
 * 押した先のボタンは前のボタンのまま覚える。そうしないと、連打の3回目が「同じボタンの押し直し」として通る）
 */
export function nextPress(last: Press | null, cur: Press, holdMs = HOLD_MS): { stray: boolean; last: Press } {
  const stray = !!last && cur.t - last.t < holdMs && Math.hypot(cur.x - last.x, cur.y - last.y) < NEAR_PX && cur.key !== last.key;
  return { stray, last: stray ? { ...last!, t: cur.t } : cur };
}

/** 組み合わせ問題で最後に結んだ1組と、結んだ時刻（ミリ秒） */
export type MatchLink = { left: string; right: string; t: number };
/**
 * 結んだ直後に、結んだ項目をもう一度押したか（二度押し）。結んである項目を押すと外す決まりなので、
 * 二度押しの二度目で線が外れ、選んだ状態だけ残っていた（50回目のプレイテスト）
 */
export function justLinked(link: MatchLink | null, side: 'left' | 'right', value: string, now: number, holdMs = HOLD_MS): boolean {
  return !!link && now - link.t < holdMs && (side === 'left' ? link.left : link.right) === value;
}

/** 押したボタンの見分け。入れかわりで描き直したボタンも同じに見分けられるよう、要素ではなく data-act・class で見る */
function keyOf(target: EventTarget | null): string {
  const el = target instanceof Element ? target.closest<HTMLElement>('button, a, input, label, summary, [data-act], [data-pop], [data-stone]') : null;
  if (!el) return '';
  return el.dataset.act ?? el.dataset.pop ?? el.dataset.stone ?? el.dataset.share ?? el.dataset.pay ?? `${el.tagName}.${el.className}`;
}

/** 画面のどこを押しても効く止めを付ける（いちばん先に受けて、止めた押しはどこにも届けない） */
export function installTapGuard(w: Window = window) {
  let last: Press | null = null;
  w.addEventListener('click', e => {
    // キーボード（Enter・Space）やコードから押した click は detail が 0。止めない
    if (e.detail === 0) return;
    const next = nextPress(last, { t: performance.now(), x: e.clientX, y: e.clientY, key: keyOf(e.target) });
    last = next.last;
    if (!next.stray) return;
    e.stopImmediatePropagation();
    e.preventDefault();
  }, true);
}
