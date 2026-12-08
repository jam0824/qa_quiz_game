import { describe, it, expect } from 'vitest';
import { newSave, type Save } from './progress';
import { REGIONS } from './content';
import { questionsFor } from './pool';
import { difficulty } from './difficulty';
import {
  regionOpen, regionHint, openShelves, shelfQuestions, SPECIALS, specialsOpen, specialQuestions, winSpecial, MAP_PRICE, buyMap, dungeonOpen, takeNews, INVITE_PRICE, buyInvite, arenaOpen,
} from './unlock';

const s0 = () => newSave('a');
const quests = (genre: string) => REGIONS.find(r => r.genre === genre)!.quests.map(q => q.id);

describe('地域の開き方', () => {
  it('最初に開いているのは、はじまりの草原（基礎）と風車の村（アジャイル）と言の葉の書庫だけ', () => {
    expect(REGIONS.filter(r => regionOpen(s0(), r.genre)).map(r => r.genre)).toEqual(['basic', 'agile', 'terms']);
  });

  it('Dランクで賢者の塔と王都の城塞、Cランクで火の山と歯車の町が開く', () => {
    const open = (rank: Save['rank']) => REGIONS.filter(r => regionOpen({ ...s0(), rank }, r.genre)).map(r => r.genre).sort();
    expect(open('E')).toEqual(['agile', 'basic', 'terms']);
    expect(open('D')).toEqual(['agile', 'basic', 'design', 'mgmt', 'terms']);
    expect(open('C')).toEqual(['agile', 'auto', 'basic', 'design', 'mgmt', 'tech', 'terms']);
    expect(open('S')).toEqual(['agile', 'auto', 'basic', 'design', 'mgmt', 'tech', 'terms']);
  });

  it('港町は船の切符、水晶の森は水晶の鍵で開く（ランクでは開かない）', () => {
    expect(regionOpen({ ...s0(), keys: ['ticket'] }, 'domain')).toBe(true);
    expect(regionOpen({ ...s0(), keys: ['crystal'] }, 'ai')).toBe(true);
    expect(regionOpen({ ...s0(), keys: ['crystal'] }, 'domain')).toBe(false);
  });

  it('前の記録でその地域を遊んでいたら、条件を満たしていなくても開いたまま', () => {
    expect(regionOpen({ ...s0(), clearedQuests: ['ai-1'] }, 'ai')).toBe(true);
    expect(regionOpen({ ...s0(), bosses: ['tech'] }, 'tech')).toBe(true);
  });

  it('閉じた地域には、何をすれば開くかの手がかりがある', () => {
    for (const r of REGIONS) expect(regionHint(r.genre).length, r.genre).toBeGreaterThan(0);
    expect(regionHint('mgmt')).toContain('D');
    expect(regionHint('domain')).toContain('船');
  });
});

describe('言の葉の書庫の棚', () => {
  it('棚は、同じ分野の地域が開くと開く。はじめは基礎とアジャイルの棚だけ', () => {
    expect(openShelves(s0())).toEqual(['basic', 'agile']);
    expect(openShelves({ ...s0(), rank: 'D' })).toEqual(['basic', 'mgmt', 'design', 'agile']);
    expect(openShelves({ ...s0(), keys: ['crystal'] })).toEqual(['basic', 'agile', 'ai']);
  });

  it('出題は選んだ棚の用語の問題。閉じた棚を選んでいても、その棚からは出さない', () => {
    const qs = shelfQuestions(s0(), ['agile', 'tech']);
    expect(qs.length).toBeGreaterThan(0);
    expect(new Set(qs.map(q => q.shelf))).toEqual(new Set(['agile']));
    expect(qs.every(q => q.genre === 'terms')).toBe(true);
  });

  it('棚を選んでいなければ、開いている棚の全部から出す', () => {
    const all = questionsFor('terms').filter(q => q.shelf === 'basic' || q.shelf === 'agile');
    expect(shelfQuestions(s0()).map(q => q.id).sort()).toEqual(all.map(q => q.id).sort());
    expect(shelfQuestions(s0(), []).map(q => q.id).sort()).toEqual(all.map(q => q.id).sort());
  });
});

