// 遊んでいる人の記録（セーブ）と、画面の根の要素。どの画面からも読む。記録を書きかえるのは persist だけ
import { freshOrder } from './pool';
import type { QuizQuestion } from './questions';
import { newSave, loadSave, storeSave, type Rank, type Save } from './progress';
import { CARDS, earnCards, noteNewCards, type Card } from './cards';
import type { RelicId } from './dungeon';
import { fxSetting } from './transition';
import type { ItemId } from './items';
import type { GoddessLine } from './goddess';
import type { TitleId } from './arenaTitles';
import { logNow, steps } from './playlog';

export const game = document.getElementById('game')!;
export const screen = document.getElementById('screen')!;

/** いまの記録。読むだけ（書きかえるときは persist へ渡す） */
export let save: Save = loadSave() ?? newSave('');
/** 画面の上に出すお知らせ（道が開いた など）。次に画面を描いたときに出す */
export const toasts: string[] = [];
/**
 * カードのポップアップ：手に入れた・失った・保険で守った。picked は、連戦の途中で敵が落としたカード（持ち帰るまで自分のものではなく、倒れると失う）。
 * 結果画面の「拾ったカード N枚」と言葉をそろえて「拾った」と出す。正解・条件つきのカードは、その場で自分のものになるので「手に入れた」。
 * say は女神の台詞（無ければ、そのカードを手に入れた理由の台詞）。敵が落としたカードは何十回も拾うので、questLines.ts の QUEST_PICKED から選ぶ
 */
export type CardPop = { card: Card; mode: 'got' | 'lost' | 'kept'; picked?: boolean; say?: GoddessLine };
/** 地域のバグが止まった・道が開いた などの大きな出来事。カードと同じ並びで、絵と見出しだけを出す */
export type NewsPop = { news: string; image: string };
/**
 * 昇格試験を受けられるようになった（とてもめでたいので、次のランクの紋章を大きく出して祝う）。points：届いた貢献度。
 * bosses：条件にした本筋のボスの数。final：最後のルートコーズも条件（A→S）
 */
/** complete：真のエンディングを見て、隠しの SS の試験が開いた */
export type ExamPop = { exam: Rank; points: number; bosses?: number; final?: boolean; complete?: boolean };
/** 地下迷宮で拾った道具のカード・手に入れた遺物。絵と名前と効き目を出す（拾ったことが台詞1行だけで、気づきにくかった） */
export type ThingPop = { got: 'item'; id: ItemId; title: string } | { got: 'relic'; id: RelicId; title: string };
/** 踏破者の石碑の記録が塗りかわった（stone は新しい順位、was は前の順位。はじめて刻まれたなら無い。abyss は奈落の石碑） */
export type StonePop = { stone: number; was?: number; record: string; abyss?: true };
/** 迷宮で闘技場の称号を手に入れた（誓約の覇者・五十階の覇者）。札の絵を出す */
export type BadgePop = { badge: TitleId };
/** たまったポップアップ。次に画面を描いたあと、1枚ずつ順に出す（pops.ts の showCardPops） */
export const cardPops: (CardPop | NewsPop | ExamPop | ThingPop | StonePop | BadgePop)[] = [];
/** 記録をまっさらにする（「はじめから」。名前を登録するまで保存はしない） */
export const resetSave = () => {
  save = newSave('');
};
/** 記録を書きかえて保存する。正解・条件つきのカードの条件を満たしていたら、ここでもらう */
export const persist = (s: Save) => {
  const e = earnCards(s);
  for (const no of e.cards.filter(n => !s.cards.includes(n))) cardPops.push({ card: CARDS[no - 1], mode: 'got' });
  const before = save;
  // 初めて手に入れたカードには、図鑑で見るまで NEW の印を付ける
  save = noteNewCards(save, e);
  storeSave(save);
  // テストプレイの記録：ランク・ボス・カードの枚数などの節目（src/playlog.ts）
  const after = save;
  logNow(() => steps(before, after).map(step => ({ t: 'step' as const, at: Date.now(), ...step })));
};

/** 演出（画面の切り替えのフェード・カードの動きなど）を出すか。?fx=off で切れる */
export const FX = fxSetting(location.search, localStorage);

/** 賞金を受け取る */
export const earn = (n: number) => persist({ ...save, money: save.money + n });

/** 戦闘に渡す問題：まだ答えていない問題 → 前回まちがえた問題 → 正解した問題の順 */
export const fresh = (questions: QuizQuestion[]) => freshOrder(questions, save.seen);

/** ページを開いたときの URL の ? より後ろ（?fx=off・?debug・開発用の ?seed など） */
export const QUERY = new URLSearchParams(location.search);
/** 確かめるために ?debug で開くと、タイトルにエンディングを見るボタンを出す（記録は変えない） */
export const DEBUG = QUERY.has('debug');
