import { describe, it, expect } from 'vitest';
import { CARDS, CARD_TOTAL, cardOf, vowCard, ownedCards, newCards, noteNewCards, collectionRate, earnCards, cardHint, gotLine, gotMood, lostLine, keptLine, rarityLabel } from './cards';
import { MOODS } from './goddess';
import { questionsFor } from './pool';
import { REGIONS, FINAL_BOSS } from './content';
import { SHELVES } from './terms';
import { newSave, applyFinal, bankRun, recordAnswers, type Save } from './progress';

/** その敵たちを倒してギルドへ持ち帰ったことにする */
const bring = (s: Save, ...ids: string[]) => bankRun(s, { genre: 'basic', stage: ids.length, loot: ids, hp: 100, money: 0, fromStart: false });

describe('カードの一覧', () => {
  it('コレクションブックの枠は全部で119', () => {
    expect(CARD_TOTAL).toBe(119);
  });

  it('番号は001から順に並び、かぶらない', () => {
    expect(CARDS.map(c => c.no)).toEqual(CARDS.map((_, i) => i + 1));
  });

  it('No.001 はギルドカード', () => {
    expect(CARDS[0]).toMatchObject({ no: 1, name: 'ギルドカード', kind: 'guild' });
  });

  it('クエストの敵・地域のボス・最後のルートコーズに、討伐のカードが1枚ずつある', () => {
    const sources = [...REGIONS.flatMap(r => [...r.quests.map(q => q.id), r.boss.id]), FINAL_BOSS.id];
    const hunt = CARDS.filter(c => c.kind === 'hunt');
    expect(hunt.map(c => c.source).sort()).toEqual([...sources].sort());
    for (const id of sources) expect(cardOf(id)?.source).toBe(id);
  });

  it('レア度は、クエストなら★の数、地域のボスは4、最後のルートコーズは5', () => {
    for (const r of REGIONS) {
      for (const q of r.quests) expect(cardOf(q.id)!.rarity).toBe(q.stars);
      expect(cardOf(r.boss.id)!.rarity).toBe(4);
    }
    expect(cardOf(FINAL_BOSS.id)!.rarity).toBe(5);
  });

  it('レア度の字は、1〜5を C・B・A・S・SS で表す', () => {
    expect([1, 2, 3, 4, 5].map(rarityLabel)).toEqual(['C', 'B', 'A', 'S', 'SS']);
  });

  it('どのカードのレア度にも字がある', () => {
    for (const c of CARDS) expect(rarityLabel(c.rarity)).toMatch(/^(C|B|A|S|SS)$/);
  });

  it('名前・言い伝え・教えは空でなく、画面に収まる長さ', () => {
    for (const c of CARDS) {
      expect(c.name.length, c.name).toBeGreaterThan(0);
      expect(c.name.length, c.name).toBeLessThanOrEqual(12);
      expect(c.lore.length, c.name).toBeGreaterThan(0);
      expect(c.lore.length, c.name).toBeLessThanOrEqual(70);
      if (c.kind !== 'guild') {
        expect(c.lesson.length, c.name).toBeGreaterThan(0);
        expect(c.lesson.length, c.name).toBeLessThanOrEqual(64);
      }
    }
  });

  it('名前はかぶらない', () => {
    expect(new Set(CARDS.map(c => c.name)).size).toBe(CARDS.length);
  });

  it('No.002〜047 が討伐、No.048〜086 が正解、No.087〜119 が条件つきのカード', () => {
    expect(CARDS).toHaveLength(119);
    const kinds = (from: number, to: number) => new Set(CARDS.slice(from - 1, to).map(c => c.kind));
    expect(kinds(2, 47)).toEqual(new Set(['hunt']));
    expect(kinds(48, 86)).toEqual(new Set(['answer']));
    expect(kinds(87, 119)).toEqual(new Set(['cond']));
  });

  it('言の葉の書庫の討伐のカードは No.042〜046 で、最後のルートコーズは No.047', () => {
    expect(['terms-1', 'terms-2', 'terms-3', 'terms-4', 'terms-boss'].map(id => cardOf(id)!.no)).toEqual([42, 43, 44, 45, 46]);
    expect(cardOf(FINAL_BOSS.id)!.no).toBe(47);
    expect(cardHint(cardOf('terms-1')!)).toContain('言の葉の書庫');
  });

  it('正解のカードは、同じジャンルの実在する問題2〜3問に結びつき、問題はカードどうしでかぶらない', () => {
    const used: string[] = [];
    for (const c of CARDS.filter(c => c.kind === 'answer')) {
      const ids = new Set(questionsFor(c.genre!).map(q => q.id));
      expect(c.questions!.length, c.name).toBeGreaterThanOrEqual(2);
      expect(c.questions!.length, c.name).toBeLessThanOrEqual(3);
      for (const id of c.questions!) expect(ids.has(id), `${c.name} の ${id}`).toBe(true);
      used.push(...c.questions!);
    }
    expect(new Set(used).size).toBe(used.length);
  });

  it('持っていない枠に出す、入手の手がかりがある', () => {
    for (const c of CARDS.slice(1)) expect(cardHint(c).length, c.name).toBeGreaterThan(0);
    expect(cardHint(cardOf('basic-1')!)).toContain('はじまりの草原');
  });

  it('ギルドカードのほかは絵があり、その画像ファイルが public/assets にある', () => {
    const files = Object.keys(import.meta.glob('../public/assets/cards/*.webp')).map(f => f.replace('../public/assets/', ''));
    for (const c of CARDS.filter(c => c.kind !== 'guild')) {
      expect(c.image, c.name).toMatch(/^cards\/\d{3}\.webp$/);
      expect(files, c.image).toContain(c.image);
    }
  });
});

