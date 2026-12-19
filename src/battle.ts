// 戦闘の進行（画面に依存しない純粋なロジック）
import type { Difficulty } from './difficulty';
import { shuffle } from './shared/rng';
import type { RelicSetId } from './relicSets';

/**
 * 問題に付ける図：字下げしたコード、または表。戦場（敵の絵のところ）と見直しの窓に出す。
 * コードを問題文の1行に詰めたり、表の記号を問題文で定義して選択肢で使ったりすると、読み返さないと答えられなかった（2026-12-08）
 */
export type Figure =
  | { kind: 'code'; lines: string[] }
  /** note は表の下の注（記号の意味など） */
  | { kind: 'table'; head: string[]; rows: string[][]; note?: string };

export type ChoiceQuestion = {
  id: string;
  /** 図（コード・表）。あれば戦場に出す */
  figure?: Figure;
  type: 'choice';
  text: string;
  choices: string[];
  answer: number;
  explain: string;
  source: string;
  /** 数えたり計算したりして答える問題。「せかす」を出さない（読む・考える時間に加えて計算の時間が要るため） */
  calc?: boolean;
};

export type OrderQuestion = {
  id: string;
  /** 図（コード・表）。あれば戦場に出す */
  figure?: Figure;
  type: 'order';
  text: string;
  /** 正しい順に並べた項目 */
  items: string[];
  explain: string;
  source: string;
};

export type MatchQuestion = {
  id: string;
  /** 図（コード・表）。あれば戦場に出す */
  figure?: Figure;
  type: 'match';
  text: string;
  /** 正しい組み合わせ（[左, 右]） */
  pairs: [string, string][];
  explain: string;
  source: string;
};

/** 「2つ選べ」：5つの選択肢から、正しいものを2つ選ぶ。2つとも合っていれば正解 */
export type MultiQuestion = {
  id: string;
  /** 図（コード・表）。あれば戦場に出す */
  figure?: Figure;
  type: 'multi';
  text: string;
  /** 5つの選択肢 */
  choices: string[];
  /** 正解の2つの添字（choices の添字） */
  answers: [number, number];
  explain: string;
  source: string;
};

export type Question = ChoiceQuestion | OrderQuestion | MatchQuestion | MultiQuestion;

export type Response =
  | { type: 'choice'; index: number }
  | { type: 'order'; sequence: string[] }
  | { type: 'match'; pairs: [string, string][] }
  | { type: 'multi'; indices: number[] };

export type BattleConfig = {
  playerMaxHp: number;
  enemyMaxHp: number;
  /** 間違えたとき・時間切れのときに受けるダメージ */
  enemyAttack: number;
  baseDamage: number;
  /** 制限時間（timeLimit）のこの割合以内に正解するとクリティカル */
  criticalRatio: number;
  criticalMultiplier: number;
  /** 2問目以降の連続正解1回ごとに足すダメージ */
  comboBonus: number;
  comboBonusMax: number;
  /** 考える時間（秒）。4択・○×・「2つ選べ」は1問、並べ替えは項目1つ、組み合わせは1組あたり。制限時間は、これに問題文と選択肢を読む時間を足したもの */
  timeLimit: { choice: number; order: number; match: number; multi: number };
  pointsPerCorrect: number;
  clearBonus: number;
  /** 昇格試験：決まった問題数に答えたら、合格ライン以上の正解で合格。HPは減らず、貢献度ももらえない */
  exam?: { questions: number; pass: number };
  /** 手配書の討伐：1問だけ答え、正解なら勝ち・まちがいなら負けで終える */
  oneShot?: boolean;
  /** 敵が次の行動を予告する（試験・手配書では使わない。使わなければ、いつもふつうの攻撃） */
  intents?: boolean;
  /** ボスだけのルール */
  rule?: BossRule;
  /**
   * 最後のルートコーズの第2形態：HPが尽きると一度だけ、HP hp で起き上がり（プレイヤーは heal 回復）、
   * そのあとは1問ごとに rules のルールを順に使う（地域のルートコーズの技。34回目のプレイテストで「ラスボスが軽い」）。attack は第2形態の攻撃力
   */
  phase2?: {
    hp: number; heal: number; rules: BossRule[]; attack?: number;
    /** 第2形態で「攻める」を選んだとき、正解しても受ける反撃をさらに何倍にするか */
    attackCounter?: number;
  };
  /** 誓約：出発前にプレイヤーが自分で足した危険 */
  vows?: VowId[];
  /** 地下迷宮の遺物（その潜りのあいだだけ効く）。assertion は前の階までに正解した数 */
  relics?: {
    harness?: boolean; assertion?: number; log?: boolean; lamp?: boolean; mock?: boolean; smoke?: boolean; budget?: boolean; deathmarch?: boolean;
    canary?: boolean; ci?: boolean; gate?: boolean; rca?: boolean; pyramid?: boolean;
    /** そろった遺物の組（relicSets.ts） */
    sets?: RelicSetId[];
  };
  /** 地下迷宮のイベント「本番環境の罠」：敵の予告が見えない（そのかわり、その階の賞金が2倍） */
  trap?: boolean;
  /** どの問題も制限時間をこの秒数のばす（地下迷宮のイベント「フレーキーなテスト」を隔離した階） */
  extraTime?: number;
  /**
   * 決着の一問（言い負かす問題）。あれば、HPが0になる一撃を受けても敵は言い張って HP1 で踏みとどまり、
   * 次にこの問題を順に1つ出す。正解すると倒れ、まちがえると敵は finisherRegain（無ければ FINISHER_REGAIN）だけ戻ってふつうの問題に戻る（2026-12-12）
   */
  finisher?: Question[];
  /**
   * 言い負かす問題をまちがえたときに戻すHPの割合（無ければ FINISHER_REGAIN）。最後のルートコーズは0で、HP1 のまま
   * （負けると最初からなので。63回目のプレイテストで、0.8% まで削って外し、2割戻されて負けた）
   */
  finisherRegain?: number;
};

/** 言い負かす問題をまちがえたときに、敵が言い張って戻すHP（最大HPに対する割合） */
export const FINISHER_REGAIN = 0.2;

/** 遺物「ログ」：まちがえた次の問題で、のばす制限時間（秒） */
export const LOG_EXTRA_SECONDS = 5;

// ===== 作戦：問題文を見てから、選択肢が出る前に選ぶ。自信があれば攻め、なければ守る =====
export type Tactic = 'guard' | 'normal' | 'attack';
// deal は与えるダメージ、take はまちがえたときに受けるダメージ、counter は正解したターンの反撃にかける倍率
export const TACTICS: Record<Tactic, { name: string; note: string; deal: number; take: number; counter: number }> = {
  guard: { name: '守る', note: '攻撃3/4・反撃もミスも半分', deal: 0.75, take: 0.5, counter: 0.5 },
  normal: { name: 'ふつう', note: 'いつもどおり', deal: 1, take: 1, counter: 1 },
  attack: { name: '攻める', note: '与えるダメージ2倍・反撃もミスも2倍', deal: 2, take: 2, counter: 2 },
};
export const TACTIC_IDS: Tactic[] = ['guard', 'normal', 'attack'];

// ===== 敵の予告：問題ごとに、敵が次に何をするかを先に見せる =====
// 敵は毎ターン予告どおりに動く。正解すると先にこちらが攻撃し、敵が倒れなければ反撃（counter）が来る。
// まちがえたときは、攻撃力 × take のダメージを受ける
export type IntentId = 'strike' | 'heavy' | 'rush' | 'guard';
export const INTENTS: Record<IntentId, { name: string; note: string; deal: number; take: number; counter: number; time: number; weight: number }> = {
  strike: { name: 'ふつうの攻撃', note: '正解しても敵が少し反撃', deal: 1, take: 1, counter: 0.2, time: 1, weight: 50 },
  heavy: { name: '大振り', note: '正解しても敵が反撃。まちがえると食らうダメージ2倍', deal: 1, take: 2, counter: 0.5, time: 1, weight: 20 },
  rush: { name: 'せかす', note: '時間が6割。正解しても敵が少し反撃', deal: 1, take: 1, counter: 0.2, time: 0.6, weight: 15 },
  guard: { name: '身構える', note: '敵へのダメージ半分。正解なら敵は反撃しない', deal: 0.5, take: 1, counter: 0, time: 1, weight: 15 },
};
const INTENT_IDS = Object.keys(INTENTS) as IntentId[];

