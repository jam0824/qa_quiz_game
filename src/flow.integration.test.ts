// 統合テスト：地域の開き方・特別依頼・地下迷宮・カードが、記録を通してつながっているか
import { describe, it, expect } from 'vitest';
import { newSave, bankRun, startRun, winStage, applyExam, recordAnswers, MAX_HP, type Save } from './progress';
import { questFirst, questionsFor, askedLast } from './pool';
import { REGIONS } from './content';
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