describe('カードを持っているか', () => {
  it('はじめはギルドカードだけを持っている', () => {
    expect(ownedCards(newSave('テスト太郎'))).toEqual([1]);
  });

  it('倒した敵のカードは、ギルドへ持ち帰ると手に入る', () => {
    expect(ownedCards(bring(newSave('テスト太郎'), 'basic-2'))).toEqual([1, cardOf('basic-2')!.no]);
  });

  it('地域のボスに勝つと、そのボスのカードが手に入る', () => {
    const s = bring(newSave('テスト太郎'), 'basic-boss');
    expect(ownedCards(s)).toContain(cardOf('basic-boss')!.no);
  });

  it('最後のルートコーズに勝つと、そのカードが手に入る', () => {
    const s = applyFinal(newSave('テスト太郎'), true, 300, []);
    expect(ownedCards(s)).toContain(cardOf(FINAL_BOSS.id)!.no);
  });

  it('倒しただけで、カードを持ち帰っていない敵の討伐カードは持っていない', () => {
    expect(ownedCards({ ...newSave('テスト太郎'), clearedQuests: ['basic-1', 'basic-2'] })).toEqual([1]);
  });

  it('同じ敵のカードを何度持ち帰っても、1枚のまま', () => {
    const s = bring(bring(newSave('テスト太郎'), 'basic-1'), 'basic-1');
    expect(ownedCards(s)).toEqual([1, cardOf('basic-1')!.no]);
  });
});

describe('新しく手に入れたカード', () => {
  it('持ち帰る前と後を比べて、初めて手に入れたカードだけを返す', () => {
    const before = bring(newSave('テスト太郎'), 'basic-1');
    const after = bring(before, 'basic-1', 'basic-3');
    expect(newCards(before, after).map(c => c.source)).toEqual(['basic-3']);
  });

  it('何も手に入れていなければ空', () => {
    const s = newSave('テスト太郎');
    expect(newCards(s, bring(s))).toEqual([]);
  });
});

describe('図鑑でまだ見ていないカード（NEWの印）', () => {
  it('持ち帰って初めて手に入れた討伐のカードは、まだ見ていないカードになる', () => {
    const before = newSave('テスト太郎');
    const after = noteNewCards(before, bring(before, 'basic-1', 'basic-3'));
    expect(after.unseenCards).toEqual([cardOf('basic-1')!.no, cardOf('basic-3')!.no]);
  });

  it('正解のカード・条件つきのカードも、まだ見ていないカードになる', () => {
    const before = newSave('テスト太郎');
    const answer = CARDS.find(c => c.kind === 'answer')!;
    const cond = CARDS.find(c => c.kind === 'cond')!;
    expect(noteNewCards(before, { ...before, cards: [answer.no, cond.no] }).unseenCards).toEqual([answer.no, cond.no]);
  });

  it('前から持っていたカードは足さない。まだ見ていないカードは、新しいカードを手に入れても残る', () => {
    const before = { ...bring(newSave('テスト太郎'), 'basic-1'), unseenCards: [cardOf('basic-1')!.no] };
    const after = noteNewCards(before, bring(before, 'basic-1', 'basic-2'));
    expect(after.unseenCards).toEqual([cardOf('basic-1')!.no, cardOf('basic-2')!.no]);
  });

  it('何も手に入れていなければ、記録をそのまま返す', () => {
    const s = newSave('テスト太郎');
    expect(noteNewCards(s, s)).toBe(s);
  });
});

