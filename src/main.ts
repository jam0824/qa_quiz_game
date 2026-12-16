// 入口：枠の素材を CSS へ渡し、キーの決まりを入れて、絵を読んでからタイトル（または確認用の画面）を出す。
// 画面の流れ：タイトル → オープニング → チュートリアル → ギルドを中心にクエスト・昇格試験・ボス → エンディング（画面ごとのファイルは *View.ts）
// 見出し・ボタン・数字の書体（M PLUS Rounded 1c の ExtraBold）。日本語は文字の範囲ごとに分かれていて、画面で使う字のぶんだけ読み込まれる
import '@fontsource/m-plus-rounded-1c/800.css';
import { asset } from './html';
import { BATTLE_IMAGES } from './battleView';
import { audioOn, audioPrefs, audioPrefsForQuery, installAudioUnlock, playSe, setAudioPrefs, setPageHidden, toggleAudio } from './audio';
import { REGIONS, DUNGEON_BG, DUNGEON_PLACE_BG, FINAL_BG } from './content';
import { loadSave } from './progress';
import { FACE_ICONS, GODDESS_STANDS, MARKS, MENU_ICONS, RARITY_MARKS, STAT_ICONS, UI_ART } from './uiArt';
import { VOID_TALK } from './goddess';
import { DIGITS, DIGIT_COLORS, WORD_ART, digitArt } from './wordArt';
import { QUERY, screen, game } from './app';
import { transition } from './screen';
import { soundIcon } from './parts';
import { title, fillInstall } from './openingView';
import { watchInstall } from './install';
import { mapArt } from './mapView';
import { devSeed, DEV_JUMP } from './dev';
import { watchStale } from './stale';
import { installTapGuard } from './tapGuard';
import { installPlaylog, playlogScreen } from './playlogView';

// 枠の素材（角の飾りは左上の絵を反転して4隅に使う）
const UI_IMAGES = {
  '--img-parchment': 'ui_parchment.png',
  '--img-corner-tl': 'ui_corner.png',
  '--img-corner-tr': 'ui_corner_tr.png',
  '--img-corner-bl': 'ui_corner_bl.png',
  '--img-corner-br': 'ui_corner_br.png',
  '--img-wanted': 'wanted_paper.webp',
  '--img-ribbon-win': UI_ART.ribbonWin,
  '--img-ribbon-lose': UI_ART.ribbonLose,
  '--img-label-once': UI_ART.labelOnce,
  '--img-plank': UI_ART.plank,
  '--img-map-paper': UI_ART.mapPaper,
  '--img-quest-paper': UI_ART.questPaper,
};
// 変数の url() は、使う側の CSS ファイル（ビルド後は static/ の中）からの相対で読まれるので、ページを基準にした絶対の URL にして渡す
for (const [name, file] of Object.entries(UI_IMAGES)) document.documentElement.style.setProperty(name, `url("${new URL(asset(file), document.baseURI).href}")`);

