import { describe, it, expect } from 'vitest';
import { ALL_QUESTIONS, questionsFor, pickQuestions, examLevelOk, advancedSource, freshOrder, questFirst, mastery, shelfMastery, askedLast, starOrder, syllabusOf, questPool, isRevenge, recentAnswered, spreadGenres, finalOrder } from './pool';
import { REGIONS, FINAL_BOSS, FINAL_PHASE2, battleConfigFor, difficultyStars } from './content';
import { difficulty } from './difficulty';

describe('ジャンルごとの問題の山', () => {
  it('8ジャンルどれにも、1回の戦闘で使い回しが目立たない数（10問以上）の問題がある', () => {
    for (const r of REGIONS) expect(questionsFor(r.genre).length, r.genre).toBeGreaterThanOrEqual(10);
  });

  it('ジャンルの山には、そのジャンルの問題だけが入っている', () => {
    for (const r of REGIONS) {
      for (const q of questionsFor(r.genre)) expect(q.genre, q.id).toBe(r.genre);
    }
  });

  it('全部の問題は、各ジャンルの山を合わせたもの', () => {
    const total = REGIONS.reduce((n, r) => n + questionsFor(r.genre).length, 0);
    expect(ALL_QUESTIONS).toHaveLength(total);
  });

  it('複数のジャンルから、指定した数だけ重ならずに選ぶ', () => {
    const picked = pickQuestions(['basic', 'ai'], 10, () => 0.5);
    expect(picked).toHaveLength(10);
    expect(new Set(picked.map(q => q.id)).size).toBe(10);
    for (const q of picked) expect(['basic', 'ai']).toContain(q.genre);
  });

  it('問題が足りなければ、あるだけ返す', () => {
    const n = questionsFor('ai').length;
    expect(pickQuestions(['ai'], n + 5)).toHaveLength(n);
  });

  const count = (qs: { id: string }[], d: string) => qs.filter(q => difficulty(q.id) === d).length;

  it('難しさの内訳を渡すと、「難しい」「ふつう」の問題を少なくともその数だけ入れる', () => {
    for (let i = 0; i < 5; i++) {
      const picked = pickQuestions(['domain'], 10, Math.random, {}, { hard: 4, normal: 3 });
      expect(picked).toHaveLength(10);
      expect(new Set(picked.map(q => q.id)).size).toBe(10);
      expect(count(picked, 'hard')).toBeGreaterThanOrEqual(4);
      expect(count(picked, 'normal')).toBeGreaterThanOrEqual(3);
    }
  });

  it('「難しい」問題が足りなければ、足りない分を「ふつう」の問題で埋める', () => {
    const hard = count(questionsFor('basic'), 'hard');
    const picked = pickQuestions(['basic'], hard + 3, Math.random, {}, { hard: hard + 3, normal: 0 });
    expect(count(picked, 'hard')).toBe(hard);
    expect(count(picked, 'normal')).toBeGreaterThanOrEqual(3);
  });

  it('難しい問題の中でも、まだ答えていない問題を先に選ぶ', () => {
    const hards = questionsFor('domain').filter(q => difficulty(q.id) === 'hard');
    // まだ答えていない2問は、シラバスの節が違うものにする（同じ節は1回の試験に1問まで）
    const section = (q: { source: string }) => q.source.replace(/（p\.[^）]*）$/, '');
    const last = hards[hards.length - 1];
    const other = [...hards].reverse().find(q => section(q) !== section(last))!;
    const fresh = [last, other];
    const seen = Object.fromEntries(hards.filter(q => !fresh.includes(q)).map((q, i) => [q.id, { n: i + 1, ok: true }]));
    const picked = pickQuestions(['domain'], 2, () => 0.5, seen, { hard: 2, normal: 0 }).map(q => q.id).sort();
    expect(picked).toEqual(fresh.map(q => q.id).sort());
  });
});

