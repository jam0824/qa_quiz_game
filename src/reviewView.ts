// 見直し：答えた問題と解説を、いまの画面の上に重ねて読み返す窓（ギルドと結果の画面から開く）
import { esc } from './html';
import { figureHtml } from './battleView';
import { playSe } from './audio';
import { GLOSSARY } from './glossary';
import { withTerms } from './termTip';
import { sourceUrlOf } from './syllabusPdf';
import type { QuizQuestion } from './questions';
import { correctAnswer, isReportOpen, reportButton, wireReport } from './reportView';
import { screen } from './app';
import { inertBehind } from './screen';
import { btn } from './parts';

/**
 * 答えた問題と解説を、いまの画面の上に重ねて読み返す（ギルド・結果の画面から開く。閉じると元の画面に戻る）。
 * 問題文と解説の用語には点線を引く（答えたあとなので、どの用語の意味も出してよい）。
 * 答えたときの正誤は ✓／✗ で出す（○×の問題の正解の ○・× と取りちがえないように）
 */
export function openReview(items: { question: QuizQuestion; ok: boolean }[], heading: string) {
  const rows = items.map(({ question: q, ok }) => {
    // 闘技場の用語集の問題は、ISTQB 用語集のその用語のページへ
    const url = sourceUrlOf(q);
    const source = url ? `<a href="${url}" target="_blank" rel="noopener noreferrer">${esc(q.source)}</a>` : esc(q.source);
    return `<details class="m-review-item ${ok ? 'ok' : 'ng'}">
      <summary><span class="m-review-mark" role="img" aria-label="${ok ? '正解' : '不正解'}">${ok ? '✓' : '✗'}</span><span class="m-review-q">${withTerms(q.text, GLOSSARY)}</span></summary>
      <div class="m-review-body">
        ${q.figure ? figureHtml(q.figure) : ''}
        <div class="m-review-answer"><b>正解</b>${correctAnswer(q)}</div>
        <p class="m-review-explain">${withTerms(q.explain, GLOSSARY)}</p>
        <p class="m-review-source">出典：${source}${reportButton(q.id)}</p>
      </div>
    </details>`;
  });
  const back = document.activeElement as HTMLElement | null;
  const wrap = document.createElement('div');
  wrap.className = 'm-confirm m-review-wrap';
  wrap.innerHTML = `<div class="window m-card m-review" role="dialog" aria-modal="true" aria-label="見直し">
    <h2>見直し</h2>
    <p class="m-note">${esc(heading)}</p>
    <div class="m-review-list">${rows.length ? rows.join('') : '<p class="m-note">まだ答えた問題が無い。</p>'}</div>
    <div class="m-accept-buttons">${btn('close', '閉じる', 'big-button sub')}</div>
  </div>`;
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !document.querySelector('.term.open') && !isReportOpen()) close();
  };
  // 開いているあいだは、後ろの画面を押せず、Tab の焦点も入らないようにする
  const restore = inertBehind();
  const close = () => {
    wrap.remove();
    restore();
    removeEventListener('keydown', onKey, true);
    back?.focus({ preventScroll: true });
  };
  wrap.querySelector('[data-act="close"]')!.addEventListener('click', () => {
    playSe('select');
    close();
  });
  // 吹き出しが開いていたら、Esc は吹き出しだけ閉じる（termTip.ts が吹き出しを閉じるより先に見るよう、捕捉の段で聞く）
  addEventListener('keydown', onKey, true);
  wireReport(wrap, id => items.find(i => i.question.id === id)?.question);
  screen.appendChild(wrap);
  wrap.querySelector<HTMLElement>('[data-act="close"]')!.focus({ preventScroll: true });
}
