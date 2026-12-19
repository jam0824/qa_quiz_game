// 画面の部品（HTML の文字列を返す小さな関数）：ボタン・会話の窓・立ち絵・ランクの札・道具のカード など
import { asset, esc } from './html';
import { VOWS, VOW_IDS, bitingVows, type VowId, type BossRule } from './battle';
import { audioOn } from './audio';
import type { Region } from './content';
import { MAX_HP, type Rank } from './progress';
import { ITEMS, type ItemId, type ItemTiming } from './items';
import { CLERK_FACES, CLERK_STANDS, FACE_ICONS, GODDESS_STANDS, MARKS, RANK_EMBLEMS, RARITY_MARKS, UI_ART, type ClerkLine, type ClerkMood } from './uiArt';
import type { Mood } from './goddess';
import { FX, save } from './app';
import { rarityLabel } from './cards';
import { RELICS, type RelicId } from './dungeon';
import { RARITY_NAMES, RELIC_SETS, completesSet, setsOf } from './relicSets';

/** 縦持ちのスマホ（CSS の縦持ちの決まりと同じ境目）。横長と縦長の2枚ある絵を選ぶのに使う */
export const PORTRAIT = '(max-aspect-ratio: 4/5)';

// ===== 部品 =====
export const btn = (act: string, label: string, cls = 'big-button', extra = '') => `<button class="${cls}" data-act="${act}" ${extra}>${label}</button>`;
/** ランクの紋章の絵（英字も絵の中に描いてある） */
export const rankEmblem = (r: Rank, cls = '') => `<img class="m-rank-emblem ${cls}" src="${asset(RANK_EMBLEMS[r])}" alt="${r}">`;
/** ランクの札：紋章の横に「ランク」の字を添える */
export const rankBadge = (r: Rank, size = '') => `<span class="m-rank ${size}">${rankEmblem(r)}<span class="m-rank-word">ランク</span></span>`;
/** 会話の窓の顔のアイコン。受付は、枠の中に敷く色を女神と変える */
export const face = (who: keyof typeof FACE_ICONS) =>
  `<img class="m-goddess${who === 'clerk' ? ' is-clerk' : who === 'merchant' ? ' is-merchant' : ''}" src="${asset(FACE_ICONS[who])}" alt="${who === 'clerk' ? '受付' : who === 'merchant' ? '行商人' : '女神'}">`;
/** 女神：話の節目（転生・ボス・エンディング・戦いの感想）。台詞ごとに表情（顔のアイコン）を変える */
export const talk = (text: string, mood: Mood = 'smile') => `
  <div class="m-bottom"><div class="window m-talk">${face(mood)}<div class="m-talk-body"><b>女神</b><p>${text}</p></div></div></div>`;
/**
 * 女神の全身の立ち絵（白い空間・はじめての連戦の決まり）。表情（ポーズごと描き分けた絵）が変わるときは、
 * 前の絵（prev）を消しながら新しい絵を重ねて出す（クロスフェード）。mood が無いときは、前の絵を消すだけ。
 * enter：はじめて出すときの動き（rush：飛び込んでくる・fade-in：ふわっと出る）
 */
export const goddessStand = (mood: Mood | undefined, prev?: Mood, enter = '') => {
  const fade = FX && prev && prev !== mood;
  return (fade ? `<img class="m-goddess-big fade-out" src="${asset(GODDESS_STANDS[prev])}" alt="">` : '')
    + (mood ? `<img class="m-goddess-big${enter ? ` ${enter}` : fade ? ' fade-in' : ''}" src="${asset(GODDESS_STANDS[mood])}" alt="女神">` : '');
};
/** 受付：ギルドの仕組み（登録・ランク・依頼・昇格試験）。台詞ごとに表情（顔のアイコン）を変える */
export const clerk = (text: string, extra = '', mood: ClerkMood = 'smile') => `
  <div class="m-bottom">${extra}<div class="window m-talk"><img class="m-goddess is-clerk" src="${asset(CLERK_FACES[mood])}" alt="受付"><div class="m-talk-body"><b class="m-clerk">受付 ミーナ</b><p>${text}</p></div></div></div>`;