describe('同じ問題ばかり出ないようにする', () => {
  const qs = questionsFor('ai').slice(0, 4); // [0]〜[3]
  const id = (i: number) => qs[i].id;

  it('まだ答えたことのない問題を先に、答えた問題は後に並べる', () => {
    const seen = { [id(0)]: { n: 1, ok: true }, [id(1)]: { n: 2, ok: true } };
    const order = freshOrder(qs, seen, () => 0.5).map(q => q.id);
    expect(order.slice(0, 2).sort()).toEqual([id(2), id(3)].sort());
    expect(order.slice(2)).toEqual([id(0), id(1)]);
  });

  it('答えた問題のうち、前回まちがえた問題を、正解した問題より先に並べる', () => {
    const seen = { [id(0)]: { n: 1, ok: true }, [id(1)]: { n: 2, ok: false }, [id(2)]: { n: 3, ok: true }, [id(3)]: { n: 4, ok: false } };
    expect(freshOrder(qs, seen, () => 0.5).map(q => q.id)).toEqual([id(1), id(3), id(0), id(2)]);
  });

  it('クエストの名前に合った問題を、まだ正解していなければ（前回まちがえていても）先に出す', () => {
    const all = questionsFor('ai');
    const focus = [all[5].id, all[2].id];
    const seen = { [all[5].id]: { n: 1, ok: false } };
    const order = questFirst(all, focus, seen, () => 0.5).map(q => q.id);
    expect(order.slice(0, 2).sort()).toEqual([...focus].sort());
    expect(order).toHaveLength(all.length);
    expect(new Set(order).size).toBe(all.length);
  });

  it('名前に合った問題でも、正解したことがあれば先に出さない（周回のたびに1問目が同じにならない）', () => {
    const all = questionsFor('ai');
    const seen = { [all[5].id]: { n: 1, ok: true } };
    const order = questFirst(all, [all[5].id], seen, () => 0.5).map(q => q.id);
    expect(order[0]).not.toBe(all[5].id);
    expect(order).toHaveLength(all.length);
  });

  it('正解した問題どうしは、毎回同じ順にならない', () => {
    const seen = Object.fromEntries(qs.map((q, i) => [q.id, { n: i + 1, ok: true }]));
    const orders = new Set(Array.from({ length: 30 }, () => freshOrder(qs, seen).map(q => q.id).join()));
    expect(orders.size).toBeGreaterThan(1);
  });

  it('ずっと前に正解した問題は、最近正解した問題より先に出す', () => {
    const seen = { [id(0)]: { n: 1000, ok: true }, [id(1)]: { n: 1, ok: true } };
    for (let i = 0; i < 20; i++) expect(freshOrder([qs[0], qs[1]], seen).map(q => q.id)).toEqual([id(1), id(0)]);
  });

  it('同じ連戦ですでに出た問題は、答えたことのない問題より後ろへ回す（並びはそのまま）', () => {
    const order = askedLast(qs, [id(0), id(2)]).map(q => q.id);
    expect(order).toEqual([id(1), id(3), id(0), id(2)]);
  });

  it('クエストの名前に合った問題でも、同じ連戦ですでに出ていれば後ろへ回す', () => {
    const all = questionsFor('ai');
    const focus = [all[5].id, all[2].id];
    const order = askedLast(questFirst(all, focus, {}, () => 0.5), [all[5].id]).map(q => q.id);
    expect(order[0]).toBe(all[2].id);
    expect(order.at(-1)).toBe(all[5].id);
    expect(order).toHaveLength(all.length);
  });

  it('昇格試験の出題も、まだ答えたことのない問題を先に選ぶ', () => {
    const all = questionsFor('ai');
    const seen = Object.fromEntries(all.slice(0, all.length - 3).map((q, i) => [q.id, { n: i, ok: true }]));
    const picked = pickQuestions(['ai'], 3, () => 0.5, seen).map(q => q.id).sort();
    expect(picked).toEqual(all.slice(-3).map(q => q.id).sort());
  });
});

