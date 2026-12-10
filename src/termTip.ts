// 用語の1行の意味の吹き出し：点線の用語（withTerms で作る）を押すと、#termTip に意味を出す。
// 戦闘の問題文・解説と、見直しの窓で使う。どの画面でも、用語の外を押す・Esc・流す（スクロール）と閉じる
import { findTerms } from './glossary';
import { esc } from './html';

/** 文を、用語に点線を引いた HTML にする（押せる用語は dict にあるものだけ） */
export function withTerms(text: string, dict: Record<string, string>): string {
  let html = '';
  let at = 0;
  for (const h of findTerms(text, dict)) {
    html += esc(text.slice(at, h.at));
    html += `<span class="term" role="button" tabindex="0" data-meaning="${esc(h.meaning)}">${esc(h.term)}</span>`;
    at = h.end;
  }
  return html + esc(text.slice(at));
}

const tip = () => document.getElementById('termTip')!;
const game = () => document.getElementById('game')!;

export function hideTermTip() {
  tip().hidden = true;
  document.querySelector('.term.open')?.classList.remove('open');
}

/**
 * 吹き出しを出す。用語が [data-tip-above] の中にあれば、その要素のすぐ上に出す（戦闘の問題文の窓：用語の真上に出すと、
 * 読んでいる途中の問題文の行を隠すため）。無ければ用語のすぐ上。上に入らなければ用語の下。左右は用語に寄せ、画面からはみ出さない所まで寄せる
 */
function showTermTip(term: HTMLElement) {
  const wasOpen = term.classList.contains('open');
  hideTermTip();
  if (wasOpen) return;
  const el = tip();
  term.classList.add('open');
  el.innerHTML = `<b>${esc(term.textContent ?? '')}</b>${esc(term.dataset.meaning ?? '')}`;
  el.hidden = false;
  const g = game().getBoundingClientRect();
  const r = term.getBoundingClientRect();
  const box = term.closest<HTMLElement>('[data-tip-above]');
  // [data-tip-avoid]（戦闘の手札の段）が窓のすぐ上にあれば、その上に出す（縦持ちで、手札を全部覆い、押せなくした。45回目のプレイテスト）
  const avoid = box && document.querySelector<HTMLElement>('[data-tip-avoid]:not([hidden])')?.getBoundingClientRect();
  const boxRect = (box ?? term).getBoundingClientRect();
  const anchor = avoid && avoid.height > 0 && avoid.bottom <= boxRect.top + 2 && boxRect.top - avoid.bottom < 40 ? avoid : boxRect;
  const t = el.getBoundingClientRect();
  const margin = 6;
  const left = Math.min(Math.max(r.left - g.left + r.width / 2 - t.width / 2, margin), g.width - t.width - margin);
  const above = anchor.top - g.top - t.height - margin;
  el.classList.toggle('below', above < margin);
  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(above < margin ? r.bottom - g.top + margin : above)}px`;
  el.style.setProperty('--arrow-x', `${Math.round(r.left - g.left + r.width / 2 - left)}px`);
}

const termOf = (e: Event) => (e.target as HTMLElement).closest?.<HTMLElement>('.term') ?? null;

document.addEventListener('click', e => {
  const term = termOf(e);
  if (!term) return;
  // 見直しの窓の <summary> の中などで、押しても開け閉めしない
  e.preventDefault();
  showTermTip(term);
});
document.addEventListener('keydown', e => {
  const term = termOf(e);
  if (term && (e.key === 'Enter' || e.key === ' ')) {
    // 解説の画面の Enter（次へ進む）にしない
    e.preventDefault();
    e.stopPropagation();
    showTermTip(term);
    return;
  }
  if (e.key === 'Escape') hideTermTip();
}, true);
// 用語の外か、吹き出しそのものを押したら閉じる（吹き出しを押しても閉じず、そのあいだも時計が進んだ。45回目のプレイテスト）
window.addEventListener('pointerdown', e => {
  if (!tip().hidden && !(e.target as HTMLElement).closest('.term')) hideTermTip();
});
// 窓の中が流れたり、画面の大きさが変わったりしたら、吹き出しの位置がずれるので閉じる
document.addEventListener('scroll', () => hideTermTip(), true);
window.addEventListener('resize', () => hideTermTip());