describe('特別依頼（特殊クエスト）', () => {
  const ids = (s: Save) => specialsOpen(s).map(x => x.key);

  it('はじめは何も出ていない', () => {
    expect(ids(s0())).toEqual([]);
  });

  it('船の切符の依頼は、草原か風車の村のクエストを4つとも達成すると出る', () => {
    expect(ids({ ...s0(), clearedQuests: quests('basic') })).toContain('ticket');
    expect(ids({ ...s0(), clearedQuests: quests('agile') })).toContain('ticket');
    expect(ids({ ...s0(), clearedQuests: quests('basic').slice(0, 3) })).not.toContain('ticket');
  });

  it('水晶の鍵の依頼は、どこかのボスを1体倒すか、指名手配バグを3体討伐すると出る', () => {
    expect(ids({ ...s0(), bosses: ['agile'] })).toContain('crystal');
    expect(ids({ ...s0(), tally: { ...s0().tally, hunts: 3 } })).toContain('crystal');
    expect(ids({ ...s0(), tally: { ...s0().tally, hunts: 2 } })).not.toContain('crystal');
  });

  it('アイテムを持っていれば、その依頼はもう出ない', () => {
    expect(ids({ ...s0(), bosses: ['agile'], keys: ['crystal'] })).not.toContain('crystal');
  });

  it('勝つとアイテムをもらい、行き先の地域が開く。二度もらっても1つのまま', () => {
    const s = winSpecial(winSpecial(s0(), 'ticket'), 'ticket');
    expect(s.keys).toEqual(['ticket']);
    expect(regionOpen(s, 'domain')).toBe(true);
  });

  it('勝った画面で行き先が開いたことを伝えるので、あとでギルドに来ても同じ知らせを出さない', () => {
    const s = winSpecial(s0(), 'ticket');
    expect(s.notified).toContain('domain');
    expect(takeNews(s).news.map(n => n.id)).not.toContain('domain');
  });

  it('問題は行き先の地域の、「易しい」問題（次の地域の下見を兼ねる）', () => {
    for (const sp of SPECIALS) {
      const qs = specialQuestions(sp.genre);
      expect(qs.length, sp.key).toBeGreaterThanOrEqual(10);
      const genreIds = new Set(questionsFor(sp.genre).map(q => q.id));
      for (const q of qs) {
        expect(genreIds.has(q.id), q.id).toBe(true);
        expect(difficulty(q.id), q.id).toBe('easy');
      }
    }
  });
});

describe('古い地図と地下迷宮', () => {
  it('交換所で賞金を払って古い地図を買うと、地下迷宮が開く', () => {
    const s = buyMap({ ...s0(), money: MAP_PRICE + 5 })!;
    expect(s.money).toBe(5);
    expect(s.keys).toContain('map');
    expect(dungeonOpen(s)).toBe(true);
    expect(dungeonOpen(s0())).toBe(false);
  });

  it('賞金が足りないとき・もう持っているときは買えない', () => {
    expect(buyMap({ ...s0(), money: MAP_PRICE - 1 })).toBeNull();
    expect(buyMap({ ...s0(), money: 999, keys: ['map'] })).toBeNull();
  });
});

describe('開いたことの知らせ', () => {
  it('新しく開いた地域・出た依頼・地下迷宮を一度だけ知らせる', () => {
    const s = { ...s0(), rank: 'D' as const, clearedQuests: quests('basic'), keys: ['map' as const] };
    const first = takeNews(s);
    expect(first.news.map(n => n.id).sort()).toEqual(['design', 'dungeon', 'mgmt', 'shelf:design', 'shelf:mgmt', 'special:ticket']);
    expect(first.news.every(n => n.text.length > 0)).toBe(true);
    expect(takeNews(first.save).news).toEqual([]);
  });

  it('地域が開くと、言の葉の書庫に同じ分野の棚が増えたことも知らせる', () => {
    const { news } = takeNews({ ...s0(), keys: ['crystal'] });
    expect(news).toContainEqual({ id: 'shelf:ai', text: '言の葉の書庫に「AI」の棚が増えた！' });
  });

  it('書庫を足す前の記録には、書庫が開いたことだけを知らせ、いま開いている棚は知らせずみにする', () => {
    const old = { ...s0(), rank: 'D' as const, notified: ['basic', 'agile', 'design', 'mgmt'] };
    const { save, news } = takeNews(old);
    expect(news.map(n => n.id)).toEqual(['terms']);
    expect(news[0].text).toContain('言の葉の書庫');
    expect(save.notified).toEqual(expect.arrayContaining(['terms', 'shelf:basic', 'shelf:mgmt', 'shelf:design', 'shelf:agile']));
    expect(takeNews(save).news).toEqual([]);
  });

  it('知らせることが無ければ、記録は変えない', () => {
    const s = s0();
    expect(takeNews(s).save).toBe(s);
  });
});

// 2026-12-08：闘技場は、交換所で「闘技場の招待状」を買うと開く（最後のルートコーズを倒したあとだけだった）
describe('闘技場の招待状', () => {
  it('交換所で500Gを払って招待状を買うと、闘技場が開く。最初から買える', () => {
    expect(INVITE_PRICE).toBe(500);
    expect(arenaOpen(s0())).toBe(false);
    const s = buyInvite({ ...s0(), money: INVITE_PRICE + 7 })!;
    expect(s.money).toBe(7);
    expect(s.keys).toContain('arena');
    expect(arenaOpen(s)).toBe(true);
  });

  it('賞金が足りないとき・もう持っているときは買えない', () => {
    expect(buyInvite({ ...s0(), money: INVITE_PRICE - 1 })).toBeNull();
    expect(buyInvite({ ...s0(), money: 9999, keys: ['arena'] })).toBeNull();
  });
});
