// 戦いのルールの講座。基本はギルドの受付が最初の依頼の前に、応用は女神が、はじめて出会ったときに1回だけ話す
import { DEFAULT_CONFIG, RAMP_HEAL, type BattleConfig } from './battle';
import type { Save } from './progress';
import type { GoddessLine, Mood } from './goddess';

export type LessonId = 'tactics' | 'ramp';

export type Lesson = {
  /** 窓の見出し */
  title: string;
  /** 話す人のひと言 */
  line: string;
  /** 女神が話すときの表情（受付が話す基本には無い） */
  mood?: Mood;
  /** 覚えること（箇条書き） */
  points: string[];
};

/** 受付が最初の依頼の前に話す、戦い方の基本 */
export const BASICS: Lesson = {
  title: '戦い方の基本',
  line: '依頼の前に、戦い方の基本です。最初の依頼は、これだけ覚えておけば大丈夫。細かい技は、そのつど女神さまが教えてくださるそうですよ。',
  points: [
    // クリティカルの決まりは、数字まで書く（「速く」だけでは、強敵の「クリティカルでないと半減」に勝つ方法が分からなかった。23回目のプレイテスト）
    `問題に<b>正解</b>すると、バグに攻撃。制限時間の<b>${DEFAULT_CONFIG.criticalRatio * 10}割</b>までに正解すると<b>クリティカル</b>で、ダメージ<b>${DEFAULT_CONFIG.criticalMultiplier}倍</b>`,
    '<b>まちがい</b>・<b>時間切れ</b>で、バグの攻撃を食らう。HPが0で倒れる',
    '左上の円が<b>残り時間</b>。長い問題ほど時間も長い',
    '答えたあとは<b>解説と出典</b>が出る。まちがえた問題こそ読もう',
  ],
};

/** 女神が話す、戦いの応用 */
export const LESSONS: Record<LessonId, Lesson> = {
  tactics: {
    title: '予告と作戦',
    mood: 'teehee',
    line: 'ここからはバグも反撃してくるの。……ワタシがそう作っちゃったから。でも安心して、正解したターンの反撃で力尽きたときは、拾ったものを持ち帰れるようにしておいたよ！',
    points: [
      '敵の上の札は、次の行動の<b>予告</b>。大振りは反撃が痛い、せかすは時間が短い',
      // 作戦ごとの効き目は、戦闘中の作戦のボタンにいつも出ているので、ここでは3つあることだけ言う
      '問題文が出る前に、次の問題の<b>難しさ</b>と<b>答え方</b>の札を見て、<b>守る</b>・<b>ふつう</b>・<b>攻める</b>の3つの<b>作戦</b>から選ぶ',
      '正解しても、倒しきれないと<b>反撃</b>が来る。反撃でHPが尽きたら<b>力尽きて帰還</b>（拾ったものは持ち帰れる）。まちがい・時間切れで倒れると失う',
    ],
  },
  ramp: {
    title: '連続正解と難問',
    mood: 'explain',
    line: '連続で正解してると、バグも本気の問題を出してくるの。難しいけど、そのぶん力がつくはず！',
    points: [
      '正解が<b>3問</b>続くごとに、<b>難問</b>が1問来る',
      '難問は、詳しい人でも迷う問題や、当てはめ・計算が要る問題。常識だけでは解けない',
      `難問に正解すると、<b>HPが${RAMP_HEAL}回復</b>する`,
      'まちがえると連続正解は0に戻る。連戦の次の戦いへは持ちこす',
    ],
  },
};

const key = (id: LessonId) => `lesson:${id}`;
const learned = (s: Save, id: LessonId) => s.notified.includes(key(id));

/** 講座を受けた記録をつける（もう出さない） */
export function learn(s: Save, id: LessonId): Save {
  return learned(s, id) ? s : { ...s, notified: [...s.notified, key(id)] };
}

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

/** 戦いの前に出す講座：敵が予告どおりに動く戦いがはじめてなら、予告と作戦 */
export function lessonBefore(s: Save, c: BattleConfig): LessonId | null {
  return c.intents && !learned(s, 'tactics') ? 'tactics' : null;
}

/** 戦いのあとに出す講座：連続正解で難問がはじめて出たなら、難問の説明 */
export function lessonAfter(s: Save, ramped: number): LessonId | null {
  return ramped > 0 && !learned(s, 'ramp') ? 'ramp' : null;
}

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
 * 正解したターンの反撃で力尽きたときに持ち帰れることは、予告と作戦の講座（LESSONS.tactics）で話すので、ここでは言わない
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
