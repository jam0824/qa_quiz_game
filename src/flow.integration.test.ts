// 統合テスト：地域の開き方・特別依頼・地下迷宮・カードが、記録を通してつながっているか
import { describe, it, expect } from 'vitest';
import { newSave, bankRun, startRun, winStage, defeatEnemy, runCleared, applyExam, recordAnswers, MAX_HP, EXAM_POINTS, type Save, type Run } from './progress';
import { questFirst, questionsFor, askedLast, starOrder } from './pool';
import { REGIONS, battleConfigFor, difficultyStars } from './content';
import { createBattle, answerQuestion, proceed, isExhausted, snapshotBattle, restoreBattle, type BattleState, type Response } from './battle';
import { storeJourney, loadJourney, clearJourney, type Journey } from './journey';
import { defeatBounty } from './wanted';
import { difficulty } from './difficulty';
import { firstQuestConfig } from './lessons';
import { coachDue, coachLearn, type CoachScene } from './coach';
import { CARDS, earnCards, ownedCards, collectionRate } from './cards';
import { specialsOpen, winSpecial, regionOpen, takeNews, buyMap, dungeonOpen } from './unlock';
import { startDelve, winFloor, takeReward, bankDelve, noteDepth } from './dungeon';

const cardNo = (name: string) => CARDS.find(c => c.name === name)!.no;

/** 草原の連戦を最初から休まずにルートコーズまで倒しきって帰る（カードは全部落ちる） */
function clearBasic(s: Save): Save {
  let run = startRun('basic');
  for (let i = 0; i < 5; i++) ({ save: s, run } = defeatEnemy(s, run, { hp: MAX_HP, bounty: 10 }, () => 0));
  return bankRun(s, run);
}

describe('統合テスト：草原を倒しきってから港町が開くまで', () => {
  it('連戦を倒しきる → 船長の依頼が出る → 勝つ → 港町が開く（知らせは勝った画面で出すので、ギルドでは出さない） → 船の切符と一気通貫のカードがもらえる', () => {
    let s = clearBasic(newSave('a'));
    expect(s.money).toBe(50);
    expect(regionOpen(s, 'domain')).toBe(false);

    const sp = specialsOpen(s).find(x => x.key === 'ticket')!;
    expect(sp).toBeDefined();
    s = winSpecial(s, sp.key);
    expect(regionOpen(s, 'domain')).toBe(true);

    const told = takeNews(s);
    expect(told.news.map(n => n.id)).not.toContain('domain');
    s = earnCards(told.save);
    expect(ownedCards(s)).toEqual(expect.arrayContaining([cardNo('船の切符'), cardNo('途切れない轍')]));
    // 草原の討伐カード5枚 + ギルドカード + 条件つき2枚（ほかにボス撃破で出る水晶の鍵の依頼はまだ受けていない）
    expect(collectionRate(s).owned).toBe(1 + 5 + 2);
  });

  it('ランクが上がると地域が開き、次にギルドへ来たとき一度だけ知らせる', () => {
    let s: Save = { ...newSave('a'), rank: 'E', points: EXAM_POINTS.E!, bosses: ['basic', 'agile'] };
    s = applyExam(s, true);
    expect(s.rank).toBe('D');
    const told = takeNews(s);
    // 開いた地域と同じ分野の、言の葉の書庫の棚も増える（アジャイルのボスを倒して出る特別依頼の知らせは別）
    expect(told.news.map(n => n.id).filter(id => !id.startsWith('special:')).sort()).toEqual(['design', 'mgmt', 'shelf:design', 'shelf:mgmt']);
    expect(takeNews(told.save).news).toEqual([]);
    expect(REGIONS.filter(r => regionOpen(told.save, r.genre))).toHaveLength(5);
  });
});