describe('敵の★（難しさ）に合わせて問題を混ぜる', () => {
  const qs = questionsFor('mgmt');
  const tough = (q: { id: string }) => difficulty(q.id) !== 'easy';
  const ids = (a: { id: string }[]) => a.map(q => q.id);
  const atLeast = (out: { id: string }[], share: number) => {
    for (let n = 1; n <= 30; n++) expect(out.slice(0, n).filter(tough).length, `${n}問目まで`).toBeGreaterThanOrEqual(Math.ceil(n * share));
  };

  it('★1は「難しい」問題を後ろへ回す。ほかの並びは変えない', () => {
    const out = starOrder(qs, 1);
    const hard = qs.filter(q => difficulty(q.id) === 'hard');
    expect(hard.length).toBeGreaterThan(0);
    expect(ids(out)).toEqual([...ids(qs.filter(q => difficulty(q.id) !== 'hard')), ...ids(hard)]);
  });

  it('★2は、どこまで出しても4問に1問以上が「ふつう」か「難しい」問題', () => atLeast(starOrder(qs, 2), 1 / 4));
  it('★3は、どこまで出しても3問に1問以上が「ふつう」か「難しい」問題', () => atLeast(starOrder(qs, 3), 1 / 3));
  it('★4は、どこまで出しても2問に1問以上が「ふつう」か「難しい」問題', () => atLeast(starOrder(qs, 4), 1 / 2));

  it('並べ直しても、問題は増えも減りもせず、同じ難しさどうしの順は変えない', () => {
    const out = starOrder(qs, 4);
    expect(ids(out).slice().sort()).toEqual(ids(qs).slice().sort());
    expect(ids(out.filter(tough))).toEqual(ids(qs.filter(tough)));
    expect(ids(out.filter(q => !tough(q)))).toEqual(ids(qs.filter(q => !tough(q))));
  });

  it('「ふつう」「難しい」が足りなくなったら、残りは「易しい」問題を出す', () => {
    const few = [...qs.filter(tough).slice(0, 2), ...qs.filter(q => !tough(q)).slice(0, 6)];
    const out = starOrder(few, 4);
    expect(out).toHaveLength(8);
    expect(out.slice(4).every(q => !tough(q))).toBe(true);
  });
});

describe('敵の★（難しさ）は、地域の級と何体目かで決まる', () => {
  it('入門は ★1・1・2・2、ボス★3', () => {
    expect([0, 1, 2, 3, 4].map(i => difficultyStars('入門', i, 5))).toEqual([1, 1, 2, 2, 3]);
  });
  it('中級は ★2・2・3・3、ボス★4', () => {
    expect([0, 1, 2, 3, 4].map(i => difficultyStars('中級', i, 5))).toEqual([2, 2, 3, 3, 4]);
  });
  it('上級は ★3・3・4・4、ボス★4', () => {
    expect([0, 1, 2, 3, 4].map(i => difficultyStars('上級', i, 5))).toEqual([3, 3, 4, 4, 4]);
  });
  it('上の級の地域ほど、同じ何体目でも★が多いか同じ', () => {
    for (let i = 0; i < 5; i++) {
      expect(difficultyStars('中級', i, 5)).toBeGreaterThanOrEqual(difficultyStars('入門', i, 5));
      expect(difficultyStars('上級', i, 5)).toBeGreaterThanOrEqual(difficultyStars('中級', i, 5));
    }
  });
});

const MAX_HP_FOR_TEST = 100;

