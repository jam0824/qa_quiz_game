// 問題のまちがいの報告（docs/backend.md の「問題のまちがいの報告」）：解説・見直しの「まちがいを報告」から開く窓。
// 問題・正解・解説を見せ、意見を書いて送る。送るのは問題の ID・ゲームの版・意見だけ（online.ts の sendReport）
import type { QuizQuestion } from './questions';
import { defaultNet, sendReport, type ReportResult } from './online';
import { REPORT_TEXT_MAX } from './shared/record';
import { playSe } from './audio';

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** 正解を短く：選択肢・2つ選べはその選択肢、並べ替えは順に、組み合わせは組ごと */
export function correctAnswer(q: QuizQuestion): string {
  if (q.type === 'choice') return esc(q.choices[q.answer]);
  if (q.type === 'multi') return q.answers.map(i => esc(q.choices[i])).join(' ／ ');
  if (q.type === 'order') return q.items.map(esc).join(' → ');
  return `<ul class="pairs">${q.pairs.map(([l, r]) => `<li>${esc(l)} ― ${esc(r)}</li>`).join('')}</ul>`;
}

/** 送ったあとの返事（sent 以外は、書いた意見を残したまま出す） */
const REPLIES: Record<Exclude<ReportResult, 'off' | 'empty'>, string> = {
  sent: 'ありがとう！ 確かめて、まちがっていたら直すね。',
  dup: 'この問題は、今日もう送ってくれているよ。ありがとう！',
  rate: '今日はもう送れない。また明日お願い。',
  full: 'いま報告がたまっていて、受け付けを止めている。時間をおいて送ってね。',
  long: `${REPORT_TEXT_MAX}字までにしてね。`,
  failed: '送れなかった。通信を確かめて、もう一度送ってね。',
};

/** 置き場につながるビルドか（つながらなければボタンを出さない） */
export const reportOn = () => !!defaultNet().api;

/** 解説・見直しに置く「まちがいを報告」のボタン（置き場が無ければ空） */
export const reportButton = (qid: string) =>
  reportOn() ? `<button type="button" class="report-link" data-report="${esc(qid)}">まちがいを報告</button>` : '';

let openPop: HTMLElement | null = null;
/** 報告の窓を開いているか（戦闘のキー操作・見直しの Esc を止める） */
export const isReportOpen = () => !!openPop;

/** 報告の窓を開く。#game の上に重ね、閉じるまで後ろの画面は押せない */
export function openReport(q: QuizQuestion) {
  if (openPop) return;
  const game = document.getElementById('game')!;
  const back = document.activeElement as HTMLElement | null;
  const pop = document.createElement('div');
  pop.className = 'report-pop';
  pop.innerHTML = `<div class="window report-card" role="dialog" aria-modal="true" aria-labelledby="reportTitle">
    <h2 id="reportTitle">まちがいを報告</h2>
    <div class="report-q">
      <p class="report-q-text">${esc(q.text)}</p>
      <p class="report-q-answer"><b>正解</b>${correctAnswer(q)}</p>
      <p class="report-q-explain">${esc(q.explain)}</p>
    </div>
    <label class="report-label" for="reportText">どこがおかしい？</label>
    <textarea id="reportText" maxlength="${REPORT_TEXT_MAX}" rows="4" placeholder="例：正解がちがうと思う"></textarea>
    <p class="report-msg" role="status" aria-live="polite"></p>
    <div class="report-buttons">
      <button type="button" class="big-button sub" data-act="close">やめる</button>
      <button type="button" class="big-button" data-act="send" disabled>送る</button>
    </div>
  </div>`;
  const text = pop.querySelector<HTMLTextAreaElement>('#reportText')!;
  const msg = pop.querySelector<HTMLElement>('.report-msg')!;
  const send = pop.querySelector<HTMLButtonElement>('[data-act="send"]')!;
  const cancel = pop.querySelector<HTMLButtonElement>('[data-act="close"]')!;
  // 開いているあいだは、後ろの画面を押せず、Tab の焦点も入らないようにする
  const behind = [...game.children].filter((el): el is HTMLElement => el instanceof HTMLElement && !el.inert);
  for (const el of behind) el.inert = true;
  const close = () => {
    pop.remove();
    for (const el of behind) el.inert = false;
    removeEventListener('keydown', onKey, true);
    openPop = null;
    back?.focus({ preventScroll: true });
  };
  // Esc は報告の窓だけを閉じる（見直しの窓や戦闘のキー操作に渡さない）
  const onKey = (e: KeyboardEvent) => {
    e.stopImmediatePropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  };
  let sending = false;
  text.addEventListener('input', () => {
    send.disabled = sending || !text.value.trim();
  });
  cancel.addEventListener('click', () => {
    playSe('select');
    close();
  });
  send.addEventListener('click', async () => {
    if (sending || !text.value.trim()) return;
    sending = true;
    send.disabled = true;
    msg.textContent = '送っています…';
    const r = await sendReport(q.id, text.value);
    sending = false;
    msg.textContent = r === 'off' || r === 'empty' ? REPLIES.failed : REPLIES[r];
    if (r === 'sent' || r === 'dup') {
      // 送れたら、書く欄と送るボタンを片づけ、閉じるボタンだけ残す
      playSe('select');
      text.disabled = true;
      send.remove();
      cancel.textContent = '閉じる';
      cancel.classList.remove('sub');
      cancel.focus({ preventScroll: true });
    } else {
      send.disabled = !text.value.trim();
    }
  });
  addEventListener('keydown', onKey, true);
  game.appendChild(pop);
  openPop = pop;
  text.focus({ preventScroll: true });
}

/** el の中の「まちがいを報告」のボタンに、窓を開く処理をつなぐ */
export function wireReport(el: ParentNode, find: (qid: string) => QuizQuestion | undefined) {
  el.querySelectorAll<HTMLButtonElement>('[data-report]').forEach(b => b.addEventListener('click', () => {
    const q = find(b.dataset.report!);
    if (!q) return;
    playSe('select');
    openReport(q);
  }));
}