/** 予告を1つ選ぶ（出やすさの重みつき）。without の予告は選ばない */
export function pickIntent(rng: () => number, without: IntentId[] = []): IntentId {
  const ids = INTENT_IDS.filter(id => !without.includes(id));
  let r = rng() * ids.reduce((n, id) => n + INTENTS[id].weight, 0);
  for (const id of ids) {
    if (r < INTENTS[id].weight) return id;
    r -= INTENTS[id].weight;
  }
  return ids[ids.length - 1];
}

// ===== ボスのルール：ボスの名前に合わせた、そのボスだけの決まり。戦う前に女神が教える =====
export type BossRule = 'revive' | 'hidden' | 'blind' | 'hurry' | 'regen' | 'velocity' | 'liar' | 'armor' | 'echo' | 'enrage';
export const BOSS_RULES: Record<BossRule, { tag: string; line: string }> = {
  revive: { tag: '一度だけ起き上がる', line: 'そいつは倒しても1回だけ「直りました！」って起き上がってくるよ！ 本当に直ったか、最後まで確認してね！' },
  hidden: { tag: '予告が見えない', line: 'そいつの次の行動は、そいつの頭の中にしか無いの！ 予告が見えないから、作戦は読みで選んでね！' },
  blind: { tag: '次の問題の札が見えない', line: 'そいつの前だと、何を元にするか分からないまま動くことになるよ！ 次の問題の難しさも答え方も見えないまま、作戦を決めなきゃいけないの！' },
  hurry: { tag: '制限時間が6割', line: 'そいつの前だと、何をするにも時間が足りないよ！ 制限時間はいつもの6割だから、急いでね！' },
  regen: { tag: 'まちがえると敵が回復', line: 'そいつは、まちがえるたびに自動で直ってHPが回復しちゃうよ！ まちがえないのが一番、自信がなければ守ってね！' },
  velocity: { tag: '正解が続くと時間が短い', line: 'そいつは「もっと速く！」って急かしてくるよ！ 続けて正解するほど制限時間が短くなるけど、まちがえると元に戻るからね！' },
  liar: { tag: '予告がときどきウソ', line: 'そいつの予告は、ときどきウソなの！ AIの言うことと同じで、うのみにしちゃダメだよ！' },
  armor: { tag: 'クリティカルでないと半減', line: 'そいつは硬くて、ふつうに答えてもダメージが半分しか通らないよ！ 制限時間の4割より早く正解すればクリティカルで、全部通るよ！' },
  echo: { tag: 'まちがえた問題をまた聞く', line: 'そいつは、言葉がそろうまで同じことを聞き返してくるよ！ まちがえた問題は少しあとにもう一度出るから、次こそ正解してね！' },
  enrage: { tag: 'HP半分で毎回大振り', line: 'そいつはHPが半分を切ると本気を出して、毎回大振りしてくるよ！ そこからは守りも考えてね！' },
};
// ===== 誓約：慣れた人が出発前に自分で選ぶ危険。1つ足すごとに賞金が増える（貢献度は増えない） =====
export type VowId = 'quick' | 'dark' | 'blind' | 'pain' | 'tough';
/**
 * short は戦闘の札に出す短い名前。note は誓約を選ぶボタンの下に出す数字（名前で分かるものは書かない。
 * 名前と同じことを言い直していた。docs/usability.md の「説明の入れすぎの見直し」、2026-12-08）
 */
export const VOWS: Record<VowId, { name: string; short: string; note: string }> = {
  quick: { name: '時間が短い', short: '時短', note: '時間 ×0.7' },
  dark: { name: '予告が見えない', short: '予告なし', note: '' },
  blind: { name: '札が見えない', short: '札なし', note: '' },
  pain: { name: '痛手', short: '痛手', note: 'ダメージ ×1.5' },
  tough: { name: '敵が硬い', short: '敵HP増', note: '敵HP ×1.5' },
};
export const VOW_IDS = Object.keys(VOWS) as VowId[];
/** ボスのルールと同じ誓約。重ねても何も変わらない（時間が6割のボスに「時間が短い」の0.7倍を重ねても、強いほうの6割のまま） */
const VOW_SAME_AS_RULE: Partial<Record<VowId, BossRule>> = { dark: 'hidden', blind: 'blind', quick: 'hurry' };
/**
 * その相手との戦いで効く誓約（ボスのルールと同じ誓約を除く）。ボスの賞金の倍率と、誓約のカードの数はこれで数える。
 * 同じルールのボスの前では誓約がタダになり、スナップショットでボスから出発すると、危険が増えないまま報酬だけ取れた（41回目のプレイテスト）
 */
export const bitingVows = (vows: readonly VowId[] = [], rule?: BossRule): VowId[] => vows.filter(v => !rule || VOW_SAME_AS_RULE[v] !== rule);
const hasVow = (c: BattleConfig, v: VowId) => c.vows?.includes(v) ?? false;
/** 作戦を選ぶときに、次の問題の札（難しさ・答え方）も伏せる戦いか（ボスのルールか、誓約）。作戦はいつも問題文の前に選ぶ */
export const hidesPreview = (c: BattleConfig, rule = c.rule) => rule === 'blind' || hasVow(c, 'blind');
/** 受けるダメージの倍率（誓約「痛手」） */
const takeRate = (c: BattleConfig) => (hasVow(c, 'pain') ? 1.5 : 1);
/** 誓約「時間が短い」の制限時間の倍率・「敵が硬い」の敵のHPの倍率 */
const QUICK_RATIO = 0.7;
const TOUGH_RATIO = 1.5;

/** 起き上がるときのHP（最大HPに対する割合） */
const REVIVE_RATIO = 0.4;
/** まちがえたときにボスが回復するHP */
const REGEN_HP = 12;
/** 予告がウソになる割合 */
const LIE_RATIO = 0.35;
/** 制限時間が6割のボスの、時間の割合（予告の「せかす」の割合は INTENTS.rush.time） */
const HURRY_RATIO = 0.6;
// 「ベロシティを上げろ」：この戦いで続けて正解した数だけ、考える時間を1割ずつ縮める（6割まで）。まちがえると元に戻る。
// よく正解する人ほどきつく、まちがえやすい人にはふつうの戦いに近い（2026-12-19、ユーザー。前の「2問続けて正解でダメージ」は正答率の低い人ほどきつかった）
const VELOCITY_STEP = 0.1;
const VELOCITY_FLOOR = 0.6;
export const velocityRatio = (combo: number) => Math.max(VELOCITY_FLOOR, Math.round((1 - VELOCITY_STEP * combo) * 10) / 10);
/**
 * 本当の制限時間は、ふつうの時間（読む時間＋考える時間）の何倍か。読むのが遅い人・操作に手間取る人も、
 * 答えが分かっていれば間に合うように延ばす。せかす・時間の誓約・急ぐボスは、ふつうの時間の考える時間を縮める
 */
export const GRACE_RATIO = 1.5;
/** 読む速さ（1秒に読む文字数）。制限時間には、問題文と選択肢を読む時間を足す */
export const READ_CPS = 8;
/** 考える時間（秒）。並べ替え・組み合わせは、選んで動かす手間があるので項目の数に比例させる */
export function thinkSeconds(q: Question, c: BattleConfig): number {
  if (q.type === 'order') return q.items.length * c.timeLimit.order;
  if (q.type === 'match') return q.pairs.length * c.timeLimit.match;
  if (q.type === 'multi') return c.timeLimit.multi;
  return c.timeLimit.choice;
}

/** 図の中の字（読む時間に入れる） */
export const figureText = (f?: Figure): string =>
  !f ? '' : f.kind === 'code' ? f.lines.join('') : [...f.head, ...f.rows.flat(), f.note ?? ''].join('');

/** 問題文と選択肢（並べ替えの項目・組み合わせの左右）を読むのにかかる秒数 */
export function readSeconds(q: Question): number {
  const shown = q.type === 'choice' || q.type === 'multi' ? q.choices : q.type === 'order' ? q.items : q.pairs.flat();
  return (q.text.length + shown.join('').length + figureText(q.figure).length) / READ_CPS;
}

/**
 * 遺物「アサーション」の上乗せの上限。深い迷宮（50階）で上限なく増え、深い主ほど早く倒れていた（試算。scripts/abyss-sim.ts）。
 * 10階の迷宮ではめったに届かない（試算の踏破は 不慣れ14%→15%、ほかは変わらない）
 */
export const ASSERTION_MAX = 20;
/** いまのアサーションの上乗せ（前の階までの数＋この戦いで正解した数。上限まで）。持っていなければ null */
export const assertionBonus = (before: number | undefined, correctCount: number): number | null =>
  before === undefined ? null : Math.min(ASSERTION_MAX, before + correctCount);