describe('戦闘の強さ', () => {
  it('最後のルートコーズは第2形態を持ち、地域のルートコーズの技（起き上がりを除く8つ）を1つずつ使う。1問目は予告が見える技（本当の姿の説明で「予告を見て」と言った直後なので。39回目のプレイテスト）', () => {
    const p2 = battleConfigFor('final').phase2!;
    const rules = REGIONS.map(r => r.boss.rule).filter(r => r !== 'revive');
    expect([...p2.rules].sort()).toEqual([...rules].sort());
    expect(rules).toHaveLength(8);
    expect(p2.rules[0]).not.toBe('hidden');
    // 予告を伏せる技も、第2形態が3〜5問で終わる人に一度は出るよう、早めに置く
    expect(p2.rules.indexOf('hidden')).toBeLessThan(3);
    expect(p2.hp).toBeGreaterThan(battleConfigFor('final').enemyMaxHp);
    // 札に出す元のボスの名前は「ルートコーズの」を外した名前
    expect(FINAL_PHASE2.from.hidden).toBe('計画は頭の中');
    for (const r of rules) expect(FINAL_PHASE2.from[r], r).toBeTruthy();
  });

  it('最後のルートコーズの第2形態は、攻めると正解しても反撃がさらに2倍。1問で減らせるHPに上限は無い（上限があると攻めても速くならず、攻めるが損な選択になった。37回目のプレイテスト）', () => {
    const p2 = battleConfigFor('final').phase2!;
    expect(p2.attackCounter).toBe(2);
    expect('cap' in p2).toBe(false);
  });

  it('最後のルートコーズだけ、言い負かす一問をまちがえても敵は戻らない（負けると最初からなので。63回目のプレイテスト）', () => {
    expect(battleConfigFor('final').finisherRegain).toBe(0);
    expect(battleConfigFor('boss', 4, '上級').finisherRegain).toBeUndefined();
    expect(battleConfigFor('quest', 4, '上級').finisherRegain).toBeUndefined();
  });

  it('クエストは★が多いほど敵が硬く、ボーナスも多い', () => {
    expect(battleConfigFor('quest', 2).enemyMaxHp).toBeGreaterThan(battleConfigFor('quest', 1).enemyMaxHp);
    expect(battleConfigFor('quest', 2).clearBonus).toBeGreaterThan(battleConfigFor('quest', 1).clearBonus);
  });

  it('上級の地域ほど、まちがえたときの攻撃が痛い（入門はやさしいまま）', () => {
    const atk = (kind: 'quest' | 'boss', level: '入門' | '中級' | '上級') => battleConfigFor(kind, 1, level).enemyAttack;
    expect(atk('quest', '入門')).toBe(10);
    expect(atk('quest', '中級')).toBeGreaterThan(atk('quest', '入門'));
    expect(atk('quest', '上級')).toBeGreaterThan(atk('quest', '中級'));
    expect(atk('boss', '入門')).toBe(15);
    expect(atk('boss', '中級')).toBeGreaterThan(atk('boss', '入門'));
    expect(atk('boss', '上級')).toBeGreaterThan(atk('boss', '中級'));
  });

  it('言の葉の書庫（用語）は、はじめから挑めるので入門と同じ強さ', () => {
    for (const kind of ['quest', 'boss'] as const) {
      expect(battleConfigFor(kind, 2, '用語')).toEqual(battleConfigFor(kind, 2, '入門'));
    }
  });

  it('上級の連戦でも、クエストの敵を相手に5回まちがえても倒れない。ボスの攻撃は3回受けてもまだ倒れない', () => {
    expect(battleConfigFor('quest', 4, '上級').enemyAttack * 5).toBeLessThan(MAX_HP_FOR_TEST);
    expect(battleConfigFor('boss', 4, '上級').enemyAttack * 3).toBeLessThan(MAX_HP_FOR_TEST);
  });

  it('地域の敵・ボス・最後のルートコーズは、次の行動を予告する', () => {
    for (const kind of ['quest', 'boss', 'final'] as const) expect(battleConfigFor(kind).intents).toBe(true);
  });

  it('ボスには名前に合ったルールが1つずつあり、どれも別のルール。最後のルートコーズはHP半分で本気を出す', () => {
    const rules = REGIONS.map(r => r.boss.rule);
    expect(rules.every(Boolean)).toBe(true);
    expect(new Set(rules).size).toBe(REGIONS.length);
    expect(FINAL_BOSS.rule).toBe('enrage');
    expect(rules).not.toContain('enrage');
  });

  it('地域のボスは、どのクエストの敵より攻撃が痛い', () => {
    expect(battleConfigFor('boss').enemyAttack).toBeGreaterThan(battleConfigFor('quest', 4).enemyAttack);
  });

  it('地域の連戦（4体＋ルートコーズ）はHPが回復しないので、クエストの敵を相手に8回まちがえても倒れない', () => {
    const hp = battleConfigFor('quest').playerMaxHp;
    for (const stars of [1, 2, 3, 4]) expect(battleConfigFor('quest', stars).enemyAttack * 8).toBeLessThan(hp);
  });

  it('地域のボスの攻撃は、3回受けてもまだ倒れない（連戦の最後なので、HPが減った状態で戦う）', () => {
    expect(battleConfigFor('boss').enemyAttack * 3).toBeLessThan(battleConfigFor('boss').playerMaxHp);
  });

  it('地域のボスはどのクエストより硬く、最後のボスはさらに硬い', () => {
    expect(battleConfigFor('boss').enemyMaxHp).toBeGreaterThan(battleConfigFor('quest', 4).enemyMaxHp);
    // 最後のボスは第1形態と第2形態を合わせたHPで比べる（第1形態だけは地域のボスより短い）
    const final = battleConfigFor('final');
    expect(final.enemyMaxHp + final.phase2!.hp).toBeGreaterThan(battleConfigFor('boss').enemyMaxHp);
  });
});

