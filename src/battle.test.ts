import { describe, it, expect } from 'vitest';
import {
  velocityRatio,
  createBattle,
  ASSERTION_MAX,
  assertionBonus,
  bitingVows,
  answerQuestion,
  timeoutQuestion,
  proceed,
  calcRewards,
  isOxQuestion,
  cutChoices,
  chooseTactic,
  useLastStand,
  canLastStand,
  RAMP_HEAL,
  pickIntent,
  hidesPreview,
  isExhausted,
  readSeconds,
  VOWS,
  VOW_IDS,
  READ_CPS,
  GRACE_RATIO,
  partialResponse,
  thinkSeconds,
  multiHits,
  snapshotBattle,
  restoreBattle,
  DEFAULT_CONFIG,
  forecast,
  dangerOf,
  healPlayer,
  CANARY_TAKE,
  CI_HEAL,
  RCA_DEAL,
  PYRAMID_HP,
  PYRAMID_DEAL,
  TUNING_DEAL,
  BLAZE_DEAL,
  INCIDENT_HEAL,
  finisherMiss,
  finisherLabel,
  readMs,
  correctStreakNote,
  type IntentId,
  type BattleConfig,
  type BossRule,
  type BattleState,
  type Question,
  type ChoiceQuestion,
} from './battle';
import type { Difficulty } from './difficulty';

const OX = ['○', '×'];

const choiceQ = (id: string, answer = 0): Question => ({
  id, type: 'choice', text: `問題${id}`, choices: ['A', 'B', 'C', 'D'], answer, explain: '解説', source: '出典',
});
const oxQ = (id: string): Question => ({
  id, type: 'choice', text: `問題${id}`, choices: OX, answer: 1, explain: '解説', source: '出典',
});
const orderQ = (id: string): Question => ({
  id, type: 'order', text: `問題${id}`, items: ['一', '二', '三'], explain: '解説', source: '出典',
});

const MATCH_PAIRS: [string, string][] = [['あ', 'A'], ['い', 'B'], ['う', 'C']];
const matchQ = (id: string): Question => ({
  id, type: 'match', text: `問題${id}`, pairs: MATCH_PAIRS, explain: '解説', source: '出典',
});

// 決まった値を返す乱数（テストの再現性のため）
const fixedRng = (value = 0.5) => () => value;

const config: BattleConfig = { ...DEFAULT_CONFIG };

/** 本番の問題くらいの長さ（問題文80字＋選択肢4つで計120字）の4択 */
const longQ = (id: string): Question => ({
  id, type: 'choice', text: 'あ'.repeat(80), choices: ['い'.repeat(10), 'う'.repeat(10), 'え'.repeat(10), 'お'.repeat(10)], answer: 0, explain: '解説', source: '出典',
});
/** 制限時間：読む時間＋考える時間。縮めるときは考える時間だけを ratio 倍にする */
const shrunk = (q: Question, ratio: number) => Math.ceil(readSeconds(q) + thinkSeconds(q, config) * ratio);
const plainLimit = (q: Question) => shrunk(q, 1);
const start = (questions: Question[], overrides: Partial<BattleConfig> = {}) =>
  createBattle(questions, { ...config, ...overrides }, fixedRng());

// 今出ている問題に正しく答える
const answerCorrectly = (s: BattleState, elapsed = 15) => {
  const q = s.current.question;
  if (q.type === 'order') return answerQuestion(s, { type: 'order', sequence: q.items }, elapsed);
  if (q.type === 'match') return answerQuestion(s, { type: 'match', pairs: q.pairs }, elapsed);
  if (q.type === 'multi') return answerQuestion(s, { type: 'multi', indices: q.answers }, elapsed);
  return answerQuestion(s, { type: 'choice', index: q.answer }, elapsed);
};
const answerWrongly = (s: BattleState, elapsed = 5) => {
  const q = s.current.question;
  if (q.type === 'order') return answerQuestion(s, { type: 'order', sequence: [...q.items].reverse() }, elapsed);
  if (q.type === 'match') return answerQuestion(s, { type: 'match', pairs: q.pairs.map(([l], i) => [l, q.pairs[(i + 1) % q.pairs.length][1]]) }, elapsed);
  if (q.type === 'multi') return answerQuestion(s, { type: 'multi', indices: [q.answers[0], [0, 1, 2, 3, 4].find(i => !q.answers.includes(i))!] }, elapsed);
  return answerQuestion(s, { type: 'choice', index: (q.answer + 1) % q.choices.length }, elapsed);
};

describe('攻撃（正解したとき）', () => {
  it('答えの結果に、前の戦いから持ちこした分を含めた連続正解の数が入る（画面に出す数はこれ1つ）', () => {
    const s0 = createBattle([choiceQ('1'), choiceQ('2')], { ...config }, fixedRng(), { streak: 4 });
    const s1 = answerCorrectly(s0);
    expect(s1.lastResult).toMatchObject({ streak: 5, combo: 1 });
    expect(s1.maxStreak).toBe(5);
    const s2 = answerWrongly(proceed(s1));
    expect(s2.lastResult).toMatchObject({ streak: 0 });
    expect(s2.maxStreak).toBe(5);
  });

  it('正解すると敵に基本ダメージを与えてフィードバック表示に移る', () => {
    const s = answerCorrectly(start([choiceQ('1')]), 15);
    expect(s.phase).toBe('feedback');
    expect(s.lastResult).toMatchObject({ correct: true, timedOut: false, critical: false, damageToEnemy: 10, damageToPlayer: 0 });
    expect(s.enemyHp).toBe(config.enemyMaxHp - 10);
  });

  it('制限時間の4割以内に正解するとクリティカルになりダメージが1.5倍になる', () => {
    const s0 = start([choiceQ('1')]);
    const s = answerCorrectly(s0, Math.floor(s0.current.timeLimit * 0.4));
    expect(s.lastResult).toMatchObject({ critical: true, damageToEnemy: 15 });
  });

  it('連続で正解するとコンボのボーナスが加わり、上限で止まる', () => {
    let s = start([choiceQ('1'), choiceQ('2'), choiceQ('3'), choiceQ('4'), choiceQ('5'), choiceQ('6')], { enemyMaxHp: 999 });
    const damages: number[] = [];
    for (let i = 0; i < 6; i++) {
      s = answerCorrectly(s, 15);
      damages.push(s.lastResult!.damageToEnemy);
      s = proceed(s);
    }
    // 1問目はボーナスなし、2問目から+2ずつ、+8で頭打ち
    expect(damages).toEqual([10, 12, 14, 16, 18, 18]);
    expect(s.maxCombo).toBe(6);
  });

  it('敵のHPは0より下がらない', () => {
    const s = answerCorrectly(start([choiceQ('1')], { enemyMaxHp: 3 }), 15);
    expect(s.enemyHp).toBe(0);
  });
});

describe('被弾（間違えたとき・時間切れ）', () => {
  it('間違えるとプレイヤーがダメージを受け、コンボが途切れる', () => {
    let s = start([choiceQ('1'), choiceQ('2')]);
    s = proceed(answerCorrectly(s));
    expect(s.combo).toBe(1);
    s = answerWrongly(s);
    expect(s.lastResult).toMatchObject({ correct: false, timedOut: false, damageToEnemy: 0, damageToPlayer: config.enemyAttack });
    expect(s.playerHp).toBe(config.playerMaxHp - config.enemyAttack);
    expect(s.combo).toBe(0);
  });

  it('時間切れは間違えたときと同じダメージを受ける', () => {
    const s = timeoutQuestion(start([choiceQ('1')]));
    expect(s.phase).toBe('feedback');
    expect(s.lastResult).toMatchObject({ correct: false, timedOut: true, damageToPlayer: config.enemyAttack });
  });

  it('プレイヤーのHPは0より下がらない', () => {
    const s = answerWrongly(start([choiceQ('1')], { playerMaxHp: 10 }));
    expect(s.playerHp).toBe(0);
  });

  it('フィードバック表示中は解答も時間切れも受け付けない', () => {
    const s = answerWrongly(start([choiceQ('1'), choiceQ('2')]));
    expect(answerCorrectly(s)).toBe(s);
    expect(timeoutQuestion(s)).toBe(s);
  });
});

describe('勝敗', () => {
  it('敵のHPが0になった後に進むと勝利になる', () => {
    let s = answerCorrectly(start([choiceQ('1')], { enemyMaxHp: 10 }), 15);
    expect(s.phase).toBe('feedback');
    s = proceed(s);
    expect(s.phase).toBe('won');
  });

  it('プレイヤーのHPが0になった後に進むと敗北になる', () => {
    let s = answerWrongly(start([choiceQ('1')], { playerMaxHp: 25 }));
    s = proceed(s);
    expect(s.phase).toBe('lost');
  });

  it('前のクエストで減ったHPから始められる（満タンより多くはならない）', () => {
    expect(createBattle([choiceQ('1')], config, fixedRng(), { playerHp: 40 }).playerHp).toBe(40);
    expect(createBattle([choiceQ('1')], config, fixedRng(), { playerHp: 999 }).playerHp).toBe(config.playerMaxHp);
  });

  it('減ったHPで始めると、そのぶん早く負ける', () => {
    let s = answerWrongly(createBattle([choiceQ('1')], config, fixedRng(), { playerHp: 25 }));
    expect(s.playerHp).toBe(0);
    expect(proceed(s).phase).toBe('lost');
  });

  it('決着がついていなければ次の問題に進む', () => {
    let s = answerCorrectly(start([choiceQ('1'), choiceQ('2')]));
    s = proceed(s);
    expect(s.phase).toBe('question');
    expect(s.current.question.id).toBe('2');
  });
});

describe('出題', () => {
  it('全部の問題を出し終えるまで、同じ問題は出ない', () => {
    const questions = ['1', '2', '3', '4', '5'].map(id => choiceQ(id));
    let s = createBattle(questions, { ...config, enemyMaxHp: 999 }, Math.random);
    const seen: string[] = [];
    for (let i = 0; i < 5; i++) {
      seen.push(s.current.question.id);
      s = proceed(answerCorrectly(s));
    }
    expect(new Set(seen).size).toBe(5);
  });

  it('渡した順のまま出すよう指定すると、最初の一巡は渡した順に出る（まだ見ていない問題を先に出すため）', () => {
    const questions = [choiceQ('a'), choiceQ('b'), choiceQ('c')];
    let s = createBattle(questions, config, () => 0, { keepOrder: true });
    const ids = [s.current.question.id];
    for (let i = 0; i < 2; i++) {
      s = proceed(answerWrongly(s));
      ids.push(s.current.question.id);
    }
    expect(ids).toEqual(['a', 'b', 'c']);
  });

  it('四択は選択肢の並びを混ぜ、○×は並びを変えない', () => {
    // 先頭を末尾に回す乱数で、混ぜたかどうかを判定する
    const s1 = createBattle([choiceQ('1')], config, () => 0);
    expect(s1.current.choiceOrder).not.toEqual([0, 1, 2, 3]);
    expect([...s1.current.choiceOrder].sort()).toEqual([0, 1, 2, 3]);
    const s2 = createBattle([oxQ('1')], config, () => 0);
    expect(s2.current.choiceOrder).toEqual([0, 1]);
  });

  it('並べ替え問題は正しい順で答えると正解、違う順だと不正解', () => {
    const s = start([orderQ('1')]);
    expect(answerQuestion(s, { type: 'order', sequence: ['一', '二', '三'] }, 10).lastResult!.correct).toBe(true);
    expect(answerQuestion(s, { type: 'order', sequence: ['二', '一', '三'] }, 10).lastResult!.correct).toBe(false);
  });

  it('並べ替え問題は、項目を正しい順のままにせず混ぜて見せる', () => {
    const s = createBattle([orderQ('1')], config, () => 0);
    expect(s.current.orderItems).not.toEqual(['一', '二', '三']);
    expect([...s.current.orderItems].sort()).toEqual(['一', '三', '二'].sort());
  });

  it('混ぜた結果がたまたま正しい順になっても、そのままは見せない', () => {
    // 0.99 を返す乱数だと、混ぜても元の順のままになる
    const s = createBattle([orderQ('1')], config, () => 0.99);
    expect(s.current.orderItems).not.toEqual(['一', '二', '三']);
  });

  it('○×問題かどうかを見分ける（画像の○×ボタンを出すため）', () => {
    expect(isOxQuestion(oxQ('1'))).toBe(true);
    expect(isOxQuestion(choiceQ('1'))).toBe(false);
    expect(isOxQuestion(orderQ('1'))).toBe(false);
  });

  it('並べ替え問題の制限時間は選択問題より長い', () => {
    expect(start([orderQ('1')]).current.paceLimit).toBe(plainLimit(orderQ('1')));
    expect(start([choiceQ('1')]).current.paceLimit).toBe(plainLimit(choiceQ('1')));
    expect(start([orderQ('1')]).current.paceLimit).toBeGreaterThan(start([choiceQ('1')]).current.paceLimit);
  });
});