export const DEFAULT_CONFIG: BattleConfig = {
  playerMaxHp: 100,
  enemyMaxHp: 60,
  enemyAttack: 25,
  baseDamage: 10,
  criticalRatio: 0.4,
  criticalMultiplier: 1.5,
  comboBonus: 2,
  comboBonusMax: 8,
  timeLimit: { choice: 10, order: 4, match: 5, multi: 15 },
  pointsPerCorrect: 10,
  clearBonus: 30,
};

export type PresentedQuestion = {
  question: Question;
  /** 選択肢を表示する順（元の choices の添字） */
  choiceOrder: number[];
  /** 並べ替え問題で最初に並べて見せる順 */
  orderItems: string[];
  /** 組み合わせ問題で左・右に並べて見せる順 */
  matchLeft: string[];
  matchRight: string[];
  /** ふつうの時間（秒）。せかす・時間の誓約・急ぐボスはここを縮める */
  paceLimit: number;
  /** 本当の制限時間（秒）。ふつうの時間の GRACE_RATIO 倍で、過ぎると時間切れ。クリティカルはこの criticalRatio 以内 */
  timeLimit: number;
  /** 敵の本当の行動 */
  intent: IntentId;
  /** 連続正解が続いたので、Kレベルの高い問題を先に出した */
  ramped?: boolean;
  /** 画面に出す予告（ウソのこともある。unknown は見えない） */
  shownIntent: IntentId | 'unknown';
  /** 遺物「ログ」で制限時間がのびた */
  extended?: boolean;
  /** 前の問題をまちがえた（時間切れも）。遺物「ルートコーズ分析」と組「障害対応」が効く */
  afterMiss?: boolean;
  /** 遺物「モニタリングの灯」が、伏せられるはずの予告を見せた */
  revealed?: boolean;
  /** 第2形態で、この問題に使っているルール（無ければ config.rule） */
  rule?: BossRule;
  /** 決着の一問（言い負かす問題）。作戦は選ばず、予告はふつうの攻撃 */
  finisher?: boolean;
};

export type AnswerResult = {
  correct: boolean;
  timedOut: boolean;
  critical: boolean;
  /** この戦いでの連続正解（ダメージのボーナスに使う。画面には出さない） */
  combo: number;
  /** 前の戦いから持ちこした分を含めた連続正解（画面に出す数） */
  streak: number;
  damageToEnemy: number;
  damageToPlayer: number;
  /** 「ベロシティを上げろ」で、次の問題の考える時間が縮んだ（縮んだあとの割合） */
  hastened?: number;
  /** 「ベロシティを上げろ」で、まちがえて考える時間が元に戻った */
  paceReset?: boolean;
  /** ボスが一度だけ起き上がった */
  revived?: boolean;
  /** 最後のルートコーズが第2形態になった。数はそのときにプレイヤーが回復したHP（満タンなら0） */
  awakened?: boolean;
  awakeHeal?: number;
  /** まちがえたのでボスが回復した量 */
  regen?: number;
  /** 予告がウソだった */
  lied?: boolean;
  /** まちがえた問題を、少しあとにもう一度出す（聞き返すボス） */
  echo?: boolean;
  /** 正解したターンの反撃でHPが尽きた（まちがえて倒れたのではなく、力尽きた） */
  exhausted?: boolean;
  /** 背水で守っていて、HPが尽きるダメージを受けたが、HP1で踏みとどまった */
  heldOn?: boolean;
  /** 難問に正解して回復したHP（満タンなら付けない） */
  healed?: number;
  /** 遺物「テストハーネス」が反撃を止めた */
  harnessed?: boolean;
  /** 遺物「アサーション」で増えたダメージ */
  assertion?: number;
  /** 遺物「カナリアリリース」が、まちがえたときのダメージを半分にした */
  canary?: boolean;
  /** 遺物「継続的インテグレーション」で回復したHP（満タンなら付けない） */
  ci?: number;
  /** 遺物「品質ゲート」が、倒れる一撃を HP1 で止めた */
  gated?: boolean;
  /** 遺物「ルートコーズ分析」で、与えるダメージが2倍になった */
  rca?: boolean;
  /** 遺物の組「障害対応」で回復したHP（満タンなら付けない） */
  incident?: number;
  /** HPが0になる一撃だったが、敵が言い張って HP1 で踏みとどまった（次は言い負かす問題） */
  stood?: boolean;
  /** 言い負かす問題に正解して、敵を倒した */
  finished?: boolean;
  /** 言い負かす問題をまちがえたので、敵が言い張って戻したHP */
  insisted?: number;
};

export type BattlePhase = 'question' | 'feedback' | 'won' | 'lost';

export type BattleState = {
  config: BattleConfig;
  phase: BattlePhase;
  playerHp: number;
  enemyHp: number;
  combo: number;
  maxCombo: number;
  /** この戦いで届いた連続正解のいちばん大きい数（前の戦いから持ちこした分を含める） */
  maxStreak: number;
  /** 遺物「品質ゲート」をこの戦いで使った（潜りで1回だけ。迷宮の側が覚えて、次の階からは渡さない） */
  gated?: boolean;
  correctCount: number;
  answeredCount: number;
  pool: Question[];
  queue: Question[];
  current: PresentedQuestion;
  lastResult: AnswerResult | null;
  /** いまの問題の作戦 */
  tactic: Tactic;
  /** いまの問題で道具「背水」を使ったか（守るとHP1で踏みとどまり、攻めると与えるダメージ3倍。次の問題で切れる） */
  lastStand?: boolean;
  /** 連続正解の数（戦いをまたいで持ちこせる。まちがえると0） */
  streak: number;
  /** 問題の難しさ。渡されていれば、連続正解に合わせて難しい問題を先に出す */
  difficultyOf?: (id: string) => Difficulty;
  /** 前に正解したことのある問題か。難問は、まだ解けていない問題を先に選ぶ */
  solved?: (id: string) => boolean;
  /** 同じ連戦ですでに出した問題（難問として前へ出さない） */
  asked?: readonly string[];
  /** 難問を前へ出すとき、山の先頭の何問から探すか（迷宮は、近すぎる問題の間を空けて並べた先頭から。省くと山の全体） */
  rampWindow?: number;
  /** ボスがもう起き上がったか */
  revived: boolean;
  /** 第2形態になったときの答えた数（第2形態でなければ無い）。ルールの順はここから数える */
  awakenAt?: number;
  /** これまでに出した言い負かす問題の数（次に出すのは config.finisher のこの番目。使い切ったら最初から） */
  finishers?: number;
  rng: () => number;
};

const isOxChoices = (choices: string[]) => choices.length === 2 && choices[0] === '○' && choices[1] === '×';

/** ○×で答える問題か */
export const isOxQuestion = (question: Question): boolean =>
  question.type === 'choice' && isOxChoices(question.choices);

/** 次の問題の予告を決める。enemyHp は出題するときの敵のHP（HPが半分を切ると本気を出すボスのため） */
function decideIntent(config: BattleConfig, enemyHp: number, rng: () => number, question: Question, rule = config.rule): Pick<PresentedQuestion, 'intent' | 'shownIntent' | 'revealed'> {
  if (!config.intents) return { intent: 'strike', shownIntent: 'strike' };
  if (rule === 'enrage' && enemyHp * 2 <= config.enemyMaxHp) return { intent: 'heavy', shownIntent: 'heavy' };
  // 急ぐボスと「ベロシティを上げろ」は、ボスの決まりで時間が縮むので「せかす」を重ねない。計算問題にも出さない
  const noRush = rule === 'hurry' || rule === 'velocity' || (question.type === 'choice' && question.calc);
  const intent = pickIntent(rng, noRush ? ['rush'] : []);
  // 自分で立てた誓約「予告が見えない」は、遺物「モニタリングの灯」でも見えない（灯で消せると、難しさは戻るのに賞金の倍率だけ残っていた。22回目のプレイテスト）
  if (hasVow(config, 'dark')) return { intent, shownIntent: 'unknown' };
  // 予告を伏せる（予告の見えないボス・本番環境の罠）。遺物「モニタリングの灯」を持っていれば見える
  if (rule === 'hidden' || config.trap) {
    return config.relics?.lamp ? { intent, shownIntent: intent, revealed: true } : { intent, shownIntent: 'unknown' };
  }
  if (rule === 'liar' && rng() < LIE_RATIO) return { intent, shownIntent: pickIntent(rng, [intent]) };
  return { intent, shownIntent: intent };
}