describe('習得率', () => {
  const [a, b, c] = questionsFor('basic');
  const other = questionsFor('mgmt')[0];

  it('何も答えていなければ0で、分母はそのジャンルの問題の数', () => {
    expect(mastery({}, 'basic')).toEqual({ mastered: 0, total: questionsFor('basic').length });
  });

  it('最後に答えたとき正解だった問題だけを数える', () => {
    const seen = { [a.id]: { n: 1, ok: true }, [b.id]: { n: 2, ok: false } };
    expect(mastery(seen, 'basic').mastered).toBe(1);
  });

  it('まちがえた問題も、あとで正解し直せば数に戻る（減点が残らない）', () => {
    const before = { [a.id]: { n: 1, ok: false } };
    const after = { [a.id]: { n: 2, ok: true } };
    expect(mastery(before, 'basic').mastered).toBe(0);
    expect(mastery(after, 'basic').mastered).toBe(1);
  });

  it('ほかのジャンルの問題は数えない', () => {
    const seen = { [a.id]: { n: 1, ok: true }, [other.id]: { n: 2, ok: true } };
    expect(mastery(seen, 'basic').mastered).toBe(1);
  });

  it('ジャンルを指定しなければ、言の葉の書庫の用語を除いた全部の問題で数える（書庫は別に数える）', () => {
    const term = questionsFor('terms')[0];
    const seen = { [a.id]: { n: 1, ok: true }, [c.id]: { n: 2, ok: true }, [other.id]: { n: 3, ok: true }, [term.id]: { n: 4, ok: true } };
    expect(mastery(seen)).toEqual({ mastered: 3, total: ALL_QUESTIONS.length - questionsFor('terms').length });
    expect(mastery(seen, 'terms')).toEqual({ mastered: 1, total: questionsFor('terms').length });
  });

  it('書庫の棚ごとの習得率は、その棚の用語の問題で数える', () => {
    const shelf = questionsFor('terms').filter(q => q.shelf === 'ai');
    const seen = { [shelf[0].id]: { n: 1, ok: true }, [a.id]: { n: 2, ok: true } };
    expect(shelfMastery(seen, 'ai')).toEqual({ mastered: 1, total: shelf.length });
  });

  it('今はもう無い問題の記録は数えない', () => {
    expect(mastery({ 'no-such-question': { n: 1, ok: true } }).mastered).toBe(0);
  });
});

describe('いくつもの分野から出すときは、分野をかわるがわる出す', () => {
  // 遊んだ順（草原から）に全部の問題を答えて正解した記録。答えたのが古い問題ほど、最初の地域の問題になる
  const allAnswered = () => {
    const seen: Record<string, { n: number; ok: boolean }> = {};
    ALL_QUESTIONS.forEach((q, i) => { seen[q.id] = { n: i + 1, ok: true }; });
    return seen;
  };
  const GENRES = REGIONS.map(r => r.genre);

  it('分野ごとの並びは変えずに、分野をかわるがわる並べる', () => {
    const qs = [
      { id: 'a1', genre: 'basic' }, { id: 'a2', genre: 'basic' }, { id: 'a3', genre: 'basic' },
      { id: 'b1', genre: 'ai' }, { id: 'c1', genre: 'mgmt' }, { id: 'b2', genre: 'ai' },
    ] as const;
    expect(spreadGenres(qs).map(q => q.id)).toEqual(['a1', 'b1', 'c1', 'a2', 'b2', 'a3']);
  });

  it('全部答えたあとの昇格試験でも、最初の地域の問題ばかりにならない（1つの分野から2問まで）', () => {
    for (let t = 0; t < 20; t++) {
      const picked = pickQuestions(GENRES, 8, Math.random, allAnswered(), { hard: 5, normal: 5 });
      const per = new Map<string, number>();
      for (const q of picked) per.set(q.genre, (per.get(q.genre) ?? 0) + 1);
      expect(Math.max(...per.values()), [...per].join(',')).toBeLessThanOrEqual(2);
    }
  });

  it('全部答えたあとの最後のルートコーズも、はじめの8問は8つの分野から1問ずつ', () => {
    const first = finalOrder(allAnswered()).slice(0, 8);
    expect(new Set(first.map(q => q.genre)).size).toBe(8);
    expect(first.every(q => q.genre !== 'terms')).toBe(true);
  });
});

