// 最初の依頼の前の受付のひと言・最初の依頼の戦い・連戦の決まり・初めてのときだけ出す注・昇格試験の前の受付のひと言。
// 戦いのルールは、戦いの中で女神がその場で指して教える（src/coach.ts）
import type { BattleConfig } from './battle';
import type { Rank, Save } from './progress';
import type { ClerkLine } from './uiArt';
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

/** 初めて昇格試験を受ける画面での、受付のひと言。初めての試験の前は、落ちたら何か減るのかと身構えるので、ここで言う */
export const EXAM_FIRST_LINE: ClerkLine = ['落ちても何も失いませんから、気楽にどうぞ。', 'smile'];

/** 2回目からの、受付のひと言のうち、どのランクの試験でも言うもの。落ちたときの決まりは初めてのときに言ったので、ここでは励ますだけ */
export const EXAM_CHEER: readonly ((next: Rank) => ClerkLine)[] = [
  next => [`${next}ランクの試験ですね。がんばってください！`, 'smile'],
  () => ['ここまで来ましたね。応援してますよ！', 'joy'],
  () => ['わたしも試験のときは、手が震えました……。深呼吸してからどうぞ。', 'worry'],
  () => ['合格したら、お祝いしましょうね。', 'joy'],
  () => ['新しい紋章、もう用意してあるんですよ。……気が早いですか？', 'shy'],
  () => ['試験官はわたしじゃないので、手加減はできませんよ。', 'smile'],
];

/**
 * そのランクの試験だけで言う、受付のひと言（上がる先のランクごと）。EXAM_CHEER と混ぜて選ぶ。
 * 6本を全ランクで使い回していたら、同じランクで何度か落ちた人がすぐ一周した（2026-12-08）。
 * 台詞の中身は決まりに合わせる：D で設計・マネジメント、C で技術・自動化の地域が開く（src/unlock.ts の RANK_OPEN）。
 * D の試験から、難しい問題が必ず入る（src/progress.ts の EXAM_MIX。E でも、難しさを問わない枠に入ることはある）。A は本筋の6地域のボスを全部、S は最後のルートコーズを倒してから受ける（EXAM_BOSSES・examNeeds）
 */
export const EXAM_CHEER_BY_RANK: Readonly<Record<Exclude<Rank, 'F'>, readonly ClerkLine[]>> = {
  E: [
    ['Fランク卒業の試験ですね。登録の日が、ついこのあいだのようです。', 'smile'],
    ['最初の試験、どきどきしますね。……受けるのはわたしじゃないのに。', 'shy'],
    ['ここを上がると、紋章が新しくなりますよ。最初の一段です。', 'smile'],
    ['新人さんの顔が、すっかり冒険者の顔になりましたね。', 'joy'],
  ],
  D: [
    ['Dランクの試験は、難しい問題が必ず出るそうです。よく読んでくださいね。', 'worry'],
    ['ルートコーズを倒してきた人の試験です。胸を張っていきましょう。', 'smile'],
    ['Eランクの依頼にも、すっかり慣れましたね。', 'smile'],
    ['Dランクになったら、地図の霧がまた晴れますよ。', 'joy'],
  ],
  C: [
    ['Cランクは、ギルドでは一人前の印なんです。', 'smile'],
    ['FからSまでの、ちょうど真ん中ですね。', 'surprise'],
    ['ルートコーズを、もう何体も。わたし、ちゃんと数えてましたよ。', 'shy'],
    ['Cランクの冒険者さんは、町の人にもよく声をかけられるんですよ。', 'joy'],
  ],
  B: [
    ['Bランク。ここまで来る人は、ギルドでもひと握りなんですよ。', 'surprise'],
    ['ベテランの方たちが、あなたの試験の結果を気にしていました。', 'smile'],
    ['試験のたびに問題が手ごわくなるでしょう？ 試験官さんたち、張り切ってるんです。', 'worry'],
    ['次の紋章、わたしがいちばん好きな形なんです。', 'shy'],
  ],
  A: [
    ['6つの地域のルートコーズ、全部……。数えていたら、指が足りなくなりました。', 'surprise'],
    ['Aランクの冒険者は、ギルドの看板みたいなものです。', 'joy'],
    ['ここまで来たら、わたしから言えるのは「いってらっしゃい」だけです。', 'smile'],
    ['この試験に受かったら、町の外でも名前が知られちゃいますね。', 'joy'],
  ],
  S: [
    ['世界を救った人の昇格試験って、なんだか変な感じですね。でも、決まりなので。', 'shy'],
    ['最後の試験です。Sランクの人は、ギルドの記録にもほとんどいないんですよ。', 'smile'],
    ['Sランクの紋章を渡すの、わたし初めてなんです。落とさないようにしなきゃ。', 'worry'],
    ['いちばん難しい試験です。……でも、今のあなたなら。', 'smile'],
  ],
};

/**
 * 昇格試験を受ける画面の、受付のひと言。初めては落ちても失わないこと、2回目からは励まし（どのランクでも言うものと、そのランクだけのものを pick で選ぶ）。
 * 見せた記録は seeNotes(s, ['exam']) でつける
 */
export const examClerkLine = (s: Save, next: Exclude<Rank, 'F'>, pick: (list: readonly ClerkLine[]) => ClerkLine): ClerkLine =>
  unseenNotes(s, ['exam']).length ? EXAM_FIRST_LINE : pick([...EXAM_CHEER.map(line => line(next)), ...EXAM_CHEER_BY_RANK[next]]);

/**
 * まだ最初の依頼を終えていない（登録のあと、ギルドカードの説明・最初の依頼の途中）。「つづきから」では、最初の流れ（ギルドカードの説明）に戻す
 * （読み込み直すとギルドに出て、説明と作戦なしの最初の依頼が二度と出なかった。28回目のプレイテスト）
 */
export const tutorialPending = (s: Save) => s.clearedQuests.length === 0;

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