describe('組み合わせ問題', () => {
  it('全部を正しく結ぶと正解になる（結んだ順は問わない）', () => {
    const s = start([matchQ('1')]);
    const pairs: [string, string][] = [['う', 'C'], ['あ', 'A'], ['い', 'B']];
    expect(answerQuestion(s, { type: 'match', pairs }, 10).lastResult!.correct).toBe(true);
  });

  it('1組でも違うと不正解になる', () => {
    const s = start([matchQ('1')]);
    const pairs: [string, string][] = [['あ', 'B'], ['い', 'A'], ['う', 'C']];
    expect(answerQuestion(s, { type: 'match', pairs }, 10).lastResult!.correct).toBe(false);
  });

  it('結び残しがあると不正解になる', () => {
    const s = start([matchQ('1')]);
    const pairs: [string, string][] = [['あ', 'A'], ['い', 'B']];
    expect(answerQuestion(s, { type: 'match', pairs }, 10).lastResult!.correct).toBe(false);
  });

  it('同じ項目を2回結んでも正解にはならない', () => {
    const s = start([matchQ('1')]);
    const pairs: [string, string][] = [['あ', 'A'], ['あ', 'A'], ['い', 'B']];
    expect(answerQuestion(s, { type: 'match', pairs }, 10).lastResult!.correct).toBe(false);
  });

  it('左右の項目を混ぜて見せ、右側は正解と同じ並びのままにしない', () => {
    for (const value of [0, 0.5, 0.99]) {
      const s = createBattle([matchQ('1')], config, () => value);
      const { matchLeft, matchRight } = s.current;
      expect([...matchLeft].sort()).toEqual(['あ', 'い', 'う'].sort());
      expect([...matchRight].sort()).toEqual(['A', 'B', 'C']);
      // 左の並びに対応する正解の右側と、見せている右側が同じ並びだと答えが見えてしまう
      const answerOrder = matchLeft.map(l => MATCH_PAIRS.find(([x]) => x === l)![1]);
      expect(matchRight, String(value)).not.toEqual(answerOrder);
    }
  });

  it('組み合わせ問題の制限時間は選択問題より長い', () => {
    expect(start([matchQ('1')]).current.paceLimit).toBe(plainLimit(matchQ('1')));
    expect(start([matchQ('1')]).current.paceLimit).toBeGreaterThan(start([choiceQ('1')]).current.paceLimit);
  });

  it('戦闘の流れ（正解で攻撃・間違いで被弾）は他の形式と同じ', () => {
    expect(answerCorrectly(start([matchQ('1')])).lastResult).toMatchObject({ correct: true, damageToEnemy: 10 });
    expect(answerWrongly(start([matchQ('1')])).lastResult).toMatchObject({ correct: false, damageToPlayer: config.enemyAttack });
  });
});

describe('報酬', () => {
  it('勝つと、正解数に応じた貢献度にクリアボーナスが加わる', () => {
    let s = start([choiceQ('1'), choiceQ('2')], { enemyMaxHp: 20 });
    s = proceed(answerCorrectly(s, 15));
    s = proceed(answerCorrectly(s, 15));
    expect(s.phase).toBe('won');
    expect(calcRewards(s)).toEqual({ correctCount: 2, points: 2 * config.pointsPerCorrect + config.clearBonus });
  });

  it('負けても、正解した分の貢献度はもらえる', () => {
    let s = start([choiceQ('1'), choiceQ('2')], { playerMaxHp: 25 });
    s = proceed(answerCorrectly(s, 15));
    s = proceed(answerWrongly(s));
    expect(s.phase).toBe('lost');
    expect(calcRewards(s)).toEqual({ correctCount: 1, points: config.pointsPerCorrect });
  });
});

describe('昇格試験（決まった問題数で合否を決める）', () => {
  const EXAM: BattleConfig = { ...DEFAULT_CONFIG, exam: { questions: 3, pass: 2 } };
  const questions = [choiceQ('1'), choiceQ('2'), choiceQ('3'), choiceQ('4')];
  const right = (s: BattleState) => proceed(answerQuestion(s, { type: 'choice', index: 0 }, 5));
  const wrong = (s: BattleState) => proceed(answerQuestion(s, { type: 'choice', index: 1 }, 5));

  it('試験ではまちがえてもHPが減らない', () => {
    const s = answerQuestion(createBattle(questions, EXAM), { type: 'choice', index: 1 }, 5);
    expect(s.playerHp).toBe(EXAM.playerMaxHp);
    expect(s.lastResult?.damageToPlayer).toBe(0);
  });

  it('合否が決まるまでは、次の問題へ進む', () => {
    const s = wrong(right(createBattle(questions, EXAM)));
    expect(s.phase).toBe('question');
    expect(s.answeredCount).toBe(2);
  });

  it('合格ライン以上に正解すると合格（勝ち）になる', () => {
    const s = wrong(right(right(createBattle(questions, EXAM))));
    expect(s.phase).toBe('won');
  });

  it('合格ラインに届かないと不合格（負け）になる', () => {
    const s = wrong(wrong(right(createBattle(questions, EXAM))));
    expect(s.phase).toBe('lost');
  });

  it('合格ラインに届いた時点で、残りの問題を出さずに合格になる', () => {
    const exam: BattleConfig = { ...DEFAULT_CONFIG, exam: { questions: 4, pass: 2 } };
    const s = right(right(createBattle(questions, exam)));
    expect(s.phase).toBe('won');
    expect(s.answeredCount).toBe(2);
  });

  it('残りを全部正解しても合格ラインに届かなくなった時点で、不合格になる', () => {
    const exam: BattleConfig = { ...DEFAULT_CONFIG, exam: { questions: 4, pass: 3 } };
    const s = wrong(wrong(createBattle(questions, exam)));
    expect(s.phase).toBe('lost');
    expect(s.answeredCount).toBe(2);
  });

  it('試験では貢献度をもらえない', () => {
    const s = right(right(right(createBattle(questions, EXAM))));
    expect(calcRewards(s).points).toBe(0);
  });
});

describe('手配書の討伐（1問勝負）', () => {
  it('1問答えたら、正解なら勝ち・まちがいなら負けで終わる', () => {
    const won = proceed(answerCorrectly(start([choiceQ('1'), choiceQ('2')], { oneShot: true })));
    expect(won.phase).toBe('won');
    const lost = proceed(answerWrongly(start([choiceQ('1'), choiceQ('2')], { oneShot: true })));
    expect(lost.phase).toBe('lost');
  });

  it('時間切れも負け', () => {
    expect(proceed(timeoutQuestion(start([choiceQ('1')], { oneShot: true }))).phase).toBe('lost');
  });
});

describe('切り分け（道具）', () => {
  it('4択なら、まちがいの選択肢を2つ消す。正解は消さない', () => {
    const s = start([choiceQ('1', 2)]);
    const hidden = cutChoices(s.current, fixedRng(0));
    expect(hidden).toHaveLength(2);
    expect(hidden).not.toContain(2);
    expect(new Set(hidden).size).toBe(2);
  });

  it('3択なら1つだけ消す（2つ残す）', () => {
    const q: Question = { id: '3', type: 'choice', text: '問題', choices: ['A', 'B', 'C'], answer: 0, explain: '解説', source: '出典' };
    expect(cutChoices(start([q]).current, fixedRng(0.9))).toHaveLength(1);
  });

  it('○×・並べ替え・組み合わせには使えない（何も消さない）', () => {
    expect(cutChoices(start([oxQ('1')]).current, fixedRng())).toEqual([]);
    expect(cutChoices(start([orderQ('1')]).current, fixedRng())).toEqual([]);
    expect(cutChoices(start([matchQ('1')]).current, fixedRng())).toEqual([]);
  });
});

// いまの問題の敵の予告を決め打ちにする（予告の効き目を確かめるため）
const withIntent = (s: BattleState, intent: IntentId, shown: IntentId | 'unknown' = intent): BattleState => ({ ...s, current: { ...s.current, intent, shownIntent: shown } });

describe('作戦（問題ごとに選ぶ）', () => {
  it('選ばなければ「ふつう」で、ダメージは今までどおり', () => {
    const s = start([choiceQ('1')]);
    expect(s.tactic).toBe('normal');
    expect(answerCorrectly(s).lastResult!.damageToEnemy).toBe(10);
  });

  it('攻める：正解すると与えるダメージが2倍、まちがえると受けるダメージも2倍', () => {
    const s = chooseTactic(start([choiceQ('1')]), 'attack');
    expect(answerCorrectly(s).lastResult!.damageToEnemy).toBe(20);
    expect(answerWrongly(s).lastResult!.damageToPlayer).toBe(50);
  });

  it('守る：与えるダメージは3/4、まちがえて受けるダメージは半分', () => {
    const s = chooseTactic(start([choiceQ('1')]), 'guard');
    expect(answerCorrectly(s).lastResult!.damageToEnemy).toBe(7);
    expect(answerWrongly(s).lastResult!.damageToPlayer).toBe(13);
  });

  it('次の問題に進むと「ふつう」に戻る（毎問選び直す）', () => {
    const s = proceed(answerCorrectly(chooseTactic(start([choiceQ('1'), choiceQ('2')]), 'attack')));
    expect(s.phase).toBe('question');
    expect(s.tactic).toBe('normal');
  });

  it('答えたあとは作戦を変えられない', () => {
    const s = answerCorrectly(start([choiceQ('1')]));
    expect(chooseTactic(s, 'attack')).toBe(s);
  });
});

describe('制限時間（問題の長さで決まる）', () => {
  it('本当の制限時間は、ふつうの時間（読む時間＋考える時間）の1.5倍。読むのが遅い人も、答えが分かっていれば間に合う', () => {
    expect(GRACE_RATIO).toBe(1.5);
    for (const q of [choiceQ('1'), longQ('1'), orderQ('1'), matchQ('1')]) {
      const p = start([q]).current;
      expect(p.paceLimit, q.id).toBe(plainLimit(q));
      expect(p.timeLimit, q.id).toBe(Math.ceil(plainLimit(q) * 1.5));
    }
  });

  it('せかす・時間の誓約は、ふつうの時間を縮め、本当の制限時間もその1.5倍になる', () => {
    const p = start([longQ('1')], { vows: ['quick'] }).current;
    expect(p.paceLimit).toBe(shrunk(longQ('1'), 0.7));
    expect(p.timeLimit).toBe(Math.ceil(shrunk(longQ('1'), 0.7) * 1.5));
  });

  it('クリティカルは、延ばした制限時間の4割以内（残り6割以上）に正解したとき。過ぎると出ない', () => {
    expect(config.criticalRatio).toBe(0.4);
    const s0 = start([longQ('1')]);
    const { timeLimit } = s0.current;
    expect(answerCorrectly(s0, timeLimit * 0.4).lastResult).toMatchObject({ critical: true });
    expect(answerCorrectly(s0, timeLimit * 0.4 + 0.1).lastResult).toMatchObject({ critical: false });
  });

  it('時間が短い誓約で制限時間が縮むと、クリティカルになる時間も縮む', () => {
    const plain = start([longQ('1')]).current.timeLimit;
    const quick = start([longQ('1')], { vows: ['quick'] });
    expect(quick.current.timeLimit).toBeLessThan(plain);
    expect(answerCorrectly(quick, plain * 0.4).lastResult).toMatchObject({ critical: false });
  });

  it('ふつうの時間を過ぎても、本当の制限時間までに正解すれば攻撃が通る', () => {
    const s0 = start([choiceQ('1')]);
    const s = answerCorrectly(s0, s0.current.paceLimit + 1);
    expect(s.lastResult).toMatchObject({ correct: true, timedOut: false, critical: false });
    expect(s.enemyHp).toBeLessThan(config.enemyMaxHp);
  });

  it('読む時間は、問題文と選択肢（並べ替えの項目・組み合わせの左右）の文字数を読む速さで割ったもの', () => {
    expect(readSeconds(longQ('1'))).toBeCloseTo(120 / READ_CPS);
    expect(readSeconds(orderQ('1'))).toBeCloseTo(('問題1' + '一二三').length / READ_CPS);
    expect(readSeconds(matchQ('1'))).toBeCloseTo(('問題1' + 'あいうABC').length / READ_CPS);
  });

  it('図（コード・表）のある問題は、図の字も読む時間に入る（問題文の外へ移した字のぶん、時間が短くならないように）', () => {
    const q = choiceQ('1');
    const code: Question = { ...q, figure: { kind: 'code', lines: ['x = 0', 'IF (a > 5)'] } };
    expect(readSeconds(code)).toBeCloseTo(readSeconds(q) + ('x = 0' + 'IF (a > 5)').length / READ_CPS);
    const table: Question = { ...q, figure: { kind: 'table', head: ['手法', 'ASIL C'], rows: [['手法1', '++']], note: '++＝強く推奨' } };
    expect(readSeconds(table)).toBeCloseTo(readSeconds(q) + ('手法' + 'ASIL C' + '手法1' + '++' + '++＝強く推奨').length / READ_CPS);
  });

  it('制限時間は、形式ごとの考える時間に読む時間を足したもの。長い問題ほど長い', () => {
    expect(start([longQ('1')]).current.paceLimit).toBe(Math.ceil(config.timeLimit.choice + 120 / READ_CPS));
    expect(start([longQ('1')]).current.paceLimit).toBeGreaterThan(start([choiceQ('1')]).current.paceLimit);
  });

  it('考える時間は、4択・○×が10秒、並べ替えが項目の数×4秒、組み合わせが組の数×5秒', () => {
    expect(thinkSeconds(choiceQ('1'), config)).toBe(10);
    expect(thinkSeconds(orderQ('1'), config)).toBe(3 * 4);
    expect(thinkSeconds(matchQ('1'), config)).toBe(3 * 5);
  });

  it('項目の多い組み合わせほど長く、少ないほど短い', () => {
    const six: Question = { id: 'm6', type: 'match', text: '問題', pairs: [['あ', 'A'], ['い', 'B'], ['う', 'C'], ['え', 'D'], ['お', 'E'], ['か', 'F']], explain: '解説', source: '出典' };
    expect(start([six]).current.paceLimit).toBe(Math.ceil(readSeconds(six) + 6 * 5));
    expect(start([six]).current.paceLimit).toBeGreaterThan(start([matchQ('1')]).current.paceLimit);
  });

  it('せかすで縮むのは考える時間だけ。読む時間は削らない（長い4択でも、読む時間＋6秒は残る）', () => {
    const shown = Array.from({ length: 40 }, (_, i) => createBattle([longQ('1')], { ...config, intents: true }, fixedRng(i / 40)).current);
    expect(shown.find(p => p.intent === 'rush')!.paceLimit).toBe(Math.ceil(120 / READ_CPS + 6));
  });

  it('せかす・急ぐボス・時間の誓約が重なっても、かかるのは強いほう（6割）だけ', () => {
    for (let i = 0; i < 20; i++) {
      const p = createBattle([longQ('1')], { ...config, intents: true, rule: 'hurry', vows: ['quick'] }, fixedRng(i / 20)).current;
      expect(p.paceLimit).toBe(shrunk(longQ('1'), 0.6));
    }
    const shown = Array.from({ length: 40 }, (_, i) => createBattle([longQ('1')], { ...config, intents: true, vows: ['quick'] }, fixedRng(i / 40)).current);
    expect(shown.find(p => p.intent === 'rush')!.paceLimit).toBe(shrunk(longQ('1'), 0.6));
  });

  it('計算問題には「せかす」を出さない（ほかの問題には出る）', () => {
    const calcQ: Question = { ...(longQ('1') as ChoiceQuestion), calc: true };
    const intents = (q: Question) => Array.from({ length: 40 }, (_, i) => createBattle([q], { ...config, intents: true }, fixedRng(i / 40)).current.intent);
    expect(intents(longQ('1'))).toContain('rush');
    expect(intents(calcQ)).not.toContain('rush');
    expect(new Set(intents(calcQ))).toEqual(new Set(['strike', 'heavy', 'guard']));
  });

  describe('作戦は問題文の前に選ぶ（時計は問題文が出てから動く）', () => {
    const strikeOf = (c: Partial<BattleConfig>) =>
      Array.from({ length: 40 }, (_, i) => createBattle([longQ('1')], { ...config, ...c }, fixedRng(i / 40)).current).find(p => p.intent === 'strike')!;

    it('作戦を選ぶ戦いでも、制限時間に作戦の時間は足さない（作戦を選ぶあいだは問題文が見えず、時計も止まっている）', () => {
      expect(strikeOf({ intents: true }).paceLimit).toBe(plainLimit(longQ('1')));
      expect(strikeOf({ intents: true, rule: 'blind' }).paceLimit).toBe(plainLimit(longQ('1')));
    });
  });

  it('組み合わせ・並べ替えも、せかすで考える時間が6割になる（時間の誓約が効く）', () => {
    const p = createBattle([matchQ('1')], { ...config, intents: true, rule: 'hurry' }, fixedRng()).current;
    expect(p.paceLimit).toBe(Math.ceil(readSeconds(matchQ('1')) + 3 * 5 * 0.6));
    expect(p.paceLimit).toBeLessThan(plainLimit(matchQ('1')));
  });

  it('時間切れのダメージも、まちがえたときと同じく作戦の「ミス −N」になる（守ると減り、攻めると増える）', () => {
    // 55回目のプレイテスト：守るの「ミス −5」を見て時間切れになり、−10 を受けて表示と違うと感じた（4人）
    const s = withIntent(start([choiceQ('1')], { intents: true }), 'strike');
    for (const t of ['guard', 'normal', 'attack'] as const) {
      const c = chooseTactic(s, t);
      expect(timeoutQuestion(c).lastResult!.damageToPlayer, t).toBe(answerWrongly(c).lastResult!.damageToPlayer);
    }
    expect(timeoutQuestion(chooseTactic(s, 'guard')).lastResult!.damageToPlayer).toBeLessThan(config.enemyAttack);
    expect(timeoutQuestion(chooseTactic(s, 'attack')).lastResult!.damageToPlayer).toBe(config.enemyAttack * 2);
  });
});

