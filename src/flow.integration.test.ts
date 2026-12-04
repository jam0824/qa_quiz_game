// 統合テスト：地域の開き方・特別依頼・地下迷宮・カードが、記録を通してつながっているか
import { describe, it, expect } from 'vitest';
import { newSave, bankRun, startRun, winStage, applyExam, recordAnswers, MAX_HP, type Save } from './progress';
import { questFirst, questionsFor, askedLast } from './pool';
import { REGIONS, battleConfigFor } from './content';
import { createBattle, answerQuestion, proceed } from './battle';
import { defeatBounty } from './wanted';
import { kLevel } from './klevel';
import { CARDS, earnCards, ownedCards, collectionRate } from './cards';
import { specialsOpen, winSpecial, regionOpen, takeNews, buyMap, dungeonOpen } from './unlock';
import { startDelve, winFloor, takeReward, bankDelve, noteDepth } from './dungeon';

const cardNo = (name: string) => CARDS.find(c => c.name === name)!.no;

/** 草原の連戦を最初から休まずにルートコーズまで倒しきって帰る */
function clearBasic(s: Save): Save {
  let run = startRun('basic');
  for (let i = 0; i < 5; i++) run = winStage(run, MAX_HP, 10);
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
    let s: Save = { ...newSave('a'), rank: 'E', points: 400 };
    s = applyExam(s, true);
    expect(s.rank).toBe('D');
    const told = takeNews(s);
    expect(told.news.map(n => n.id).sort()).toEqual(['design', 'mgmt']);
    expect(takeNews(told.save).news).toEqual([]);
    expect(REGIONS.filter(r => regionOpen(told.save, r.genre))).toHaveLength(4);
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
      let b = createBattle(order, config, () => 0.5, { keepOrder: true, streak: run.streak ?? 6, levelOf: kLevel, asked: run.asked });
      const used: string[] = [];
      for (let i = 0; i < 6; i++) {
        const q = b.current.question;
        used.push(q.id);
        const right = q.type === 'choice' ? { type: 'choice' as const, index: q.answer } : q.type === 'order' ? { type: 'order' as const, sequence: q.items } : { type: 'match' as const, pairs: q.pairs };
        b = proceed(answerQuestion(b, right, 5));
      }
      expect(used.filter(id => asked.includes(id)), enemy.name).toEqual([]);
      run = winStage(run, MAX_HP, 10, used, b.streak);
      asked.push(...used);
    }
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
      const battle = createBattle(questionsFor('basic'), config, () => 0.5, { keepOrder: true, playerHp: run.hp, streak: run.streak, levelOf: kLevel });
      const plain = createBattle(questionsFor('basic'), { ...config, vows: [] }, () => 0.5, { keepOrder: true, playerHp: run.hp, streak: run.streak, levelOf: kLevel });
      expect(battle.current.timeLimit).toBeLessThan(plain.current.timeLimit);
      run = winStage(run, battle.playerHp, defeatBounty(kind, stars, run.vows?.length), [], battle.streak);
    }
    // 誓約が無いときの賞金のおよそ1.4倍（1体ごとに丸める）
    const plain = r.quests.reduce((n, q) => n + defeatBounty('quest', q.stars), defeatBounty('boss'));
    expect(Math.abs(run.money - plain * 1.4)).toBeLessThanOrEqual(5);
    const s = earnCards(bankRun(newSave('a'), run));
    expect(s.cards).toEqual(expect.arrayContaining([101, 102]));
    expect(s.cards).not.toContain(103);
  });

  it('連続正解：戦いの終わりの連続正解を連戦に持ちこすと、次の戦いはK3以上の問題から始まる', () => {
    const r = REGIONS[0];
    const order = questFirst(questionsFor('basic'), r.quests[0].focus, {}, () => 0.5);
    let battle = createBattle(order, battleConfigFor('quest', 1), () => 0.5, { keepOrder: true, levelOf: kLevel });
    for (let i = 0; i < 3; i++) {
      const q = battle.current.question;
      const answer = q.type === 'choice' ? { type: 'choice' as const, index: q.answer } : q.type === 'order' ? { type: 'order' as const, sequence: q.items } : { type: 'match' as const, pairs: q.pairs };
      battle = { ...answerQuestion(battle, answer, 15), enemyHp: 999 };
      battle = proceed(battle);
    }
    const run = winStage(startRun('basic'), battle.playerHp, 0, [], battle.streak);
    const next = createBattle(questFirst(questionsFor('basic'), r.quests[1].focus, {}, () => 0.5), battleConfigFor('quest', 1), () => 0.5, { keepOrder: true, streak: run.streak, levelOf: kLevel });
    expect(run.streak).toBe(3);
    expect(kLevel(next.current.question.id)).toBeGreaterThanOrEqual(3);
    expect(next.current.ramped).toBe(true);
  });
});
