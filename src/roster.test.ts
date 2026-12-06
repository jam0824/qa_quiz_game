import { describe, it, expect } from 'vitest';
import { OTHERS, rosterRows, type Member } from './roster';
import { CARD_TOTAL } from './cards';
import { EXAM_POINTS, RANKS, type Rank } from './progress';

const TOTAL = 118;
const npc = (name: string, points: number, cards: number): Member => ({ name, rank: 'C', points, cards, me: false });
const me = (points: number, cards: number): Member => ({ name: 'あなた', rank: 'B', points, cards, me: true });
const names = (rows: Member[]) => rows.map(r => r.name);

const others = [npc('甲', 5000, 50), npc('乙', 3000, 90), npc('丙', 1000, 70)];

describe('ギルド名簿の並べ方', () => {
  describe('貢献度', () => {
    it('貢献度の高い順に、自分も入れて並べる', () => {
      expect(names(rosterRows('points', others, me(2000, 10), TOTAL))).toEqual(['甲', '乙', 'あなた', '丙']);
    });

    it('貢献度が同じなら、ほかの転生者を先に出す', () => {
      expect(names(rosterRows('points', others, me(3000, 10), TOTAL))).toEqual(['甲', '乙', 'あなた', '丙']);
    });
  });

  describe('収集率', () => {
    it('集めたカードの多い順に並べる', () => {
      expect(names(rosterRows('cards', others, me(2000, 60), TOTAL))).toEqual(['乙', '丙', 'あなた', '甲']);
    });

    it('カードの数が同じなら、貢献度の高い順に並べる', () => {
      expect(names(rosterRows('cards', [npc('甲', 5000, 70), npc('乙', 1000, 70)], me(3000, 70), TOTAL))).toEqual(['甲', 'あなた', '乙']);
    });

    it('全部集めたほかの転生者は載せない', () => {
      expect(names(rosterRows('cards', [...others, npc('丁', 9000, TOTAL)], me(0, 1), TOTAL))).not.toContain('丁');
    });

    it('自分は全部集めても載り、一番上に来る', () => {
      expect(names(rosterRows('cards', others, me(0, TOTAL), TOTAL))).toEqual(['あなた', '乙', '丙', '甲']);
    });
  });

  describe('殿堂入り', () => {
    const done = [npc('丁', 3000, TOTAL), npc('戊', 9000, TOTAL)];

    it('全部集めた人がいなければ、誰も載らない', () => {
      expect(rosterRows('fame', others, me(9999, TOTAL - 1), TOTAL)).toEqual([]);
    });

    it('全部集めたほかの転生者を、貢献度の高い順に載せる', () => {
      expect(names(rosterRows('fame', [...others, ...done], me(0, 1), TOTAL))).toEqual(['戊', '丁']);
    });

    it('自分が全部集めていなければ、自分は載らない', () => {
      expect(names(rosterRows('fame', done, me(99999, TOTAL - 1), TOTAL))).not.toContain('あなた');
    });

    it('自分が全部集めたら、ほかの人より上の一番上に載る', () => {
      expect(names(rosterRows('fame', [...others, ...done], me(0, TOTAL), TOTAL))).toEqual(['あなた', '戊', '丁']);
    });
  });

  describe('決まった顔ぶれ', () => {
    it('カードを全部集めた転生者はいない（殿堂入りの一番乗りはプレイヤーにするため）', () => {
      expect(OTHERS.every(o => o.cards < CARD_TOTAL)).toBe(true);
    });

    it('Sランクはいない（プレイヤーが届かない相手を置かない）。AとBは2人と3人', () => {
      const count = (r: Rank) => OTHERS.filter(o => o.rank === r).length;
      expect([count('S'), count('A'), count('B')]).toEqual([0, 2, 3]);
    });

    it('貢献度は、そのランクに上がれて、次の昇格試験にはまだ届かない値', () => {
      for (const o of OTHERS) {
        const i = RANKS.indexOf(o.rank);
        const reached = i === 0 ? 0 : EXAM_POINTS[RANKS[i - 1]]!;
        expect(o.points, o.name).toBeGreaterThanOrEqual(reached);
        expect(o.points, o.name).toBeLessThan(EXAM_POINTS[o.rank] ?? Infinity);
      }
    });

    it('Aの一番上は「りん」、Bに「太田」「ウサコ」、Cに「きゅん」がいる', () => {
      const a = OTHERS.filter(o => o.rank === 'A').sort((x, y) => y.points - x.points);
      expect(a[0].name).toBe('りん');
      expect(OTHERS.filter(o => o.rank === 'B').map(o => o.name)).toEqual(expect.arrayContaining(['太田', 'ウサコ']));
      expect(OTHERS.filter(o => o.rank === 'C').map(o => o.name)).toContain('きゅん');
    });
  });
});