describe('統合テスト：古い地図から地下迷宮の5階まで', () => {
  it('地図を買う → 5階まで倒して賞金を預かる → 帰る → 賞金を受け取り、地底の灯のカードがもらえる', () => {
    let s = buyMap({ ...newSave('a'), money: 300 })!;
    expect(dungeonOpen(s)).toBe(true);
    let d = startDelve();
    for (let i = 0; i < 5; i++) {
      d = winFloor(d, d.hp - 5);
      s = noteDepth(s, d);
      const r = takeReward(s, d, 'money');
      s = r.save;
      d = r.delve;
    }
    expect(d.money).toBe(10 + 20 + 30 + 40 + 50);
    s = earnCards(bankDelve(s, d));
    expect(s.money).toBe(150);
    expect(s.tally.dungeonBest).toBe(5);
    expect(ownedCards(s)).toEqual(expect.arrayContaining([cardNo('古い地図'), cardNo('地底の灯')]));
    expect(ownedCards(s)).not.toContain(cardNo('迷宮の主の角笛'));
  });
});

describe('統合テスト：同じ連戦で同じ問題を出さない', () => {
  it('1戦目でまちがえた問題も正解した問題も、答えを記録したあとの2戦目とボス戦の最初には出ない', () => {
    const r = REGIONS[0];
    let s = newSave('a');
    let run = startRun(r.genre);
    const asked: string[] = [];
    for (const enemy of [...r.quests, r.boss]) {
      const order = askedLast(questFirst(questionsFor(r.genre), enemy.focus, s.seen, () => 0.5), run.asked ?? []);
      const used = order.slice(0, 8).map(q => q.id);
      expect(used.filter(id => asked.includes(id))).toEqual([]);
      // 半分まちがえる（まちがえた問題は、ふだんなら次の戦いで先に出る）
      s = recordAnswers(s, used.map((id, i) => ({ id, correct: i % 2 === 0 })));
      run = winStage(run, MAX_HP, 10, used);
      asked.push(...used);
    }
  });
});

describe('統合テスト：連続正解で前へ出す難問も、同じ連戦ですでに出した問題は使わない', () => {
  it('連戦の記録（run.asked）を戦闘へ渡すと、連続正解が続いていても、出した問題は最初に出ない', () => {
    const r = REGIONS[0];
    let run = startRun(r.genre);
    const asked: string[] = [];
    for (const enemy of [...r.quests, r.boss]) {
      // main.ts と同じ組み立て：出した問題を後ろへ回し、連戦の記録を戦闘へも渡す
      const order = askedLast(questFirst(questionsFor(r.genre), enemy.focus, {}, () => 0.5), run.asked ?? []);
      const config = { ...battleConfigFor('quest', 1, r.level), enemyMaxHp: 9999 };
      let b = createBattle(order, config, () => 0.5, { keepOrder: true, streak: run.streak ?? 6, difficultyOf: difficulty, asked: run.asked });
      const used: string[] = [];
      for (let i = 0; i < 6; i++) {
        const q = b.current.question;
        used.push(q.id);
        const right = q.type === 'choice' ? { type: 'choice' as const, index: q.answer } : q.type === 'order' ? { type: 'order' as const, sequence: q.items } : q.type === 'multi' ? { type: 'multi' as const, indices: q.answers } : { type: 'match' as const, pairs: q.pairs };
        b = proceed(answerQuestion(b, right, 5));
      }
      expect(used.filter(id => asked.includes(id)), enemy.name).toEqual([]);
      run = winStage(run, MAX_HP, 10, used, b.streak);
      asked.push(...used);
    }
  });
});

describe('統合テスト：言の葉の書庫で棚を選んでルートコーズを倒すと、その棚の栞が届く', () => {
  it('自動化の棚を選んで出発 → 5体倒して帰る → 歯車の栞がもらえる。棚を選ばずに倒しても栞は増えない', () => {
    let s = newSave('a');
    let run = startRun('terms', 0, [], ['auto']);
    for (let i = 0; i < 5; i++) ({ save: s, run } = defeatEnemy(s, run, { hp: MAX_HP, bounty: 10 }, () => 0));
    expect(runCleared(run)).toBe(true);
    s = earnCards(bankRun(s, run));
    expect(s.cards).toContain(cardNo('歯車の栞'));
    const marks = (x: Save) => x.cards.filter(n => n >= 111 && n <= 118);
    expect(marks(s)).toEqual([cardNo('歯車の栞')]);
    let again = startRun('terms', 0, [], []);
    for (let i = 0; i < 5; i++) ({ save: s, run: again } = defeatEnemy(s, again, { hp: MAX_HP, bounty: 10 }, () => 0));
    expect(marks(earnCards(bankRun(s, again)))).toEqual([cardNo('歯車の栞')]);
  });
});

