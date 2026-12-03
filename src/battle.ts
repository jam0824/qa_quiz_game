// 戦闘の進行（画面に依存しない純粋なロジック）

export type ChoiceQuestion = {
  id: string;
  type: 'choice';
  text: string;
  choices: string[];
  answer: number;
  explain: string;
  source: string;
};

export type OrderQuestion = {
  id: string;
  type: 'order';
  text: string;
  /** 正しい順に並べた項目 */
  items: string[];
  explain: string;
  source: string;
};

export type MatchQuestion = {
  id: string;
  type: 'match';
  text: string;
  /** 正しい組み合わせ（[左, 右]） */
  pairs: [string, string][];
  explain: string;
  source: string;
};

export type Question = ChoiceQuestion | OrderQuestion | MatchQuestion;

export type Response =
  | { type: 'choice'; index: number }
  | { type: 'order'; sequence: string[] }
  | { type: 'match'; pairs: [string, string][] };

export type BattleConfig = {
  playerMaxHp: number;
  enemyMaxHp: number;
  /** 間違えたとき・時間切れのときに受けるダメージ */
  enemyAttack: number;
  baseDamage: number;
  /** 制限時間のこの割合以内に正解するとクリティカル */
  criticalRatio: number;
  criticalMultiplier: number;
  /** 2問目以降の連続正解1回ごとに足すダメージ */
  comboBonus: number;
  comboBonusMax: number;
  timeLimit: { choice: number; order: number; match: number };
  pointsPerCorrect: number;
  clearBonus: number;
  /** 昇格試験：決まった問題数に答えたら、合格ライン以上の正解で合格。HPは減らず、貢献度ももらえない */
  exam?: { questions: number; pass: number };
  /** 手配書の討伐：1問だけ答え、正解なら勝ち・まちがいなら負けで終える */
  oneShot?: boolean;
};

export const DEFAULT_CONFIG: BattleConfig = {
  playerMaxHp: 100,
  enemyMaxHp: 60,
  enemyAttack: 25,
  baseDamage: 10,
  criticalRatio: 0.3,
  criticalMultiplier: 1.5,
  comboBonus: 2,
  comboBonusMax: 8,
  timeLimit: { choice: 20, order: 30, match: 40 },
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
  timeLimit: number;
};

export type AnswerResult = {
  correct: boolean;
  timedOut: boolean;
  critical: boolean;
  combo: number;
  damageToEnemy: number;
  damageToPlayer: number;
};

export type BattlePhase = 'question' | 'feedback' | 'won' | 'lost';

export type BattleState = {
  config: BattleConfig;
  phase: BattlePhase;
  playerHp: number;
  enemyHp: number;
  combo: number;
  maxCombo: number;
  correctCount: number;
  answeredCount: number;
  pool: Question[];
  queue: Question[];
  current: PresentedQuestion;
  lastResult: AnswerResult | null;
  rng: () => number;
};

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const isOxChoices = (choices: string[]) => choices.length === 2 && choices[0] === '○' && choices[1] === '×';

/** ○×で答える問題か */
export const isOxQuestion = (question: Question): boolean =>
  question.type === 'choice' && isOxChoices(question.choices);

function present(question: Question, config: BattleConfig, rng: () => number): PresentedQuestion {
  const base = { question, choiceOrder: [], orderItems: [], matchLeft: [], matchRight: [] };
  if (question.type === 'order') {
    const items = shuffle(question.items, rng);
    // たまたま正しい順になったら、1つずらして答えが見えないようにする
    if (items.every((item, i) => item === question.items[i])) items.push(items.shift()!);
    return { ...base, orderItems: items, timeLimit: config.timeLimit.order };
  }
  if (question.type === 'match') {
    const left = shuffle(question.pairs.map(([l]) => l), rng);
    const right = shuffle(question.pairs.map(([, r]) => r), rng);
    // 右側が左の正解とそろった並びになったら、1つずらして答えが見えないようにする
    const answerOrder = left.map(l => question.pairs.find(([x]) => x === l)![1]);
    if (right.every((r, i) => r === answerOrder[i])) right.push(right.shift()!);
    return { ...base, matchLeft: left, matchRight: right, timeLimit: config.timeLimit.match };
  }
  const indices = question.choices.map((_, i) => i);
  return {
    ...base,
    // ○×は並びを固定する。それ以外は正解の位置が偏らないよう混ぜる
    choiceOrder: isOxChoices(question.choices) ? indices : shuffle(indices, rng),
    timeLimit: config.timeLimit.choice,
  };
}