describe('敵の予告', () => {
  it('予告を使わない戦闘（試験・手配書）では、いつも「ふつうの攻撃」', () => {
    const s = start([choiceQ('1')]);
    expect(s.current.intent).toBe('strike');
    expect(s.current.shownIntent).toBe('strike');
  });

  it('予告は乱数で決まり、ふつうの攻撃がいちばん多い', () => {
    const picks = Array.from({ length: 100 }, (_, i) => pickIntent(fixedRng(i / 100)));
    const count = (id: IntentId) => picks.filter(p => p === id).length;
    expect(count('strike')).toBeGreaterThan(count('heavy'));
    for (const id of ['strike', 'heavy', 'rush', 'guard'] as const) expect(count(id)).toBeGreaterThan(0);
  });

  it('大振り：まちがえると受けるダメージが2倍。攻めるとさらに2倍', () => {
    const s = withIntent(start([choiceQ('1')]), 'heavy');
    expect(answerWrongly(s).lastResult!.damageToPlayer).toBe(50);
    expect(answerWrongly(chooseTactic(s, 'attack')).lastResult!.damageToPlayer).toBe(100);
    expect(answerCorrectly(s).lastResult!.damageToEnemy).toBe(10);
  });

  it('身構える：与えるダメージが半分', () => {
    expect(answerCorrectly(withIntent(start([choiceQ('1')]), 'guard')).lastResult!.damageToEnemy).toBe(5);
  });

  it('せかす：制限時間が6割になる', () => {
    const q = choiceQ('1');
    const shown = Array.from({ length: 40 }, (_, i) => createBattle([q], { ...config, intents: true }, fixedRng(i / 40)).current);
    expect(shown.find(p => p.intent === 'rush')!.paceLimit).toBe(shrunk(q, 0.6));
    expect(shown.find(p => p.intent === 'strike')!.paceLimit).toBe(plainLimit(q));
  });
});

describe('戦いの中で HP を回復する（最後のルートコーズの応急手当）', () => {
  it('HP を回復する。最大 HP は超えない', () => {
    const s = { ...start([choiceQ('1')], { playerMaxHp: 100 }), playerHp: 40 };
    expect(healPlayer(s, 30).playerHp).toBe(70);
    expect(healPlayer({ ...s, playerHp: 90 }, 30).playerHp).toBe(100);
  });
});

describe('作戦のボタンに出す、受けるダメージの見込み（38回目のプレイテスト）', () => {
  const qs = [choiceQ('1'), choiceQ('2')];
  it('予告が見えていれば、作戦ごとに「正解しても受ける反撃」と「まちがえたときのダメージ」を出す', () => {
    const s = withIntent(start(qs, { intents: true, enemyAttack: 20 }), 'strike');
    expect(forecast(s, 'guard')).toEqual({ counter: 2, miss: 10 });
    expect(forecast(s, 'normal')).toEqual({ counter: 4, miss: 20 });
    expect(forecast(s, 'attack')).toEqual({ counter: 8, miss: 40 });
    // 身構える：正解なら反撃は来ない
    expect(forecast(withIntent(s, 'guard'), 'attack')).toEqual({ counter: 0, miss: 40 });
  });

  it('出した見込みは、答えたときに実際に受けるダメージと同じ', () => {
    const s = withIntent(start(qs, { intents: true, enemyAttack: 30, enemyMaxHp: 1000 }), 'heavy');
    for (const t of ['guard', 'normal', 'attack'] as const) {
      const f = forecast(s, t)!;
      expect(answerCorrectly(chooseTactic(s, t)).lastResult!.damageToPlayer, t).toBe(f.counter);
      expect(answerWrongly(chooseTactic(s, t)).lastResult!.damageToPlayer, t).toBe(f.miss);
    }
  });

  it('予告が見えないとき・予告の無い戦いでは出さない', () => {
    expect(forecast(withIntent(start(qs, { intents: true }), 'strike', 'unknown'), 'attack')).toBeNull();
    expect(forecast(start(qs, { intents: false }), 'attack')).toBeNull();
  });

  it('最後のルートコーズの第2形態で攻めると、反撃の見込みも重くなる', () => {
    const s = proceed(answerCorrectly(start(qs, { intents: true, enemyMaxHp: 10, playerMaxHp: 1000, phase2: { hp: 500, heal: 0, rules: ['hidden'], attack: 40, attackCounter: 2 } })));
    const p2 = withIntent({ ...s, current: { ...s.current, rule: 'armor' } }, 'strike');
    expect(forecast(p2, 'normal')).toEqual({ counter: 8, miss: 40 });
    expect(forecast(p2, 'attack')).toEqual({ counter: 32, miss: 80 });
  });
});

describe('最後のルートコーズの第2形態', () => {
  const RULES: BossRule[] = ['hidden', 'armor', 'hurry'];
  const qs = [choiceQ('1'), choiceQ('2'), choiceQ('3'), choiceQ('4')];
  const final = (overrides: Partial<BattleConfig> = {}) =>
    start(qs, { rule: 'enrage', intents: true, enemyMaxHp: 10, playerMaxHp: 1000, phase2: { hp: 50, heal: 20, rules: RULES }, ...overrides });

  it('第1形態のHPが尽きると、第2形態として満タンで起き上がり、プレイヤーは少し回復する（そのターンの反撃は無い）', () => {
    const before = { ...final(), playerHp: 40 };
    const s = answerCorrectly(before);
    expect(s.lastResult!.awakened).toBe(true);
    expect(s.enemyHp).toBe(50);
    expect(s.config.enemyMaxHp).toBe(50);
    expect(s.playerHp).toBe(60);
    // 難問の回復とは分けて返す（「難問クリアでHP+」に混ざって出ていた）
    expect(s.lastResult!.awakeHeal).toBe(20);
    expect(s.lastResult!.healed).toBeUndefined();
    expect(proceed(s).phase).toBe('question');
  });

  it('第2形態では、1問ごとに地域のボスのルールを順に使う', () => {
    let s = proceed(answerCorrectly(final()));
    const used: (BossRule | undefined)[] = [];
    for (let i = 0; i < 4; i++) {
      used.push(s.current.rule);
      s = proceed(answerWrongly(s));
    }
    expect(used).toEqual(['hidden', 'armor', 'hurry', 'hidden']);
  });

  it('第2形態のルールは、その問題で効く（予告が見えない・クリティカルでないと半減・制限時間が6割）', () => {
    let s = proceed(answerCorrectly(final()));
    expect(s.current.shownIntent).toBe('unknown');
    s = proceed(answerWrongly(s));
    expect(answerCorrectly(withIntent(s, 'strike'), s.current.timeLimit).lastResult!.damageToEnemy).toBe(5);
    s = proceed(answerWrongly(s));
    expect(s.current.paceLimit).toBe(shrunk(s.current.question, 0.6));
  });

  it('第2形態で「攻める」を選ぶと、正解しても受ける反撃がさらに重くなる（ふつう・守る、第1形態は変わらない）', () => {
    const cfg = (o: Partial<BattleConfig> = {}) => final({ enemyAttack: 40, phase2: { hp: 500, heal: 0, rules: RULES, attack: 40, attackCounter: 1.5 }, ...o });
    const counter = (s: BattleState, t: 'attack' | 'normal' | 'guard') => answerCorrectly(withIntent(chooseTactic({ ...s, current: { ...s.current, rule: 'hidden' } }, t), 'strike')).lastResult!.damageToPlayer;
    const p2 = proceed(answerCorrectly(cfg()));
    // ふつうの攻撃の反撃は 40 × 0.2 = 8。攻めると 2倍 × 1.5倍
    expect(counter(p2, 'normal')).toBe(8);
    expect(counter(p2, 'attack')).toBe(24);
    expect(counter(p2, 'guard')).toBe(4);
    // 第1形態の攻めるは 2倍のまま
    expect(counter(cfg({ enemyMaxHp: 1000 }), 'attack')).toBe(16);
  });

  it('第2形態のHPが尽きたら勝ち（もう起き上がらない）', () => {
    let s = proceed(answerCorrectly(final()));
    s = { ...s, enemyHp: 1 };
    s = answerCorrectly(s);
    expect(s.lastResult!.awakened).toBeFalsy();
    expect(proceed(s).phase).toBe('won');
  });

  it('第1形態では、ふだんのルール（HP半分で毎回大振り）のまま', () => {
    const s = final({ enemyMaxHp: 100 });
    expect(s.current.rule).toBeUndefined();
    expect(proceed(answerCorrectly({ ...s, enemyHp: 40 })).current.intent).toBe('heavy');
  });

  it('保存した戦いを戻しても、第2形態とルールの順は続きから', () => {
    const s = proceed(answerWrongly(proceed(answerCorrectly(final()))));
    const back = restoreBattle(JSON.parse(JSON.stringify(snapshotBattle(s))), id => qs.find(q => q.id === id))!;
    expect(back.config.enemyMaxHp).toBe(50);
    expect(back.current.rule).toBe('armor');
    expect(proceed(answerWrongly(back)).current.rule).toBe('hurry');
  });
});