describe('統合テスト：誓約と連続正解が、連戦・戦闘・賞金・カードを通してつながっているか', () => {
  it('誓約を2つ立てた連戦：戦闘の設定に誓約が入り、賞金が増え、ルートコーズを倒して帰ると誓約のカードが2枚もらえる', () => {
    const r = REGIONS[0];
    let run = startRun('basic', 0, ['quick', 'pain']);
    for (let i = 0; i < 5; i++) {
      const kind = i < 4 ? 'quest' : 'boss';
      const stars = i < 4 ? r.quests[i].stars : 4;
      // main.ts と同じ組み立て：連戦の誓約を戦闘の設定へ入れ、誓約の数で賞金を決める
      const config = { ...battleConfigFor(kind, stars, r.level), vows: run.vows };
      const battle = createBattle(questionsFor('basic'), config, () => 0.5, { keepOrder: true, playerHp: run.hp, streak: run.streak, difficultyOf: difficulty });
      const plain = createBattle(questionsFor('basic'), { ...config, vows: [] }, () => 0.5, { keepOrder: true, playerHp: run.hp, streak: run.streak, difficultyOf: difficulty });
      expect(battle.current.timeLimit).toBeLessThan(plain.current.timeLimit);
      run = winStage(run, battle.playerHp, defeatBounty(kind, stars, run.vows?.length), [], battle.streak);
    }
    // 誓約が無いときの賞金のおよそ1.4倍（1体ごとに丸める）
    const plain = r.quests.reduce((n, q) => n + defeatBounty('quest', q.stars), defeatBounty('boss'));
    expect(Math.abs(run.money - plain * 1.4)).toBeLessThanOrEqual(5);
    const s = earnCards(bankRun(newSave('a'), run));
    expect(s.cards).toEqual(expect.arrayContaining([108, 109]));
    expect(s.cards).not.toContain(110);
  });

  it('連続正解：戦いの終わりの連続正解を連戦に持ちこすと、次の戦いは難しい問題から始まる', () => {
    const r = REGIONS[0];
    const order = questFirst(questionsFor('basic'), r.quests[0].focus, {}, () => 0.5);
    let battle = createBattle(order, battleConfigFor('quest', 1), () => 0.5, { keepOrder: true, difficultyOf: difficulty });
    for (let i = 0; i < 3; i++) {
      const q = battle.current.question;
      const answer = q.type === 'choice' ? { type: 'choice' as const, index: q.answer } : q.type === 'order' ? { type: 'order' as const, sequence: q.items } : q.type === 'multi' ? { type: 'multi' as const, indices: q.answers } : { type: 'match' as const, pairs: q.pairs };
      battle = { ...answerQuestion(battle, answer, 15), enemyHp: 999 };
      battle = proceed(battle);
    }
    const run = winStage(startRun('basic'), battle.playerHp, 0, [], battle.streak);
    const next = createBattle(questFirst(questionsFor('basic'), r.quests[1].focus, {}, () => 0.5), battleConfigFor('quest', 1), () => 0.5, { keepOrder: true, streak: run.streak, difficultyOf: difficulty });
    expect(run.streak).toBe(3);
    expect(difficulty(next.current.question.id)).not.toBe('easy');
    expect(next.current.ramped).toBe(true);
  });
});

