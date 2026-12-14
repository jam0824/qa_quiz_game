// スマホのホーム画面に置く案内（タイトルに1行）。ホーム画面から開くとアドレスバーの無い全画面になり、縦持ちの狭さが楽になる。
// PC と、ホーム画面から開いているときは出さない（docs/decisions.md の「スマホのホーム画面に置ける」）

/** 案内を出すかを決める材料 */
export type InstallEnv = {
  /** ホーム画面から開いている（全画面） */
  standalone: boolean;
  /** 指で触る画面（スマホ・タブレット）。PC のマウスでは出さない */
  touch: boolean;
  /** iPhone・iPad（追加の確認を出せないので、共有から追加する手順を言う） */
  ios: boolean;
  /** ブラウザが追加の確認を出せる（Android の Chrome など。beforeinstallprompt が来た） */
  canPrompt: boolean;
  /** この画面で追加し終えた（ブラウザのタブはそのまま残るので、案内を消す） */
  installed: boolean;
};

/** タイトルに出す1行と、追加のボタンを出すか。出さないときは null */
export function installHint(env: InstallEnv): { text: string; button: boolean } | null {
  if (env.standalone || env.installed || !env.touch) return null;
  if (env.canPrompt) return { text: 'ホーム画面に追加すると、全画面で遊べます', button: true };
  if (env.ios) return { text: '共有の「ホーム画面に追加」で、全画面で遊べます', button: false };
  return { text: 'メニューの「ホーム画面に追加」で、全画面で遊べます', button: false };
}

/** ブラウザの追加の確認（beforeinstallprompt の event）。型は標準の lib に無いので、使う所だけ書く */
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
let deferred: InstallPrompt | null = null;
let installed = false;
let changed: () => void = () => {};

/** いまの環境 */
export function installEnv(): InstallEnv {
  const nav = navigator as Navigator & { standalone?: boolean };
  return {
    standalone: matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || nav.standalone === true,
    touch: matchMedia('(pointer: coarse)').matches,
    // iPadOS の Safari は Mac と名乗るので、指で触れる Mac も iPad とみなす
    ios: /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1),
    canPrompt: !!deferred,
    installed,
  };
}

/** ページを開いたときに1回呼ぶ。追加の確認を出せるようになったとき・追加されたときに onChange を呼ぶ（タイトルの1行を描き直す） */
export function watchInstall(onChange: () => void) {
  changed = onChange;
  addEventListener('beforeinstallprompt', e => {
    // ブラウザが自分で出す案内は止め、タイトルのボタンから出す
    e.preventDefault();
    deferred = e as InstallPrompt;
    changed();
  });
  addEventListener('appinstalled', () => {
    deferred = null;
    installed = true;
    changed();
  });
}

/** 追加の確認を出す。追加されたら true */
export async function promptInstall(): Promise<boolean> {
  const p = deferred;
  if (!p) return false;
  // 確認は1回しか出せない
  deferred = null;
  await p.prompt();
  const { outcome } = await p.userChoice;
  if (outcome === 'accepted') installed = true;
  changed();
  return outcome === 'accepted';
}
