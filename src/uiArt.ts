import type { Rank } from './progress';
import { MOODS, type Mood } from './goddess';

/** 画面の飾りの絵（public/assets からの場所） */
export const UI_ART = {
  /** タイトルのロゴ（字も絵の中に描いてある） */
  logo: 'title_logo.webp',
  /** タイトル画面の女神（こちらを指さす看板の絵） */
  titleGoddess: 'title_goddess.webp',
  /** 適性検査の水晶 */
  crystal: 'crystal.webp',
  /** 交換所の品：道具のカードの束・持ち枠のポーチ・古い地図 */
  pack: 'shop_pack.webp',
  slots: 'shop_slots.webp',
  oldmap: 'shop_oldmap.webp',
  /** 賞金の額の前に置く金貨 */
  coin: 'coin.webp',
  /** 結果の見出しの下に敷く帯（字は上に重ねる） */
  ribbonWin: 'ribbon_win.webp',
  ribbonLose: 'ribbon_lose.webp',
  /** 掲示板の見出しの横の札。赤は「挑戦は一度きり」、青緑は「負けても何も失わない」（字は上に重ねる） */
  labelOnce: 'label_once.webp',
  labelSafe: 'label_safe.webp',
  /** 掲示板の区切りの見出しの木の板（区切りの名前は上に重ねる） */
  plank: 'plank_heading.webp',
  /** 世界地図のまわりに敷き詰める紙。地図の絵の紙と同じ色と目で、上下左右がつながる */
  mapPaper: 'map_paper.webp',
} as const;

/**
 * ランクの紋章（英字も絵の中に描いてある）。上のランクほど素材が豪華になる：
 * 木・鉄・銅・銀・金・白金（翼と青い宝石）・虹色に照る白い水晶（夜空の色の盾と王冠）
 */
export const RANK_EMBLEMS: Record<Rank, string> = {
  F: 'rank_F.webp', E: 'rank_E.webp', D: 'rank_D.webp', C: 'rank_C.webp', B: 'rank_B.webp', A: 'rank_A.webp', S: 'rank_S.webp',
};

/** ギルドのメニューの絵。ボタンの行き先（data-act）ごと */
export const MENU_ICONS = {
  map: 'icon_quest.webp',
  book: 'icon_book.webp',
  wanted: 'icon_board.webp',
  shop: 'icon_shop.webp',
  items: 'icon_items.webp',
  card: 'icon_license.webp',
  roster: 'icon_roster.webp',
  exam: 'icon_exam.webp',
  review: 'icon_review.webp',
  arena: 'icon_arena.webp',
  howto: 'icon_howto.webp',
} as const;

/** 結果の表の行の頭に置く記号。項目ごと（賞金は金貨の絵を使い回す） */
export const STAT_ICONS = {
  check: 'mark_check.webp',
  flame: 'mark_flame.webp',
  merit: 'mark_merit.webp',
  heart: 'mark_heart.webp',
  cards: 'mark_cards.webp',
  coin: UI_ART.coin,
} as const;
export type StatIcon = keyof typeof STAT_ICONS;

const byMood = (path: (m: Mood) => string) => Object.fromEntries(MOODS.map(m => [m, path(m)])) as Record<Mood, string>;

/** 女神の全身の立ち絵。表情ごとにポーズも描き分けてある（白い空間・真のエンディングで大きく出す） */
export const GODDESS_STANDS = byMood(m => `goddess_stand_${m}.webp`);

/**
 * 会話の窓に出す顔のアイコン（女神の表情ごとと、受付）。
 * 全身の絵を窓の大きさに縮めると顔が小さすぎるので、顔のまわりを正方形に切り抜いた
 */
export const FACE_ICONS = { ...byMood(m => `face_goddess_${m}.webp`), clerk: 'face_clerk.webp', merchant: 'face_merchant.webp' };

/** 文の横に置く小さな記号。絵文字は端末ごとに絵が違い、塗りの画風から浮くので絵にする */
export const MARKS = {
  lock: 'mark_lock.webp',
  crown: 'mark_crown.webp',
  soundOn: 'mark_sound_on.webp',
  soundOff: 'mark_sound_off.webp',
  trash: 'mark_trash.webp',
  bookmark: 'mark_bookmark.webp',
  trophy: 'mark_trophy.webp',
} as const;
