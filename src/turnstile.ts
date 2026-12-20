// Cloudflare Turnstile（人かどうかの判定）をタイトル画面で動かし、置き場から記録の通行証をもらう（docs/backend.md「ヘッドレスのブラウザを記録から外す」）。
// ふつうは何も出ずに終わる。判定に操作が要るときだけ、タイトルのボタンの下にチェックが出る。落ちても遊ぶのは変わらず、記録がランキングに載らないだけ
import { defaultNet, fetchPass, needsPass } from './online';

const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
type Turnstile = { render(el: HTMLElement, o: Record<string, unknown>): string; remove(id: string): void };
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let loading: Promise<Turnstile> | null = null;
function load(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SRC;
    s.async = true;
    s.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('turnstile')));
    s.onerror = () => {
      loading = null;
      reject(new Error('turnstile'));
    };
    document.head.append(s);
  });
  return loading;
}

/** 前のタイトルで動かした判定（タイトルを出し直したら片づけて、新しいタイトルで動かし直す） */
let widget: string | null = null;

/** タイトルを出したときに呼ぶ。通行証が要るときだけ、el の中で判定する */
export function startGate(el: HTMLElement | null) {
  const net = defaultNet();
  if (!el || !net.sitekey || !needsPass(net)) return;
  void load().then(ts => {
    if (!el.isConnected) return;
    if (widget) ts.remove(widget);
    widget = ts.render(el, {
      sitekey: net.sitekey,
      appearance: 'interaction-only',
      theme: 'dark',
      language: 'ja',
      size: 'flexible',
      // 操作が要るときだけ場所をとる
      'before-interactive-callback': () => el.classList.add('shown'),
      'after-interactive-callback': () => el.classList.remove('shown'),
      callback: (token: string) => {
        el.classList.remove('shown');
        void fetchPass(token, net);
      },
      // 落ちた・切れたときは何もしない（次にタイトルを出したときに判定し直す）
      'error-callback': () => true,
    });
  }).catch(() => {
    // 読めなくても遊べる
  });
}