describe('統合テスト：最初の依頼は基本だけ。予告と作戦は2戦目の1問目に、難問は札が出たときに、その場で案内する。正解のターンの反撃で尽きたら拾ったものを持ち帰る', () => {
  const right = (b: ReturnType<typeof createBattle>) => {
    const q = b.current.question;
    return q.type === 'choice' ? { type: 'choice' as const, index: q.answer } : q.type === 'order' ? { type: 'order' as const, sequence: q.items } : q.type === 'multi' ? { type: 'multi' as const, indices: q.answers } : { type: 'match' as const, pairs: q.pairs };
  };

  it('草原の連戦を全問正解で進むと、案内はそれぞれ初めての場面で1回だけ出る。反撃でHPが尽きたら力尽きて、それまでのカードと賞金を持ち帰る', () => {
    const r = REGIONS[0];
    let s = newSave('a');
    let run = startRun('basic');
    const shown: string[] = [];
    // battleView.ts と同じ：場面ごとに、まだ案内していないものを出し、出したら記録する
    const coach = (at: string, scene: CoachScene) => {
      const ids = coachDue(s, scene);
      if (ids.length) shown.push(`${at}:${ids.join(',')}`);
      s = coachLearn(s, ids);
    };
    let exhaustedAt = -1;
    for (const [i, enemy] of [...r.quests, r.boss].entries()) {
      const boss = i === r.quests.length;
      const base = boss ? { ...battleConfigFor('boss', 4, r.level), enemyAttack: 40 } : { ...battleConfigFor('quest', enemy.stars, r.level), enemyAttack: 40 };
      // main.ts と同じ組み立て：最初の依頼だけ基本の戦い
      const config = i === 0 ? firstQuestConfig(base) : base;
      let b = createBattle(questFirst(questionsFor(r.genre), enemy.focus, {}, () => 0.5), config, () => 0.5, { keepOrder: true, playerHp: run.hp, streak: run.streak, difficultyOf: difficulty });
      let n = 0;
      while (b.phase === 'question') {
        // 作戦を選ぶ前（予告してくる敵との戦い）・難問の札が出たとき・問題が出たとき
        if (config.intents) coach(`${i}-${n}`, 'tactic');
        if (b.current.ramped) coach(`${i}-${n}`, 'ramp');
        coach(`${i}-${n}`, 'ask');
        // 予告は毎回いちばん痛い大振りにして、作戦は攻める（反撃が最大）
        b = { ...b, tactic: 'attack', current: { ...b.current, intent: 'heavy', shownIntent: 'heavy' } };
        b = answerQuestion(b, right(b), 15);
        const res = b.lastResult!;
        coach(`${i}-${n}`, 'correct');
        if (res.damageToPlayer > 0 && !res.exhausted) coach(`${i}-${n}`, 'counter');
        if (res.exhausted) coach(`${i}-${n}`, 'exhausted');
        b = proceed(b);
        n++;
      }
      if (b.phase === 'lost') {
        // まちがえていないので、倒れたのではなく力尽きた。main.ts と同じく、それまでの連戦を持ち帰る
        expect(isExhausted(b), enemy.name).toBe(true);
        exhaustedAt = i;
        s = bankRun(s, run);
        break;
      }
      expect(b.phase, enemy.name).toBe('won');
      if (i === 0) expect(b.playerHp).toBe(MAX_HP);
      run = winStage(run, b.playerHp, 10, [], b.streak);
    }
    // 最初の依頼の1問目で残り時間と選択肢、最初の正解で攻撃と解説
    expect(shown[0]).toBe('0-0:timer,choices');
    expect(shown[1]).toBe('0-0:attack,explain');
    // 予告と作戦は、2戦目の1問目の作戦を選ぶ前に1回だけ
    expect(shown.filter(x => x.includes('tactics'))).toEqual(['1-0:tacticsIntro,intent,preview,tactics']);
    // 難問は、札が出たとき（解く前）に1回だけ
    expect(shown.filter(x => x.endsWith(':ramp'))).toHaveLength(1);
    // 毎回大振りを攻めるで受けるので、ルートコーズまでにHPが尽き、そのときに持ち帰れることを案内する
    expect(exhaustedAt).toBeGreaterThan(0);
    expect(shown.some(x => x.startsWith(`${exhaustedAt}-`) && x.endsWith(':exhaust'))).toBe(true);
    expect(run.loot).toHaveLength(exhaustedAt);
    expect(s.huntCards).toEqual(expect.arrayContaining(run.loot));
    expect(s.money).toBe(run.money);
  });
});

