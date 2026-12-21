// テストプレイの記録の画面（?playlog で開く）・その場のメモの窓・画面のエラーの記録・置き場へ送る間合い（記録の中身は src/playlog.ts）。
// メモは、記録をとっているあいだ、右上の音のボタンを長押し（PC は F2）で開く。いまの画面と、戦いの中なら問題の ID を付けて残す
import { LOG_MAX_CHARS, LOG_KEY, audioLogger, clearLog, exportLog, logNow, logOn, readLog, setLogOn, summarize, droppedCount, pendingCount } from './playlog';
import { BUILD, defaultNet, sendPlaylog } from './online';
import { save } from './app';
import { currentScreen } from './screen';
import { battleQuestionId } from './battleView';
import { pauseScreen, type Choice } from './resultView';
import { ownedCards } from './cards';
import { onAudioNote, playSe } from './audio';
import { esc } from './html';

/** 記録の時刻を日本の時刻で「12/16 20:05」の形に */
const when = (ms: number) => {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** 書き出すファイルの名前（playlog-20261216-2005.json） */
const fileName = (ms: number) => {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `playlog-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`;
};

/** ?playlog の画面：記録のまとめと、コピー・ファイルに保存・止める（とる）・消す */
export function playlogScreen(note = '') {
  const log = readLog(localStorage);
  const s = summarize(log);
  const on = logOn(localStorage);
  const size = (localStorage.getItem(LOG_KEY) ?? '').length;
  const dropped = droppedCount(localStorage);
  const rate = s.answers ? Math.round((s.correct / s.answers) * 100) : 0;
  const stats = [
    ['記録', on ? 'とっている' : '止めている'],
    ['期間', s.from === undefined ? '―' : `${when(s.from)} 〜 ${when(s.to!)}`],
    ['遊んだ時間', `${s.minutes}分（${s.sessions}回）`],
    ['答えた数', `${s.answers}問（正解 ${rate}%）`],
    ['時間切れ', `${s.timeouts}回`],
    ['戦い', `${s.won}勝 ${s.lost}敗`],
    ['エラー・メモ', `${s.errors}件・${s.memos}件`],
    ['まだ送っていない', `${pendingCount(localStorage)}行`],
    ['大きさ', `${Math.round(size / 1000)}KB（上限の${Math.round((size / LOG_MAX_CHARS) * 100)}%）${dropped ? `・古い${dropped}行を消した` : ''}`],
  ] as const;
  const buttons: Choice[] = [
    ['clear', '消す', 'sub', () => {
      if (!confirm('この端末に残した記録を消す？（置き場へ送った記録は消えない）')) return;
      clearLog(localStorage);
      playlogScreen('消したよ。');
    }],
    ['toggle', on ? '記録を止める' : '記録をとる', 'sub', () => {
      setLogOn(localStorage, !on);
      playlogScreen(on ? '止めたよ。' : 'とりはじめたよ。');
    }],
    ['game', 'ゲームへ', 'sub', () => location.replace(location.pathname)],
    ['save', 'ファイルに保存', 'sub', () => {
      const now = Date.now();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([exportLog(localStorage, BUILD, now)], { type: 'application/json' }));
      a.download = fileName(now);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      playlogScreen(`${a.download} を保存したよ。`);
    }],
    ['copy', 'コピー', '', () => {
      navigator.clipboard.writeText(exportLog(localStorage, BUILD, Date.now()))
        .then(() => playlogScreen('コピーしたよ。'), () => playlogScreen('コピーできなかった。「ファイルに保存」を使ってね。'));
    }],
  ];
  pauseScreen('playlog', {
    bg: 'bg_guild.png',
    head: 'テストプレイの記録',
    stats: stats.map(([k, v]) => [k, esc(v)] as const),
    note: esc(note || 'メモは、右上の音のボタンを長押し（PC は F2）で書ける。'),
    line: ['遊んだ記録は、20秒ごとに置き場へ送っているよ。', 'smile'],
    buttons,
  });
}

let memoOpen = false;