// 画像を読み込んでから始める
function preload() {
  const names = [
    ...BATTLE_IMAGES, ...Object.values(UI_IMAGES), ...Object.values(UI_ART), ...Object.values(MENU_ICONS), ...Object.values(MARKS), ...Object.values(RARITY_MARKS), ...Object.values(STAT_ICONS), ...Object.values(FACE_ICONS), GODDESS_STANDS[VOID_TALK[0][1]], 'receptionist_stand.webp', 'informant_stand.webp', 'merchant_stand.webp',
    'bg_office_night.png', 'bg_void.png', 'bg_town.png', mapArt(),
    'ui_route_done.png', 'ui_route_next.png', 'ui_route_todo.png', 'ui_route_boss.png', 'pop_world_center.webp', 'pop_domain.webp', 'pop_ai.webp',
  ];
  // タイトルの字は書体を読んでから出す（あとから書体が差し替わって字が動かないように）
  const font = document.fonts.load('800 1em "M PLUS Rounded 1c"', 'つづきからはじめからテストせずにリリースされた異世界で、バグを退治せよ').catch(() => {});
  return Promise.all([
    ...names.map(name => new Promise<void>(resolve => {
      const img = new Image();
      img.onload = img.onerror = () => resolve();
      img.src = asset(name);
    })),
    font,
  ]);
}
if (import.meta.env.DEV && QUERY.has('seed')) devSeed();
// 二度押しの二度目が、同じ場所に入れかわりで出てきた別のボタンに当たらないようにする（src/tapGuard.ts）
installTapGuard();
// ゲームが見えていない（ほかのアプリ・タブへ切り替えた、画面を消した）あいだは音を止め、見えたら続きから鳴らす（src/audio.ts の setPageHidden）
setPageHidden(document.hidden);
document.addEventListener('visibilitychange', () => setPageHidden(document.hidden));
// スマホのホーム画面に置く案内：ブラウザが追加の確認を出せるようになったら、タイトルの1行を描き直す
watchInstall(fillInstall);
// ブラウザの「戻る」で古いページが戻ってきた・ほかのタブが記録を書きかえたら、読み込み直す（古い記録で上書きしないように。src/stale.ts）
// 読み込み直しが始まるまでのあいだも押せないようにする（通信が遅いと、そのあいだに答えて解説まで見られた。44回目のプレイテスト）
// キーも止める（inert は押しと焦点しか止めず、数字キーで答えて解説まで見られた。45回目のプレイテスト）
watchStale(window, () => {
  document.body.inert = true;
  addEventListener('keydown', e => {
    e.stopImmediatePropagation();
    e.preventDefault();
  }, true);
  location.reload();
});
// プレイテスト（?fx=off で開く）では音を鳴らさない
{
  const prefs = audioPrefs();
  const forced = audioPrefsForQuery(location.search, prefs);
  if (forced !== prefs) setAudioPrefs(forced);
}
installAudioUnlock();
// iPhone の Safari は、touchstart を受ける処理が無いと、押しているあいだの :active が効かない（押した手応えが出ない）
document.addEventListener('touchstart', () => {}, { passive: true });
// 画面や窓が出たときに先に選んでおいたボタン（data-focus など）は、出てすぐの Enter・スペースと、押しっぱなしの連打では押さない。
// 会話を Enter で送る勢いのまま、次の画面のボタンまで押されていた（34回目のプレイテストで、結果の画面の「次へ進む」、
// エンディングのあとの「クエストへ」→「挑む」→「戦う」）。Tab で自分で移ったフォーカスは、すぐ押せる。
// 会話を送る「▼」（画面いっぱいの m-tap-next）は、続けて読み進められるよう、すぐ押せるまま
{
  const GUARD_MS = 600;
  // カードや知らせのポップアップは、ごほうびを読む前に閉じないよう、出てから2秒は Enter・スペースで閉じない（クリック・タップはすぐ閉じる）。
  // 36回目のプレイテストで、エンディングの会話を送る勢いの Enter で、★5のカード「はじまりの一行」と知らせを読まずに閉じていた
  const POP_GUARD_MS = 2000;
  let tabAt = -Infinity;
  let autoAt = -Infinity;
  // 時刻はイベントの timeStamp で測る（プレイテストの道具は performance.now を止めて進めるので、それに左右されないように）
  addEventListener('keydown', e => { if (e.key === 'Tab') tabAt = e.timeStamp; }, true);
  // ほかのウィンドウから戻ったときは、同じボタンにまた focusin が来るので、要素が変わったときだけ数える
  let last: EventTarget | null = null;
  addEventListener('focusin', e => {
    if (e.target !== last && e.timeStamp - tabAt > 100) autoAt = e.timeStamp;
    last = e.target;
  }, true);
  const guard = (e: KeyboardEvent) => {
    if ((e.key !== 'Enter' && e.key !== ' ') || !(e.target instanceof HTMLButtonElement) || e.target.classList.contains('m-tap-next')) return;
    // 自分で使った応急手当の知らせは、読み飛ばして困るごほうびではないので待たせない
    const wait = e.target.closest('.m-gotpop:not(.heal)') ? POP_GUARD_MS : GUARD_MS;
    if (e.repeat || e.timeStamp - autoAt < wait) e.preventDefault();
  };
  addEventListener('keydown', guard, true);
  addEventListener('keyup', guard, true);
}
// Esc で左上の戻るボタンを押す。重ねた窓が開いているときは、窓のほうが Esc で閉じる
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || screen.inert || transition.busy || game.classList.contains('in-battle') || screen.querySelector('.m-cardpop')) return;
  screen.querySelector<HTMLButtonElement>('.m-back')?.click();
});
// 音のオン・オフ：画面の中のボタン（タイトル・ギルド）と、どの画面でも右上に出すボタン（戦闘・迷宮・エンディングなど、ほかの場面でも切れるように。2026-12-12、ユーザー）
const soundCorner = document.getElementById('soundCorner') as HTMLButtonElement;
// テストプレイの記録（?playlog でオン。src/playlogView.ts）。音のボタンの長押しでメモを開くので、音を切りかえる click より先に付ける
installPlaylog(soundCorner, QUERY);
/** 音のボタンの絵と状態を、いまの設定にそろえる（片方で切りかえたら、もう片方もそろえる） */
const syncSound = () => document.querySelectorAll<HTMLButtonElement>('.m-sound').forEach(b => {
  b.innerHTML = soundIcon();
  b.setAttribute('aria-pressed', String(audioOn()));
});
const onSound = (b: HTMLButtonElement, e: MouseEvent) => {
  setAudioPrefs(toggleAudio(audioPrefs()));
  syncSound();
  playSe('select');
  // 指やマウスで押したあとは焦点を残さない（戦闘で答えを送る Enter が、音の切りかえになってしまうため）。キーボードで押したときは残す
  if (e.detail > 0) b.blur();
};
screen.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.m-sound');
  if (b) onSound(b, e);
});
soundCorner.addEventListener('click', e => onSound(soundCorner, e));
syncSound();

