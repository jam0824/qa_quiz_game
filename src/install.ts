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

/**
 * タイトルに出す1行と、追加のボタンを出すか・1行を押すと手順の窓を出すか。出さないときは null。
 * 追加の確認を出せるブラウザはボタンを押せば済む。出せないとき（iPhone など）は、1行を押すと手順の窓を出す（1行だけでは、共有メニューの場所で迷う）
 */
export function installHint(env: InstallEnv): { text: string; button: boolean; howto: boolean } | null {
  if (env.standalone || env.installed || !env.touch) return null;
  return { text: 'ホーム画面に追加すると、全画面で遊べます', button: env.canPrompt, howto: !env.canPrompt };
}

/** 手順の中身の HTML（タイトルの窓と、遊び方の本のページで使う）。番号つきの手順と、注意の1行 */
export function installStepsBody(ios: boolean): string {
  const s = installSteps(ios);
  return `<ol class="m-install-steps">${s.steps.map(t => `<li>${t}</li>`).join('')}</ol>${s.note ? `<p class="m-note m-install-note">${s.note}</p>` : ''}`;
}

/**
 * ホーム画面に追加する手順（タイトルの窓と、遊び方の本のページ）。
 * iPhone は Apple の案内（Safari の「…」から共有 → ホーム画面に追加 → 追加）、Android の Chrome は版で項目の名前が変わる（ホーム画面に追加・アプリをインストール）。
 * iPhone でホーム画面から開くと記録が Safari と別になる（WebKit の不具合報告で昔からある動き。2026-12-14 に調べた）ので、窓には書く
 */
export function installSteps(ios: boolean): { head: string; steps: string[]; note?: string } {
  if (ios) return {
    head: 'ホーム画面に追加する（iPhone・iPad）',
    steps: ['Safari の「…」か共有ボタン（□に↑）から、共有を開く', '下へ流して「ホーム画面に追加」を選ぶ', '「追加」を押し、ホーム画面のアイコンから開く'],
    // タイトルでも、遊び始めたあとの遊び方の本でも読むので、「始める前に」とは言わず、引き継がれないことだけを言う
    note: 'ホーム画面から開くと、記録は Safari とは別になる（いまの記録は引き継がれない）',
  };
  return {
    head: 'ホーム画面に追加する',
    steps: ['ブラウザの右上の︙（メニュー）を開く', '「ホーム画面に追加」か「アプリをインストール」を選ぶ', '「追加」か「インストール」を押し、ホーム画面のアイコンから開く'],
  };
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
