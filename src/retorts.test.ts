import { describe, it, expect } from 'vitest';
import { RETORTS, RETORT_QUESTIONS, withRetort, deferNear, pendingNear } from './retorts';
import { REGIONS, FINAL_BOSS, battleConfigFor } from './content';
import { createBattle, answerQuestion, proceed } from './battle';
import { ALL_QUESTIONS, questionOf } from './pool';

describe('言い負かす問題のデータ', () => {
  const quests = REGIONS.flatMap(r => r.quests);

  // ボスにも広げた（2026-12-13、ideas.md の B2）。ボスは技を残したまま、最後の一撃だけ言い負かす問題にする
  it('すべての地域（言の葉の書庫も）のふつうの敵・地域のボス・最後のルートコーズにある', () => {
    expect(Object.keys(RETORTS).sort()).toEqual([...quests.map(q => q.id), ...REGIONS.map(r => r.boss.id), FINAL_BOSS.id].sort());
  });

  it('ボスには3問ある（周回で何度も戦うので、初めて言い返す回数をふつうの敵より多くする）', () => {
    for (const id of [...REGIONS.map(r => r.boss.id), FINAL_BOSS.id]) expect(RETORTS[id].questions.length, id).toBe(3);
  });

  it('ID は「rt-<敵のID><a・b…>」で、ほかと重ならない', () => {
    for (const [id, r] of Object.entries(RETORTS)) for (const q of r.questions) expect(q.id, id).toMatch(new RegExp(`^rt-${id}[a-z]$`));
    expect(new Set(RETORT_QUESTIONS.map(q => q.id)).size).toBe(RETORT_QUESTIONS.length);
  });

  it('答え方は4択で、図は表3行まで（317×625 で「リベンジ」の札が付いても切れない。51回目）', () => {
    for (const q of RETORT_QUESTIONS) {
      expect(q.type, q.id).toBe('choice');
      if (q.type === 'choice') expect(q.choices.length, q.id).toBe(4);
      if (q.figure?.kind === 'table') expect(q.figure.rows.length, q.id).toBeLessThanOrEqual(3);
      if (q.figure?.kind === 'code') expect(q.figure.lines.length, q.id).toBeLessThanOrEqual(4);
    }
  });

  // 52回目のプレイテスト：317×625 で、問題文が52〜72字の表つきの問題は戦場が縮み、答えに要る表の行が枠の外に隠れた
  it('図のある問題の問題文は45字以内（細い画面で表が全部見える高さを戦場に残す）', () => {
    for (const q of RETORT_QUESTIONS) if (q.figure) expect(q.text.length, `${q.id}：${q.text}`).toBeLessThanOrEqual(45);
  });

  it('1体に2問以上ある（まちがえたあと、同じ問題を続けて出さないため）', () => {
    for (const [id, r] of Object.entries(RETORTS)) expect(r.questions.length, id).toBeGreaterThanOrEqual(2);
  });

  it('台詞がそろっている', () => {
    for (const [id, r] of Object.entries(RETORTS)) {
      for (const line of [r.insist, r.gloat, r.beaten]) expect(line.length, id).toBeGreaterThan(0);
    }
  });

  it('その敵の地域のジャンルの問題になっている（最後のルートコーズは、言の葉の書庫を除く地域の問題を3つの地域から）', () => {
    for (const [id, r] of Object.entries(RETORTS)) {
      if (id === FINAL_BOSS.id) {
        for (const q of r.questions) expect(q.genre, q.id).not.toBe('terms');
        expect(new Set(r.questions.map(q => q.genre)).size).toBe(3);
        continue;
      }
      const genre = REGIONS.find(g => g.boss.id === id || g.quests.some(q => q.id === id))!.genre;
      for (const q of r.questions) expect(q.genre, q.id).toBe(genre);
    }
  });

  it('問題の山には入らず、ID では引ける（見直しの窓・答えの記録のため）', () => {
    for (const q of RETORT_QUESTIONS) {
      expect(ALL_QUESTIONS.some(x => x.id === q.id), q.id).toBe(false);
      expect(questionOf(q.id), q.id).toBe(q);
    }
  });
});

// 51回目のプレイテスト：正解し続けると毎回同じ1問目が出て、2周目から「読まずに押す儀式」になった。
// 言い負かす場面が楽しいのは初めての問題のときなので、まだ言い負かしていない問題があるあいだだけ言い張る
describe('まだ言い負かしていない問題があるあいだだけ言い張る', () => {
  const c = battleConfigFor('quest', 1, '入門');
  const [a, b] = RETORTS['basic-1'].questions.map(q => q.id);

  it('まだ答えていない問題を、まちがえた問題より先に出す', () => {
    expect(withRetort('basic-1', c, { [a]: { n: 1, ok: false } }).finisher?.map(q => q.id)).toEqual([b, a]);
  });

  it('正解した問題は出さない', () => {
    expect(withRetort('basic-1', c, { [a]: { n: 1, ok: true } }).finisher?.map(q => q.id)).toEqual([b]);
  });

  it('全部言い負かした敵は、言い張らずに今までどおり倒れる（設定を変えない）', () => {
    const all = { [a]: { n: 1, ok: true }, [b]: { n: 2, ok: true } };
    expect(withRetort('basic-1', c, all)).toBe(c);
  });

  it('前にまちがえた問題は、言い負かすまで出る', () => {
    expect(withRetort('basic-1', c, { [a]: { n: 1, ok: true }, [b]: { n: 2, ok: false } }).finisher?.map(q => q.id)).toEqual([b]);
  });
});

