// その場の案内の画面：指す物だけを明るく残してほかを暗くし、横に女神の顔と1行の吹き出しを出す。
// 画面のどこを押しても次へ（Enter・スペース・→ でも）。右上の「とばす」（Esc）で残りを飛ばす。押す所は縛らない（docs/teach_in_place.md）
import { HOLD_MS } from './tapGuard';
import { COACH, type CoachId } from './coach';
import { asset } from './html';

const face = (mood: string) => asset(`face_goddess_${mood}.webp`);

/** 指す物が画面に出ているか（隠れている物を指すと、暗い所に光の枠だけが浮く） */
function visibleTarget(sel: string | null): HTMLElement | null | undefined {
  if (sel === null) return null;
  const el = document.querySelector<HTMLElement>(sel);
  if (!el || el.hidden) return undefined;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? el : undefined;
}

/**
 * 案内を順に出す。指す物が画面に無い案内は飛ばす（出していないので、済んだことにもしない）。
 * 返すのは済んだことにする案内（出したもの。「とばす」を押したら、残りの出せるものも）
 */
export function showCoach(ids: readonly CoachId[]): Promise<CoachId[]> {
  const steps = ids.filter(id => visibleTarget(COACH[id].target) !== undefined);
  if (!steps.length) return Promise.resolve([]);
  return new Promise(resolve => {
    const box = document.createElement('div');
    box.className = 'coach';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', '女神の案内');
    box.tabIndex = -1;
    document.body.appendChild(box);
    let at = 0;
    // いまの案内を出した時刻。出てすぐの押しは受けない（二度押しで次の案内を読まないまま閉じ、そのまま後ろの作戦まで押せた。45回目のプレイテスト）
    let shownAt = performance.now();
    const finish = (done: CoachId[]) => {
      removeEventListener('keydown', onKey, true);
      removeEventListener('resize', draw);
      box.remove();
      resolve(done);
    };
    const next = () => {
      if (performance.now() - shownAt < HOLD_MS) return;
      shownAt = performance.now();
      if (at + 1 < steps.length) {
        at++;
        draw();
      } else finish(steps);
    };
    const skip = () => finish(steps);
    function draw() {
      const c = COACH[steps[at]];
      const el = visibleTarget(c.target);
      const pad = 6;
      const r = el?.getBoundingClientRect();
      // 指す物の下に余白があれば下へ、なければ上へ吹き出しを置く（指す物が無ければ画面のまん中）
      const below = r ? innerHeight - r.bottom > r.top : true;
      const place = !r ? 'top: 50%; transform: translateY(-50%);'
        : below ? `top: ${Math.round(r.bottom + pad + 12)}px;` : `bottom: ${Math.round(innerHeight - r.top + pad + 12)}px;`;
      // 指す物のまわりを4枚の暗い板で囲む（大きな box-shadow で暗くすると、指す物が画面の端にあるときに描かれなかった）
      const hole = r && { l: Math.max(0, Math.round(r.left - pad)), t: Math.max(0, Math.round(r.top - pad)), r: Math.min(innerWidth, Math.round(r.right + pad)), b: Math.min(innerHeight, Math.round(r.bottom + pad)) };
      const dims = hole
        ? [`left:0; top:0; right:0; height:${hole.t}px`, `left:0; top:${hole.b}px; right:0; bottom:0`,
          `left:0; top:${hole.t}px; width:${hole.l}px; height:${hole.b - hole.t}px`, `left:${hole.r}px; top:${hole.t}px; right:0; height:${hole.b - hole.t}px`]
        : ['inset:0'];
      box.innerHTML = `
        ${dims.map(d => `<div class="coach-dim" style="${d}"></div>`).join('')}
        ${hole ? `<div class="coach-hole" style="left:${hole.l}px; top:${hole.t}px; width:${hole.r - hole.l}px; height:${hole.b - hole.t}px"></div>` : ''}
        <div class="coach-bubble" style="${place}">
          <img class="coach-face" src="${face(c.mood)}" alt="女神">
          <div class="coach-body"><p>${c.text}</p><div class="coach-foot"><span>${steps.length > 1 ? `${at + 1} / ${steps.length}` : ''}</span><span>押して次へ ▶</span></div></div>
        </div>
        ${steps.length > 1 ? '<button class="coach-skip" type="button">とばす</button>' : ''}`;
      box.focus({ preventScroll: true });
    }
    box.addEventListener('click', e => {
      e.stopPropagation();
      if ((e.target as HTMLElement).closest('.coach-skip')) skip();
      else next();
    });
    // 案内のあいだは、戦いのキー（数字で答える・作戦を選ぶ）を効かせない
    function onKey(e: KeyboardEvent) {
      e.stopImmediatePropagation();
      e.preventDefault();
      if (e.key === 'Escape') skip();
      else if (['Enter', ' ', 'ArrowRight'].includes(e.key)) next();
    }
    addEventListener('keydown', onKey, true);
    addEventListener('resize', draw);
    draw();
  });
}