/** 受付の台詞：文字だけの台詞は、ふだんの笑顔 */
export const clerkSay = (line: string | ClerkLine): ClerkLine => (typeof line === 'string' ? [line, 'smile'] : line);
/** 地下迷宮の行商人：横持ちでは立ち絵（merchant_stand.webp）を出し、縦持ちでは立ち絵をやめて会話の窓の顔のアイコンで出す */
export const merchant = (text: string) => `
  <div class="m-bottom"><div class="window m-talk">${face('merchant')}<div class="m-talk-body"><b class="m-merchant">行商人 ベンダ</b><p>${esc(text)}</p></div></div></div>`;
/** 情報屋：お金を受け取って、カードの手がかりを教える。立ち絵（informant_stand.webp）と一緒に出すので、会話の窓に顔は入れない */
export const informant = (text: string) => `
  <div class="m-bottom"><div class="window m-talk"><div class="m-talk-body"><b class="m-informant">情報屋 クロウ</b><p>${esc(text)}</p></div></div></div>`;
/** 受付の全身の立ち絵。足元は会話ウィンドウの裏に隠す（背景のすぐ後に置き、手前の窓より奥に描く） */
export const clerkStand = (cls = '', mood: ClerkMood = 'smile') => `<img class="m-clerk-stand ${cls}" src="${asset(CLERK_STANDS[mood])}" alt="">`;
/** メッセージだけの画面：画面のどこを押しても次へ進む（全体を覆う透明なボタン。右下の ▼ が合図） */
export const tapNext = () => `<button class="m-tap-next" data-act="next" data-focus aria-label="次へ"><span class="m-next-mark" aria-hidden="true">▼</span></button>`;
/** 左上の戻るボタン。スマホの縦持ちでは ◀ だけの四角いボタンにする（行き先は aria-label で読み上げる） */
export const backBtn = (act: string, label: string) => `<button class="m-back" data-act="${act}" aria-label="${label}"><span aria-hidden="true">◀</span><span class="m-back-label">${label}</span></button>`;
export const stars = (n: number) => '★'.repeat(n) + '<span class="off">' + '☆'.repeat(4 - n) + '</span>';
/** カードのレア度の札（C・B・A・S・SS の字の絵） */
export const rarityMark = (n: number) => `<img class="m-rarity r${n}" src="${asset(RARITY_MARKS[rarityLabel(n)])}" alt="レア度 ${rarityLabel(n)}">`;
export const dimBg = (img = 'bg_field.png') => `<img class="m-bg dim" src="${asset(img)}" alt=""><div class="m-shade"></div>`;
/** 真ん中に置く窓。with-clerk は受付の立ち絵の分だけ右に寄せる */
export const center = (html: string, cls = '') => `<div class="m-center ${cls}">${html}</div>`;
/** HPの棒。3割を切ると赤くする */
export const hpGauge = (hp: number) =>
  `<div class="m-hp${hp <= MAX_HP * 0.3 ? ' low' : ''}"><span>HP</span><div class="bar"><div class="bar-fill" style="width:${(hp / MAX_HP) * 100}%"></div></div><b>${hp} / ${MAX_HP}</b></div>`;
export const playerName = () => save.name || '名無しの転生者';
export const nameOf = () => esc(playerName());
/** 名札・ギルドカードの名前。--n は字数（長い名前を1行に収めるよう、CSS で字を縮めるのに使う） */
export const nameplate = () => `<div class="m-plate-name" style="--n: ${[...playerName()].length}">${nameOf()}</div>`;

/** 賞金の額の前に置く金貨 */
export const coin = () => `<img class="m-coin" src="${asset(UI_ART.coin)}" alt="">`;
/** 文の横に置く小さな記号（鍵・王冠など）。字だけで意味が通らない所には alt で読み上げる言葉を付ける */
export const mark = (name: keyof typeof MARKS, alt = '') => `<img class="m-mark" src="${asset(MARKS[name])}" alt="${alt}">`;

/** オープニングの話を飛ばして、町に着いたところへ進むボタン（右上） */
export const skipBtn = () => `<button class="m-skip" data-act="skip">スキップ</button>`;
/** 地域の難しさの札（入門・中級・上級・用語）の色を決めるクラス（lv-easy など） */
export const LEVEL_CLASS: Record<Region['level'], string> = { 入門: 'easy', 中級: 'mid', 上級: 'hard', 用語: 'word' };