/**
 * 右上の音のボタンは、ふだんは右上の隅に置き、ほかの部品（ボタン・上の帯・敵のHPバー・戦闘の札・時計・試験の紙）と重なるときだけ、
 * その下へずらす（場面ごとに決め打ちで下げていたころは、何もないときも下がっていて邪魔だった。2026-12-12、ユーザー）。
 * 戦闘の「N COMBO」の札も避ける（ずらした先が札に重なっていた。47回目のプレイテスト）。
 * 闘技場の席も避ける（右上の席の点と名前を毎問隠していた。50回目のプレイテスト）
 */
// 敵の吹き出しも避ける（言い張り・負け惜しみの最後の字が隠れた。53回目のプレイテスト）
const CORNER_HITS = '#screen button:not(.m-sound), #screen .m-topbar > *, #enemyPlate, .battle-tags > *, #combo, #timerBox, #examSheet, .a-seat, #speech:not([hidden])';
/** 上から下まで続く縦長の窓（地下迷宮の階のあいだ・部屋・行商人の店）。下へずらすと窓の外まで行くので、窓の見出しの右に入れる */
const CORNER_WINDOW = '.m-center.m-tall > .window';
const overlaps = (r: DOMRect, c: DOMRect) => r.width > 0 && r.height > 0 && r.left < c.right + 4 && r.right > c.left - 4 && r.top < c.bottom + 4 && r.bottom > c.top - 4;
function placeSoundCorner() {
  soundCorner.style.top = '';
  soundCorner.style.right = '';
  soundCorner.style.visibility = '';
  const g = game.getBoundingClientRect();
  // 縦長の窓の右上の角と、窓のスクロールバーに重なっていた（47回目のプレイテスト）：窓の枠とスクロールバーの内側へ
  const win = document.querySelector<HTMLElement>(CORNER_WINDOW);
  const w = win?.getBoundingClientRect();
  if (win && w && overlaps(w, soundCorner.getBoundingClientRect())) {
    const bar = win.offsetWidth - win.clientWidth;
    // 窓の見出しの右に置き、中身と一緒にスクロールして見えなくなる（窓の外の部品として下へずらし続けていたころは、
    // スクロールすると窓の中を下りて、買う・売るのボタンや HP の数字に乗り、画面の外へ跳んだ。54回目のプレイテスト）
    const top = w.top - g.top + 8 - win.scrollTop;
    soundCorner.style.top = `${top}px`;
    soundCorner.style.right = `${g.right - w.right + bar + 8}px`;
    if (top < w.top - g.top) soundCorner.style.visibility = 'hidden';
    return dodgeHp();
  }
  // 闘技場の縦持ちは、時計の輪の下・席の左の空きに入れる（右上の席の点と名前を毎問隠していた。席の下へずらすと、
  // 右に寄せた実況の吹き出しの端に重なった。50回目のプレイテスト）。下は「第N問」の札まで使える。
  // 横持ち（PC）は時計の下に札があり、札が場面で上下するので、席の下へずらす
  const seats = document.querySelector('.a-seat-row')?.getBoundingClientRect();
  const timer = document.getElementById('timerBox')?.getBoundingClientRect();
  if (seats?.width && timer?.width && matchMedia('(max-aspect-ratio: 4/5)').matches) {
    const c = soundCorner.getBoundingClientRect();
    const sheet = document.querySelector('.m-arena-sheet')?.getBoundingClientRect();
    const floor = sheet?.height ? sheet.top : seats.bottom;
    if (seats.left - g.left >= c.width + 12 && floor - timer.bottom >= c.height) {
      soundCorner.style.top = `${(timer.bottom + floor - c.height) / 2 - g.top}px`;
      soundCorner.style.right = `${g.right - seats.left + 6}px`;
      return;
    }
  }
  // ずらした先でまた別の部品に重なったら、その下へ（多くても数回）
  for (let i = 0; i < 4; i++) {
    const c = soundCorner.getBoundingClientRect();
    if (!c.width) return;
    const hit = [...document.querySelectorAll<HTMLElement>(CORNER_HITS)].map(el => el.getBoundingClientRect()).find(r => overlaps(r, c));
    if (!hit) return dodgeHp();
    soundCorner.style.top = `${hit.bottom - g.top + 6}px`;
  }
  dodgeHp();
}
/**
 * 自分のHPの行（横いっぱいの帯）に重なるときは、ずらす先が無いので、HPの行の右を音のボタンの幅だけ空ける
 * （縦持ちの戦闘で、解説が出て戦場が縮むと、HPの「/ 100」が音のボタンの下に隠れた。53回目のプレイテスト）
 */