describe('ボスのルール', () => {
  const boss = (rule: BattleConfig['rule'], overrides: Partial<BattleConfig> = {}) => start([choiceQ('1'), choiceQ('2'), choiceQ('3')], { rule, intents: true, ...overrides });

  it('確認したつもり：一度倒しても、1回だけHP4割で起き上がる', () => {
    let s = answerCorrectly(boss('revive', { enemyMaxHp: 10 }));
    expect(s.lastResult!.revived).toBe(true);
    expect(s.enemyHp).toBe(4);
    s = answerCorrectly(proceed(s));
    expect(s.lastResult!.revived).toBeFalsy();
    expect(s.enemyHp).toBe(0);
    expect(proceed(s).phase).toBe('won');
  });

  it('計画は頭の中：予告が見えない', () => {
    const s = boss('hidden');
    expect(s.current.shownIntent).toBe('unknown');
  });

  it('性能はリリース後に：制限時間がいつも6割（せかすは出ない）', () => {
    for (let i = 0; i < 20; i++) {
      const p = createBattle([choiceQ('1')], { ...config, intents: true, rule: 'hurry' }, fixedRng(i / 20)).current;
      expect(p.intent).not.toBe('rush');
      expect(p.paceLimit).toBe(shrunk(choiceQ('1'), 0.6));
    }
  });

  it('自動化すれば全部解決：まちがえるたびに、ボスのHPが回復する', () => {
    const s = { ...boss('regen'), enemyHp: 40 };
    const r = answerWrongly(withIntent(s, 'strike'));
    expect(r.enemyHp).toBe(52);
    expect(r.lastResult!.regen).toBe(12);
  });

  it('ベロシティを上げろ：この戦いで続けて正解するほど制限時間が縮み、まちがえると元に戻る（せかすは出ない）', () => {
    const q = choiceQ('1');
    let s = boss('velocity');
    expect(s.current.paceLimit).toBe(shrunk(q, 1));
    s = proceed(answerCorrectly(s));
    expect(s.current.paceLimit).toBe(shrunk(q, 0.9));
    s = proceed(answerCorrectly(s));
    expect(s.current.paceLimit).toBe(shrunk(q, 0.8));
    s = proceed(answerWrongly(s));
    expect(s.current.paceLimit).toBe(shrunk(q, 1));
    for (let i = 0; i < 20; i++) expect(createBattle([q], { ...config, intents: true, rule: 'velocity' }, fixedRng(i / 20)).current.intent).not.toBe('rush');
  });

  it('ベロシティを上げろ：縮むのは1問ごとに1割ずつで、6割より短くはならない', () => {
    expect([0, 1, 2, 3, 4, 5, 9].map(velocityRatio)).toEqual([1, 0.9, 0.8, 0.7, 0.6, 0.6, 0.6]);
  });

  it('ベロシティを上げろ：時間が縮んだときと、元に戻ったときを結果に残す（画面で知らせる）', () => {
    let s = answerCorrectly(boss('velocity'));
    expect(s.lastResult!.hastened).toBe(0.9);
    s = answerWrongly(proceed(s));
    expect(s.lastResult!.paceReset).toBe(true);
    s = answerWrongly(proceed(s));
    expect(s.lastResult!.paceReset).toBeFalsy();
    expect(answerCorrectly(boss('hurry')).lastResult!.hastened).toBeUndefined();
  });

  it('ベロシティを上げろ：1問目の正解からダメージが通る', () => {
    const s = answerCorrectly(withIntent(boss('velocity'), 'strike'));
    expect(s.lastResult!.damageToEnemy).toBeGreaterThan(0);
  });

  it('AIが言うなら正しい：ときどき予告がウソになる。ウソだったことは答えたあとに分かる', () => {
    const states = Array.from({ length: 40 }, (_, i) => createBattle([choiceQ('1')], { ...config, intents: true, rule: 'liar' }, fixedRng(i / 40)));
    const lies = states.filter(s => s.current.shownIntent !== s.current.intent);
    expect(lies.length).toBeGreaterThan(0);
    expect(lies.length).toBeLessThan(states.length / 2);
    expect(answerWrongly(lies[0]).lastResult!.lied).toBe(true);
    expect(answerWrongly(states.find(s => s.current.shownIntent === s.current.intent)!).lastResult!.lied).toBeFalsy();
  });

  it('実機は使っていません：クリティカルでないとダメージが半分', () => {
    const s = withIntent(boss('armor'), 'strike');
    expect(answerCorrectly(s, 15).lastResult!.damageToEnemy).toBe(5);
    expect(answerCorrectly(s, 1).lastResult!.damageToEnemy).toBe(15);
  });

  it('テストはあとでいっか：HPが半分を切ると、予告がいつも大振りになる', () => {
    const s = createBattle([choiceQ('1'), choiceQ('2')], { ...config, intents: true, rule: 'enrage', enemyMaxHp: 100 }, fixedRng(0.1));
    expect(s.current.intent).toBe('strike');
    const fb = answerCorrectly(s);
    expect(proceed({ ...fb, enemyHp: 60 }).current.intent).toBe('strike');
    expect(proceed({ ...fb, enemyHp: 50 }).current.intent).toBe('heavy');
  });

  it('言葉がそろっていない：まちがえた問題を、1問はさんでもう一度聞いてくる', () => {
    const qs = [choiceQ('1'), choiceQ('2'), choiceQ('3'), choiceQ('4')];
    const s = createBattle(qs, { ...config, rule: 'echo' }, fixedRng(0.5), { keepOrder: true });
    const first = s.current.question.id;
    const wrong = answerWrongly(s);
    expect(wrong.lastResult!.echo).toBe(true);
    const second = proceed(wrong);
    expect(second.current.question.id).not.toBe(first);
    expect(proceed(answerCorrectly(second)).current.question.id).toBe(first);
  });

  it('言葉がそろっていない：正解した問題・ほかのボスのまちがいは、聞き返さない', () => {
    const qs = [choiceQ('1'), choiceQ('2'), choiceQ('3'), choiceQ('4')];
    const echo = createBattle(qs, { ...config, rule: 'echo' }, fixedRng(0.5), { keepOrder: true });
    expect(answerCorrectly(echo).lastResult!.echo).toBeFalsy();
    const plain = createBattle(qs, { ...config, rule: 'armor' }, fixedRng(0.5), { keepOrder: true });
    expect(answerWrongly(plain).lastResult!.echo).toBeFalsy();
    const next = proceed(answerWrongly(plain));
    expect(proceed(answerCorrectly(next)).current.question.id).toBe('3');
  });
});


describe('敵は毎ターン予告どおり動く（正解しても、倒しきれなければ反撃が来る）', () => {
  const fight = (intent: IntentId, overrides: Partial<BattleConfig> = {}) =>
    withIntent(start([choiceQ('1'), choiceQ('2')], { intents: true, enemyAttack: 20, enemyMaxHp: 100, ...overrides }), intent);

  it('ふつうの攻撃：正解しても、敵が倒れなければ攻撃力の2割を受ける', () => {
    const s = answerCorrectly(fight('strike'));
    expect(s.lastResult!.damageToPlayer).toBe(4);
    expect(s.playerHp).toBe(96);
  });

  it('大振り：正解しても攻撃力の半分を受ける。攻めると2倍', () => {
    const s = fight('heavy');
    expect(answerCorrectly(s).lastResult!.damageToPlayer).toBe(10);
    expect(answerCorrectly(chooseTactic(s, 'attack')).lastResult!.damageToPlayer).toBe(20);
  });

  it('守っても、正解したターンの反撃は来る。ただし半分', () => {
    for (const id of ['strike', 'heavy', 'rush'] as const) {
      const plain = answerCorrectly(fight(id)).lastResult!.damageToPlayer;
      const guarded = answerCorrectly(chooseTactic(fight(id), 'guard')).lastResult!.damageToPlayer;
      expect(guarded, id).toBeGreaterThan(0);
      expect(guarded, id).toBe(Math.round(plain / 2));
    }
  });

  it('正解したターンの反撃でHPが尽きたら、力尽きて戦いが終わる（倒れたのとは区別する）', () => {
    const s = answerCorrectly({ ...chooseTactic(fight('heavy'), 'attack'), playerHp: 15 });
    expect(s.playerHp).toBe(0);
    expect(s.lastResult!.damageToPlayer).toBe(15);
    expect(s.lastResult!.exhausted).toBe(true);
    const end = proceed(s);
    expect(end.phase).toBe('lost');
    expect(isExhausted(end)).toBe(true);
  });

  it('反撃でHPが尽きなければ、力尽きた扱いにしない', () => {
    const s = answerCorrectly(fight('heavy'));
    expect(s.lastResult!.exhausted).toBeUndefined();
    expect(isExhausted(proceed(s))).toBe(false);
  });

  it('まちがえたときは、HPが0になって倒れる（力尽きたのではない）', () => {
    const end = proceed(answerWrongly({ ...fight('heavy'), playerHp: 15 }));
    expect(end.phase).toBe('lost');
    expect(isExhausted(end)).toBe(false);
  });

  it('身構える：正解すれば反撃してこない', () => {
    expect(answerCorrectly(fight('guard')).lastResult!.damageToPlayer).toBe(0);
  });

  it('とどめを刺したら、反撃は来ない', () => {
    const s = answerCorrectly(fight('heavy', { enemyMaxHp: 10 }));
    expect(s.enemyHp).toBe(0);
    expect(s.lastResult!.damageToPlayer).toBe(0);
  });

  it('ボスが起き上がったときは、反撃は来ない', () => {
    const s = answerCorrectly(fight('heavy', { enemyMaxHp: 10, rule: 'revive' }));
    expect(s.lastResult!.revived).toBe(true);
    expect(s.lastResult!.damageToPlayer).toBe(0);
  });

  it('予告を使わない戦闘（試験・手配書）では、正解すればダメージを受けない', () => {
    const s = answerCorrectly(withIntent(start([choiceQ('1')], { enemyMaxHp: 100 }), 'heavy'));
    expect(s.lastResult!.damageToPlayer).toBe(0);
  });

  it('痛手の誓約で反撃が増えて尽きたときも、倒れたのではなく力尽きた扱い', () => {
    const s = answerCorrectly({ ...fight('heavy', { vows: ['pain'] }), playerHp: 8 });
    expect(s.playerHp).toBe(0);
    expect(isExhausted(proceed(s))).toBe(true);
  });
});

describe('誓約（出発前に自分で危険を足す）', () => {
  const vowed = (vows: NonNullable<BattleConfig['vows']>, overrides: Partial<BattleConfig> = {}) =>
    start([choiceQ('1'), choiceQ('2')], { intents: true, vows, enemyMaxHp: 100, ...overrides });

  it('時間が短い：制限時間が7割になる', () => {
    for (let i = 0; i < 20; i++) {
      const p = createBattle([choiceQ('1')], { ...config, intents: true, vows: ['quick'] }, fixedRng(i / 20)).current;
      expect(p.paceLimit).toBe(shrunk(choiceQ('1'), p.intent === 'rush' ? 0.6 : 0.7));
    }
  });

  it('予告が見えない：予告がいつも「？？？」になる', () => {
    expect(vowed(['dark']).current.shownIntent).toBe('unknown');
    expect(proceed(answerCorrectly(vowed(['dark']))).current.shownIntent).toBe('unknown');
  });

  it('札が見えない：作戦を選ぶときに、次の問題の札（難しさ・答え方）も伏せる（「テストベースはどこ」と同じ）', () => {
    expect(hidesPreview({ ...config, vows: ['blind'] })).toBe(true);
    expect(hidesPreview({ ...config, rule: 'blind' })).toBe(true);
    expect(hidesPreview({ ...config, vows: ['dark'] })).toBe(false);
  });

  it('敵が硬い：敵のHPが1.5倍になる', () => {
    const s = vowed(['tough']);
    expect(s.enemyHp).toBe(150);
    expect(s.config.enemyMaxHp).toBe(150);
  });

  it('どの誓約にも、戦闘の札に出す4文字以内の短い名前がある', () => {
    for (const v of VOW_IDS) {
      expect(VOWS[v].short.length, v).toBeGreaterThan(0);
      expect(VOWS[v].short.length, v).toBeLessThanOrEqual(4);
    }
    expect(VOW_IDS).toHaveLength(5);
  });

  it('痛手：受けるダメージが1.5倍（まちがえたときも、反撃も）', () => {
    expect(answerWrongly(withIntent(vowed(['pain'], { enemyAttack: 20 }), 'strike')).lastResult!.damageToPlayer).toBe(30);
    expect(answerCorrectly(withIntent(vowed(['pain'], { enemyAttack: 20 }), 'heavy')).lastResult!.damageToPlayer).toBe(15);
  });
});

describe('正解が続くと、難しい問題が出る', () => {
  // 問題の id の頭の文字を、その問題の難しさとする（e 易しい／n ふつう／h 難しい）
  const difficultyOf = (id: string): Difficulty => ({ e: 'easy', n: 'normal', h: 'hard' } as const)[id[0] as 'e' | 'n' | 'h'];
  const qs = ['ea', 'eb', 'na', 'ec', 'ha', 'ed', 'nb'].map(id => choiceQ(id));
  const begin = (streak = 0) => createBattle(qs, { ...config, enemyMaxHp: 999 }, fixedRng(), { keepOrder: true, difficultyOf, streak });

  it('連続正解が3問に届くまでは、渡した順のまま出る', () => {
    let s = begin();
    const ids = [s.current.question.id];
    for (let i = 0; i < 2; i++) {
      s = proceed(answerCorrectly(s));
      ids.push(s.current.question.id);
    }
    expect(ids).toEqual(['ea', 'eb', 'na']);
    expect(s.current.ramped).toBeFalsy();
  });

  it('連続正解が3問になると、次は「難しい」問題が先に出る', () => {
    let s = begin();
    for (let i = 0; i < 3; i++) s = proceed(answerCorrectly(s));
    expect(s.streak).toBe(3);
    expect(s.current.question.id).toBe('ha');
    expect(s.current.ramped).toBe(true);
  });

  it('「難しい」問題が無ければ「ふつう」の問題を出す。「易しい」問題は難問として出さない', () => {
    const noHard = createBattle(qs.filter(q => q.id !== 'ha'), { ...config }, fixedRng(), { keepOrder: true, difficultyOf, streak: 3 });
    expect(noHard.current.question.id).toBe('na');
    const easyOnly = createBattle(qs.filter(q => q.id[0] === 'e'), { ...config }, fixedRng(), { keepOrder: true, difficultyOf, streak: 3 });
    expect(easyOnly.current.question.id).toBe('ea');
    expect(easyOnly.current.ramped).toBeFalsy();
  });

  it('難問は3問続けて正解するごとに1問だけ。難問のあとは、また3問続くまでふつうの順に戻る', () => {
    let s = begin(3);
    expect(s.current.ramped).toBe(true);
    s = proceed(answerCorrectly(s));
    expect(s.streak).toBe(4);
    expect(s.current.ramped).toBeFalsy();
    s = proceed(answerCorrectly(s));
    expect(s.current.ramped).toBeFalsy();
    s = proceed(answerCorrectly(s));
    expect(s.streak).toBe(6);
    expect(s.current.ramped).toBe(true);
  });

  it('連続正解が9問・12問…でも、3問ごとに難問が来る', () => {
    expect(begin(9).current.ramped).toBe(true);
    expect(begin(9).current.question.id).toBe('ha');
    expect(begin(10).current.ramped).toBeFalsy();
  });

  it('まちがえると連続正解が0に戻り、ふつうの順に戻る', () => {
    const s = proceed(answerWrongly(begin(5)));
    expect(s.streak).toBe(0);
    expect(s.current.ramped).toBeFalsy();
  });

  it('連続正解の数は、前の戦いから持ちこせる', () => {
    expect(begin(3).streak).toBe(3);
    expect(begin(3).current.ramped).toBe(true);
  });

  it('同じ連戦ですでに出した問題は、難問として前へ出さない（無ければふつうの順のまま）', () => {
    const s = createBattle(qs, { ...config }, fixedRng(), { keepOrder: true, difficultyOf, streak: 3, asked: ['ha'] });
    expect(s.current.question.id).toBe('na');
    const none = createBattle(qs, { ...config }, fixedRng(), { keepOrder: true, difficultyOf, streak: 3, asked: ['ha', 'na', 'nb'] });
    expect(none.current.question.id).toBe('ea');
    expect(none.current.ramped).toBeFalsy();
  });

  it('前に正解したことのある問題は後回し。まだ解けていない「ふつう」を、解けた「難しい」より先に出す', () => {
    const solved = (id: string) => id === 'ha';
    const s = createBattle(qs, { ...config }, fixedRng(), { keepOrder: true, difficultyOf, streak: 3, solved });
    expect(s.current.question.id).toBe('na');
    expect(s.current.ramped).toBe(true);
  });

  it('難問になれる問題が全部解けていたら、解けた問題から「難しい」を先に出す', () => {
    const solved = (id: string) => id[0] !== 'e';
    const s = createBattle(qs, { ...config }, fixedRng(), { keepOrder: true, difficultyOf, streak: 3, solved });
    expect(s.current.question.id).toBe('ha');
    expect(s.current.ramped).toBe(true);
  });

  it('○×は難問として出さない（4択・並べ替え・組み合わせから選ぶ）', () => {
    const withOx = [choiceQ('ea'), oxQ('hx'), choiceQ('na')];
    const s = createBattle(withOx, { ...config }, fixedRng(), { keepOrder: true, difficultyOf, streak: 6 });
    expect(s.current.question.id).toBe('na');
  });

  it('難しさを渡さない戦い（試験など）では、並びは変わらない', () => {
    const s = createBattle(qs, { ...config }, fixedRng(), { keepOrder: true, streak: 6 });
    expect(s.current.question.id).toBe('ea');
  });
});