/**
 * 時間切れのときに、途中まで入れた答え（解説で「あなたの答え」として見せるため）。
 * 何も入れていない・4択と○×（押す前に切れる）なら null。multi は「2つ選べ」で選びかけた選択肢の添字。
 * 組み合わせを途中まで正しく入れていたのに、時間切れの画面に正解しか出ず、合っていたか分からなかったため（16回目のプレイテスト）
 */
export function partialResponse(question: Question, picked: string[], links: [string, string][], multi: number[] = []): Response | null {
  if (question.type === 'order' && picked.length) return { type: 'order', sequence: picked.slice() };
  if (question.type === 'match' && links.length) return { type: 'match', pairs: links.map(([l, r]) => [l, r]) };
  if (question.type === 'multi' && multi.length) return { type: 'multi', indices: multi.slice() };
  return null;
}

/** phaseRule：第2形態で、この問題に使うルール。combo：この戦いで続けて正解した数（「ベロシティを上げろ」が使う） */
function present(question: Question, config: BattleConfig, rng: () => number, enemyHp: number, phaseRule?: BossRule, combo = 0): PresentedQuestion {
  const rule = phaseRule ?? config.rule;
  const { intent, shownIntent, revealed } = decideIntent(config, enemyHp, rng, question, rule);
  // 制限時間は読む時間＋考える時間。せかす・急ぐボス・時間の誓約で縮めるのは考える時間だけで、重なっても強いほうだけかける
  // 呪いの遺物「デスマーチ」は、それとは別にいつも8割にする（遺物の損なので、ほかの縮みとも重ねる）
  const ratio = Math.min(INTENTS[intent].time, rule === 'hurry' ? HURRY_RATIO : 1, rule === 'velocity' ? velocityRatio(combo) : 1, hasVow(config, 'quick') ? QUICK_RATIO : 1) * (config.relics?.deathmarch ? (config.relics.sets?.includes('blaze') ? BLAZE_TIME : DEATHMARCH_TIME) : 1);
  // 作戦は問題文の前に選び、時計は問題文が出てから動くので、作戦を選ぶ時間は足さない
  const paceLimit = Math.ceil(readSeconds(question) + thinkSeconds(question, config) * ratio);
  const timeLimit = Math.ceil(paceLimit * GRACE_RATIO) + (config.extraTime ?? 0);
  const base = { question, choiceOrder: [], orderItems: [], matchLeft: [], matchRight: [], intent, shownIntent, paceLimit, ...(revealed ? { revealed } : {}), ...(phaseRule ? { rule: phaseRule } : {}) };
  if (question.type === 'order') {
    const items = shuffle(question.items, rng);
    // たまたま正しい順になったら、1つずらして答えが見えないようにする
    if (items.every((item, i) => item === question.items[i])) items.push(items.shift()!);
    return { ...base, orderItems: items, timeLimit };
  }
  if (question.type === 'match') {
    const left = shuffle(question.pairs.map(([l]) => l), rng);
    const right = shuffle(question.pairs.map(([, r]) => r), rng);
    // 右側が左の正解とそろった並びになったら、1つずらして答えが見えないようにする
    const answerOrder = left.map(l => question.pairs.find(([x]) => x === l)![1]);
    if (right.every((r, i) => r === answerOrder[i])) right.push(right.shift()!);
    return { ...base, matchLeft: left, matchRight: right, timeLimit };
  }
  const indices = question.choices.map((_, i) => i);
  return {
    ...base,
    // ○×は並びを固定する。それ以外は正解の位置が偏らないよう混ぜる
    choiceOrder: isOxChoices(question.choices) ? indices : shuffle(indices, rng),
    timeLimit,
  };
}

/**
 * 難問を出すか：3問続けて正解するごと。毎問出すと、難問の少ない地域ではすぐ使い切って周回のたびに同じ難問になるため
 */
const rampDue = (streak: number) => streak > 0 && streak % 3 === 0;

/** 難問として先に出す難しさの順（「難しい」が無ければ「ふつう」。「易しい」は出さない） */
const RAMP_ORDER: readonly Difficulty[] = ['hard', 'normal'];

/** 難問を選ぶのに使うもの */
type RampPick = { difficultyOf?: (id: string) => Difficulty; solved?: (id: string) => boolean; asked?: readonly string[]; window?: number };

/**
 * 連続正解が続いていれば、山の中から難しい問題を先頭へ出す。
 * まだ解けていない問題（「難しい」→「ふつう」）を先に、なければ前に正解した問題（「難しい」→「ふつう」）。
 * 難問の少ない地域で、周回のたびに同じ難問が出て答え合わせになっていたため（15回目のプレイテスト）。
 * ○×と、同じ連戦ですでに出した問題（asked）は選ばない。見つからなければ並びは変えない。ramped は、難しい問題を先に出したか
 */
function rampUp(queue: Question[], streak: number, { difficultyOf, solved, asked = [], window }: RampPick): { queue: Question[]; ramped: boolean } {
  if (!difficultyOf || !rampDue(streak)) return { queue, ramped: false };
  // 迷宮は、近すぎる問題の間を空けて並べた先頭（window 問）からだけ探す（山の奥から前へ出すと、並べた間が崩れ、同じ節の2問が続いた。48回目のプレイテスト）
  const reach = window ?? queue.length;
  // 迷宮では「難しい」だけを難問にする（範囲に無いと「ふつう」に難問の札を付け、CTFL の基礎問題が難問に見えた。49回目のプレイテスト）
  const order = window ? (['hard'] as const) : RAMP_ORDER;
  for (const done of [false, true]) {
    for (const d of order) {
      const i = queue.slice(0, reach).findIndex(q => difficultyOf(q.id) === d && !!solved?.(q.id) === done && !isOxQuestion(q) && !asked.includes(q.id));
      if (i >= 0) return { queue: [queue[i], ...queue.slice(0, i), ...queue.slice(i + 1)], ramped: true };
    }
  }
  return { queue, ramped: false };
}

function drawNext(pool: Question[], queue: Question[], lastId: string | null, rng: () => number, streak = 0, pick: RampPick = {}) {
  let next = queue;
  if (next.length === 0) {
    next = shuffle(pool, rng);
    // 山を作り直したとき、直前と同じ問題が続かないようにする
    if (next.length > 1 && next[0].id === lastId) next.push(next.shift()!);
  }
  const up = rampUp(next, streak, pick);
  return { question: up.queue[0], queue: up.queue.slice(1), ramped: up.ramped };
}

/**
 * keepOrder：最初の一巡は渡した順に出す（まだ答えていない問題を先に出すため）。二巡目からは混ぜる。
 * playerHp：始めるときのHP（前のクエストで減ったまま持ち越す）。省略すると満タン
 * streak：前の戦いから持ちこす連続正解の数。difficultyOf：問題の難しさ（渡すと、連続正解に合わせて難しい問題を先に出す）
 * solved：前に正解したことのある問題か（難問は、まだ解けていない問題を先に選ぶ）
 * asked：同じ連戦ですでに出した問題（難問として前へ出さない）
 * fixedFirst：1問目は渡した順の先頭をそのまま出し、難問に差し替えない（草原の1周目で、新しい答え方を1問目に出すため）
 * rampWindow：難問を前へ出すとき、山の先頭の何問から探すか（迷宮。省くと山の全体）
 */
export function createBattle(
  questions: Question[],
  config: BattleConfig = DEFAULT_CONFIG,
  rng: () => number = Math.random,
  { keepOrder = false, playerHp, streak = 0, difficultyOf, solved, asked, fixedFirst = false, rampWindow }: { keepOrder?: boolean; playerHp?: number; streak?: number; difficultyOf?: (id: string) => Difficulty; solved?: (id: string) => boolean; asked?: readonly string[]; fixedFirst?: boolean; rampWindow?: number } = {},
): BattleState {
  if (questions.length === 0) throw new Error('問題が1問もありません');
  // 誓約「敵が硬い」は、敵の最大HPそのものを増やす（回復・起き上がりの上限も同じ値を使うため）
  if (hasVow(config, 'tough')) config = { ...config, enemyMaxHp: Math.round(config.enemyMaxHp * TOUGH_RATIO) };
  const pick = fixedFirst ? {} : { difficultyOf, solved, asked, window: rampWindow };
  const { question, queue, ramped } = keepOrder ? drawNext(questions, questions, null, rng, streak, pick) : drawNext(questions, [], null, rng, streak, pick);
  return {
    config,
    phase: 'question',
    playerHp: Math.min(playerHp ?? config.playerMaxHp, config.playerMaxHp),
    enemyHp: config.enemyMaxHp,
    combo: 0,
    maxCombo: 0,
    maxStreak: 0,
    correctCount: 0,
    answeredCount: 0,
    pool: questions,
    queue,
    current: { ...present(question, config, rng, config.enemyMaxHp), ...(ramped ? { ramped } : {}) },
    lastResult: null,
    tactic: 'normal',
    streak,
    difficultyOf,
    solved,
    ...(asked?.length ? { asked } : {}),
    ...(rampWindow ? { rampWindow } : {}),
    revived: false,
    rng,
  };
}