describe('正解のカード・条件つきのカード', () => {
  const answer = CARDS.find(c => c.kind === 'answer')!;
  const right = (s: Save, ids: string[], ok = true) => recordAnswers(s, ids.map(id => ({ id, correct: ok })));

  it('結びついた問題の全部に、最後に答えたとき正解していればもらえる', () => {
    const s = newSave('a');
    expect(earnCards(right(s, answer.questions!.slice(1))).cards).not.toContain(answer.no);
    expect(earnCards(right(s, answer.questions!)).cards).toContain(answer.no);
  });

  it('一度もらったカードは、あとでまちがえても無くならない', () => {
    const got = earnCards(right(newSave('a'), answer.questions!));
    const later = earnCards(right(got, answer.questions!, false));
    expect(ownedCards(later)).toContain(answer.no);
  });

  it('条件つきのカードは、記録が条件に届くともらえる', () => {
    const no = (name: string) => CARDS.find(c => c.name === name)!.no;
    const s = earnCards({
      ...newSave('a'), keys: ['ticket', 'map'], rank: 'D', slots: 8,
      tally: { ...newSave('a').tally, hunts: 10, maxCombo: 10, dungeonBest: 5 },
    });
    for (const name of ['船の切符', '古い地図', '若葉のギルド章', '八つ穴の鞄', '賞金稼ぎの拍車', '連なる星の首飾り', '地底の灯']) {
      expect(s.cards, name).toContain(no(name));
    }
    for (const name of ['水晶の鍵', '銀の天秤章', '迷宮の主の角笛']) expect(s.cards, name).not.toContain(no(name));
  });

  it('誓約のカード：誓約を立ててルートコーズを倒した数に応じて、No.108〜111 がもらえる', () => {
    const vowBest = (n: number) => earnCards({ ...newSave('a'), tally: { ...newSave('a').tally, vowBest: n } }).cards;
    expect(vowBest(0)).toEqual([]);
    expect(vowBest(1)).toEqual([108]);
    expect(vowBest(3)).toEqual([108, 109, 110]);
    expect(vowBest(4)).toEqual([108, 109, 110, 111]);
    expect(vowBest(5)).toEqual([108, 109, 110, 111]);
    expect(cardHint(CARDS[110])).toContain('4つ以上');
  });

  // 2026-12-08：闘技場は、交換所で「闘技場の招待状」を買うと開く（クリアのあとだけだった）。買うカードは交換所・クロウのカードの隣に並べる
  it('No.091 の「闘技場の招待状」は、交換所で招待状を買うともらえる条件つきのカード', () => {
    const c = CARDS[90];
    expect(c).toMatchObject({ no: 91, name: '闘技場の招待状', kind: 'cond', rarity: 3 });
    expect(c.met!({ ...newSave('a'), keys: ['arena'] })).toBe(true);
    expect(c.met!(newSave('a'))).toBe(false);
    expect(cardHint(c)).toBe('交換所で闘技場の招待状を買う');
    // 前の No.091 以降は1つずつずれる
    expect(CARDS[91].name).toBe('澄んだ鏡の盾');
  });

  it('立てた誓約の数でルートコーズを倒したときにもらえる誓約のカード（4つ以上は No.111）', () => {
    expect(vowCard(0)).toBeUndefined();
    expect(vowCard(1)!.name).toBe('誓いの小指輪');
    expect(vowCard(1)!.no).toBe(108);
    expect(vowCard(3)!.no).toBe(110);
    expect(vowCard(5)!.no).toBe(111);
  });

  it('栞のカード（No.112〜119）：言の葉の書庫で棚を選んで出発し、ルートコーズを倒すと、その棚の栞がもらえる', () => {
    const shelves = SHELVES.map(x => x.shelf);
    const marks = CARDS.slice(111, 119);
    expect(marks.map(c => c.kind)).toEqual(Array(8).fill('cond'));
    for (const [i, c] of marks.entries()) {
      const label = REGIONS.find(r => r.genre === shelves[i])!.label;
      expect(c.name, c.name).toMatch(/の栞$/);
      expect(cardHint(c), c.name).toBe(`言の葉の書庫で「${label}」の棚を選んで出発し、ルートコーズを倒す`);
    }
    expect(earnCards({ ...newSave('a'), shelfBosses: ['design', 'agile'] }).cards).toEqual([114, 117]);
  });

  it('栞は、棚の問題に全部正解しても、ルートコーズを倒さなければもらえない', () => {
    const ids = SHELVES[2].questions.map(q => q.id);
    const all = recordAnswers(newSave('a'), ids.map(id => ({ id, correct: true })));
    expect(earnCards(all).cards).toEqual([]);
  });

  it('八方の王印と満ちる知恵の泉は、地図の8つの分野の地域で数える（言の葉の書庫は入れない）', () => {
    const no = (name: string) => CARDS.find(c => c.name === name)!.no;
    const eight = REGIONS.filter(r => r.genre !== 'terms').map(r => r.genre);
    expect(earnCards({ ...newSave('a'), bosses: eight }).cards).toContain(no('八方の王印'));
    const terms = questionsFor('terms').map(q => ({ id: q.id, correct: true }));
    expect(earnCards(recordAnswers(newSave('a'), terms)).cards).not.toContain(no('満ちる知恵の泉'));
  });

  it('何も新しく満たしていなければ、記録は変えない', () => {
    const s = newSave('a');
    expect(earnCards(s)).toBe(s);
  });

  it('もらったカードも、新しく手に入れたカードに数える', () => {
    const before = newSave('a');
    const after = earnCards({ ...before, keys: ['ticket'] });
    expect(newCards(before, after).map(c => c.name)).toEqual(['船の切符']);
  });
});