describe('時間切れのときに、途中まで入れた答え', () => {
  it('並べ替えは、選んだところまでを答えとして残す', () => {
    expect(partialResponse(orderQ('1'), ['二', '一'], [])).toEqual({ type: 'order', sequence: ['二', '一'] });
  });

  it('組み合わせは、結んだ組を答えとして残す', () => {
    expect(partialResponse(matchQ('1'), [], [['あ', 'A'], ['い', 'C']])).toEqual({ type: 'match', pairs: [['あ', 'A'], ['い', 'C']] });
  });

  it('何も入れていなければ、答えは無い', () => {
    expect(partialResponse(orderQ('1'), [], [])).toBeNull();
    expect(partialResponse(matchQ('1'), [], [])).toBeNull();
  });

  it('4択・○×は押す前に時間が切れるので、答えは無い', () => {
    expect(partialResponse(choiceQ('1'), ['一'], [['あ', 'A']])).toBeNull();
  });
});

describe('「2つ選べ」', () => {
  const multiQ = (id: string): Question => ({
    id, type: 'multi', text: `正しいものを2つ選ぼう${id}`, choices: ['A', 'B', 'C', 'D', 'E'], answers: [1, 3], explain: '解説', source: '出典',
  });

  it('2つとも合っていれば正解。選んだ順は問わない', () => {
    const s = start([multiQ('1')]);
    expect(answerQuestion(s, { type: 'multi', indices: [3, 1] }, 5).lastResult?.correct).toBe(true);
  });

  it('1つだけ合っていても不正解で、まちがえたときと同じダメージを受け、連続正解も0に戻る', () => {
    const s = createBattle([multiQ('1')], { ...config }, fixedRng(), { streak: 2 });
    const r = answerQuestion(s, { type: 'multi', indices: [1, 2] }, 5).lastResult!;
    expect(r.correct).toBe(false);
    expect(r.damageToPlayer).toBe(config.enemyAttack);
    expect(r.streak).toBe(0);
  });

  it('同じ選択肢を2回数えても正解にならない', () => {
    const s = start([multiQ('1')]);
    expect(answerQuestion(s, { type: 'multi', indices: [1, 1] }, 5).lastResult?.correct).toBe(false);
    expect(answerQuestion(s, { type: 'multi', indices: [1, 3, 0] }, 5).lastResult?.correct).toBe(false);
  });

  it('いくつ合っていたかを数える（解説で「1つは合ってた」と見せるため）', () => {
    const q = multiQ('1');
    expect(multiHits(q, [1, 2])).toBe(1);
    expect(multiHits(q, [0, 2])).toBe(0);
    expect(multiHits(q, [3, 1])).toBe(2);
  });

  it('考える時間は15秒（4択の10秒より長い）', () => {
    expect(thinkSeconds(multiQ('1'), config)).toBe(15);
    expect(thinkSeconds(choiceQ('2'), config)).toBe(10);
  });

  it('読む時間には、5つの選択肢も入る', () => {
    const q = multiQ('1');
    expect(readSeconds(q)).toBeCloseTo((q.text.length + 5) / READ_CPS);
  });

  it('選択肢の並びは5つとも混ぜて出す', () => {
    const p = createBattle([multiQ('1')], config, () => 0.3).current;
    expect([...p.choiceOrder].sort()).toEqual([0, 1, 2, 3, 4]);
  });

  it('切り分けは、まちがいを2つ消して3つから2つ選ぶ形にする（正解は消さない）', () => {
    for (let i = 0; i < 10; i++) {
      const gone = cutChoices(start([multiQ('1')]).current, () => i / 10);
      expect(gone).toHaveLength(2);
      expect(gone.some(g => g === 1 || g === 3)).toBe(false);
    }
  });

  it('時間切れのときは、選びかけの答えを解説に出す（何も選んでいなければ出さない）', () => {
    expect(partialResponse(multiQ('1'), [], [], [2])).toEqual({ type: 'multi', indices: [2] });
    expect(partialResponse(multiQ('1'), [], [], [])).toBeNull();
  });

  it('連続正解の難問に選ばれる（○×とちがって除かない）', () => {
    const s = createBattle([choiceQ('1'), multiQ('m')], config, fixedRng(), { keepOrder: true, streak: 3, difficultyOf: id => (id === 'm' ? 'hard' : 'easy') });
    expect(s.current.question.id).toBe('m');
    expect(s.current.ramped).toBe(true);
  });
});

describe('1問目を決めて出す戦い（草原の1周目の3体目・4体目）', () => {
  it('連続正解で難問の番でも、1問目は差し替えない', () => {
    const s = createBattle([matchQ('lead'), choiceQ('h')], config, fixedRng(), { keepOrder: true, streak: 3, difficultyOf: id => (id === 'h' ? 'hard' : 'easy'), fixedFirst: true });
    expect(s.current.question.id).toBe('lead');
    expect(s.current.ramped).toBeUndefined();
  });
});

describe('読み込み直しても続きから戦えるよう、戦いの状態を保存する', () => {
  const qs = [choiceQ('1'), orderQ('2'), matchQ('3'), choiceQ('4', 2)];
  const bank = new Map(qs.map(q => [q.id, q]));
  const find = (id: string) => bank.get(id);
  /** 保存して文字にし、読み込み直して戻す（localStorage を通したのと同じ） */
  const reload = (s: BattleState, opts: Parameters<typeof restoreBattle>[2] = {}) =>
    restoreBattle(JSON.parse(JSON.stringify(snapshotBattle(s))), find, opts);
  const begin = () => createBattle(qs, { ...config, intents: true }, Math.random, { keepOrder: true, playerHp: 80, streak: 2 });

  it('問題が出ている途中で戻すと、同じ問題・同じ選択肢の並び・同じ予告・同じHPで続く（読み込み直しで問題を引き直せない）', () => {
    const s = proceed(answerCorrectly(begin()));
    const back = reload(s)!;
    expect(back.phase).toBe('question');
    expect(back.current).toEqual(s.current);
    expect([back.playerHp, back.enemyHp, back.combo, back.streak, back.answeredCount, back.correctCount]).toEqual([s.playerHp, s.enemyHp, s.combo, s.streak, s.answeredCount, s.correctCount]);
    expect(back.queue.map(q => q.id)).toEqual(s.queue.map(q => q.id));
    expect(back.pool.map(q => q.id)).toEqual(s.pool.map(q => q.id));
  });

  it('戻した戦いは、そのまま答えて続けられ、同じ答えなら同じ結果になる', () => {
    const s = proceed(answerCorrectly(begin()));
    const back = reload(s, { rng: fixedRng() })!;
    expect(answerCorrectly(back, 3).enemyHp).toBe(answerCorrectly(s, 3).enemyHp);
    expect(answerWrongly(back).playerHp).toBe(answerWrongly(s).playerHp);
  });

  it('作戦を選んだあとに戻すと、作戦は選び直しになる（問題は同じ）', () => {
    const s = chooseTactic(begin(), 'attack');
    const back = reload(s)!;
    expect(back.tactic).toBe('normal');
    expect(back.current.question.id).toBe(s.current.question.id);
  });

  it('問題文が出たあと（作戦を選び終えたあと）に戻すと、作戦はそのまま（読み込み直しで、問題を見てから作戦を選び直せない）', () => {
    const s = chooseTactic(begin(), 'attack');
    expect(reload(s, { asking: true })!.tactic).toBe('attack');
  });

  it('解説を出している途中で戻すと、答えた結果（ダメージ・正誤）が残っている', () => {
    const s = answerWrongly(begin());
    const back = reload(s)!;
    expect(back.phase).toBe('feedback');
    expect(back.lastResult).toEqual(s.lastResult);
    expect(back.playerHp).toBe(s.playerHp);
  });

  it('まちがえて倒れたあとに戻しても、負けたまま（読み込み直しで負けを消せない）', () => {
    let s = createBattle(qs, { ...config, enemyAttack: 100 }, fixedRng(), { keepOrder: true });
    s = proceed(answerWrongly(s));
    expect(s.phase).toBe('lost');
    expect(reload(s)!.phase).toBe('lost');
  });

  it('連続正解の難問の選び方は、戻すときに渡し直したものを使う（関数と乱数は保存しない）', () => {
    const difficultyOf = (): Difficulty => 'hard';
    const solved = () => false;
    const back = reload(begin(), { difficultyOf, solved })!;
    expect(back.difficultyOf).toBe(difficultyOf);
    expect(back.solved).toBe(solved);
    expect(typeof back.rng).toBe('function');
    expect(JSON.stringify(snapshotBattle(begin()))).not.toContain('function');
  });

  it('保存した問題が無くなっていたら（問題を直して消したあと）、山からは除いて続ける', () => {
    const s = begin();
    const gone = s.queue[0].id;
    const back = restoreBattle(JSON.parse(JSON.stringify(snapshotBattle(s))), id => (id === gone ? undefined : find(id)))!;
    expect(back.queue.map(q => q.id)).not.toContain(gone);
    expect(back.pool.map(q => q.id)).not.toContain(gone);
  });

  it('いま出ている問題が無くなっていたら、戻せない（null）', () => {
    const s = begin();
    const cur = s.current.question.id;
    expect(restoreBattle(JSON.parse(JSON.stringify(snapshotBattle(s))), id => (id === cur ? undefined : find(id)))).toBeNull();
  });

  it('壊れた保存データは戻せない（null）', () => {
    expect(restoreBattle({} as never, find)).toBeNull();
    expect(restoreBattle(null as never, find)).toBeNull();
  });
});

describe('背水（道具のカード）：HPが3割以下のとき、作戦を選ぶ前に使う', () => {
  const low = (hp = 20, qs = [choiceQ('1'), choiceQ('2')]) => ({ ...start(qs), playerHp: hp });

  it('HPが3割以下のときだけ使える。3割を超えていれば何も変わらない', () => {
    expect(canLastStand(low(30))).toBe(true);
    expect(canLastStand(low(31))).toBe(false);
    expect(useLastStand(low(31)).lastStand).toBeFalsy();
    expect(useLastStand(low(30)).lastStand).toBe(true);
  });

  it('1問に1回だけ。答えたあと（解説の場面）には使えない', () => {
    expect(canLastStand(useLastStand(low()))).toBe(false);
    expect(canLastStand(answerCorrectly(low()))).toBe(false);
  });

  it('攻める：与えるダメージが3倍になる（ふだんは2倍）。まちがえたときのダメージは攻めると同じ', () => {
    const s = chooseTactic(useLastStand(low(30)), 'attack');
    expect(answerCorrectly(s).lastResult!.damageToEnemy).toBe(30);
    expect(answerWrongly(s).lastResult!.damageToPlayer).toBe(50);
    expect(answerWrongly(s).playerHp).toBe(0);
  });

  it('守る：まちがえてHPが尽きるダメージを受けても、HP1で踏みとどまる', () => {
    const s = chooseTactic(useLastStand(low(5)), 'guard');
    const r = answerWrongly(s);
    expect(r.playerHp).toBe(1);
    expect(r.lastResult!.damageToPlayer).toBe(4);
    expect(r.lastResult!.heldOn).toBe(true);
  });

  it('守る：時間切れでも、正解したあとの反撃でも、HP1で踏みとどまる', () => {
    const s = chooseTactic(useLastStand(low(1)), 'guard');
    expect(timeoutQuestion(s).playerHp).toBe(1);
    const hit = answerCorrectly(withIntent(chooseTactic(useLastStand({ ...start([choiceQ('1'), choiceQ('2')], { enemyMaxHp: 999 }), playerHp: 1 }), 'guard'), 'heavy'));
    expect(hit.playerHp).toBe(1);
    expect(hit.lastResult!.exhausted).toBeFalsy();
  });

  it('守る：HPが尽きないダメージなら、いつもの守ると同じ（踏みとどまりは出ない）', () => {
    const r = answerWrongly(chooseTactic(useLastStand(low(30)), 'guard'));
    expect(r.lastResult!.damageToPlayer).toBe(13);
    expect(r.lastResult!.heldOn).toBeFalsy();
  });

  it('ふつう：何も変わらない（まちがえれば倒れる）', () => {
    const r = answerWrongly(useLastStand(low(5)));
    expect(r.playerHp).toBe(0);
  });

  it('効き目はその1問だけ。次の問題に進むと切れる', () => {
    const next = proceed(answerCorrectly(chooseTactic(useLastStand(low(30)), 'attack')));
    expect(next.phase).toBe('question');
    expect(next.lastStand).toBeFalsy();
  });

  it('途中を保存して戻しても、使ったことは残る（使ったカードは戻らないので）', () => {
    const s = useLastStand(low(30));
    const back = restoreBattle(snapshotBattle(s), id => s.pool.find(q => q.id === id));
    expect(back!.lastStand).toBe(true);
  });
});