/** 「2つ選べ」で、選んだもののうち正解だった数（同じ選択肢は1つと数える） */
export const multiHits = (question: Question, indices: number[]): number =>
  question.type === 'multi' ? new Set(indices).size - new Set(indices.filter(i => !question.answers.includes(i))).size : 0;

export function isCorrect(question: Question, response: Response): boolean {
  if (question.type === 'choice' && response.type === 'choice') return response.index === question.answer;
  // 「2つ選べ」：ちょうど2つ選び、2つとも正解。1つだけ合っていても不正解
  if (question.type === 'multi' && response.type === 'multi') {
    return response.indices.length === 2 && new Set(response.indices).size === 2 && multiHits(question, response.indices) === 2;
  }
  if (question.type === 'order' && response.type === 'order') {
    return response.sequence.length === question.items.length && response.sequence.every((item, i) => item === question.items[i]);
  }
  if (question.type === 'match' && response.type === 'match') {
    const given = new Map(response.pairs);
    // 結び残しや、同じ項目の二重の結びは不正解
    if (response.pairs.length !== question.pairs.length || given.size !== question.pairs.length) return false;
    return question.pairs.every(([l, r]) => given.get(l) === r);
  }
  return false;
}

function resolve(state: BattleState, correct: boolean, timedOut: boolean, elapsedSec: number): BattleState {
  const c = state.config;
  // この問題で効いているボスのルール（第2形態は問題ごとに替わる）
  const rule = ruleOf(state);
  const shown = state.current.shownIntent;
  const lied = shown !== 'unknown' && shown !== state.current.intent;
  if (!correct) {
    // 時間切れも、まちがえたときと同じく作戦の「ミス −N」を受ける（作戦のボタンの数字どおり。
    // 前は時間切れに作戦を効かせず、守るの「ミス −5」を見ていた人が −10 を受けて驚いた。55回目のプレイテスト）
    const { damage: damageToPlayer, heldOn, gated } = holdOn(state, c.exam ? 0 : damageOf(state, state.tactic, state.current.intent).miss);
    const canary = canaryOn(state) && damageToPlayer > 0;
    // まちがえると自動で直って回復するボス
    const regen = rule === 'regen' && state.enemyHp > 0 ? Math.min(REGEN_HP, c.enemyMaxHp - state.enemyHp) : 0;
    // 聞き返すボス：まちがえた問題を、1問はさんでもう一度出す（山が空なら、作り直した山に入れる）。
    // 言い負かす問題は聞き返さない（ふつうの問題の山に入れると、言い負かす問題がふつうの問題として出てしまう）
    const echo = rule === 'echo' && !state.current.finisher;
    const paceReset = c.rule === 'velocity' && velocityRatio(state.combo) < 1;
    const q = state.current.question;
    const rest = state.queue.length ? state.queue : shuffle(state.pool.filter(x => x.id !== q.id), state.rng);
    // 言い負かす問題をまちがえた：敵は言い張って少し戻り、ふつうの問題に戻る（すぐ次の言い負かす問題を出すと、いま読んだ解説が答えになるため）
    const insisted = state.current.finisher ? Math.min(Math.round(c.enemyMaxHp * (c.finisherRegain ?? FINISHER_REGAIN)), c.enemyMaxHp - state.enemyHp) : 0;
    return {
      ...state,
      ...(echo ? { queue: [...rest.slice(0, 1), q, ...rest.slice(1)] } : {}),
      phase: 'feedback',
      playerHp: Math.max(0, state.playerHp - damageToPlayer),
      enemyHp: state.enemyHp + regen + insisted,
      combo: 0,
      streak: 0,
      answeredCount: state.answeredCount + 1,
      ...(gated ? { gated } : {}),
      lastResult: { correct: false, timedOut, critical: false, combo: 0, streak: 0, damageToEnemy: 0, damageToPlayer, ...(regen ? { regen } : {}), ...(lied ? { lied } : {}), ...(echo ? { echo } : {}), ...(paceReset ? { paceReset } : {}), ...(heldOn ? { heldOn } : {}), ...(insisted ? { insisted } : {}), ...(canary ? { canary } : {}), ...(gated ? { gated } : {}) },
    };
  }
  const combo = state.combo + 1;
  // 言い負かす問題に正解したら、残りの HP1 を削って倒す（クリティカルやアサーションは数えない）
  const finished = !!state.current.finisher;
  const critical = !finished && elapsedSec <= state.current.timeLimit * c.criticalRatio;
  const { damage: damageToEnemy, assertion, rca } = finished ? { damage: state.enemyHp, assertion: 0, rca: false } : hitOf(state, state.tactic, state.current.intent, critical);
  let enemyHp = Math.max(0, state.enemyHp - damageToEnemy);
  // 一度だけ起き上がるボス
  const revived = rule === 'revive' && enemyHp <= 0 && !state.revived;
  if (revived) enemyHp = Math.ceil(c.enemyMaxHp * REVIVE_RATIO);
  // 最後のルートコーズは、一度だけ第2形態として起き上がる（最大HPも第2形態のものにする）
  const awakened = !!c.phase2 && enemyHp <= 0 && state.awakenAt === undefined;
  const config = awakened ? { ...c, enemyMaxHp: c.phase2!.hp, enemyAttack: c.phase2!.attack ?? c.enemyAttack } : c;
  if (awakened) enemyHp = c.phase2!.hp;
  // 言い負かす問題のある敵は、HPが0になる一撃でも言い張って HP1 で踏みとどまる（次に言い負かす問題を出す）
  const stood = !finished && !!c.finisher?.length && enemyHp <= 0 && !revived && !awakened;
  if (stood) enemyHp = 1;
  // 敵は予告どおりに動く：倒しきれなければ反撃が来る（起き上がったとき・言い張って踏みとどまったときは来ない）。
  // 正解したターンの反撃でHPが尽きたら「力尽きた」。まちがい・時間切れで倒れたのとは区別する（連戦では持ち帰れる）
  // 遺物「テストハーネス」：その戦いの最初の1問（組「テスト自動化」なら2問）は反撃を受けない
  const wouldCounter = c.intents && enemyHp > 0 && !revived && !awakened && !stood ? damageOf(state, state.tactic, state.current.intent).counter : 0;
  const harnessed = state.answeredCount < shielded(c) && wouldCounter > 0;
  const counter = harnessed ? 0 : wouldCounter;
  // 難問に正解したら、反撃より先に回復する（回復したぶんで反撃に耐えられることがある）。
  // 満タンで切るのは反撃を引いたあと（先に切ると、満タン近くでは正解しても減った。48回目のプレイテスト）
  const rampHeal = state.current.ramped ? RAMP_HEAL : 0;
  // 遺物「継続的インテグレーション」と組「障害対応」の回復も、反撃より先
  const relicHeal = relicHeals(state, state.streak + 1);
  // 第2形態で起き上がるときは、プレイヤーも回復する（難問の回復とは分けて出す）
  const pool = state.playerHp + rampHeal + relicHeal.ci + relicHeal.incident + (awakened ? c.phase2!.heal : 0);
  const { damage: damageToPlayer, heldOn, gated } = holdOn(state, Math.min(counter, pool), pool);
  const exhausted = counter > 0 && damageToPlayer === pool;
  const hpAfter = Math.min(c.playerMaxHp, pool - damageToPlayer);
  // 実際に回復したぶん（反撃を引いたあとの HP から増えたぶん）。難問の回復を先に数え、残りが起き上がりの回復
  const gained = Math.max(0, hpAfter - (state.playerHp - damageToPlayer));
  const healed = Math.min(rampHeal, gained);
  const ci = Math.min(relicHeal.ci, gained - healed);
  const incident = Math.min(relicHeal.incident, gained - healed - ci);
  const awakeHeal = gained - healed - ci - incident;
  // 「ベロシティを上げろ」：次もふつうの問題が出るなら、縮んだ時間を知らせる
  const hastened = c.rule === 'velocity' && !finished && !stood && enemyHp > 0 && hpAfter > 0 && velocityRatio(combo) < velocityRatio(combo - 1) ? velocityRatio(combo) : 0;
  const hp = hpAfter + damageToPlayer;
  return {
    ...state,
    config,
    phase: 'feedback',
    enemyHp,
    playerHp: hp - damageToPlayer,
    revived: state.revived || revived,
    ...(awakened ? { awakenAt: state.answeredCount + 1 } : {}),
    ...(gated ? { gated } : {}),
    streak: state.streak + 1,
    combo,
    maxCombo: Math.max(state.maxCombo, combo),
    maxStreak: Math.max(state.maxStreak, state.streak + 1),
    correctCount: state.correctCount + 1,
    answeredCount: state.answeredCount + 1,
    lastResult: {
      correct: true, timedOut: false, critical, combo, streak: state.streak + 1, damageToEnemy, damageToPlayer,
      ...(revived ? { revived } : {}), ...(awakened ? { awakened, awakeHeal } : {}), ...(lied ? { lied } : {}), ...(exhausted ? { exhausted } : {}), ...(heldOn ? { heldOn } : {}),
      ...(healed > 0 ? { healed } : {}), ...(harnessed ? { harnessed } : {}), ...(assertion > 0 ? { assertion } : {}),
      ...(stood ? { stood } : {}), ...(finished ? { finished } : {}), ...(hastened ? { hastened } : {}),
      ...(ci > 0 ? { ci } : {}), ...(incident > 0 ? { incident } : {}), ...(gated ? { gated } : {}), ...(rca ? { rca } : {}),
    },
  };
}