function drawNext(pool: Question[], queue: Question[], lastId: string | null, rng: () => number) {
  let next = queue;
  if (next.length === 0) {
    next = shuffle(pool, rng);
    // 山を作り直したとき、直前と同じ問題が続かないようにする
    if (next.length > 1 && next[0].id === lastId) next.push(next.shift()!);
  }
  return { question: next[0], queue: next.slice(1) };
}

/**
 * keepOrder：最初の一巡は渡した順に出す（まだ答えていない問題を先に出すため）。二巡目からは混ぜる。
 * playerHp：始めるときのHP（前のクエストで減ったまま持ち越す）。省略すると満タン
 */
export function createBattle(
  questions: Question[],
  config: BattleConfig = DEFAULT_CONFIG,
  rng: () => number = Math.random,
  { keepOrder = false, playerHp }: { keepOrder?: boolean; playerHp?: number } = {},
): BattleState {
  if (questions.length === 0) throw new Error('問題が1問もありません');
  const { question, queue } = keepOrder ? { question: questions[0], queue: questions.slice(1) } : drawNext(questions, [], null, rng);
  return {
    config,
    phase: 'question',
    playerHp: Math.min(playerHp ?? config.playerMaxHp, config.playerMaxHp),
    enemyHp: config.enemyMaxHp,
    combo: 0,
    maxCombo: 0,
    correctCount: 0,
    answeredCount: 0,
    pool: questions,
    queue,
    current: present(question, config, rng),
    lastResult: null,
    rng,
  };
}

export function isCorrect(question: Question, response: Response): boolean {
  if (question.type === 'choice' && response.type === 'choice') return response.index === question.answer;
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
  if (!correct) {
    const damageToPlayer = c.exam ? 0 : c.enemyAttack;
    return {
      ...state,
      phase: 'feedback',
      playerHp: Math.max(0, state.playerHp - damageToPlayer),
      combo: 0,
      answeredCount: state.answeredCount + 1,
      lastResult: { correct: false, timedOut, critical: false, combo: 0, damageToEnemy: 0, damageToPlayer },
    };
  }
  const combo = state.combo + 1;
  const bonus = Math.min((combo - 1) * c.comboBonus, c.comboBonusMax);
  const critical = elapsedSec <= state.current.timeLimit * c.criticalRatio;
  const damageToEnemy = Math.floor((c.baseDamage + bonus) * (critical ? c.criticalMultiplier : 1));
  return {
    ...state,
    phase: 'feedback',
    enemyHp: Math.max(0, state.enemyHp - damageToEnemy),
    combo,
    maxCombo: Math.max(state.maxCombo, combo),
    correctCount: state.correctCount + 1,
    answeredCount: state.answeredCount + 1,
    lastResult: { correct: true, timedOut: false, critical, combo, damageToEnemy, damageToPlayer: 0 },
  };
}

/**
 * 道具「切り分け」：まちがいの選択肢を消す。4択なら2つ、3択なら1つ（2つ残す）。
 * ○×・並べ替え・組み合わせには使えない（空を返す）。返すのは消す選択肢の添字（元の choices の添字）
 */
export function cutChoices(p: PresentedQuestion, rng: () => number = Math.random): number[] {
  const q = p.question;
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
  const { question, queue } = drawNext(state.pool, state.queue, state.current.question.id, state.rng);
  return { ...state, phase: 'question', queue, current: present(question, state.config, state.rng), lastResult: null };
}

export function calcRewards(state: BattleState) {
  const c = state.config;
  if (c.exam) return { correctCount: state.correctCount, points: 0 };
  return {
    correctCount: state.correctCount,
    points: state.correctCount * c.pointsPerCorrect + (state.phase === 'won' ? c.clearBonus : 0),
  };
}