describe('昇格試験の並びと節の重なり（36回目のプレイテスト）', () => {
  const GENRES = REGIONS.map(r => r.genre).filter(g => g !== 'terms');
  const section = (q: { source: string }) => q.source.replace(/（p\.[^）]*）$/, '');

  it('難しさを決めた枠（難しい・ふつう）の問題を先に出し、難しさを問わない残りは後ろに置く（7問で合格が決まると、後ろは出ない）', () => {
    for (let t = 0; t < 30; t++) {
      const picked = pickQuestions(GENRES, 10, Math.random, {}, { hard: 4, normal: 4 });
      expect(picked.slice(0, 8).filter(q => difficulty(q.id) === 'easy').map(q => q.id)).toEqual([]);
    }
  });

  it('1回の試験に、シラバスの同じ節の問題を2問出さない（まだ答えていない問題が同じ節に固まっていても）', () => {
    const mgmt = ALL_QUESTIONS.filter(q => q.genre === 'mgmt');
    const counts = new Map<string, number>();
    for (const q of mgmt) counts.set(section(q), (counts.get(section(q)) ?? 0) + 1);
    const big = [...counts].find(([, n]) => n >= 3)![0];
    // その節の問題だけがまだ答えていない記録（ほかは全部答えてある）
    const seen = Object.fromEntries(mgmt.filter(q => section(q) !== big).map((q, i) => [q.id, { n: i + 1, ok: true }]));
    const picked = pickQuestions(['mgmt'], 6, Math.random, seen);
    expect(picked.filter(q => section(q) === big).length).toBe(1);
    expect(new Set(picked.map(section)).size).toBe(6);
  });

  it('節が足りなければ、同じ節の問題でも数をそろえる', () => {
    const one = ALL_QUESTIONS.filter(q => q.genre === 'domain');
    const n = new Set(one.map(section)).size;
    expect(pickQuestions(['domain'], n + 3)).toHaveLength(n + 3);
  });
});

describe('上の試験（A・S）の問題の重さ（37回目のプレイテスト）', () => {
  const GENRES = REGIONS.map(r => r.genre).filter(g => g !== 'terms');

  it('A・S へ上がる試験は、Advanced・Expert のシラバスの問題か「難しい」問題だけから出す。ほかのランクは絞らない', () => {
    for (const q of ALL_QUESTIONS) {
      expect(examLevelOk('A')(q), q.id).toBe(advancedSource(q) || difficulty(q.id) === 'hard');
      expect(examLevelOk('S')(q), q.id).toBe(examLevelOk('A')(q));
      expect(examLevelOk('B')(q), q.id).toBe(true);
    }
    expect(advancedSource({ source: 'Advanced Level テストアナリスト（CTAL-TA）v4.0 3.1.2' } as never)).toBe(true);
    expect(advancedSource({ source: 'Foundation Level Specialist 性能テスト担当者（CT-PT）2018 2.2' } as never)).toBe(false);
  });

  it('「難しい」しか出せない分野（テストの基礎・AI・分野別）があっても、8分野から1問ずつ出す（「難しい」の枠をその分野から先に埋める）', () => {
    for (let t = 0; t < 30; t++) {
      const picked = pickQuestions(GENRES, 8, Math.random, {}, { hard: 4, normal: 4 }, examLevelOk('A'));
      expect(new Set(picked.map(q => q.genre)).size, picked.map(q => q.genre).join(',')).toBe(8);
    }
  });
});

describe('昇格試験の出題と答え方の解禁', () => {
  it('出してよい問題だけから選ぶ（allow を渡したとき）', () => {
    const allow = (q: { id: string }) => !q.id.startsWith('fl-');
    const picked = pickQuestions(['basic', 'agile'], 20, () => 0.4, {}, { hard: 2, normal: 3 }, allow);
    expect(picked).toHaveLength(20);
    expect(picked.filter(q => q.id.startsWith('fl-'))).toEqual([]);
  });
});

