// その場の案内：講座の窓（箇条書きをまとめて読ませる）の代わりに、仕組みが初めて出た場面で、その物を指して1行ずつ教える。
// 話し手は女神。どの場面で何を教えるかは docs/teach_in_place.md。案内した記録は「知らせたこと」（notified の coach:…）に残す
import { DEFAULT_CONFIG } from './battle';
import type { Save } from './progress';
import type { Mood } from './goddess';

export type CoachId =
  | 'timer' | 'choices' | 'attack' | 'critical' | 'damage' | 'explain'
  | 'tacticsIntro' | 'intent' | 'preview' | 'tactics' | 'counter' | 'exhaust'
  | 'ramp' | 'rampReset';

/** 案内1つ：指す物（画面の要素の CSS セレクタ。無ければ画面のまん中に吹き出しだけ）・女神のひと言・表情 */
export type Coach = { target: string | null; text: string; mood: Mood };

export const COACH: Record<CoachId, Coach> = {
  timer: { target: '#timerBox', text: '左上の円が残り時間。なくなる前に答えてね', mood: 'point' },
  choices: { target: '#answers', text: '正しいと思う答えを押そう！', mood: 'smile' },
  attack: { target: '#enemyPlate', text: '正解するとバグに攻撃！ 速く答えるほど大ダメージ', mood: 'joy' },
  // クリティカルの決まりは数字まで言う（「速く」だけでは、強敵の「クリティカルでないと半減」に勝つ方法が分からなかった。23回目のプレイテスト）
  critical: { target: '#messageBody', text: `時間の${DEFAULT_CONFIG.criticalRatio * 10}割までに正解で<b>クリティカル</b>！ ダメージ${DEFAULT_CONFIG.criticalMultiplier}倍`, mood: 'joy' },
  damage: { target: '#hpBox', text: 'まちがえると攻撃を食らうよ。HPが0で倒れちゃう', mood: 'worry' },
  explain: { target: '#messageBody', text: '答えたあとは解説と出典。まちがえた問題こそ読もう', mood: 'explain' },
  tacticsIntro: { target: null, text: 'ここからはバグも反撃してくるの。……ワタシがそう作っちゃったから', mood: 'teehee' },
  // 札は敵の上ではなく、時計の下の左上にある（28回目）
  intent: { target: '#intent', text: '左上の札は、敵の次の行動の<b>予告</b>', mood: 'point' },
  preview: { target: '#messageBody', text: '次の問題の難しさと答え方。問題文は作戦を選んでから', mood: 'explain' },
  tactics: { target: '#answers', text: '自信があれば<b>攻める</b>、なければ<b>守る</b>', mood: 'point' },
  counter: { target: '#hpBox', text: '倒しきれないと、正解しても反撃が来るの', mood: 'worry' },
  exhaust: { target: '#hpBox', text: '正解のターンの反撃で力尽きたら、拾った物は持ち帰れるよ', mood: 'sincere' },
  // 決まり（3問連続・正解でHP回復）は、指している札の文に書いてあるので、ここでは言い直さない（4人が「同じことを2回読む」と言った。28回目）
  ramp: { target: '#messageBody', text: '<b>難問</b>の札が出たよ。ここが踏んばりどころ！', mood: 'point' },
  rampReset: { target: '#messageBody', text: 'まちがえると、連続正解は0に戻っちゃう', mood: 'worry' },
};

/** 案内を出す場面と、その場面で出す順 */
const SCENES = {
  /** 問題が出たとき（時計を動かす前） */
  ask: ['timer', 'choices'],
  /** 答えたあと（解説が出たとき） */
  correct: ['attack', 'explain'],
  wrong: ['damage', 'explain'],
  /** 作戦を選ぶ前（予告してくる敵との戦い） */
  tactic: ['tacticsIntro', 'intent', 'preview', 'tactics'],
  /** 難問の札が出たとき（作戦を選ぶ前） */
  ramp: ['ramp'],
  /** 難問をまちがえたあと */
  rampMiss: ['rampReset'],
  /** 初めてクリティカルが出たあと */
  critical: ['critical'],
  /** 正解したのに反撃を受けたあと */
  counter: ['counter'],
  /** 正解のターンの反撃で力尽きたあと */
  exhausted: ['exhaust'],
} as const satisfies Record<string, readonly CoachId[]>;
export type CoachScene = keyof typeof SCENES;