describe('統合テスト：草原を全問正解で周回しても、1問目が毎回同じにならない', () => {
  const right = (b: ReturnType<typeof createBattle>) => {
    const q = b.current.question;
    return q.type === 'choice' ? { type: 'choice' as const, index: q.answer } : q.type === 'order' ? { type: 'order' as const, sequence: q.items } : q.type === 'multi' ? { type: 'multi' as const, indices: q.answers } : { type: 'match' as const, pairs: q.pairs };
  };
  /** 最初の依頼を全問正解で戦い、出た問題の順を返す（3問続けて正解すると、4問目に難問が出る） */
  const firstQuest = (s: Save) => {
    const r = REGIONS[0];
    let b = createBattle(questFirst(questionsFor('basic'), r.quests[0].focus, s.seen), battleConfigFor('quest', 1), Math.random, { keepOrder: true, difficultyOf: difficulty });
    const ids: string[] = [];
    while (b.phase === 'question') {
      ids.push(b.current.question.id);
      b = proceed(answerQuestion(b, right(b), 15));
    }
    return ids;
  };

  it('はじめての草原では、依頼の名前に合った問題から始まる', () => {
    expect(firstQuest(newSave('a'))[0]).toBe(REGIONS[0].quests[0].focus[0]);
  });

  it('草原の問題をすべて正解したあとの周回では、1問目がばらける', () => {
    let s = recordAnswers(newSave('a'), questionsFor('basic').map(q => ({ id: q.id, correct: true })));
    const openings = new Set<string>();
    for (let i = 0; i < 10; i++) {
      const ids = firstQuest(s);
      openings.add(ids[0]);
      s = recordAnswers(s, ids.map(id => ({ id, correct: true })));
    }
    expect(openings.size).toBeGreaterThan(3);
  });
});

describe('統合テスト：草原を全問正解で2周しても、2周目の難問が1周目と同じ問題にならない', () => {
  const right = (b: ReturnType<typeof createBattle>) => {
    const q = b.current.question;
    return q.type === 'choice' ? { type: 'choice' as const, index: q.answer } : q.type === 'order' ? { type: 'order' as const, sequence: q.items } : q.type === 'multi' ? { type: 'multi' as const, indices: q.answers } : { type: 'match' as const, pairs: q.pairs };
  };
  /** main.ts と同じ組み立てで草原をルートコーズまで全問正解で進み、答えた記録と、難問として出た問題を返す */
  const clearRun = (s: Save) => {
    const r = REGIONS[0];
    let run = startRun('basic');
    const hard: string[] = [];
    for (const [i, enemy] of [...r.quests, r.boss].entries()) {
      const boss = i === r.quests.length;
      const config = boss ? { ...battleConfigFor('boss', 4, r.level), rule: r.boss.rule } : battleConfigFor('quest', enemy.stars, r.level);
      let b = createBattle(askedLast(starOrder(questFirst(questionsFor(r.genre), enemy.focus, s.seen), difficultyStars(r.level, run.stage, 5)), run.asked ?? []), config, Math.random, { keepOrder: true, playerHp: run.hp, streak: run.streak, difficultyOf: difficulty, solved: id => !!s.seen[id]?.ok, asked: run.asked });
      const answered: string[] = [];
      while (b.phase === 'question') {
        if (b.current.ramped) hard.push(b.current.question.id);
        answered.push(b.current.question.id);
        b = proceed(answerQuestion(b, right(b), 15));
      }
      s = recordAnswers(s, answered.map(id => ({ id, correct: true })));
      run = winStage(run, b.playerHp, 10, answered, b.streak);
    }
    return { s, hard };
  };

  it('2周目の難問は、まだ解けていない問題から先に出る（1周目に難問で出た問題は、はじめの3問に出ない）', () => {
    const first = clearRun(newSave('a'));
    const second = clearRun(first.s);
    expect(second.hard.length).toBeGreaterThanOrEqual(3);
    expect(second.hard.slice(0, 3).filter(id => first.hard.includes(id) || first.s.seen[id]?.ok)).toEqual([]);
  });

  it('1周目に難問で出た問題だけで、2周目の難問が埋まらない', () => {
    const first = clearRun(newSave('a'));
    const second = clearRun(first.s);
    expect(second.hard.length).toBeGreaterThan(0);
    expect(second.hard.filter(id => !first.hard.includes(id)).length).toBeGreaterThan(0);
  });
});