describe('収集率', () => {
  it('持っている枚数と全体の枚数を返す', () => {
    const s = bring(newSave('テスト太郎'), 'basic-1', 'basic-2');
    expect(collectionRate(s)).toEqual({ owned: 3, total: 119 });
  });
});

describe('カードを手に入れた・失ったときの女神のひとこと', () => {
  it('どのカードにも、手に入れた理由を話すひとことがある（ギルドカードは最初から持っているので除く）', () => {
    for (const c of CARDS.filter(c => c.kind !== 'guild')) expect(gotLine(c).length, `${c.no} ${c.name}`).toBeGreaterThan(10);
  });

  it('条件つきのカードのひとことは、カードごとに別の台詞', () => {
    const lines = CARDS.filter(c => c.kind === 'cond').map(gotLine);
    expect(new Set(lines).size).toBe(lines.length);
  });

  it('討伐のカードは、連戦の一覧に出る敵の名前で理由を話す', () => {
    const quest = REGIONS[0].quests[0];
    expect(gotLine(cardOf(quest.id)!)).toContain(quest.name);
    expect(gotLine(cardOf(REGIONS[0].boss.id)!)).toContain(REGIONS[0].boss.name);
    expect(gotLine(cardOf(FINAL_BOSS.id)!)).toContain('最後のルートコーズ');
  });

  it('正解のカードは、どのジャンルの問題に正解したかを話す', () => {
    const c = CARDS.find(c => c.kind === 'answer' && c.genre === 'ai')!;
    expect(gotLine(c)).toContain('AI');
  });

  it('手に入れたときの女神の表情：ふつうは大喜び。自分のやらかしが見つかるカードでは目をそらし、最後のルートコーズのカードでは本心の顔', () => {
    for (const c of CARDS) expect(MOODS, `${c.no} ${c.name}`).toContain(gotMood(c));
    expect(gotMood(cardOf(REGIONS[0].quests[0].id)!)).toBe('joy');
    expect(gotMood(CARDS.find(c => c.name === '古い地図')!)).toBe('dodge');
    expect(gotMood(cardOf(FINAL_BOSS.id)!)).toBe('sincere');
  });

  it('倒れて失ったとき・保険で守ったときのひとことには、カードの名前が入る', () => {
    const c = cardOf(REGIONS[0].quests[0].id)!;
    expect(lostLine(c)).toContain(c.name);
    expect(keptLine(c)).toContain(c.name);
    expect(keptLine(c)).toContain('保険');
  });

  it('失ったときのひとことは、また拾えると約束しない（クエストの敵が落とすのは半分の確率）', () => {
    for (const c of CARDS.filter(x => x.kind === 'hunt')) expect(lostLine(c)).not.toMatch(/きっと|必ず/);
  });
});

