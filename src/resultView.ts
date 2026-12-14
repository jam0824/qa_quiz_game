// 戦いの結果の画面と、同じ形の窓（途中で止まっていたところ）。結果の表・連戦の道のり・ボタンの並び
import { asset } from './html';
import type { BattleOutcome } from './battleView';
import { playMusic, playSe, stopMusic } from './audio';
import { questionOf } from './pool';
import type { GenreId } from './questions';
import { routeMarks, EXAM_POINTS, EXAM_BOSSES, examUnlocked, type Save } from './progress';
import { seeNotes } from './lessons';
import { STAT_ICONS, type StatIcon } from './uiArt';
import type { GoddessLine } from './goddess';
import { countAt, splitCount } from './countUp';
import { gold } from './gold';
import { save, cardPops, persist, FX, screen } from './app';
import { type Handlers, render, type Fought, lastBg } from './screen';
import { dimBg, center, btn, talk } from './parts';
import { openReview } from './reviewView';

/** 戦いの前と比べて、昇格試験を受けられるようになったら、大きなポップアップで祝う（次に画面を描いたあと、カードのポップアップの後ろに出す） */
export function popExamReady(before: Save) {
  const exam = examUnlocked(before, save);
  if (!exam) return;
  cardPops.push({ exam, points: EXAM_POINTS[save.rank]!, bosses: EXAM_BOSSES[save.rank], final: save.rank === 'A' });
  // ポップアップで知らせたので、ギルドの受付は「受けられますよ」をすぐにはくり返さない（知らせずみにする）
  persist(seeNotes(save, [`guild:exam:${exam}`]));
}

export const battleResult = (out: BattleOutcome, genre: GenreId) => ({
  genre, won: out.won, points: out.points, answered: out.state.answeredCount, correct: out.state.correctCount,
});

/** 道具のカードを使う小さいボタン：data-act の名前・ボタンの字・押したときの処理 */
export type Tool = readonly [string, string, () => void];
/** 窓のいちばん下に並べるボタン：data-act の名前・ボタンの字・足すクラス（sub など）・押したときの処理 */
export type Choice = readonly [string, string, string, () => void];
/** ボタンと道具から、render に渡す handlers を作る */
export function actHandlers(buttons: readonly Choice[], tools: readonly Tool[] = []): Handlers {
  const handlers: Handlers = {};
  for (const [act, , , fn] of buttons) handlers[act] = fn;
  for (const [act, , fn] of tools) handlers[act] = fn;
  return handlers;
}
/** ボタンの並び。最後の1つ（いちばん押してほしいボタン）に、先にフォーカスを当てる */
export const choiceRow = (buttons: readonly Choice[], cls = '') =>
  `<div class="m-accept-buttons${cls ? ` ${cls}` : ''}">${buttons.map(([act, label, c], i) => btn(act, label, `big-button ${c}`, i === buttons.length - 1 ? 'data-focus' : '')).join('')}</div>`;
/** 道具のカードを使うボタンの並び（無ければ何も出さない） */
export const toolRow = (tools: readonly Tool[] = []) =>
  (tools.length ? `<div class="m-tools">${tools.map(([act, label]) => btn(act, label, 'm-tool-btn')).join('')}</div>` : '');

/** 連戦の途中で止まっていたところを見せる画面：見出し・HPと預かり・道のり・決まり・ボタン */
export function pauseScreen(id: string, o: { bg: string; head: string; stats: Stat[]; path?: string; note: string; line: GoddessLine; tools?: Tool[]; buttons: Choice[] }) {
  render(id, `
    ${dimBg(o.bg)}
    ${center(`<div class="window m-card m-result-card">
      <h2>${o.head}</h2>
      <div class="m-result">${statList(o.stats, true)}</div>
      ${o.path ?? ''}
      <p class="m-note">${o.note}</p>
      ${toolRow(o.tools)}
      ${choiceRow(o.buttons)}
    </div>`)}
    ${talk(...o.line)}`, actHandlers(o.buttons, o.tools));
}

