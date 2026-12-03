import { describe, it, expect } from 'vitest';
import {
  createBattle,
  answerQuestion,
  timeoutQuestion,
  proceed,
  calcRewards,
  isOxQuestion,
  cutChoices,
  chooseTactic,
  pickIntent,
  DEFAULT_CONFIG,
  type IntentId,
  type BattleConfig,
  type BattleState,
  type Question,
} from './battle';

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
const start = (questions: Question[], overrides: Partial<BattleConfig> = {}) =>
  createBattle(questions, { ...config, ...overrides }, fixedRng());

// 今出ている問題に正しく答える
const answerCorrectly = (s: BattleState, elapsed = 15) => {
  const q = s.current.question;
  if (q.type === 'order') return answerQuestion(s, { type: 'order', sequence: q.items }, elapsed);
  if (q.type === 'match') return answerQuestion(s, { type: 'match', pairs: q.pairs }, elapsed);
  return answerQuestion(s, { type: 'choice', index: q.answer }, elapsed);
};
const answerWrongly = (s: BattleState, elapsed = 5) => {
  const q = s.current.question;
  if (q.type === 'order') return answerQuestion(s, { type: 'order', sequence: [...q.items].reverse() }, elapsed);
  if (q.type === 'match') return answerQuestion(s, { type: 'match', pairs: q.pairs.map(([l], i) => [l, q.pairs[(i + 1) % q.pairs.length][1]]) }, elapsed);
  return answerQuestion(s, { type: 'choice', index: (q.answer + 1) % q.choices.length }, elapsed);
};

describe('攻撃（正解したとき）', () => {
  it('正解すると敵に基本ダメージを与えてフィードバック表示に移る', () => {
    const s = answerCorrectly(start([choiceQ('1')]), 15);
    expect(s.phase).toBe('feedback');
    expect(s.lastResult).toMatchObject({ correct: true, timedOut: false, critical: false, damageToEnemy: 10, damageToPlayer: 0 });
    expect(s.enemyHp).toBe(config.enemyMaxHp - 10);
  });

  it('制限時間の3割以内に正解するとクリティカルになりダメージが1.5倍になる', () => {
    const s = answerCorrectly(start([choiceQ('1')]), 5); // 20秒の3割＝6秒以内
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
    expect(start([orderQ('1')]).current.timeLimit).toBe(config.timeLimit.order);
    expect(start([choiceQ('1')]).current.timeLimit).toBe(config.timeLimit.choice);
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
    expect(start([matchQ('1')]).current.timeLimit).toBe(config.timeLimit.match);
    expect(config.timeLimit.match).toBeGreaterThan(config.timeLimit.choice);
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

  it('守る：与えるダメージも受けるダメージも半分', () => {
    const s = chooseTactic(start([choiceQ('1')]), 'guard');
    expect(answerCorrectly(s).lastResult!.damageToEnemy).toBe(5);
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
    const shown = Array.from({ length: 40 }, (_, i) => createBattle([choiceQ('1')], { ...config, intents: true }, fixedRng(i / 40)).current);
    expect(shown.find(p => p.intent === 'rush')!.timeLimit).toBe(Math.ceil(DEFAULT_CONFIG.timeLimit.choice * 0.6));
    expect(shown.find(p => p.intent === 'strike')!.timeLimit).toBe(DEFAULT_CONFIG.timeLimit.choice);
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
      expect(p.timeLimit).toBe(Math.ceil(DEFAULT_CONFIG.timeLimit.choice * 0.6));
    }
  });

  it('自動化すれば全部解決：まちがえるたびに、ボスのHPが回復する', () => {
    const s = { ...boss('regen'), enemyHp: 40 };
    const r = answerWrongly(withIntent(s, 'strike'));
    expect(r.enemyHp).toBe(52);
    expect(r.lastResult!.regen).toBe(12);
  });

  it('品質はQAの担当：2問続けて正解しないとダメージが通らない', () => {
    let s = answerCorrectly(withIntent(boss('streak'), 'strike'));
    expect(s.lastResult!.damageToEnemy).toBe(0);
    expect(s.lastResult!.blocked).toBe(true);
    s = answerCorrectly(withIntent(proceed(s), 'strike'));
    expect(s.lastResult!.damageToEnemy).toBeGreaterThan(0);
    expect(s.lastResult!.blocked).toBeFalsy();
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
});