// ===== 道具「背水」：HPが少ないときの作戦の選び直し =====
// HPが少ないと、守ってもまちがえれば倒れるので、作戦が「攻める」一択になる（7回目のプレイテスト）。
// 背水を使うと、その1問だけ、守るなら倒れずに踏みとどまり、攻めるなら3倍になる（「生き残るか、倒しきるか」を選び直せる）
/** 背水を使えるHPの割合（HPの棒が赤くなるのと同じ境目） */
export const LAST_STAND_HP = 0.3;
/** 背水で攻めたときの、与えるダメージの倍率（ふだんの「攻める」は2倍） */
export const LAST_STAND_DEAL = 3;

/** 背水を使えるか：問題が出ていて（作戦を選ぶ前）、まだ使っておらず、HPが3割以下 */
export function canLastStand(state: BattleState): boolean {
  return state.phase === 'question' && !state.lastStand && state.playerHp > 0 && state.playerHp <= state.config.playerMaxHp * LAST_STAND_HP;
}

/** 背水を使う。使えないときは何もしない */
export function useLastStand(state: BattleState): BattleState {
  return canLastStand(state) ? { ...state, lastStand: true } : state;
}

/**
 * 作戦と敵の行動から、正解しても受ける反撃（counter）と、まちがえたときに受けるダメージ（miss）。
 * 答えたとき（resolve）と、作戦のボタンに出す見込み（forecast）で同じ式を使う
 */
function damageOf(state: BattleState, tactic: Tactic, intentId: IntentId): { counter: number; miss: number } {
  const c = state.config;
  const t = TACTICS[tactic];
  const i = INTENTS[intentId];
  // 最後のルートコーズの第2形態は、攻めると正解しても反撃が重い
  const heavier = c.phase2?.attackCounter && state.awakenAt !== undefined && tactic === 'attack' ? c.phase2.attackCounter : 1;
  return {
    counter: c.intents ? Math.round(c.enemyAttack * i.counter * t.counter * heavier * takeRate(c)) : 0,
    // 遺物「モックオブジェクト」：まちがえたときに受けるダメージが2割へる。「カナリアリリース」：最初のまちがいは半分
    miss: canaried(state, mocked(c, Math.round(c.enemyAttack * t.take * i.take * takeRate(c)))),
  };
}

/**
 * 作戦のボタンに出す、受けるダメージの見込み（予告どおりなら）。予告が見えないとき・予告の無い戦いでは null。
 * 38回目のプレイテストで、「反撃4倍」「正解しても敵が少し反撃」の言葉だけでは、攻めて正解して80受けることが読めなかった
 */
export function forecast(state: BattleState, tactic: Tactic): { counter: number; miss: number } | null {
  const shown = state.current.shownIntent;
  if (!state.config.intents || shown === 'unknown') return null;
  const d = damageOf(state, tactic, shown);
  // 遺物「テストハーネス」：その戦いの最初の1問（組「テスト自動化」なら2問）は反撃を受けない
  return state.answeredCount < shielded(state.config) ? { ...d, counter: 0 } : d;
}

/** 遺物「スモークテスト」の、最初の正解の倍率 */
export const SMOKE_DEAL = 2;
/** 遺物「エラーバジェット」の、HPが半分以下のあいだの倍率 */
export const BUDGET_DEAL = 1.5;
/** 呪いの遺物「デスマーチ」：与えるダメージの倍率と、考える時間に掛ける割合 */
export const DEATHMARCH_DEAL = 1.5;
export const DEATHMARCH_TIME = 0.8;
/** 遺物「モックオブジェクト」で、まちがえたときに受けるダメージに掛ける割合 */
export const MOCK_TAKE = 0.8;
const mocked = (c: BattleConfig, miss: number) => (c.relics?.mock ? Math.round(miss * MOCK_TAKE) : miss);

// ===== 遺物の追加（D19）と、遺物の組 =====
/** 遺物「カナリアリリース」：最初のまちがいで受けるダメージに掛ける割合 */
export const CANARY_TAKE = 0.5;
/** 遺物「継続的インテグレーション」：連続正解がこの数の倍数になるたびに、CI_HEAL 回復する */
export const CI_EVERY = 3;
export const CI_HEAL = 8;
/** 遺物「ルートコーズ分析」：まちがえた次の問題に正解したときの倍率 */
export const RCA_DEAL = 2;
/** 遺物「テストピラミッド」：HPが最大のこの割合以上のあいだ、PYRAMID_DEAL 倍 */
export const PYRAMID_HP = 0.7;
export const PYRAMID_DEAL = 1.5;
/** 組「性能チューニング」：エラーバジェットの倍率 */
export const TUNING_DEAL = 2;
/** 組「炎上案件」：デスマーチの倍率と、考える時間に掛ける割合 */
export const BLAZE_DEAL = 2;
export const BLAZE_TIME = 0.7;
/** 組「障害対応」：まちがえた次の問題に正解したときに回復するHP */
export const INCIDENT_HEAL = 10;
/** その遺物の組がそろっているか */
export const hasSet = (c: BattleConfig, id: RelicSetId) => !!c.relics?.sets?.includes(id);
/** テストハーネスが反撃を止める問題の数（組「テスト自動化」なら2問） */
const shielded = (c: BattleConfig) => (c.relics?.harness ? (hasSet(c, 'automation') ? 2 : 1) : 0);
/** いまの問題で、カナリアリリースが効くか（その戦いでまちがえた数が、1回目まで。組「早期フィードバック」なら2回目まで） */
const canaryOn = (state: BattleState) =>
  !!state.config.relics?.canary && state.answeredCount - state.correctCount < (hasSet(state.config, 'feedback') ? 2 : 1);
const canaried = (state: BattleState, miss: number) => (canaryOn(state) ? Math.round(miss * CANARY_TAKE) : miss);
/** 品質ゲートがまだ使えるか（潜りで1回。使ったら迷宮の側が次の階から渡さない） */
const gateReady = (state: BattleState) => !!state.config.relics?.gate && !state.gated;
/**
 * 正解したときの遺物の回復：継続的インテグレーション（連続正解が3の倍数）と、組「障害対応」（まちがえた次の正解）。
 * streak は正解したあとの連続正解で、画面の「N問連続正解！」と同じ数（前の階から持ちこした分を含める。この戦いだけの数で数えると、「3問連続正解」と出ても回復しないことがあった）
 */
function relicHeals(state: BattleState, streak: number): { ci: number; incident: number } {
  const c = state.config;
  return {
    ci: c.relics?.ci && streak % CI_EVERY === 0 ? CI_HEAL * (hasSet(c, 'pipeline') ? 2 : 1) : 0,
    incident: hasSet(c, 'incident') && state.current.afterMiss ? INCIDENT_HEAL : 0,
  };
}

/** この問題で効いているボスのルール（第2形態は問題ごとに替わる） */
// 決着の一問にはボスの技を効かせない（まちがえると回復するボスで、言い張りの戻りに回復が重なり、表示と合わなかった。53回目のプレイテスト）
const ruleOf = (state: BattleState) => (state.current.finisher ? undefined : state.current.rule ?? state.config.rule);