describe('統合テスト：上級の連戦は、ルートコーズに近づくほど「易しい」問題が減る', () => {
  it('マネジメントの連戦を全問正解で進むと、ルートコーズ戦は半分以上が「ふつう」か「難しい」問題で、同じ連戦で出た問題は出ない', () => {
    const r = REGIONS.find(x => x.genre === 'mgmt')!;
    let run = startRun('mgmt');
    const easyShare: number[] = [];
    let bossIds: string[] = [];
    const before: string[] = [];
    for (const enemy of [...r.quests, r.boss]) {
      const boss = enemy === r.boss;
      const config = boss ? { ...battleConfigFor('boss', 4, r.level), rule: r.boss.rule } : battleConfigFor('quest', 4, r.level);
      // main.ts と同じ組み立て：名前に合った問題を先に → 敵の★で難しさを並べ直す → 出した問題を後ろへ
      const order = askedLast(starOrder(questFirst(questionsFor(r.genre), enemy.focus, {}, () => 0.5), difficultyStars(r.level, run.stage, r.quests.length + 1)), run.asked ?? []);
      let b = createBattle(order, config, () => 0.5, { keepOrder: true, playerHp: MAX_HP, difficultyOf: difficulty, asked: run.asked });
      const answered: string[] = [];
      while (b.phase === 'question') {
        answered.push(b.current.question.id);
        const q = b.current.question;
        b = proceed(answerQuestion(b, q.type === 'choice' ? { type: 'choice', index: q.answer } : q.type === 'order' ? { type: 'order', sequence: q.items } : q.type === 'multi' ? { type: 'multi', indices: q.answers } : { type: 'match', pairs: q.pairs }, 15));
      }
      easyShare.push(answered.filter(id => difficulty(id) === 'easy').length / answered.length);
      if (boss) bossIds = answered;
      else before.push(...answered);
      run = winStage(run, MAX_HP, 10, answered, 0);
    }
    expect(bossIds.length).toBeGreaterThan(0);
    expect(bossIds.filter(id => difficulty(id) !== 'easy').length).toBeGreaterThanOrEqual(bossIds.length / 2);
    expect(easyShare[4]).toBeLessThan(easyShare[0]);
    expect(bossIds.filter(id => before.includes(id))).toEqual([]);
  });
});

