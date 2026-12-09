// 入口：枠の素材を CSS へ渡し、闘技場をつなぎ、キーの決まりを入れて、絵を読んでからタイトル（または確認用の画面）を出す。
// 画面の流れ：タイトル → オープニング → チュートリアル → ギルドを中心にクエスト・昇格試験・ボス → エンディング（画面ごとのファイルは *View.ts）
// 見出し・ボタン・数字の書体（M PLUS Rounded 1c の ExtraBold）。日本語は文字の範囲ごとに分かれていて、画面で使う字のぶんだけ読み込まれる
import '@fontsource/m-plus-rounded-1c/800.css';
import { asset, BATTLE_IMAGES } from './battleView';
import { audioOn, audioPrefs, audioPrefsForQuery, installAudioUnlock, playSe, setAudioPrefs, toggleAudio } from './audio';
import { REGIONS, DUNGEON_BG, DUNGEON_PLACE_BG, FINAL_BG } from './content';
import { openToPlayer } from './forms';
import { recordAnswers, countAnswers, loadSave } from './progress';
import { FACE_ICONS, GODDESS_STANDS, MARKS, MENU_ICONS, STAT_ICONS, UI_ART } from './uiArt';
import { VOID_TALK } from './goddess';
import { DIGITS, DIGIT_COLORS, WORD_ART, digitArt } from './wordArt';
import { defaultNet, fetchGhosts, syncRecord } from './online';
import { installArena } from './arenaView';
import { save, persist, FX, screen, game } from './app';
import { render, currentScreen, showBattle, transition } from './screen';
import { soundIcon } from './parts';
import { title } from './openingView';
import { guild } from './guildView';
import { mapArt } from './mapView';
import { devSeed, DEV_JUMP } from './dev';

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

// ===== 闘技場（src/arenaView.ts）。大会の問題は戦闘の画面で出し、答えは記録に残す（習得率・まだ答えていない問題を先に出す順に使う） =====
installArena({
  render: (id, html, handlers = {}, onShown) => render(id, html, handlers, onShown),
  save: () => save,
  persist: s => persist(s),
  toGuild: () => guild(),
  fx: () => FX,
  allow: q => openToPlayer(save, q),
  ghosts: (league, questions, seed) => fetchGhosts(league, questions, seed),
  sync: () => void syncRecord(save),
  online: () => !!defaultNet().api,
  screen: () => currentScreen,
  fight: async o => {
    const out = await showBattle(o);
    persist(countAnswers(recordAnswers(save, out.answers), out.answers));
    return out;
  },
});
// 画像を読み込んでから始める
function preload() {
  const names = [
    ...BATTLE_IMAGES, ...Object.values(UI_IMAGES), ...Object.values(UI_ART), ...Object.values(MENU_ICONS), ...Object.values(MARKS), ...Object.values(STAT_ICONS), ...Object.values(FACE_ICONS), GODDESS_STANDS[VOID_TALK[0][1]], 'receptionist_stand.webp', 'informant_stand.webp', 'merchant_stand.webp',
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
if (import.meta.env.DEV && new URLSearchParams(location.search).has('seed')) devSeed();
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
screen.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.m-sound');
  if (!b) return;
  setAudioPrefs(toggleAudio(audioPrefs()));
  b.innerHTML = soundIcon();
  b.setAttribute('aria-pressed', String(audioOn()));
  playSe('select');
});
preload().then(() => {
  // 地域・地下迷宮・世界の中心の戦闘の背景と、女神の立ち絵（表情ごとに11枚）は、始めるのを待たせないように、始めたあとで読んでおく
  // （白い空間の最初の立ち絵だけは、飛び込んでくるときに欠けないよう、先に読んである）
  // 戦闘の書き文字の絵（正解！・ダメージの数字など）も、最初の戦闘までに読んでおく
  const wordArts = [...Object.values(WORD_ART), ...DIGIT_COLORS.flatMap(c => [...DIGITS].map(ch => digitArt(ch, c)))];
  for (const name of [...Object.values(GODDESS_STANDS), ...REGIONS.map(r => r.bg), DUNGEON_BG, ...Object.values(DUNGEON_PLACE_BG), FINAL_BG, ...wordArts]) new Image().src = asset(name);
  const jump = DEV_JUMP[location.hash.slice(1)];
  if (jump && loadSave()) jump();
  else title();
});