describe('難問に正解すると、HPが少し回復する（連続正解のごほうび）', () => {
  const difficultyOf = (id: string): Difficulty => ({ e: 'easy', n: 'normal', h: 'hard' } as const)[id[0] as 'e' | 'n' | 'h'];
  const qs = ['ea', 'eb', 'ha', 'ec'].map(id => choiceQ(id));
  /** 連続正解 3 を持ちこんで始める（1問目が難問になる） */
  const ramped = (playerHp: number, over: Partial<BattleConfig> = {}) =>
    createBattle(qs, { ...config, enemyMaxHp: 999, ...over }, fixedRng(), { keepOrder: true, difficultyOf, streak: 3, playerHp });

  it('難問に正解すると、HPが回復する', () => {
    const s = ramped(50);
    expect(s.current.ramped).toBe(true);
    const r = answerCorrectly(s);
    expect(r.playerHp).toBe(50 + RAMP_HEAL);
    expect(r.lastResult!.healed).toBe(RAMP_HEAL);
  });

  it('満タンを超えては回復しない', () => {
    const r = answerCorrectly(ramped(config.playerMaxHp - 3));
    expect(r.playerHp).toBe(config.playerMaxHp);
    expect(r.lastResult!.healed).toBe(3);
  });

  it('満タンなら回復は出さない', () => {
    expect(answerCorrectly(ramped(config.playerMaxHp)).lastResult!.healed).toBeFalsy();
  });

  it('難問をまちがえたら回復しない', () => {
    const r = answerWrongly(ramped(50));
    expect(r.lastResult!.healed).toBeFalsy();
    expect(r.playerHp).toBeLessThan(50);
  });

  it('難問でない問題に正解しても回復しない', () => {
    const r = answerCorrectly(createBattle(qs, { ...config, enemyMaxHp: 999 }, fixedRng(), { keepOrder: true, difficultyOf, playerHp: 50 }));
    expect(r.playerHp).toBe(50);
    expect(r.lastResult!.healed).toBeFalsy();
  });

  it('回復は反撃より先：回復したぶんで、反撃に耐えられることがある', () => {
    const s = withIntent(ramped(5, { intents: true, enemyAttack: 25 }), 'heavy');
    const r = answerCorrectly(s);
    expect(r.lastResult!.healed).toBe(RAMP_HEAL);
    expect(r.playerHp).toBe(5 + RAMP_HEAL - r.lastResult!.damageToPlayer);
  });

  // 48回目のプレイテスト：155/155 で守るに正解して 147/155 になり、「HP+10」も出なかった（回復を満タンで切ってから反撃を引いていた）
  it('満タン近くでも、反撃のぶんは回復で埋める（回復を満タンで切るのは、反撃を引いたあと）', () => {
    const full = answerCorrectly(withIntent(ramped(config.playerMaxHp, { intents: true, enemyAttack: 12 }), 'heavy'));
    const counter = full.lastResult!.damageToPlayer;
    expect(counter).toBeGreaterThan(0);
    expect(counter).toBeLessThan(RAMP_HEAL);
    expect(full.playerHp).toBe(config.playerMaxHp);
    expect(full.lastResult!.healed).toBe(counter);
    const near = answerCorrectly(withIntent(ramped(config.playerMaxHp - 3, { intents: true, enemyAttack: 12 }), 'heavy'));
    expect(near.playerHp).toBe(Math.min(config.playerMaxHp, config.playerMaxHp - 3 + RAMP_HEAL - counter));
  });
});

describe('地下迷宮の遺物と、本番環境の罠（戦闘の側の効き目）', () => {
  const qs = () => [choiceQ('1'), choiceQ('2'), choiceQ('3')];
  const fight = (over: Partial<BattleConfig> = {}) => start(qs(), { enemyMaxHp: 999, comboBonus: 0, intents: true, ...over });

  it('テストハーネス：その戦いの最初の1問は、正解しても反撃を受けない', () => {
    const first = answerCorrectly(withIntent(fight({ relics: { harness: true } }), 'heavy'));
    expect(first.lastResult!.damageToPlayer).toBe(0);
    const second = answerCorrectly(withIntent(proceed(first), 'heavy'));
    expect(second.lastResult!.damageToPlayer).toBeGreaterThan(0);
  });

  it('テストハーネスが反撃を止めたら、効いた印を付ける（止める反撃が無ければ付けない）', () => {
    expect(answerCorrectly(withIntent(fight({ relics: { harness: true } }), 'heavy')).lastResult!.harnessed).toBe(true);
    expect(answerCorrectly(withIntent(fight(), 'heavy')).lastResult!.harnessed).toBeUndefined();
    const first = answerCorrectly(withIntent(fight({ relics: { harness: true } }), 'heavy'));
    expect(answerCorrectly(withIntent(proceed(first), 'heavy')).lastResult!.harnessed).toBeUndefined();
  });

  it('アサーションで増えたダメージを、効いた印として返す', () => {
    const a1 = answerCorrectly(withIntent(fight({ relics: { assertion: 3 } }), 'strike'));
    expect(a1.lastResult!.assertion).toBe(3);
    expect(answerCorrectly(withIntent(proceed(a1), 'strike')).lastResult!.assertion).toBe(4);
    expect(answerCorrectly(withIntent(fight(), 'strike')).lastResult!.assertion).toBeUndefined();
  });

  it('ログで時間がのびた問題には、効いた印を付ける', () => {
    expect(proceed(answerWrongly(fight({ relics: { log: true } }))).current.extended).toBe(true);
    expect(proceed(answerCorrectly(fight({ relics: { log: true } }))).current.extended).toBeUndefined();
  });

  it('灯が伏せられた予告を見せたときだけ、効いた印を付ける', () => {
    expect(fight({ trap: true, relics: { lamp: true } }).current.revealed).toBe(true);
    expect(fight({ relics: { lamp: true } }).current.revealed).toBeUndefined();
  });

  it('アサーション：正解するたびに与えるダメージが1ずつ増える（前の階までの正解の数から始まる）', () => {
    const plain = answerCorrectly(withIntent(fight(), 'strike')).lastResult!.damageToEnemy;
    const a1 = answerCorrectly(withIntent(fight({ relics: { assertion: 3 } }), 'strike'));
    expect(a1.lastResult!.damageToEnemy).toBe(plain + 3);
    const a2 = answerCorrectly(withIntent(proceed(a1), 'strike'));
    expect(a2.lastResult!.damageToEnemy).toBe(plain + 4);
  });

  it('アサーションの上乗せは+20まで（深い迷宮で上限なく増え、深い主ほど早く倒れていた）', () => {
    expect(ASSERTION_MAX).toBe(20);
    const plain = answerCorrectly(withIntent(fight(), 'strike')).lastResult!.damageToEnemy;
    const a1 = answerCorrectly(withIntent(fight({ relics: { assertion: 19 } }), 'strike'));
    expect(a1.lastResult!.damageToEnemy).toBe(plain + 19);
    const a2 = answerCorrectly(withIntent(proceed(a1), 'strike'));
    expect(a2.lastResult!.damageToEnemy).toBe(plain + 20);
    const a3 = answerCorrectly(withIntent(proceed(a2), 'strike'));
    expect(a3.lastResult!.damageToEnemy).toBe(plain + 20);
    expect(a3.lastResult!.assertion).toBe(20);
  });

  it('いまのアサーションの上乗せ：持っていなければ null、あれば上限までの数', () => {
    expect(assertionBonus(undefined, 3)).toBeNull();
    expect(assertionBonus(5, 3)).toBe(8);
    expect(assertionBonus(40, 3)).toBe(ASSERTION_MAX);
  });

  it('隔離したフレーキーなテスト：その戦いのどの問題も、制限時間がのびる', () => {
    expect(fight({ extraTime: 5 }).current.timeLimit).toBe(fight().current.timeLimit + 5);
    expect(proceed(answerCorrectly(fight({ extraTime: 5 }))).current.timeLimit).toBe(proceed(answerCorrectly(fight())).current.timeLimit + 5);
  });

  it('ログ：まちがえた次の問題は、制限時間が5秒のびる', () => {
    const normal = proceed(answerWrongly(fight())).current.timeLimit;
    expect(proceed(answerWrongly(fight({ relics: { log: true } }))).current.timeLimit).toBe(normal + 5);
    expect(proceed(answerCorrectly(fight({ relics: { log: true } }))).current.timeLimit).toBe(proceed(answerCorrectly(fight())).current.timeLimit);
  });

  it('本番環境の罠：敵の予告が見えない', () => {
    expect(fight({ trap: true }).current.shownIntent).toBe('unknown');
  });

  it('モニタリングの灯：本番環境の罠と、予告の見えないボスの予告は見える', () => {
    for (const over of [{ trap: true }, { rule: 'hidden' as const }]) {
      const s = fight({ ...over, relics: { lamp: true } });
      expect(s.current.shownIntent).toBe(s.current.intent);
    }
  });

  it('モニタリングの灯でも、自分で立てた誓約「予告が見えない」は消さない（賞金の倍率だけ残るのを防ぐ）', () => {
    const s = fight({ vows: ['dark'], trap: true, relics: { lamp: true } });
    expect(s.current.shownIntent).toBe('unknown');
    expect(s.current.revealed).toBeUndefined();
  });
});

describe('誓約とボスのルールの重なり', () => {
  it('ボスのルールと同じ誓約（予告が見えない・札が見えない・時間が短い）は、そのボスでは効く誓約に数えない', () => {
    expect(bitingVows(['dark', 'pain'], 'hidden')).toEqual(['pain']);
    expect(bitingVows(['blind', 'tough'], 'blind')).toEqual(['tough']);
    // 時間が6割のボスに「時間が短い」（0.7倍）を重ねても、強いほうの6割のまま
    expect(bitingVows(['quick'], 'hurry')).toEqual([]);
    // 重ならないボス・ふつうの敵（ルールなし）では全部効く
    expect(bitingVows(['dark', 'blind', 'quick'], 'revive')).toEqual(['dark', 'blind', 'quick']);
    expect(bitingVows(['dark'])).toEqual(['dark']);
    expect(bitingVows(undefined, 'hidden')).toEqual([]);
  });
});

// 48回目のプレイテスト：HP 2 で「守る 反撃 −5」しか無く、正解しても倒れるのに印が無かった。HP 47 で「ミス −62」も引き算が要った
describe('作戦の、そのまま倒れる見込み（作戦のボタンに印を出す）', () => {
  const fight = () => withIntent(start([choiceQ('1'), choiceQ('2')], { enemyMaxHp: 999, intents: true, enemyAttack: 20 }), 'heavy');

  it('正解しても反撃で倒れるなら counter、まちがえると倒れるなら miss、どちらでもなければ null', () => {
    const s = fight();
    const f = forecast(s, 'attack')!;
    expect(dangerOf({ ...s, playerHp: f.counter }, 'attack')).toBe('counter');
    expect(dangerOf({ ...s, playerHp: f.miss }, 'attack')).toBe('miss');
    expect(dangerOf({ ...s, playerHp: f.miss + 1 }, 'attack')).toBeNull();
  });

  it('まちがいを答え直せるとき（リトライ・レビューのお礼）は、まちがいでは倒れないが、時間切れでは倒れるので「timeout」', () => {
    // リトライは時間切れを守らない。印を消していて、ラスボスで答え直せると思ったまま時間切れで倒れた（56回目のプレイテスト）
    const s = fight();
    const f = forecast(s, 'attack')!;
    expect(dangerOf({ ...s, playerHp: f.miss }, 'attack', true)).toBe('timeout');
    expect(dangerOf({ ...s, playerHp: f.miss + 1 }, 'attack', true)).toBeNull();
  });

  it('予告が見えないときは、どの予告でも必ず倒れるときだけ「まちがえると倒れる」を出す（いちばん軽い予告で見る）', () => {
    // 57回目のプレイテスト：第2形態の「予告が見えない」技で HP 16、守るでもミスは −20 以上なのに印が出なかった
    const s = withIntent(fight(), 'heavy', 'unknown');
    const lightest = forecast(withIntent(s, 'strike'), 'guard')!.miss;
    expect(dangerOf({ ...s, playerHp: lightest }, 'guard')).toBe('miss');
    expect(dangerOf({ ...s, playerHp: lightest + 1 }, 'guard')).toBeNull();
    expect(dangerOf({ ...s, playerHp: lightest }, 'guard', true)).toBe('timeout');
    // 反撃は「身構える」なら来ないので、予告が見えないときは「正解しても力尽きる」を出さない
    expect(dangerOf({ ...s, playerHp: 1 }, 'attack')).toBe('miss');
  });
});