describe('統合テスト：敵のカードは50%で落ち、倒した記録とは別に残る', () => {
  const basic = REGIONS.find(r => r.genre === 'basic')!;
  /** 草原を最初から倒しきって帰る。rolls は敵ごとの乱数（0.5より小さいと落ちる） */
  const sweep = (s: Save, rolls: number[]): { save: Save; run: Run } => {
    let run = startRun('basic');
    for (const r of rolls) ({ save: s, run } = defeatEnemy(s, run, { hp: MAX_HP, bounty: 10 }, () => r));
    return { save: bankRun(s, run), run };
  };

  it('1周目にカードが落ちなかった敵も倒した記録は残り、特別依頼が出る。持ち帰ったカードだけが自分のものになる', () => {
    const { save: s, run } = sweep(newSave('a'), [0.9, 0.1, 0.9, 0.9, 0.9]);
    expect(runCleared(run)).toBe(true);
    expect(s.clearedQuests).toEqual([...basic.quests.map(q => q.id), basic.boss.id]);
    expect(s.huntCards).toEqual([basic.quests[1].id, basic.boss.id]);
    expect(s.bosses).toEqual(['basic']);
    expect(specialsOpen(s).map(x => x.key)).toContain('ticket');
  });

  it('外れ続けた敵も、3周目には必ず落ちる。周回のたびに持っていないカードが賭けになる', () => {
    let s = newSave('a');
    s = sweep(s, [0.9, 0.9, 0.9, 0.9, 0.9]).save;
    s = sweep(s, [0.9, 0.9, 0.9, 0.9, 0.9]).save;
    expect(s.huntCards).toEqual([basic.boss.id]);
    const third = sweep(s, [0.9, 0.9, 0.9, 0.9, 0.9]);
    expect(third.run.loot).toEqual(basic.quests.map(q => q.id));
    expect(third.save.huntCards).toHaveLength(5);
    expect(third.save.huntMiss).toEqual({});
  });

  it('カードを拾ったあとに倒れたら、カードは失うが倒した記録は残る', () => {
    let s = newSave('a');
    let run = startRun('basic');
    ({ save: s, run } = defeatEnemy(s, run, { hp: 30 }, () => 0.1));
    expect(run.loot).toEqual([basic.quests[0].id]);
    // 倒れた：連戦は持ち帰らない
    expect(s.clearedQuests).toEqual([basic.quests[0].id]);
    expect(ownedCards(s)).toEqual([1]);
  });
});