describe('敵ごとに出す問題の山（クエストの sources）', () => {
  it('sources が無ければ、地域の問題をそのまま使う', () => {
    expect(questPool(questionsFor('agile'))).toHaveLength(questionsFor('agile').length);
  });

  it('sources があれば、ID の頭が合う問題だけに絞る', () => {
    const pool = questPool(questionsFor('agile'), ['at-']);
    expect(pool.length).toBeGreaterThan(0);
    expect(pool.every(q => q.id.startsWith('at-'))).toBe(true);
  });

  it('風車の村の★1〜2の敵は、CTFL-AT（初級）の問題だけから出す。上級の CTAL-ATT・CT-ATLaS は★3の敵とボスから', () => {
    const agile = REGIONS.find(r => r.genre === 'agile')!;
    for (const q of agile.quests) {
      const pool = questPool(questionsFor('agile'), q.sources);
      if (q.stars <= 2) {
        expect(pool.length, q.id).toBeGreaterThanOrEqual(30);
        expect(pool.filter(x => x.id.startsWith('att-') || x.id.startsWith('atlas-')), q.id).toEqual([]);
        // 名前に合った問題（focus）は、絞った山の中にある
        for (const f of q.focus) expect(pool.map(x => x.id), `${q.id} ${f}`).toContain(f);
      } else expect(pool.some(x => x.id.startsWith('atlas-')), q.id).toBe(true);
    }
  });
});

describe('リベンジ（前にまちがえた問題がまた出た）', () => {
  it('最後に答えたときまちがえていた問題はリベンジ', () => {
    expect(isRevenge('a', true, [])).toBe(true);
  });

  it('まだ答えたことのない問題・前に正解した問題はリベンジではない', () => {
    expect(isRevenge('a', false, [])).toBe(false);
  });

  it('同じ戦いの中で先にまちがえた問題（聞き返すボス）もリベンジ', () => {
    expect(isRevenge('a', false, [{ id: 'b', correct: true }, { id: 'a', correct: false }])).toBe(true);
  });

  it('同じ戦いの中で先に正解していれば、記録でまちがえていてもリベンジではない', () => {
    expect(isRevenge('a', true, [{ id: 'a', correct: true }])).toBe(false);
  });
});

describe('見直し（最近答えた問題）', () => {
  const ids = questionsFor('basic').slice(0, 40).map(q => q.id);

  it('最後に答えた順に新しいものから、決めた数まで返す。正誤も付ける', () => {
    const seen = Object.fromEntries(ids.map((id, i) => [id, { n: i + 1, ok: i % 2 === 0 }]));
    const got = recentAnswered(seen, 30);
    expect(got).toHaveLength(30);
    expect(got[0]).toMatchObject({ question: { id: ids[39] }, ok: false });
    expect(got[1]).toMatchObject({ question: { id: ids[38] }, ok: true });
    expect(got.at(-1)!.question.id).toBe(ids[10]);
  });

  it('いまは無い問題（作り直して消えた問題）の記録は飛ばす', () => {
    expect(recentAnswered({ 'gone-1': { n: 2, ok: true }, [ids[0]]: { n: 1, ok: false } }, 30).map(x => x.question.id)).toEqual([ids[0]]);
  });

  it('答えた問題が無ければ空', () => {
    expect(recentAnswered({}, 30)).toEqual([]);
  });
});

describe('世界地図の札の位置', () => {
  it('地域の札は地図の高さの 70% より上に置く（スマホの左右の矢印を、その下の帯に出しているので）', () => {
    for (const r of REGIONS) expect(r.y, r.genre).toBeLessThanOrEqual(70);
  });
});

describe('昇格試験で、分野の中の1つのシラバスに偏らない', () => {
  const design = questionsFor('design');
  const syls = [...new Set(design.map(syllabusOf))];

  it('分析・設計の地域には、シラバスが2つある（CTAL-TA と CT-MBT）', () => {
    expect(syls).toHaveLength(2);
  });

  it('昇格試験で分析・設計から7問選ぶと、どちらのシラバスも3問以上（7問中6問が CT-MBT にならない）', () => {
    for (let i = 0; i < 20; i++) {
      const picked = pickQuestions(['design'], 7, () => i / 20, {}, { hard: 1, normal: 2 });
      for (const sy of syls) expect(picked.filter(q => syllabusOf(q) === sy).length, `${i}回目 ${sy}`).toBeGreaterThanOrEqual(3);
    }
  });
});
