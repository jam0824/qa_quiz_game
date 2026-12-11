import { describe, it, expect } from 'vitest';
import { OTHERS, rosterRows, rosterTop, type Member } from './roster';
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

  describe('上位10人と、ランク外の自分', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => npc(`N${i + 1}`, 1000 - i, 0));
    const no = (v: ReturnType<typeof rosterTop>) => [...v.top.map(x => `${x.no}:${x.member.name}`), ...(v.me ? [`${v.me.no}:${v.me.member.name}`] : [])];

    it('10人より少なければ、全員をそのまま出す', () => {
      expect(no(rosterTop([...many(3), me(0, 0)], 10))).toEqual(['1:N1', '2:N2', '3:N3', '4:あなた']);
    });

    it('自分が10位以内なら、上位10人だけを出し、別の行は付けない', () => {
      const v = rosterTop([...many(4), me(0, 0), ...many(20).slice(4)], 10);
      expect(v.top.map(x => x.no)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      expect(v.me).toBeUndefined();
    });

    it('自分が11位以下なら、上位10人のあとに、自分を本当の順位で付ける', () => {
      const v = rosterTop([...many(124), me(0, 0), ...many(130).slice(124)], 10);
      expect(v.top).toHaveLength(10);
      expect(v.me).toMatchObject({ no: 125, member: { name: 'あなた' } });
    });

    it('区切り（⋮）は、上位10人と自分のあいだに人がいるときだけ出す（11位ちょうどなら出さない）', () => {
      expect(rosterTop([...many(10), me(0, 0)], 10)).toMatchObject({ me: { no: 11 }, gap: false });
      expect(rosterTop([...many(11), me(0, 0)], 10)).toMatchObject({ me: { no: 12 }, gap: true });
    });

    it('自分が載っていないタブ（殿堂入りに入る前）では、自分の行を付けない', () => {
      expect(rosterTop(many(15), 10).me).toBeUndefined();
    });
  });

  describe('決まった顔ぶれ', () => {
    it('自分を入れて21人。上位10人の外に自分が出る人数にする', () => {
      expect(OTHERS).toHaveLength(20);
    });

    it('C ランクより上は、もとからいる6人だけ（新しく足した人は D 以下）', () => {
      expect(OTHERS.filter(o => ['A', 'B', 'C'].includes(o.rank)).map(o => o.name)).toEqual(['りん', 'デシジョン姫', '太田', 'ウサコ', 'リグレ職人', 'きゅん']);
    });

    it('名前はかぶらない', () => {
      expect(new Set(OTHERS.map(o => o.name)).size).toBe(OTHERS.length);
    });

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

describe('ギルド名簿の「迷宮」（踏破の記録）', () => {
  const rec = (name: string, vows: number, lordQ: number, mine = false): Member => ({ ...npc(name, 1000, 10), me: mine, dungeon: { vows, lordQ } });

  it('踏破した人だけを、誓約の多い順、同じなら迷宮の主を倒した問題数の少ない順に並べる', () => {
    const rows = rosterRows('dungeon', [rec('甲', 2, 5), rec('乙', 3, 7), rec('丙', 2, 3), npc('丁', 9000, 90)], me(0, 0), TOTAL);
    expect(names(rows)).toEqual(['乙', '丙', '甲']);
  });

  it('自分も踏破していれば入れる（同じ記録なら、ほかの転生者を先に）', () => {
    const rows = rosterRows('dungeon', [rec('甲', 2, 5), rec('乙', 3, 7)], rec('あなた', 2, 5, true), TOTAL);
    expect(names(rows)).toEqual(['乙', '甲', 'あなた']);
  });

  it('ほかの転生者の中に踏破した人がいて、いちばん上でも誓約5つ全部ではない（全部立てれば一番になれる）', () => {
    const cleared = OTHERS.filter(o => o.dungeon);
    expect(cleared.length).toBeGreaterThanOrEqual(5);
    expect(Math.max(...cleared.map(o => o.dungeon!.vows))).toBeLessThan(5);
  });
});
describe('奈落の大迷宮の石碑（いちばん深く倒した階）', () => {
  const rec = (name: string, best: number, at: number, mine = false): Member => ({ ...npc(name, 1000, 10), me: mine, abyss: { best, at } });

  it('奈落に潜った人だけを、深い順、同じ階なら先に着いた人を上に並べる（踏破しなくても載る）', () => {
    const rows = rosterRows('abyss', [rec('甲', 23, 500), rec('乙', 50, 900), rec('丙', 23, 100), npc('丁', 9000, 90)], me(0, 0), TOTAL);
    expect(names(rows)).toEqual(['乙', '丙', '甲']);
  });

  it('自分も入れる（同じ階・同じ時刻なら、ほかの転生者を先に）', () => {
    const rows = rosterRows('abyss', [rec('甲', 12, 5)], rec('あなた', 12, 5, true), TOTAL);
    expect(names(rows)).toEqual(['甲', 'あなた']);
  });

  it('ほかの転生者は10階の迷宮を踏破した人だけが奈落に潜っていて、いちばん深くても踏破していない（慣れた人が抜ける）', () => {
    const deep = OTHERS.filter(o => o.abyss);
    expect(deep.length).toBeGreaterThanOrEqual(5);
    expect(deep.every(o => o.dungeon)).toBe(true);
    expect(Math.max(...deep.map(o => o.abyss!.best))).toBeLessThan(40);
  });
});