// 48回目のプレイテスト：迷宮で、間を空けて並べた問題の山から、難問を山の奥から前へ出していて、同じ節の2問が続いた
describe('難問を前へ出すのは、並べた山の先頭 rampWindow 問の中から', () => {
  const difficultyOf = (id: string): Difficulty => (id.startsWith('h') ? 'hard' : 'easy');
  const qs = ['e1', 'e2', 'e3', 'e4', 'h5'].map(id => choiceQ(id));

  it('rampWindow の外の難問は前へ出さない', () => {
    const s = createBattle(qs, { ...config, enemyMaxHp: 999 }, fixedRng(), { keepOrder: true, difficultyOf, streak: 3, rampWindow: 3 });
    expect(s.current.question.id).toBe('e1');
    expect(s.current.ramped).toBeFalsy();
  });

  it('rampWindow の中の難問は前へ出す。rampWindow を渡さなければ山の全体から', () => {
    const near = createBattle(qs, { ...config, enemyMaxHp: 999 }, fixedRng(), { keepOrder: true, difficultyOf, streak: 3, rampWindow: 5 });
    expect(near.current.question.id).toBe('h5');
    const all = createBattle(qs, { ...config, enemyMaxHp: 999 }, fixedRng(), { keepOrder: true, difficultyOf, streak: 3 });
    expect(all.current.question.id).toBe('h5');
  });
});

// 48回目のプレイテスト：遺物が6つしかなく29階でそろい、後半20階は選ぶものが無かったので4つ足した
describe('新しい遺物（モックオブジェクト・スモークテスト・エラーバジェット）の、戦いの側の効き目', () => {
  const qs = () => [choiceQ('1'), choiceQ('2'), choiceQ('3')];
  const fight = (over: Partial<BattleConfig> = {}) => start(qs(), { enemyMaxHp: 999, comboBonus: 0, intents: true, ...over });

  it('モックオブジェクト：まちがえたときに受けるダメージが2割へる', () => {
    const plain = answerWrongly(withIntent(fight(), 'heavy')).lastResult!.damageToPlayer;
    const mocked = answerWrongly(withIntent(fight({ relics: { mock: true } }), 'heavy')).lastResult!.damageToPlayer;
    expect(mocked).toBe(Math.round(plain * 0.8));
    expect(forecast(withIntent(fight({ relics: { mock: true } }), 'heavy'), 'normal')!.miss).toBe(mocked);
  });

  it('スモークテスト：その戦いの最初の正解だけ、与えるダメージが2倍', () => {
    const plain = answerCorrectly(fight()).lastResult!.damageToEnemy;
    const first = answerCorrectly(fight({ relics: { smoke: true } }));
    expect(first.lastResult!.damageToEnemy).toBe(plain * 2);
    expect(answerCorrectly(proceed(first)).lastResult!.damageToEnemy).toBe(plain);
  });

  it('エラーバジェット：HPが半分以下のあいだ、与えるダメージが1.5倍', () => {
    const plain = answerCorrectly(fight()).lastResult!.damageToEnemy;
    expect(answerCorrectly({ ...fight({ relics: { budget: true } }), playerHp: config.playerMaxHp / 2 }).lastResult!.damageToEnemy).toBe(Math.floor(plain * 1.5));
    expect(answerCorrectly({ ...fight({ relics: { budget: true } }), playerHp: config.playerMaxHp / 2 + 1 }).lastResult!.damageToEnemy).toBe(plain);
  });
});

describe('呪いの遺物デスマーチの、戦いの側の効き目', () => {
  const fight = (over: Partial<BattleConfig> = {}) => start([choiceQ('1'), choiceQ('2')], { enemyMaxHp: 999, comboBonus: 0, ...over });

  it('与えるダメージが1.5倍で、制限時間がいつもの8割', () => {
    const plain = fight();
    const marched = fight({ relics: { deathmarch: true } });
    expect(answerCorrectly(marched).lastResult!.damageToEnemy).toBe(Math.floor(answerCorrectly(plain).lastResult!.damageToEnemy * 1.5));
    expect(marched.current.timeLimit).toBeLessThan(plain.current.timeLimit);
    expect(marched.current.timeLimit).toBeGreaterThanOrEqual(Math.floor(plain.current.timeLimit * 0.75));
  });
});

// 49回目のプレイテスト：50階の王の残り23.9%・自分のHP 7で、3つとも「正解しても力尽きる」と出たが、攻めて正解したら倒して踏破できた
describe('とどめを刺せる作戦には「正解しても力尽きる」を出さない（倒せば反撃は来ない）', () => {
  const fight = () => withIntent(start([choiceQ('1'), choiceQ('2')], { enemyMaxHp: 999, intents: true, enemyAttack: 40, comboBonus: 0 }), 'heavy');

  it('クリティカルでなくても倒しきれる作戦は印なし、倒しきれない作戦は印あり', () => {
    const s = { ...fight(), playerHp: 1, enemyHp: 15 };
    // ふつう（10）では倒せず、攻める（2倍＝20）なら倒せる
    // 攻めるは「正解しても力尽きる」ではなく、まちがえたときだけ倒れる
    expect(dangerOf(s, 'attack')).toBe('miss');
    expect(dangerOf(s, 'normal')).toBe('counter');
  });

  it('実際に攻めて正解すると、反撃は来ずに倒せる', () => {
    const s = chooseTactic({ ...fight(), playerHp: 1, enemyHp: 15 }, 'attack');
    const r = answerCorrectly(s);
    expect(r.enemyHp).toBe(0);
    expect(r.playerHp).toBe(1);
  });
});

// 49回目のプレイテスト：背水を使うと、作戦のボタンから数字と倒れる印が消えた（「ふつう」のミス −52 で倒れるのに）
describe('背水を使っても、倒れる見込みを出す', () => {
  const fight = () => withIntent(start([choiceQ('1'), choiceQ('2')], { enemyMaxHp: 999, intents: true, enemyAttack: 40 }), 'heavy');

  it('背水で守るなら倒れない（HP1で踏みとどまる）。ふつう・攻めるは、まちがえると倒れる', () => {
    const s = useLastStand({ ...fight(), playerHp: 20 });
    expect(s.lastStand).toBe(true);
    expect(dangerOf(s, 'guard')).toBeNull();
    expect(dangerOf(s, 'normal')).not.toBeNull();
    expect(dangerOf(s, 'attack')).not.toBeNull();
  });
});

// 49回目のプレイテスト：迷宮では探す範囲に「難しい」が無いと「ふつう」を難問として出し、CTFL の基礎問題に「難問」の札が付いた
describe('迷宮（rampWindow あり）では「難しい」問題だけを難問にする', () => {
  const difficultyOf = (id: string): Difficulty => (id.startsWith('h') ? 'hard' : id.startsWith('n') ? 'normal' : 'easy');
  const qs = ['e1', 'n2', 'e3'].map(id => choiceQ(id));
  it('範囲に「難しい」が無ければ、難問は出さない（「ふつう」を難問にしない）', () => {
    const s = createBattle(qs, { ...config, enemyMaxHp: 999 }, fixedRng(), { keepOrder: true, difficultyOf, streak: 3, rampWindow: 3 });
    expect(s.current.ramped).toBeFalsy();
    expect(s.current.question.id).toBe('e1');
  });
  it('rampWindow が無い戦い（地域の連戦）は、これまでどおり「ふつう」も難問にする', () => {
    const s = createBattle(qs, { ...config, enemyMaxHp: 999 }, fixedRng(), { keepOrder: true, difficultyOf, streak: 3 });
    expect(s.current.ramped).toBe(true);
    expect(s.current.question.id).toBe('n2');
  });
});

// 決着の一問（2026-12-12、Codex の案）：敵の口ぐせを、知識で言い負かして倒す。
// HPが0になる一撃を受けても、敵は言い張って HP1 で踏みとどまる。そこで出る「言い負かす問題」に正解すると倒れる
describe('決着の一問（言い負かす問題）', () => {
  const fin = (id: string) => choiceQ(id);
  const fight = (overrides: Partial<BattleConfig> = {}) =>
    start([choiceQ('1'), choiceQ('2'), choiceQ('3')], { enemyMaxHp: 10, intents: true, finisher: [fin('f1'), fin('f2')], ...overrides });

  it('HPが0になる一撃を受けても、HP1で言い張って踏みとどまり、反撃はしてこない', () => {
    const s = answerCorrectly(withIntent(fight(), 'heavy'));
    expect(s.enemyHp).toBe(1);
    expect(s.lastResult!.stood).toBe(true);
    expect(s.lastResult!.damageToPlayer).toBe(0);
    expect(s.playerHp).toBe(100);
  });

  it('踏みとどまったら、次は言い負かす問題が出て、ふつうの問題の山は減らない', () => {
    const s = answerCorrectly(fight());
    const next = proceed(s);
    expect(next.phase).toBe('question');
    expect(next.current.question.id).toBe('f1');
    expect(next.current.finisher).toBe(true);
    expect(next.queue.map(q => q.id)).toEqual(s.queue.map(q => q.id));
  });

  it('言い負かす問題の予告は、ふつうの攻撃（難問にもならない）', () => {
    const next = proceed(answerCorrectly(fight()));
    expect(next.current.intent).toBe('strike');
    expect(next.current.shownIntent).toBe('strike');
    expect(next.current.ramped).toBeFalsy();
  });

  it('言い負かす問題に正解すると倒れる', () => {
    const s = answerCorrectly(proceed(answerCorrectly(fight())));
    expect(s.enemyHp).toBe(0);
    expect(s.lastResult!.finished).toBe(true);
    expect(s.lastResult!.damageToEnemy).toBe(1);
    expect(s.lastResult!.damageToPlayer).toBe(0);
    expect(proceed(s).phase).toBe('won');
  });

  it('言い負かす問題では、作戦を選んでも「ふつう」のまま', () => {
    const q = proceed(answerCorrectly(fight()));
    expect(chooseTactic(q, 'attack').tactic).toBe('normal');
    expect(chooseTactic(q, 'guard').tactic).toBe('normal');
  });

  it('まちがえると、ふつうのダメージを受け、敵は最大HPの2割だけ言い張って戻り、次はふつうの問題に戻る', () => {
    const t = answerWrongly(proceed(answerCorrectly(fight())));
    expect(t.lastResult!.correct).toBe(false);
    expect(t.lastResult!.damageToPlayer).toBe(25);
    expect(t.lastResult!.insisted).toBe(2);
    expect(t.enemyHp).toBe(3);
    const next = proceed(t);
    expect(next.current.finisher).toBeFalsy();
    expect(['1', '2', '3']).toContain(next.current.question.id);
  });

  // 63回目のプレイテスト：最後のルートコーズを 0.8% まで削って外し、2割戻されて負けた。負けると最初からなので、最後の戦いだけ戻さない
  it('戻りを0にした敵は、まちがえても HP1 のまま。次のふつうの問題に正解すると、反撃なしで次の言い負かす問題が出る', () => {
    const t = answerWrongly(proceed(answerCorrectly(fight({ finisherRegain: 0 }))));
    expect(t.lastResult!.damageToPlayer).toBe(25);
    expect(t.lastResult!.insisted).toBeUndefined();
    expect(t.enemyHp).toBe(1);
    const next = proceed(t);
    expect(next.current.finisher).toBeFalsy();
    const s = answerCorrectly(withIntent(next, 'heavy'));
    expect(s.lastResult!.stood).toBe(true);
    expect(s.lastResult!.damageToPlayer).toBe(0);
    expect(proceed(s).current.question.id).toBe('f2');
  });

  it('時間切れも、まちがえたのと同じ', () => {
    const t = timeoutQuestion(proceed(answerCorrectly(fight())));
    expect(t.lastResult!.insisted).toBe(2);
    expect(t.enemyHp).toBe(3);
  });

  it('もう一度HPを0まで削ると、次の言い負かす問題が出る。使い切ったら最初の問題に戻る', () => {
    let s = fight();
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      s = proceed(answerCorrectly(s));
      ids.push(s.current.question.id);
      s = proceed(answerWrongly(s));
      // 戻ったHP（3）を削りきる
      s = answerCorrectly(s);
      expect(s.lastResult!.stood).toBe(true);
    }
    expect(ids).toEqual(['f1', 'f2', 'f1']);
  });

  it('保存して戻すと、言い負かす問題の続きから（ふつうの問題の山に無いIDでも戻せる）', () => {
    const qs = [choiceQ('1'), choiceQ('2'), choiceQ('3')];
    const s = proceed(answerCorrectly(createBattle(qs, { ...config, enemyMaxHp: 10, finisher: [fin('f1'), fin('f2')] }, fixedRng())));
    const back = restoreBattle(JSON.parse(JSON.stringify(snapshotBattle(s))), id => qs.find(q => q.id === id))!;
    expect(back.current.question.id).toBe('f1');
    expect(back.current.finisher).toBe(true);
    expect(answerCorrectly(back).lastResult!.finished).toBe(true);
  });

  // ボスにも広げる（2026-12-13、ideas.md の B2）：ボスの技は残し、最後の一撃だけ言い負かす問題にする
  it('制限時間が6割のボスでも、言い負かす問題の制限時間はふつうのまま', () => {
    const hurry = proceed(answerCorrectly(fight({ rule: 'hurry' }))).current;
    const plain = proceed(answerCorrectly(fight())).current;
    expect(hurry.finisher).toBe(true);
    expect(hurry.timeLimit).toBe(plain.timeLimit);
  });

  it('聞き返すボスでも、まちがえた言い負かす問題を、ふつうの問題として聞き返さない', () => {
    const t = answerWrongly(proceed(answerCorrectly(fight({ rule: 'echo' }))));
    expect(t.lastResult!.echo).toBeFalsy();
    expect(t.queue.map(q => q.id)).not.toContain('f1');
  });

  // 53回目のプレイテスト：まちがえると回復するボスで、決着の一問をまちがえると、言い張りの +16 のほかに回復の +12 が重なって戻っていた（表示は +16 だけ）
  it('決着の一問にはボスの技が効かない（まちがえても、まちがえると回復するボスは回復しない）', () => {
    const fin = proceed(answerCorrectly(fight({ rule: 'regen' })));
    const t = answerWrongly(fin);
    expect(t.lastResult!.regen).toBeUndefined();
    expect(t.enemyHp).toBe(1 + t.lastResult!.insisted!);
  });

  // 53回目のプレイテスト：決着の一問は作戦を選ばないので「まちがえると倒れる」の印が出ず、ラスボスで知らせなしに負けた
  it('決着の一問でまちがえたときに受けるダメージを、答える前に出せる（倒れるかも分かる）', () => {
    const fin = proceed(answerCorrectly(fight()));
    const miss = finisherMiss(fin)!;
    expect(miss.damage).toBe(answerWrongly(fin).lastResult!.damageToPlayer);
    expect(miss.fatal).toBe(false);
    expect(finisherMiss({ ...fin, playerHp: miss.damage })!.fatal).toBe(true);
    expect(finisherMiss(fight())).toBeNull();
  });

  it('決着の一問の札：答え直せる準備があるあいだだけ「まちがえても答え直せる」と書き、使い切ったら受けるダメージに戻す', () => {
    const fin = proceed(answerCorrectly(fight()));
    const miss = finisherMiss(fin)!;
    expect(finisherLabel(fin, { answerAgain: true })).toBe('言い負かす一問・作戦なし・まちがえても答え直せる');
    // リトライ・レビューのお礼を使い切ったあと（55回目のプレイテストで「答え直せる」のまま残り、2回目のまちがいでダメージを受けた）
    expect(finisherLabel(fin, { answerAgain: false })).toBe(`言い負かす一問・作戦なし・まちがえると −${miss.damage}`);
    // 「リベンジ」はこの札に足さず、別の札にする（足すと 317 幅で2行に折れて切れた。57回目のプレイテスト）
    expect(finisherLabel({ ...fin, playerHp: miss.damage }, { answerAgain: false })).toBe('言い負かす一問・作戦なし・まちがえると倒れる');
    // 答え直せても、時間切れは守らないので、倒れるならそう書く（56回目のプレイテスト）
    expect(finisherLabel({ ...fin, playerHp: miss.damage }, { answerAgain: true })).toBe('言い負かす一問・作戦なし・時間切れだけは倒れる');
  });

  it('聞き返すボスでも、ふつうの問題をまちがえたら今までどおり聞き返す', () => {
    const t = answerWrongly(fight({ rule: 'echo' }));
    expect(t.lastResult!.echo).toBe(true);
  });

  it('一度だけ起き上がるボスは、先に起き上がり、もう一度HPを0にしたときに言い張る', () => {
    let s = answerCorrectly(fight({ rule: 'revive' }));
    expect(s.revived).toBe(true);
    expect(s.lastResult!.stood).toBeFalsy();
    expect(s.enemyHp).toBeGreaterThan(1);
    for (let i = 0; i < 20 && !s.lastResult!.stood; i++) s = answerCorrectly(proceed(s));
    expect(s.lastResult!.stood).toBe(true);
    expect(s.enemyHp).toBe(1);
  });

  it('第2形態で起き上がるボスは、第1形態を倒したときは言い張らず、第2形態を倒したときに言い張る', () => {
    let s = answerCorrectly(fight({ phase2: { hp: 10, heal: 0, rules: ['echo'] } }));
    expect(s.lastResult!.stood).toBeFalsy();
    expect(s.awakenAt).toBeDefined();
    for (let i = 0; i < 20 && !s.lastResult!.stood; i++) s = answerCorrectly(proceed(s));
    expect(s.lastResult!.stood).toBe(true);
    const fin = proceed(s);
    expect(fin.current.finisher).toBe(true);
    expect(answerCorrectly(fin).lastResult!.finished).toBe(true);
  });

  it('言い負かす問題が無い戦いは、今までどおりHP0で倒れる', () => {
    const s = answerCorrectly(start([choiceQ('1')], { enemyMaxHp: 10 }));
    expect(s.enemyHp).toBe(0);
    expect(s.lastResult!.stood).toBeFalsy();
    expect(proceed(s).phase).toBe('won');
  });
});