describe('統合テスト：連戦の途中で読み込み直しても、続きから再開できる', () => {
  /** localStorage の代わり（読み込み直しても残る入れ物） */
  const memoryStore = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
  };
  const r = REGIONS[0];
  const bank = new Map(questionsFor(r.genre).map(q => [q.id, q]));
  const right = (b: BattleState): Response => {
    const q = b.current.question;
    return q.type === 'choice' ? { type: 'choice', index: q.answer } : q.type === 'order' ? { type: 'order', sequence: q.items } : q.type === 'multi' ? { type: 'multi', indices: q.answers } : { type: 'match', pairs: q.pairs };
  };
  const wrong = (b: BattleState): Response => {
    const q = b.current.question;
    return q.type === 'choice' ? { type: 'choice', index: (q.answer + 1) % q.choices.length } : q.type === 'order' ? { type: 'order', sequence: [...q.items].reverse() } : q.type === 'multi' ? { type: 'multi', indices: [0, 1, 2, 3, 4].filter(i => !q.answers.includes(i)).slice(0, 2) } : { type: 'match', pairs: [] };
  };
  const quest = (run: { stage: number; hp: number; streak?: number }, enemyAttack?: number) =>
    createBattle(questionsFor(r.genre), { ...battleConfigFor('quest', r.quests[run.stage].stars, r.level), ...(enemyAttack ? { enemyAttack } : {}) }, Math.random, { keepOrder: true, playerHp: run.hp, streak: run.streak });
  /** main.ts と同じ：戦いの状態が変わるたびに、連戦と戦いの途中を残す */
  const checkpoint = (store: ReturnType<typeof memoryStore>, run: Journey & { kind: 'region' }, b: BattleState, answers: { id: string; genre: 'basic'; correct: boolean }[]) =>
    storeJourney({ ...run, battle: { state: snapshotBattle(b), answers, ramped: 0, lastResponse: null } }, store);

  it('1体倒す → 2体目の途中まで答える → 読み込み直す → 同じ問題・同じHPから続けて倒す → 帰ると、1体目と2体目の分のカードと賞金・答えた問題が全部残る', () => {
    const store = memoryStore();
    let s = newSave('a');
    // 1体目を倒し、帰るか進むかを選ぶところで保存する
    let b = quest(startRun('basic'));
    while (b.phase === 'question') b = proceed(answerQuestion(b, right(b), 15));
    const d = defeatEnemy(s, startRun('basic'), { hp: b.playerHp, bounty: 15, streak: b.streak }, () => 0);
    s = d.save;
    storeJourney({ kind: 'region', run: d.run }, store);

    // 読み込み直す：連戦の途中が戻る
    const j1 = loadJourney(store)!;
    expect(j1.kind === 'region' && j1.run).toEqual(d.run);
    const run = (j1 as Journey & { kind: 'region' }).run;

    // 2体目：1問まちがえ、1問正解し、次の問題が出たところで読み込み直す
    b = quest(run);
    const answers: { id: string; genre: 'basic'; correct: boolean }[] = [];
    checkpoint(store, { kind: 'region', run }, b, answers);
    for (const res of [wrong, right]) {
      const id = b.current.question.id;
      b = answerQuestion(b, res(b), 15);
      answers.push({ id, genre: 'basic', correct: b.lastResult!.correct });
      checkpoint(store, { kind: 'region', run }, b, [...answers]);
      b = proceed(b);
      checkpoint(store, { kind: 'region', run }, b, [...answers]);
    }
    const j2 = loadJourney(store) as Journey & { kind: 'region' };
    const back = restoreBattle(j2.battle!.state, id => bank.get(id))!;
    // 読み込み直しても、出ていた問題もHPも敵のHPも変わらない
    expect(back.current.question.id).toBe(b.current.question.id);
    expect(back.current.choiceOrder).toEqual(b.current.choiceOrder);
    expect([back.playerHp, back.enemyHp]).toEqual([b.playerHp, b.enemyHp]);
    expect(back.playerHp).toBeLessThan(run.hp);

    // 続きから倒しきる
    let c = back;
    const after = [...j2.battle!.answers];
    while (c.phase === 'question') {
      after.push({ id: c.current.question.id, genre: 'basic', correct: true });
      c = proceed(answerQuestion(c, right(c), 15));
    }
    expect(c.phase).toBe('won');
    const d2 = defeatEnemy(s, j2.run, { hp: c.playerHp, bounty: 15 }, () => 0);
    s = recordAnswers(bankRun(d2.save, d2.run), after);
    clearJourney(store);

    expect(s.huntCards).toEqual([r.quests[0].id, r.quests[1].id]);
    expect(s.money).toBe(30);
    // 読み込み直す前に答えた問題も、記録に入る
    expect(Object.keys(s.seen)).toEqual(expect.arrayContaining(answers.map(a => a.id)));
    expect(s.seen[answers[0].id].ok).toBe(false);
    expect(loadJourney(store)).toBeNull();
  });

  it('まちがえて倒れた直後に読み込み直しても、負けは消えない（拾ったカードを守るために読み込み直すことはできない）', () => {
    const store = memoryStore();
    const run = { ...startRun('basic'), stage: 1, loot: [r.quests[0].id], money: 15, hp: 10 };
    let b = quest(run, 40);
    b = proceed(answerQuestion(b, wrong(b), 5));
    expect(b.phase).toBe('lost');
    checkpoint(store, { kind: 'region', run }, b, []);
    const j = loadJourney(store) as Journey & { kind: 'region' };
    expect(restoreBattle(j.battle!.state, id => bank.get(id))!.phase).toBe('lost');
  });

  it('地下迷宮：階を倒す → ごほうびを選ぶ前に読み込み直す → 選ぶ → 階のあいだで読み込み直す → 預かりの賞金とHPが残っている', () => {
    const store = memoryStore();
    let s: Save = newSave('a');
    const won = winFloor(startDelve(), 80, ['x']);
    storeJourney({ kind: 'dungeon', step: 'reward', delve: won }, store);
    const j1 = loadJourney(store)!;
    expect(j1).toEqual({ kind: 'dungeon', step: 'reward', delve: won });
    const got = takeReward(s, (j1 as { delve: typeof won }).delve, 'money');
    s = got.save;
    storeJourney({ kind: 'dungeon', step: 'between', delve: got.delve }, store);
    const j2 = loadJourney(store) as { delve: typeof won };
    expect(j2.delve).toEqual({ floor: 2, hp: 80, money: 10, asked: ['x'] });
    expect(bankDelve(s, j2.delve).money).toBe(10);
  });
});