/**
 * 連戦の道のり：倒した敵・次の敵・まだ先の敵・ボスを印で並べ、次の相手の名前を添える。
 * 帰るか進むかを選ぶとき、次の相手しか出ず、ボスまであと何体か分からなかったため
 */
export function routePath(next: number, total: number, nextName: string, label = '次の相手'): string {
  const img = (m: ReturnType<typeof routeMarks>[number]) =>
    `<img class="m-path-mark ${m.state}${m.boss ? ' boss' : ''}" src="${asset(`ui_route_${m.boss ? 'boss' : m.state}.png`)}" alt="">`;
  return `<div class="m-path" role="img" aria-label="道のり ${total}体中 ${next + 1}体目">
    <div class="m-path-marks">${routeMarks(next, total).map(img).join('<i class="m-path-link"></i>')}</div>
    <div class="m-path-text">${label} <b>${nextName}</b></div>
  </div>`;
}

// ===== 13 結果 =====
/** 結果の表の1行：項目の名前・値・行の頭の記号（省くと記号を置かない） */
export type Stat = readonly [string, string, StatIcon?];
/**
 * 結果の表。行の頭に記号を置き、値は右にそろえる。行は上から順に出てくる（still のときは出し直しなので動かさない）。
 * 「+ 60」のように増えた分の値は、出たあとに 0 から数え上げる（countUpStats）
 */
export const statList = (stats: readonly Stat[], still = false) => `<dl class="m-dl big m-stats${still ? ' still' : ''}">${stats.map(([k, v, icon], i) => `
  <div class="m-stat" style="--i:${i}"><dt>${icon ? `<img class="m-stat-icon" src="${asset(STAT_ICONS[icon])}" alt="">` : '<span class="m-stat-icon"></span>'}${k}</dt><dd${v.startsWith('+') ? ` data-count="${i}"` : ''}>${v}</dd></div>`).join('')}</dl>`;
