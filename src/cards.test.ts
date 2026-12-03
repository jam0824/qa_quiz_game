import { describe, it, expect } from 'vitest';
import { CARDS, CARD_TOTAL, cardOf, ownedCards, newCards, collectionRate } from './cards';
import { REGIONS, FINAL_BOSS } from './content';
import { newSave, applyQuest, applyFinal } from './progress';

const win = (questId: string, genre = 'basic' as const, boss = false) =>
  ({ questId, genre, won: true, points: 50, answered: 4, correct: 4, boss, hpLeft: 100 });

describe('カードの一覧', () => {
  it('コレクションブックの枠は全部で100', () => {
    expect(CARD_TOTAL).toBe(100);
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

  it('名前・言い伝え・教えは空でなく、画面に収まる長さ', () => {
    for (const c of CARDS) {
      expect(c.name.length, c.name).toBeGreaterThan(0);
      expect(c.name.length, c.name).toBeLessThanOrEqual(12);
      expect(c.lore.length, c.name).toBeGreaterThan(0);
      expect(c.lore.length, c.name).toBeLessThanOrEqual(70);
      if (c.kind === 'hunt') {
        expect(c.lesson.length, c.name).toBeGreaterThan(0);
        expect(c.lesson.length, c.name).toBeLessThanOrEqual(60);
      }
    }
  });

  it('名前はかぶらない', () => {
    expect(new Set(CARDS.map(c => c.name)).size).toBe(CARDS.length);
  });

  it('討伐のカードには絵があり、その画像ファイルが public/assets にある', () => {
    const files = Object.keys(import.meta.glob('../public/assets/cards/*.webp')).map(f => f.replace('../public/assets/', ''));
    for (const c of CARDS.filter(c => c.kind === 'hunt')) {
      expect(c.image, c.name).toMatch(/^cards\/\d{3}\.webp$/);
      expect(files, c.image).toContain(c.image);
    }
  });
});

describe('カードを持っているか', () => {
  it('はじめはギルドカードだけを持っている', () => {
    expect(ownedCards(newSave('テスト太郎'))).toEqual([1]);
  });

  it('クエストに勝つと、その敵のカードが手に入る。負けたら手に入らない', () => {
    const s = newSave('テスト太郎');
    expect(ownedCards(applyQuest(s, { ...win('basic-2'), won: false }))).toEqual([1]);
    expect(ownedCards(applyQuest(s, win('basic-2')))).toEqual([1, cardOf('basic-2')!.no]);
  });

  it('地域のボスに勝つと、そのボスのカードが手に入る', () => {
    const s = applyQuest(newSave('テスト太郎'), win('basic-boss', 'basic', true));
    expect(ownedCards(s)).toContain(cardOf('basic-boss')!.no);
  });

  it('最後のルートコーズに勝つと、そのカードが手に入る', () => {
    const s = applyFinal(newSave('テスト太郎'), true, 300, [], 100);
    expect(ownedCards(s)).toContain(cardOf(FINAL_BOSS.id)!.no);
  });

  it('同じ敵に何度勝っても、カードは1枚のまま', () => {
    let s = newSave('テスト太郎');
    s = applyQuest(s, win('basic-1'));
    s = applyQuest(s, win('basic-1'));
    expect(ownedCards(s)).toEqual([1, cardOf('basic-1')!.no]);
  });
});

describe('新しく手に入れたカード', () => {
  it('戦いの前と後を比べて、初めて手に入れたカードだけを返す', () => {
    const before = applyQuest(newSave('テスト太郎'), win('basic-1'));
    const after = applyQuest(applyQuest(before, win('basic-1')), win('basic-3'));
    expect(newCards(before, after).map(c => c.source)).toEqual(['basic-3']);
  });

  it('何も手に入れていなければ空', () => {
    const s = newSave('テスト太郎');
    expect(newCards(s, applyQuest(s, { ...win('basic-1'), won: false }))).toEqual([]);
  });
});

describe('収集率', () => {
  it('持っている枚数と全体の枚数を返す', () => {
    const s = applyQuest(applyQuest(newSave('テスト太郎'), win('basic-1')), win('basic-2'));
    expect(collectionRate(s)).toEqual({ owned: 3, total: 100 });
  });
});