/** その場のメモの窓。いまの画面・戦いの中なら問題の ID・ランクと貢献度とカードの枚数を付けて残す */
export function openMemo() {
  if (memoOpen || !logOn(localStorage)) return;
  const game = document.getElementById('game')!;
  const back = document.activeElement as HTMLElement | null;
  const q = battleQuestionId();
  const where = currentScreen === 'battle' && q ? `戦闘（問題 ${q}）` : (currentScreen ?? 'タイトル');
  const pop = document.createElement('div');
  pop.className = 'report-pop memo-pop';
  pop.innerHTML = `<div class="window report-card" role="dialog" aria-modal="true" aria-labelledby="memoTitle">
    <h2 id="memoTitle">メモ</h2>
    <p class="report-q">${esc(where)}</p>
    <label class="report-label" for="memoText">気になったこと</label>
    <textarea id="memoText" maxlength="1000" rows="4"></textarea>
    <p class="report-msg" role="status"></p>
    <div class="report-buttons">
      <button type="button" class="big-button sub" data-act="close">やめる</button>
      <button type="button" class="big-button" data-act="keep" disabled>残す</button>
    </div>
  </div>`;
  const text = pop.querySelector<HTMLTextAreaElement>('#memoText')!;
  const keep = pop.querySelector<HTMLButtonElement>('[data-act="keep"]')!;
  const behind = [...game.children].filter((el): el is HTMLElement => el instanceof HTMLElement && !el.inert);
  for (const el of behind) el.inert = true;
  const close = () => {
    pop.remove();
    for (const el of behind) el.inert = false;
    removeEventListener('keydown', onKey, true);
    memoOpen = false;
    back?.focus({ preventScroll: true });
  };
  // 書いている字（数字・Enter）を、戦闘の答えやギルドへ戻る Esc に渡さない
  const onKey = (e: KeyboardEvent) => {
    e.stopImmediatePropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  };
  text.addEventListener('input', () => {
    keep.disabled = !text.value.trim();
  });
  pop.querySelector('[data-act="close"]')!.addEventListener('click', () => {
    playSe('select');
    close();
  });
  keep.addEventListener('click', () => {
    if (!text.value.trim()) return;
    playSe('select');
    logNow({
      t: 'memo', at: Date.now(), text: text.value.trim(), ...(currentScreen ? { screen: currentScreen } : {}), ...(q ? { q } : {}),
      rank: save.rank, points: save.points, cards: ownedCards(save).length,
    });
    close();
  });
  addEventListener('keydown', onKey, true);
  game.appendChild(pop);
  memoOpen = true;
  text.focus({ preventScroll: true });
}

/** 長押しとみなす長さ（ミリ秒） */
const HOLD_MS = 700;
/** 1回の読み込みで残すエラーの数（毎フレーム起きるエラーで記録が埋まらないように） */
const ERROR_MAX = 50;
/** 置き場へ送る間合い（ミリ秒） */
const SEND_EVERY = 20_000;

/**
 * 記録の仕組みを入れる：?playlog で開いたらオンにする・開いたことを残す・画面のエラーを残す・置き場へ送る・メモの開き方（音のボタンの長押し、F2）
 */
export function installPlaylog(soundCorner: HTMLElement, query: URLSearchParams) {
  if (query.has('playlog')) setLogOn(localStorage, true);
  logNow({ t: 'open', at: Date.now(), build: BUILD, view: `${innerWidth}x${innerHeight}` });

  let errors = 0;
  const logError = (msg: string, stack?: string, where?: string) => {
    if (++errors > ERROR_MAX) return;
    logNow({ t: 'error', at: Date.now(), msg: msg.slice(0, 500), ...(where ? { where } : {}), ...(stack ? { stack: stack.slice(0, 2000) } : {}), ...(currentScreen ? { screen: currentScreen } : {}) });
  };
  addEventListener('error', e => logError(String(e.message || e.error), e.error?.stack, e.filename ? `${e.filename}:${e.lineno}:${e.colno}` : undefined));
  addEventListener('unhandledrejection', e => {
    const r = e.reason;
    logError(r instanceof Error ? r.message : String(r), r instanceof Error ? r.stack : undefined);
  });
  // 音が鳴らなかった・止まったときの様子（曲の play() が断られた・勝手に止まった・効果音の AudioContext の状態など。src/audio.ts）
  onAudioNote(audioLogger(() => currentScreen));

  // 置き場へ送る：一定の間合いと、ページが隠れる（ほかのアプリへ切りかえる・閉じる）とき。受け取りの期限が過ぎていたら、この読み込みのあいだは送らない
  let closed = false;
  const flush = (keepalive = false) => {
    if (!closed) void sendPlaylog(defaultNet(), BUILD, navigator.userAgent, keepalive).then(r => { closed = r === 'closed'; });
  };
  setInterval(flush, SEND_EVERY);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flush(true);
  });

  addEventListener('keydown', e => {
    if (e.key !== 'F2' || !logOn(localStorage)) return;
    e.preventDefault();
    openMemo();
  });
  // 長押しで開いたら、指を離したときの click で音を切りかえない
  let timer = 0;
  let held = false;
  const cancel = () => clearTimeout(timer);
  soundCorner.addEventListener('pointerdown', () => {
    held = false;
    if (!logOn(localStorage)) return;
    timer = window.setTimeout(() => {
      held = true;
      openMemo();
    }, HOLD_MS);
  });
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) soundCorner.addEventListener(type, cancel);
  soundCorner.addEventListener('click', e => {
    if (!held) return;
    held = false;
    e.stopImmediatePropagation();
    e.preventDefault();
  }, true);
  // 長押しでスマホのメニューが出ないように
  soundCorner.addEventListener('contextmenu', e => {
    if (logOn(localStorage)) e.preventDefault();
  });
}