/** 結果の表の増えた分の値を 0 から数え上げる。行が出てくるのに合わせて、行ごとに少しずつ遅らせて始める */
function countUpStats() {
  if (!FX || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const dd of screen.querySelectorAll<HTMLElement>('.m-stats:not(.still) dd[data-count]')) {
    const text = dd.textContent ?? '';
    const parts = splitCount(text);
    if (!parts) continue;
    // 数えているあいだに字の幅が変わって、表の列が動かないように
    dd.style.minWidth = `${dd.getBoundingClientRect().width}px`;
    const shown = (k: number) => parts.before + (text.includes(',') ? k.toLocaleString() : String(k)) + parts.after;
    const start = performance.now() + 250 + Number(dd.dataset.count) * 70;
    dd.textContent = shown(0);
    const step = (now: number) => {
      if (!dd.isConnected) return;
      const t = (now - start) / 700;
      dd.textContent = t >= 1 ? text : shown(countAt(parts.n, t));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}
/** いま出している結果の戦い（応急手当で出し直すときは、表を動かさない） */
let shownResult: Fought | undefined;
type ResultOpts = {
  head: string;
  notes: string[];
  /** 女神のひと言と、そのときの表情 */
  line: GoddessLine;
  stats?: Stat[];
  /** いつもの項目のあとに足す行 */
  more?: Stat[];
  /** 表の下に出す、連戦の道のり（routePath で作る） */
  path?: string;
  /** 残りHP（応急手当で回復したときに差し替える）。省略すると戦い終わったときのHP */
  hp?: number;
  /** 最大HP（地下迷宮のリファクタリングの槌でふえる）。省略すると、その戦いの最大HP */
  maxHp?: number;
  /** 敵を倒して入った賞金（手配書の賞金は out.hunted から足す） */
  bounty?: number;
  /** 手配書の討伐のお知らせを出さない（手配書の1問勝負では、表の賞金の行と同じことになるので） */
  noHuntNote?: boolean;
  /** 道具のカードを使うボタン（いつものボタンの上に小さく並べる） */
  tools?: Tool[];
  buttons: Choice[];
};
export function result(out: Fought, o: ResultOpts) {
  const hunt = out.hunted.reduce((n, h) => n + h.bounty, 0);
  const money = (o.bounty ?? 0) + hunt;
  const hpRow: Stat[] = out.won && !out.state.config.exam ? [['残りHP', `${o.hp ?? out.state.playerHp} / ${o.maxHp ?? out.state.config.playerMaxHp}`, 'heart']] : [];
  const fought: Stat[] = [
    ['正解数', `${out.state.correctCount} / ${out.state.answeredCount}`, 'check'],
    // 連続正解は前の戦いから続けて数えるので、この戦いの正解数より大きいことがある。そのときは前から続いていると見出しで分ける
    // （「正解数 6 / 8」で「最大連続正解 15」と出て、数がおかしく見えた。48回目のプレイテスト）
    // 出すのは途切れる前も含めた最大の数なので、どちらも「最大」と書く（「連続正解（前の戦いから）」だと、いま続いている数に読めた。54回目）
    // 「（前の戦いから）」は小さい字にして、317 幅でも見出しを1行に収める（2行に折れて表が流れた。57回目）
    [out.state.maxStreak > out.state.correctCount ? '最大連続正解<small class="m-stat-sub">（前の戦いから）</small>' : '最大連続正解', String(out.state.maxStreak), 'flame'],
    ['獲得した貢献度', `+ ${out.points}`, 'merit'],
  ];
  const stats: Stat[] = [
    // 連戦・迷宮の途中で止まる画面（預かりの賞金などを出すとき）は、帰るか進むかを決めるのに要る残りHPと預かりを先に出す
    // （317×625 で手札のボタンが出ると表が流れ、ボスの手前で残りHPが見えなかった。57回目のプレイテスト）
    ...(o.stats ?? (o.more ? [...hpRow, ...o.more, ...fought] : [...fought, ...hpRow])),
    ...(money ? [['獲得した賞金', `+ ${gold(money)}`, 'coin'] as const] : []),
  ];
  const still = shownResult === out;
  shownResult = out;
  const notes = [
    ...(out.hunted.length && !o.noHuntNote ? [`手配書の問題に正解！<br>指名手配バグ ${out.hunted.length}体 討伐<br>+${gold(hunt)}`] : []),
    // 自分の手配書は、別の日に2回続けて正解して討伐。1回目の正解も知らせる（数に入ったことが分からないと、復習した手応えが無い）
    ...(out.nearly.length && !o.noHuntNote ? [`手配書の問題に正解！<br>あと1回で討伐 ${out.nearly.length}体`] : []),
    ...o.notes,
  ];
  // 勝てば勝利の曲（1回だけ）。負けたら曲を止めて、倒れた音
  if (out.won) playMusic('victory');
  else {
    stopMusic();
    playSe('lose');
  }
  if (money) setTimeout(() => playSe('coin'), 600);
  // この戦いで出た問題を、出た順に（聞き返すボスで同じ問題が2回出たときは、あとの正誤で1つにまとめる）
  const reviewable = [...new Map(out.answers.map(a => [a.id, a])).values()].flatMap(a => {
    const q = questionOf(a.id);
    return q ? [{ question: q, ok: a.correct }] : [];
  });
  const handlers: Handlers = { review: () => openReview(reviewable, 'この戦いで出た問題'), ...actHandlers(o.buttons, o.tools) };
  render('result', `
    ${dimBg(lastBg)}
    ${center(`<div class="window m-card m-result-card">
      <h2 class="m-ribbon${out.won ? '' : ' lose'}">${o.head}</h2>
      <div class="m-result">
        ${statList(stats, still)}
        ${notes.length ? `<div class="m-extra">${notes.map(n => `<div class="m-rankup">${n}</div>`).join('')}</div>` : ''}
      </div>
      ${o.path ?? ''}
      <div class="m-result-actions">
        ${toolRow(o.tools)}
        ${reviewable.length ? btn('review', '出た問題を見直す', 'm-review-open') : ''}
        ${choiceRow(o.buttons)}
      </div>
    </div>`, 'm-result-wrap')}
    ${talk(...o.line)}`, handlers, countUpStats);
}
