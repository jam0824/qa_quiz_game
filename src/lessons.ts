// 最初の依頼の前の受付のひと言・最初の依頼の戦い・連戦の決まり・初めてのときだけ出す注。
// 戦いのルールは、戦いの中で女神がその場で指して教える（src/coach.ts）
import type { BattleConfig } from './battle';
import type { Save } from './progress';
import type { GoddessLine, Mood } from './goddess';

/**
 * 最初の依頼の前の、受付のひと言。戦い方は、戦いの中で女神がその場で指して教える（src/coach.ts）。
 * 前は、ここに講座（戦い方の基本・予告と作戦・連続正解と難問）の箇条書きがあり、窓でまとめて読ませていた（docs/teach_in_place.md、2026-12-08）
 */
export const BASICS_LINE = 'それでは、最初の依頼です。戦い方は、戦いながら女神さまが教えてくださるそうですよ。';

/**
 * 初めてのときだけ出す注（迷宮の扉の部屋の説明・遺物の決まり・倒れたときに失うもの）。まだ見せていないものを返す。
 * 毎回出していたころは、同じ説明を何十回も読ませていた（docs/usability.md の「説明の入れすぎの見直し」、2026-12-08）
 */
export const unseenNotes = (s: Save, keys: readonly string[]): string[] => [...new Set(keys)].filter(k => !s.notified.includes(`note:${k}`));

/** 注を見せた記録をつける（もう出さない） */
export function seeNotes(s: Save, keys: readonly string[]): Save {
  const add = unseenNotes(s, keys);
  return add.length ? { ...s, notified: [...s.notified, ...add.map(k => `note:${k}`)] } : s;
}

/** 最初の依頼は、予告も作戦も反撃もない基本だけの戦いにする */
export const firstQuestConfig = (c: BattleConfig): BattleConfig => ({ ...c, intents: false });

const ROUTE_TALK = 'talk:route';
/**
 * 連戦の画面で、女神が連戦の決まりを話すか：はじめて連戦に出発するまで。
 * ボスを倒したことがある人（前から遊んでいる人）には話さない
 */
export const routeTalkDue = (s: Save) => !s.notified.includes(ROUTE_TALK) && s.bosses.length === 0;

/** 連戦に出発した：決まりはもう話さない */
export const heardRouteTalk = (s: Save): Save => (s.notified.includes(ROUTE_TALK) ? s : { ...s, notified: [...s.notified, ROUTE_TALK] });

/**
 * はじめて連戦に出るとき、女神が言う決まり。押すたびに1つずつ進み、最後の台詞で出発のボタンが出る。
 * 正解したターンの反撃で力尽きたときに持ち帰れることは、初めて力尽きたときに、その場の案内（src/coach.ts の exhaust）で言うので、ここでは言わない
 */
export const ROUTE_LINES: readonly GoddessLine[] = [
  ['クエストは、敵を1体討伐するたびに、帰るか進むかを選べるよ。', 'explain'],
  ['帰ると次はまた1体目から。まちがえて倒れたら、拾ったカードも賞金も全部なくなっちゃうから気を付けて！', 'worry'],
];

/**
 * 連戦の決まりの talkAt 番目の台詞で、表の手前に出す女神の立ち絵の表情。
 * 話している間は、表を女神の後ろに隠して、押せないことを見せる（表を押して話を読み飛ばさないように）。
 * 最後の台詞で出発のボタンが出たら、立ち絵は出さない（会話の窓の顔のアイコンにもどす）
 */
export const routeStand = (talkAt: number): Mood | undefined => (talkAt < ROUTE_LINES.length - 1 ? ROUTE_LINES[talkAt][1] : undefined);