// とどめの1問が増えたぶん戦いが長くなるので、言い負かす問題が残っている敵は、ふつうの正解1回ぶん HP を減らしておく（ユーザー、2026-12-12）
describe('言い負かす問題が残っている敵は、HPを一撃ぶん減らす', () => {
  const c = battleConfigFor('quest', 1, '入門');

  it('最大HPを、ふつうの正解1回ぶん（baseDamage）減らす', () => {
    expect(withRetort('basic-1', c, {}).enemyMaxHp).toBe(c.enemyMaxHp - c.baseDamage);
  });

  it('全部言い負かした敵は、HPも今までどおり', () => {
    const done = Object.fromEntries(RETORTS['basic-1'].questions.map((q, i) => [q.id, { n: i, ok: true }]));
    expect(withRetort('basic-1', c, done).enemyMaxHp).toBe(c.enemyMaxHp);
  });
});

describe('言い負かす問題を戦いの設定につなぐ（統合テスト）', () => {
  it('言い負かす問題のある敵は、戦いの設定に問題が入り、戦いでHP0の一撃を受けると言い張る', () => {
    const c = withRetort('basic-1', battleConfigFor('quest', 1, '入門'), {});
    expect(c.finisher?.map(q => q.id)).toEqual(RETORTS['basic-1'].questions.map(q => q.id));
    let s = createBattle([questionOf('fl-1')!], { ...c, enemyMaxHp: 1 }, () => 0.5);
    const q = s.current.question;
    s = answerQuestion(s, { type: 'choice', index: q.type === 'choice' ? q.answer : 0 }, 99);
    expect(s.lastResult!.stood).toBe(true);
    expect(proceed(s).current.question.id).toBe('rt-basic-1a');
  });

  it('言い負かす問題の無い敵は、設定を変えない', () => {
    const c = battleConfigFor('quest', 1, '上級');
    expect(withRetort('no-such-enemy', c, {})).toBe(c);
  });

  it('ボスも、まだ言い負かしていない問題があれば設定に入る', () => {
    const c = battleConfigFor('boss', 4, '上級');
    expect(withRetort('mgmt-boss', c, {}).finisher?.map(q => q.id)).toEqual(['rt-mgmt-bossa', 'rt-mgmt-bossb', 'rt-mgmt-bossc']);
  });
});

// 51回目のプレイテスト：「ついでに直しました」で確認テスト→リグレッションテストの問題（その敵の focus）のすぐあとに、
// 言い負かす問題でまたリグレッションテストが答えになった。言い負かす問題が残っているあいだは、答えを先に教える問題を後ろへ回す
describe('言い負かす問題の答えを先に教える問題は、その戦いの後ろへ回す', () => {
  const qs = ['fl-8', 'fl-1', 'fl-9', 'fl-2'].map(id => ({ id }));

  it('言い負かす問題が残っていれば、かぶる問題を後ろへ回す（ほかの順は変えない）', () => {
    expect(deferNear(qs, 'basic-3', {}).map(q => q.id)).toEqual(['fl-1', 'fl-2', 'fl-8', 'fl-9']);
  });

  it('1問目を決めて出す戦い（草原の1周目の新しい答え方）では、1問目は動かさない', () => {
    expect(deferNear(qs, 'basic-3', {}, true).map(q => q.id)).toEqual(['fl-8', 'fl-1', 'fl-2', 'fl-9']);
  });

  it('全部言い負かした敵・言い負かす問題の無い敵は、順を変えない', () => {
    const done = Object.fromEntries(RETORTS['basic-3'].questions.map((q, i) => [q.id, { n: i, ok: true }]));
    expect(deferNear(qs, 'basic-3', done)).toEqual(qs);
    expect(deferNear(qs, 'basic-boss', {})).toEqual(qs);
  });

  it('かぶる問題として挙げたIDは、どれも実在する問題', () => {
    for (const r of Object.values(RETORTS)) for (const id of r.near) expect(questionOf(id), id).toBeTruthy();
  });
});

describe('かぶる問題は、連続正解の難問としても前へ出さない', () => {
  it('言い負かす問題が残っていれば、かぶる問題のIDを返す。全部言い負かしたら空', () => {
    expect(pendingNear('basic-3', {})).toEqual(RETORTS['basic-3'].near);
    const done = Object.fromEntries(RETORTS['basic-3'].questions.map((q, i) => [q.id, { n: i, ok: true }]));
    expect(pendingNear('basic-3', done)).toEqual([]);
    expect(pendingNear('no-such-enemy', {})).toEqual([]);
  });

  it('戦いに渡すと、難問を前へ出すときにかぶる問題を選ばない（統合テスト）', () => {
    const qs = ['fl-1', 'fl-2', 'fl-8'].map(id => questionOf(id)!);
    const difficultyOf = (id: string) => (id === 'fl-8' ? 'hard' as const : 'easy' as const);
    const s = createBattle(qs, battleConfigFor('quest', 1, '入門'), () => 0.5, { keepOrder: true, streak: 3, difficultyOf, asked: pendingNear('basic-3', {}) });
    expect(s.current.question.id).not.toBe('fl-8');
  });
});