describe('遺物の追加（カナリアリリース・継続的インテグレーション・品質ゲート・ルートコーズ分析・テストピラミッド）の、戦いの側の効き目', () => {
  const qs = () => [choiceQ('1'), choiceQ('2'), choiceQ('3'), choiceQ('4')];
  const fight = (over: Partial<BattleConfig> = {}) => start(qs(), { enemyMaxHp: 999, comboBonus: 0, intents: true, ...over });

  it('カナリアリリース：その戦いで最初のまちがいだけ、受けるダメージが半分', () => {
    const plain = answerWrongly(withIntent(fight(), 'heavy')).lastResult!.damageToPlayer;
    const first = answerWrongly(withIntent(fight({ relics: { canary: true } }), 'heavy'));
    expect(first.lastResult!.damageToPlayer).toBe(Math.round(plain * CANARY_TAKE));
    expect(first.lastResult!.canary).toBe(true);
    expect(forecast(withIntent(fight({ relics: { canary: true } }), 'heavy'), 'normal')!.miss).toBe(first.lastResult!.damageToPlayer);
    const second = answerWrongly(withIntent(proceed(first), 'heavy'));
    expect(second.lastResult!.damageToPlayer).toBe(plain);
    expect(second.lastResult!.canary).toBeUndefined();
  });

  it('継続的インテグレーション：連続正解が3の倍数になるたびに HP が回復する（最大HPまで）', () => {
    let s = { ...fight({ relics: { ci: true }, intents: false }), playerHp: 50 };
    s = proceed(answerCorrectly(s));
    s = proceed(answerCorrectly(s));
    expect(s.playerHp).toBe(50);
    s = answerCorrectly(s);
    expect(s.playerHp).toBe(50 + CI_HEAL);
    expect(s.lastResult!.ci).toBe(CI_HEAL);
    expect(answerCorrectly({ ...fight({ relics: { ci: true }, intents: false }), playerHp: config.playerMaxHp, streak: 2 }).lastResult!.ci).toBeUndefined();
  });

  it('継続的インテグレーション：前の階から持ちこした連続正解も数える（画面の「N問連続正解！」と同じ数）', () => {
    const s = start(qs(), { enemyMaxHp: 999, comboBonus: 0, intents: false, relics: { ci: true } });
    const carried = answerCorrectly({ ...s, streak: 2, playerHp: 50 });
    expect(carried.lastResult!.streak).toBe(3);
    expect(carried.lastResult!.ci).toBe(CI_HEAL);
  });

  it('品質ゲート：倒れる一撃を一度だけ HP1 で踏みとどまる（2度目は倒れる）', () => {
    const s = { ...withIntent(fight({ relics: { gate: true } }), 'heavy'), playerHp: 1 };
    const held = answerWrongly(s);
    expect(held.playerHp).toBe(1);
    expect(held.lastResult!.gated).toBe(true);
    expect(held.gated).toBe(true);
    expect(held.phase).not.toBe('lost');
    const again = answerWrongly(withIntent(proceed(held), 'heavy'));
    expect(again.playerHp).toBe(0);
    expect(again.lastResult!.gated).toBeUndefined();
  });

  it('品質ゲート：正解したあとの反撃で倒れるときも踏みとどまり、まだ使えるあいだは「倒れる」の印を出さない', () => {
    const s = { ...withIntent(fight({ relics: { gate: true }, enemyAttack: 40 }), 'heavy'), playerHp: 1 };
    expect(dangerOf(s, 'normal')).toBeNull();
    const r = answerCorrectly(s);
    expect(r.playerHp).toBe(1);
    expect(r.lastResult!.exhausted).toBeUndefined();
    expect(dangerOf({ ...withIntent(fight({ relics: { gate: true }, enemyAttack: 40 }), 'heavy'), playerHp: 1, gated: true }, 'normal')).toBe('counter');
  });

  it('品質ゲートを使ったことは、戦いの保存に残る（読み込み直しで使い直せない）', () => {
    const held = answerWrongly({ ...withIntent(fight({ relics: { gate: true } }), 'heavy'), playerHp: 1 });
    expect(snapshotBattle(held).gated).toBe(true);
  });

  it('ルートコーズ分析：まちがえた次の問題に正解すると、与えるダメージが2倍', () => {
    const plain = answerCorrectly(fight()).lastResult!.damageToEnemy;
    const after = answerCorrectly(proceed(answerWrongly(fight({ relics: { rca: true } }))));
    expect(after.lastResult!.damageToEnemy).toBe(plain * RCA_DEAL);
    expect(after.lastResult!.rca).toBe(true);
    // まちがえていなければ、ふつう
    expect(answerCorrectly(fight({ relics: { rca: true } })).lastResult!.damageToEnemy).toBe(plain);
  });

  it('テストピラミッド：HPが最大の7割以上のあいだ、与えるダメージが1.5倍', () => {
    const plain = answerCorrectly(fight()).lastResult!.damageToEnemy;
    const hp = Math.ceil(config.playerMaxHp * PYRAMID_HP);
    expect(answerCorrectly({ ...fight({ relics: { pyramid: true } }), playerHp: hp }).lastResult!.damageToEnemy).toBe(Math.floor(plain * PYRAMID_DEAL));
    expect(answerCorrectly({ ...fight({ relics: { pyramid: true } }), playerHp: hp - 1 }).lastResult!.damageToEnemy).toBe(plain);
  });
});

describe('遺物の組（2つそろうと効く）の、戦いの側の効き目', () => {
  const qs = () => [choiceQ('1'), choiceQ('2'), choiceQ('3'), choiceQ('4')];
  const fight = (over: Partial<BattleConfig> = {}) => start(qs(), { enemyMaxHp: 999, comboBonus: 0, intents: true, ...over });

  it('テスト自動化（ハーネス＋アサーション）：最初の2問まで反撃を受けない', () => {
    const relics = { harness: true, assertion: 0, sets: ['automation' as const] };
    const first = answerCorrectly(withIntent(fight({ relics }), 'heavy'));
    expect(first.lastResult!.harnessed).toBe(true);
    const second = answerCorrectly(withIntent(proceed(first), 'heavy'));
    expect(second.lastResult!.harnessed).toBe(true);
    expect(second.lastResult!.damageToPlayer).toBe(0);
    const third = answerCorrectly(withIntent(proceed(second), 'heavy'));
    expect(third.lastResult!.harnessed).toBeUndefined();
    // 組が無ければ、2問目は反撃を受ける
    expect(answerCorrectly(withIntent(proceed(answerCorrectly(withIntent(fight({ relics: { harness: true } }), 'heavy'))), 'heavy')).lastResult!.harnessed).toBeUndefined();
  });

  it('CIパイプライン（継続的インテグレーション＋スモーク）：回復が2倍', () => {
    const s = { ...fight({ relics: { ci: true, smoke: true, sets: ['pipeline'] }, intents: false }), playerHp: 20, streak: 2 };
    expect(answerCorrectly(s).lastResult!.ci).toBe(CI_HEAL * 2);
  });

  it('早期フィードバック（カナリア＋灯）：最初の2回のまちがいまで、受けるダメージが半分', () => {
    const relics = { canary: true, lamp: true, sets: ['feedback' as const] };
    const plain = answerWrongly(withIntent(fight(), 'heavy')).lastResult!.damageToPlayer;
    const first = answerWrongly(withIntent(fight({ relics }), 'heavy'));
    const second = answerWrongly(withIntent(proceed(first), 'heavy'));
    const third = answerWrongly(withIntent(proceed(second), 'heavy'));
    expect(second.lastResult!.damageToPlayer).toBe(Math.round(plain * CANARY_TAKE));
    expect(third.lastResult!.damageToPlayer).toBe(plain);
  });

  it('性能チューニング（プロファイラ＋バジェット）：HPが半分以下のときの倍率が2倍', () => {
    const plain = answerCorrectly(fight()).lastResult!.damageToEnemy;
    const s = { ...fight({ relics: { budget: true, sets: ['tuning'] } }), playerHp: config.playerMaxHp / 2 };
    expect(answerCorrectly(s).lastResult!.damageToEnemy).toBe(plain * TUNING_DEAL);
  });

  it('炎上案件（デスマーチ＋全数テスト）：与えるダメージ2倍、制限時間7割', () => {
    const plain = fight();
    const blaze = fight({ relics: { deathmarch: true, sets: ['blaze'] } });
    const march = fight({ relics: { deathmarch: true } });
    expect(answerCorrectly(blaze).lastResult!.damageToEnemy).toBe(answerCorrectly(plain).lastResult!.damageToEnemy * BLAZE_DEAL);
    expect(blaze.current.timeLimit).toBeLessThan(march.current.timeLimit);
  });

  it('障害対応（ログ＋ルートコーズ分析）：まちがえた次の問題に正解すると HP も回復する', () => {
    const relics = { log: true, rca: true, sets: ['incident' as const] };
    const missed = answerWrongly({ ...fight({ relics, intents: false }), playerHp: 60 });
    const r = answerCorrectly(proceed(missed));
    expect(r.lastResult!.incident).toBe(INCIDENT_HEAL);
    expect(r.playerHp).toBe(missed.playerHp + INCIDENT_HEAL);
  });
});

describe('言い負かした敵の最後の台詞を読む時間', () => {
  it('短い台詞は決まった長さで出す', () => {
    expect(readMs('ぐぬぬ……', 1400)).toBe(1400);
  });
  it('長い台詞は、字数に合わせて読み切れる長さにする（20字ほどが1.4秒では読めなかった。59回目のプレイテスト）', () => {
    const line = '「あとでいっか」が……すべての、始まり……！';
    expect(readMs(line, 1400)).toBeGreaterThanOrEqual(line.length * 80);
    expect(readMs(line, 1400)).toBeGreaterThan(1400);
  });
  it('負け惜しみのふつうの長さ（18字）は2秒より短い（約2.5秒では待ちが長かった。2026-12-16、ユーザー。押せば飛ばせる）', () => {
    expect(readMs('か'.repeat(18), 1400)).toBeLessThan(2000);
  });
});

describe('正解したときの連続正解の書き方', () => {
  it('2問以上続けて正解したら「N問連続正解！」と書く', () => {
    expect(correctStreakNote({ streak: 3 })).toBe('3問連続正解！');
    expect(correctStreakNote({ streak: 1 })).toBe('');
  });
});