/**
 * 正解したときに与えるダメージ（答えたときと、作戦の印の見込みで同じ式を使う）。
 * assertion はアサーションで足したぶん
 */
function hitOf(state: BattleState, tactic: Tactic, intentId: IntentId, critical: boolean): { damage: number; assertion: number; rca: boolean } {
  const c = state.config;
  const rule = ruleOf(state);
  const combo = state.combo + 1;
  const bonus = Math.min((combo - 1) * c.comboBonus, c.comboBonusMax);
  const deal = state.lastStand && tactic === 'attack' ? LAST_STAND_DEAL : TACTICS[tactic].deal;
  let damage = Math.floor((c.baseDamage + bonus) * (critical ? c.criticalMultiplier : 1) * deal * INTENTS[intentId].deal);
  // 遺物「スモークテスト」：その戦いの最初の正解は2倍。「エラーバジェット」：HPが半分以下のあいだ1.5倍
  if (c.relics?.smoke && state.correctCount === 0) damage *= SMOKE_DEAL;
  // 組「性能チューニング」なら、エラーバジェットは2倍
  if (c.relics?.budget && state.playerHp <= c.playerMaxHp / 2) damage = Math.floor(damage * (hasSet(c, 'tuning') ? TUNING_DEAL : BUDGET_DEAL));
  // 遺物「テストピラミッド」：HPが最大の7割以上のあいだ1.5倍。「ルートコーズ分析」：まちがえた次の問題の正解は2倍
  if (c.relics?.pyramid && state.playerHp >= c.playerMaxHp * PYRAMID_HP) damage = Math.floor(damage * PYRAMID_DEAL);
  const rca = !!c.relics?.rca && !!state.current.afterMiss;
  if (rca) damage *= RCA_DEAL;
  // 呪いの遺物「デスマーチ」：与えるダメージ1.5倍（そのかわり制限時間8割）。組「炎上案件」なら2倍（制限時間7割）
  if (c.relics?.deathmarch) damage = Math.floor(damage * (hasSet(c, 'blaze') ? BLAZE_DEAL : DEATHMARCH_DEAL));
  // 遺物「アサーション」：手に入れてから正解した数だけ、与えるダメージが増える（上限まで）
  const assertion = assertionBonus(c.relics?.assertion, state.correctCount) ?? 0;
  damage += assertion;
  // 硬いボスは、クリティカルでないと半分しか通らない
  if (rule === 'armor' && !critical) damage = Math.floor(damage / 2);
  return { damage, assertion, rca };
}

/**
 * その作戦を選ぶと、そのまま倒れる見込みか：正解しても反撃で倒れる（counter）・まちがえると倒れる（miss）。予告が見えなければ null。
 * 難問の回復は反撃より先なので数に入れる。missSafe は、まちがいを答え直せるとき（リトライ・レビューのお礼）。
 * 作戦のボタンに印を出す（HP 2 で「守る 反撃 −5」しか無く、正解しても倒れるのに引き算しないと分からなかった。48回目のプレイテスト）
 */
export function dangerOf(state: BattleState, tactic: Tactic, missSafe = false): 'counter' | 'miss' | 'timeout' | null {
  const f = forecast(state, tactic);
  if (!f && (!state.config.intents || state.current.shownIntent !== 'unknown')) return null;
  // 背水で守るなら、反撃でもミスでも HP1 で踏みとどまる（背水のときに見込みを丸ごと出さず、ふつうのミスで倒れるのも分からなかった。49回目）
  if (state.lastStand && tactic === 'guard') return null;
  // 品質ゲートがまだ使えるなら、倒れる一撃も HP1 で止まる
  if (gateReady(state)) return null;
  // 予告が見えないときは、いちばん軽い予告でもミスで倒れるときだけ印を出す（どの予告でも倒れるのに印が無かった。57回目のプレイテスト）。
  // 反撃は「身構える」なら来ないので、正解しても力尽きるとは言い切れない
  if (!f) {
    const least = Math.min(...INTENT_IDS.map(i => damageOf(state, tactic, i).miss));
    return least >= state.playerHp ? (missSafe ? 'timeout' : 'miss') : null;
  }
  const relicHeal = relicHeals(state, state.streak + 1);
  const heal = (state.current.ramped ? RAMP_HEAL : 0) + relicHeal.ci + relicHeal.incident;
  // クリティカルでなくても倒しきれるなら、反撃は来ない（起き上がるボスも、起き上がるときは反撃しない）
  // （とどめを刺せる作戦にも「正解しても力尽きる」を出していた。49回目のプレイテスト）
  const finishes = hitOf(state, tactic, state.current.shownIntent === 'unknown' ? state.current.intent : state.current.shownIntent, false).damage >= state.enemyHp;
  if (f.counter > 0 && !finishes && f.counter >= state.playerHp + heal) return 'counter';
  // 答え直せても、時間切れは守らない（リトライが時間切れを守らないのを知らずに、ラスボスで倒れた。56回目のプレイテスト）
  if (f.miss >= state.playerHp) return missSafe ? 'timeout' : 'miss';
  return null;
}

/**
 * 決着の一問をまちがえたときに受けるダメージと、それで倒れるか（決着の一問でなければ null）。
 * 作戦を選ばない一問なので、作戦のボタンの「まちがえると倒れる」が出る場所が無く、ラスボスで知らせなしに負けた（53回目のプレイテスト）。問題の札に出す
 */
export function finisherMiss(state: BattleState): { damage: number; fatal: boolean } | null {
  if (!state.current.finisher) return null;
  const { damage } = holdOn(state, damageOf(state, state.tactic, state.current.intent).miss);
  return { damage, fatal: damage >= state.playerHp };
}

/**
 * 決着の一問の札の文：作戦なしと、まちがえたときに受けるダメージ（倒れるならそう言う。作戦のボタンが無いので、ラスボスで知らせなしに負けた。53回目）。
 * リトライ・レビューのお礼の準備があるあいだは、まちがえても答え直せるので、そう書く（54回目）。使い切ったら受けるダメージに戻す（55回目）
 */
export function finisherLabel(state: BattleState, opts: { answerAgain: boolean }): string {
  const miss = finisherMiss(state);
  // 答え直せても、時間切れは守らないので、時間切れで倒れるならそう書く（56回目のプレイテスト）。
  // 「まちがえても答え直せる」と並べると 317 幅で2行に折れて切れたので、「だけは」でまちがいは守られることを言う（準備したことは手札の印で見える）
  const note = opts.answerAgain ? (miss?.fatal ? '・時間切れだけは倒れる' : '・まちがえても答え直せる') : miss && miss.damage > 0 ? (miss.fatal ? '・まちがえると倒れる' : `・まちがえると −${miss.damage}`) : '';
  // 前にまちがえた問題の「リベンジ」は、この札に足さず別の札にする（足すと 317 幅で2行に折れて切れた。57回目のプレイテスト）
  return `言い負かす一問・作戦なし${note}`;
}

/** 1字を読む時間（ミリ秒）。1秒に約12字 */
const READ_MS_PER_CHAR = 80;
/**
 * 台詞を出しておく長さ：短い台詞は base、長い台詞は字数に合わせて読み切れる長さ。
 * 言い負かした敵の最後の台詞が、20字ほどでも1.4秒で消えて読めなかった（59回目のプレイテスト）。
 * そこで 0.5秒＋1字0.11秒にしたが、18字で約2.5秒止まり、毎戦の決着で待ちが長かった（2026-12-16、ユーザー）。
 * 0.3秒＋1字0.08秒（18字で約1.7秒）にし、押せば飛ばせるようにした（battleView.ts の waitOrSkip）
 */
export const readMs = (text: string, base: number) => Math.max(base, 300 + text.length * READ_MS_PER_CHAR);

/** 正解したときの解説の行に足す、連続正解の書き方 */
export function correctStreakNote(r: { streak: number }): string {
  return r.streak >= 2 ? `${r.streak}問連続正解！` : '';
}

/** 戦いの中で HP を回復する（最大 HP は超えない）。最後のルートコーズで応急手当を使ったとき */
export function healPlayer(state: BattleState, amount: number): BattleState {
  return { ...state, playerHp: Math.min(state.config.playerMaxHp, state.playerHp + amount) };
}