/** 前の作りの講座で話したこと（講座を受けた記録があれば、案内は済んだことにする） */
const LEGACY: Record<string, readonly CoachId[]> = {
  'lesson:tactics': ['tacticsIntro', 'intent', 'preview', 'tactics', 'counter', 'exhaust'],
  'lesson:ramp': ['ramp', 'rampReset'],
};
const BASICS: readonly CoachId[] = ['timer', 'choices', 'attack', 'critical', 'damage', 'explain'];

const key = (id: CoachId) => `coach:${id}`;

function done(s: Save, id: CoachId): boolean {
  if (s.notified.includes(key(id))) return true;
  if (Object.entries(LEGACY).some(([k, ids]) => s.notified.includes(k) && ids.includes(id))) return true;
  // 前の作り（ギルドで戦い方の基本の窓を読んでから戦っていた）で依頼を済ませた人には、基本の案内は出さない。
  // 新しい作りで遊んでいる人は、適性検査で案内の記録がつくので、ここには当たらない
  const legacyPlayer = !s.notified.some(k => k.startsWith('coach:')) && s.clearedQuests.length > 0;
  return legacyPlayer && BASICS.includes(id);
}

/** その場面で、まだ案内していないもの（出す順） */
export const coachDue = (s: Save, scene: CoachScene): CoachId[] => SCENES[scene].filter(id => !done(s, id));

/** 案内した記録をつける（もう出さない） */
export function coachLearn(s: Save, ids: readonly CoachId[]): Save {
  const add = [...new Set(ids)].map(key).filter(k => !s.notified.includes(k));
  return add.length ? { ...s, notified: [...s.notified, ...add] } : s;
}

// ===== 遊び方の本（ギルド）：案内したものを、画面の絵（キャプチャ）＋2行で見返せる =====
// 絵は scripts/capture-howto.mjs が、ゲームを開いて案内の画面をそのまま撮る（public/assets/howto/）。画面を直したら撮り直す

export type HowtoPage = { id: string; title: string; coaches: readonly CoachId[]; image: string; lines: readonly string[] };

export const HOWTO: readonly HowtoPage[] = [
  { id: 'time', title: '残り時間と答え方', coaches: ['timer', 'choices'], image: 'howto/time.webp',
    lines: ['左上の円が残り時間', '正しいと思う答えを押す。数字のキーでも選べる'] },
  { id: 'attack', title: '攻撃とクリティカル', coaches: ['attack', 'critical'], image: 'howto/attack.webp',
    lines: ['正解するとバグに攻撃。HPを0にすれば勝ち', `時間の${DEFAULT_CONFIG.criticalRatio * 10}割までに正解でクリティカル（ダメージ${DEFAULT_CONFIG.criticalMultiplier}倍）`] },
  { id: 'damage', title: 'まちがいとHP', coaches: ['damage'], image: 'howto/damage.webp',
    lines: ['まちがい・時間切れで、バグの攻撃を食らう', 'HPが0で倒れる。拾った物も賞金もなくなる'] },
  { id: 'explain', title: '解説と出典', coaches: ['explain'], image: 'howto/explain.webp',
    lines: ['答えたあとは解説と出典が出る', '点線の用語は、押すと意味が出る'] },
  { id: 'tactics', title: '予告と作戦', coaches: ['intent', 'preview', 'tactics'], image: 'howto/tactics.webp',
    lines: ['左上の札は敵の次の行動の予告。次の問題の札も見える', '問題文の前に、守る・ふつう・攻めるを選ぶ'] },
  { id: 'counter', title: '反撃と力尽きて帰還', coaches: ['counter', 'exhaust'], image: 'howto/counter.webp',
    lines: ['倒しきれないと、正解しても反撃が来る', '正解のターンの反撃で力尽きたら、拾った物は持ち帰れる'] },
  { id: 'ramp', title: '連続正解と難問', coaches: ['ramp', 'rampReset'], image: 'howto/ramp.webp',
    lines: ['3問続けて正解すると難問。正解するとHPが回復', 'まちがえると連続正解は0に戻る'] },
];

/** 開いているページ（そのページの案内を1つでも済ませたもの） */
export const howtoOpen = (s: Save): string[] => HOWTO.filter(p => p.coaches.some(id => done(s, id))).map(p => p.id);