// ===== 道具のカード（交換所・持ち物） =====
export const TIMING_LABEL: Record<ItemTiming, string> = { battle: '戦闘中に使う', between: '戦闘中・敵を倒したあと', home: '帰るときに使う', passive: '持つだけで効く' };
/** カードの札に書く使う場面。札は小さいので4文字までにする（くわしくは押したときの TIMING_LABEL） */
const TIMING_TAG: Record<ItemTiming, string> = { battle: '戦闘中', between: '戦闘中も', home: '帰るとき', passive: '持つだけ' };
/** 道具のカード1枚の見た目。長い名前（スナップショット）は字を詰めて枠に収める */
export const itemCard = (id: ItemId, attrs = '', tag: 'div' | 'button' = 'div', cls = '') =>
  `<${tag} class="m-item t-${ITEMS[id].timing} ${cls}" title="${esc(ITEMS[id].effect)}" ${attrs}><img src="${asset(ITEMS[id].image)}" alt=""><b${ITEMS[id].name.length > 5 ? ' class="long"' : ''}>${ITEMS[id].name}</b><small>${TIMING_TAG[ITEMS[id].timing]}</small></${tag}>`;

/**
 * 誓約を選ぶボタンの並び（地域の連戦の出発の画面と、地下迷宮の入口）。chosen は選んでいる誓約。
 * bossRule はその地域のルートコーズのルール。同じルールの誓約には、ルートコーズには効かない（数えない）ことを書く
 */
export const vowList = (chosen: readonly VowId[], bossRule?: BossRule) =>
  `<div class="m-vow-list">${VOW_IDS.map(v => {
    const note = bitingVows([v], bossRule).length ? VOWS[v].note : 'ルートコーズには効かない';
    return `<button class="m-vow${chosen.includes(v) ? ' on' : ''}" data-act="vow" data-vow="${v}" aria-pressed="${chosen.includes(v)}"><b>${VOWS[v].name}</b>${note ? `<small>${note}</small>` : ''}</button>`;
  }).join('')}</div>`;
/** 押して選ぶ・もう一度押して外す：list に x があれば外し、無ければ足したものを返す */
export const toggled = <T>(list: readonly T[], x: T): T[] => (list.includes(x) ? list.filter(y => y !== x) : [...list, x]);

/** 連戦の前に見せる持ち物（持ち枠のカード）。呼び方はギルドのメニューの「持ち物」にそろえる */
export const handStrip = () => `
  <div class="m-hand"><span class="m-hand-label">持ち物 ${save.items.length} / ${save.slots}</span>${save.items.map(id => `<img src="${asset(ITEMS[id].image)}" alt="${ITEMS[id].name}" title="${ITEMS[id].name}">`).join('')}</div>`;

/** カードの番号の書き方（No.001） */
export const NO = (no: number) => `No.${String(no).padStart(3, '0')}`;
// 音のオン・オフのボタン（タイトルの隅とギルドの名札にある）。スピーカーの絵だけの丸いボタンで、いまの状態は絵と aria-pressed で示す。
// どの画面でも同じ動きなので、押したときの処理は main.ts でまとめて受ける
export const soundIcon = () => mark(audioOn() ? 'soundOn' : 'soundOff');
/** 呪いの遺物の損（得の説明の下に赤で出す）。呪いでなければ空 */
export const curseNote = (curse?: string) => (curse ? `<small class="relic-curse">呪い：${curse}</small>` : '');
/** 遺物のレア度の札（ふつう・珍しい・伝説。コレクションのカードの C〜SS とは別） */
export const rarityTag = (r: RelicId) => `<em class="relic-rarity r-${RELICS[r].rarity}">${RARITY_NAMES[RELICS[r].rarity]}</em>`;
/** その遺物を取ると、持っている遺物と組がそろうなら、その組の名前と効き目（選ぶ札・行商人の品に出す） */
export const setNote = (held: readonly RelicId[], r: RelicId) => {
  const s = completesSet(held, r);
  return s ? `<small class="relic-set-note">取ると組「${RELIC_SETS[s].name}」がそろう：${RELIC_SETS[s].effect}</small>` : '';
};
/** そろった遺物の組の行（遺物の一覧の下に出す）。無ければ空 */
export const setRows = (relics: readonly RelicId[] = [], cls = 'm-relic-set') =>
  setsOf(relics).map(id => `<p class="${cls}"><b>組「${RELIC_SETS[id].name}」</b><small>${RELIC_SETS[id].pair.map(r => RELICS[r].name).join('＋')}：${RELIC_SETS[id].effect}</small></p>`).join('');
export const soundBtn = () => `<button class="m-sound" type="button" aria-label="音" title="音のオン・オフ" aria-pressed="${audioOn()}">${soundIcon()}</button>`;