/** 背水で守っていて、HPが尽きるダメージなら、HP1が残るように減らす。hp はダメージを受ける前のHP */
function holdOn(state: BattleState, damage: number, hp = state.playerHp): { damage: number; heldOn: boolean; gated: boolean } {
  if (hp <= 0 || damage < hp) return { damage, heldOn: false, gated: false };
  if (state.lastStand && state.tactic === 'guard') return { damage: hp - 1, heldOn: true, gated: false };
  // 遺物「品質ゲート」：潜りで1回だけ、倒れる一撃を HP1 で止める（背水で守っていれば、ゲートは使わずに残す）
  return gateReady(state) ? { damage: hp - 1, heldOn: false, gated: true } : { damage, heldOn: false, gated: false };
}

// ===== 連続正解のごほうび：難問に正解すると回復 =====
// 連続正解をためると難問が来るだけで、ゲームの中では難しくなるだけだった。難問に正解したら、HPを少し回復する
// （連戦・迷宮でいちばん効くのはHP。「よく知っている人ほど深く進める」にする）
/** 難問に正解したときに回復するHP */
export const RAMP_HEAL = 10;

/** 作戦を選ぶ。問題が出ているあいだだけ選べる */
export function chooseTactic(state: BattleState, tactic: Tactic): BattleState {
  // 言い負かす問題では作戦を選ばない（正解すれば倒れて反撃が来ないので、選べると「守る」が損のない一択になる）
  if (state.phase !== 'question' || state.current.finisher) return state;
  return { ...state, tactic };
}

/**
 * 道具「切り分け」：まちがいの選択肢を消す。4択なら2つ、3択なら1つ（2つ残す）。「2つ選べ」は2つ消して、3つから2つ選ぶ形にする。
 * ○×・並べ替え・組み合わせには使えない（空を返す）。返すのは消す選択肢の添字（元の choices の添字）
 */
export function cutChoices(p: PresentedQuestion, rng: () => number = Math.random): number[] {
  const q = p.question;
  if (q.type === 'multi') return shuffle(q.choices.map((_, i) => i).filter(i => !q.answers.includes(i)), rng).slice(0, 2);
  if (q.type !== 'choice' || q.choices.length < 3) return [];
  const wrong = shuffle(q.choices.map((_, i) => i).filter(i => i !== q.answer), rng);
  return wrong.slice(0, Math.min(2, q.choices.length - 2));
}

/** 解答する。問題が出ていないときは何もしない */
export function answerQuestion(state: BattleState, response: Response, elapsedSec: number): BattleState {
  if (state.phase !== 'question') return state;
  return resolve(state, isCorrect(state.current.question, response), false, elapsedSec);
}

/** 時間切れにする。問題が出ていないときは何もしない */
export function timeoutQuestion(state: BattleState): BattleState {
  if (state.phase !== 'question') return state;
  return resolve(state, false, true, state.current.timeLimit);
}

/** 正解したターンの反撃で力尽きて終わった戦いか（まちがい・時間切れで倒れたのではない） */
export const isExhausted = (state: BattleState) => state.phase === 'lost' && !!state.lastResult?.exhausted;

/** フィードバックの後に進める：決着がついていれば勝敗へ、そうでなければ次の問題へ */
export function proceed(state: BattleState): BattleState {
  if (state.phase !== 'feedback') return state;
  if (state.config.oneShot) return { ...state, phase: state.lastResult?.correct ? 'won' : 'lost' };
  const exam = state.config.exam;
  if (exam) {
    // 合否が決まったら、残りの問題は出さずに終える
    const left = exam.questions - state.answeredCount;
    if (state.correctCount >= exam.pass && (exam.pass > 0 || left <= 0)) return { ...state, phase: 'won' };
    if (state.correctCount + left < exam.pass || left <= 0) return { ...state, phase: 'lost' };
  }
  if (exam) return nextQuestion(state);
  if (state.enemyHp <= 0) return { ...state, phase: 'won' };
  if (state.playerHp <= 0) return { ...state, phase: 'lost' };
  return nextQuestion(state);
}

function nextQuestion(state: BattleState): BattleState {
  if (state.lastResult?.stood) return nextFinisher(state);
  const { question, queue, ramped } = drawNext(state.pool, state.queue, state.current.question.id, state.rng, state.streak, { difficultyOf: state.difficultyOf, solved: state.solved, asked: state.asked, window: state.rampWindow });
  const p2 = state.config.phase2;
  const phaseRule = p2 && state.awakenAt !== undefined ? p2.rules[(state.answeredCount - state.awakenAt) % p2.rules.length] : undefined;
  const presented = present(question, state.config, state.rng, state.enemyHp, phaseRule, state.combo);
  // 遺物「ログ」：まちがえた（時間切れも）次の問題は、制限時間をのばす
  const afterMiss = !!state.lastResult && !state.lastResult.correct;
  const logged = !!state.config.relics?.log && afterMiss;
  const current = { ...presented, ...(logged ? { timeLimit: presented.timeLimit + LOG_EXTRA_SECONDS, extended: true } : {}), ...(afterMiss ? { afterMiss } : {}), ...(ramped ? { ramped } : {}) };
  return { ...state, phase: 'question', queue, current, lastResult: null, tactic: 'normal', lastStand: false };
}

/** 敵が言い張って踏みとどまった：言い負かす問題を順に1つ出す（ふつうの問題の山はそのまま）。予告はふつうの攻撃で、難問にはしない */
function nextFinisher(state: BattleState): BattleState {
  const list = state.config.finisher!;
  const n = state.finishers ?? 0;
  // 予告を使わない設定で出すと、予告はふつうの攻撃になり、「せかす」で制限時間が縮むこともない。
  // ボスのルールも外す（制限時間が6割のボスでも、場面を読む言い負かす問題の時間はふつうにする。ideas.md の B2）
  const current: PresentedQuestion = { ...present(list[n % list.length], { ...state.config, intents: false, rule: undefined }, state.rng, state.enemyHp), finisher: true };
  return { ...state, phase: 'question', current, finishers: n + 1, lastResult: null, tactic: 'normal', lastStand: false };
}

export function calcRewards(state: BattleState) {
  const c = state.config;
  if (c.exam) return { correctCount: state.correctCount, points: 0 };
  return {
    correctCount: state.correctCount,
    points: state.correctCount * c.pointsPerCorrect + (state.phase === 'won' ? c.clearBonus : 0),
  };
}

// ===== 途中の保存 =====
/**
 * 読み込み直しても続きから戦えるように保存する、戦いの状態。問題はIDで持ち（地下迷宮は全部の問題が山になるので、中身まで持つと重い）、
 * 関数と乱数は持たない（戻すときに渡し直す）
 */
export type BattleSnap = Omit<BattleState, 'pool' | 'queue' | 'current' | 'difficultyOf' | 'solved' | 'rng'> & {
  pool: string[];
  queue: string[];
  current: Omit<PresentedQuestion, 'question'> & { question: string };
};

export function snapshotBattle(state: BattleState): BattleSnap {
  const { pool, queue, current, difficultyOf: _d, solved: _s, rng: _r, ...rest } = state;
  return { ...rest, pool: pool.map(q => q.id), queue: queue.map(q => q.id), current: { ...current, question: current.question.id } };
}

/**
 * 保存した戦いの状態を戻す。いま出ている問題も選択肢の並びも予告も保存したときのままなので、読み込み直しても問題を引き直せない。
 * 作戦は選び直しにする。ただし問題文がもう出ていたら（asking）作戦はそのまま（問題を見てから選び直せないように。24回目のプレイテスト）。
 * 山の問題が無くなっていたら（問題を直して消したあと）除き、いま出ている問題が無ければ戻せない（null）
 */
export function restoreBattle(
  snap: BattleSnap,
  find: (id: string) => Question | undefined,
  { rng = Math.random, difficultyOf, solved, asking = false }: { rng?: () => number; difficultyOf?: (id: string) => Difficulty; solved?: (id: string) => boolean; asking?: boolean } = {},
): BattleState | null {
  if (!snap || !Array.isArray(snap.pool) || !Array.isArray(snap.queue) || typeof snap.current?.question !== 'string' || !snap.config) return null;
  const look = (ids: string[]) => ids.map(find).filter((q): q is Question => !!q);
  // 言い負かす問題は問題の山に無いので、設定の中から探す
  const question = find(snap.current.question) ?? snap.config.finisher?.find(q => q.id === snap.current.question);
  const pool = look(snap.pool);
  if (!question || !pool.length) return null;
  return {
    ...snap,
    pool,
    queue: look(snap.queue),
    current: { ...snap.current, question },
    ...(snap.phase === 'question' && !asking ? { tactic: 'normal' as const } : {}),
    difficultyOf,
    solved,
    rng,
  };
}