function dodgeHp() {
  const hp = document.getElementById('hpBox');
  if (!hp) return;
  // 付け外しは変わるときだけ（クラスが変わると見張りがまた置き直しを呼ぶので、毎回付け外しすると止まらない）。右の空きは行の内側なので、行の外枠は変わらない
  const want = overlaps(hp.getBoundingClientRect(), soundCorner.getBoundingClientRect());
  if (hp.classList.contains('m-dodge-sound') !== want) hp.classList.toggle('m-dodge-sound', want);
}
// 画面が描きかわる・部品が出たり消えたりする・大きさが変わるたびに置き直す（続けて起きたら1回にまとめる。
// 描画を待つ requestAnimationFrame は、タブが裏にあると止まるので使わない）
let placing = 0;
const placeSoon = () => {
  if (!placing) placing = window.setTimeout(() => {
    placing = 0;
    placeSoundCorner();
  }, 16);
};
new MutationObserver(placeSoon).observe(game, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'class'] });
addEventListener('resize', placeSoon);
// 縦に長い窓をスクロールしたら置き直す（見出しと一緒に動かす）
document.addEventListener('scroll', placeSoon, true);
preload().then(() => {
  // 地域・地下迷宮・世界の中心の戦闘の背景と、女神の立ち絵（表情ごとに11枚）は、始めるのを待たせないように、始めたあとで読んでおく
  // （白い空間の最初の立ち絵だけは、飛び込んでくるときに欠けないよう、先に読んである）
  // 戦闘の書き文字の絵（正解！・ダメージの数字など）も、最初の戦闘までに読んでおく
  const wordArts = [...Object.values(WORD_ART), ...DIGIT_COLORS.flatMap(c => [...DIGITS].map(ch => digitArt(ch, c)))];
  for (const name of [...Object.values(GODDESS_STANDS), ...REGIONS.map(r => r.bg), DUNGEON_BG, ...Object.values(DUNGEON_PLACE_BG), FINAL_BG, ...wordArts]) new Image().src = asset(name);
  // 確認用の入口は開発中だけ（本番でも #arena-win などで記録に優勝やお金を何度でも書けた。44回目のプレイテスト）
  const jump = import.meta.env.DEV ? DEV_JUMP[location.hash.slice(1)] : undefined;
  if (QUERY.has('playlog')) playlogScreen();
  else if (jump && loadSave()) jump();
  else title();
});
