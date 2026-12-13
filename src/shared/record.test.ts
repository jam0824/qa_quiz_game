import { describe, expect, it } from 'vitest';
import { checkUpload, knownOf, joinIds, FINAL_POINTS_MAX, type Upload } from './record';

const ID = '0f8b6c1e-3d2a-4b7c-9e1f-2a3b4c5d6e7f';
const SECRET = 'a'.repeat(64);

/** まともな記録（最後のルートコーズを倒して闘技場に出た S ランク） */
function good(over: Partial<Upload> = {}): Upload {
  return {
    ver: 1, id: ID, secret: SECRET,
    name: 'テスト太郎', rank: 'S', points: 5200, cards: 90,
    dungeon: { vows: 3, lordQ: 5 },
    stats: {
      basic: [60, 48], mgmt: [50, 40], design: [40, 30], tech: [40, 31], auto: [30, 24],
      agile: [40, 33], ai: [20, 14], domain: [20, 15], terms: [30, 25],
    },
    arena: { league: 'integration', wearing: 'first-win', seenOk: ['fl-1', 'tta-2'], seenNg: ['tta-3'], pace: { choice: [20, 8.4], ox: [6, 1.8] } },
    ...over,
  };
}
const reason = (u: unknown) => {
  const r = checkUpload(u);
  return r.ok ? 'ok' : r.reason;
};

describe('送られた記録の確かめ', () => {
  it('まともな記録は通す', () => {
    expect(reason(good())).toBe('ok');
  });
  it('闘技場にも迷宮にも行っていない記録も通す', () => {
    expect(reason(good({ rank: 'D', points: 1200, cards: 20, dungeon: undefined, arena: undefined, stats: { ...good().stats, terms: [0, 0] } }))).toBe('ok');
  });
  it('形のおかしいものをはじく', () => {
    expect(reason(null)).toBe('shape');
    expect(reason({ ...good(), ver: 2 })).toBe('shape');
    expect(reason({ ...good(), id: 'abc' })).toBe('shape');
    expect(reason({ ...good(), secret: 'short' })).toBe('shape');
    expect(reason({ ...good(), points: 1.5 })).toBe('shape');
    expect(reason({ ...good(), cards: 0 })).toBe('shape');
    expect(reason({ ...good(), cards: 999 })).toBe('shape');
    expect(reason({ ...good(), rank: 'X' })).toBe('shape');
    expect(reason({ ...good(), stats: { basic: [1, 1] } })).toBe('shape');
  });
  it('名前は1〜12字（文字の数で数える）', () => {
    expect(reason(good({ name: '' }))).toBe('name');
    expect(reason(good({ name: '　 ' }))).toBe('name');
    expect(reason(good({ name: 'あ'.repeat(13) }))).toBe('name');
    expect(reason(good({ name: '🐣'.repeat(12) }))).toBe('ok');
  });
  it('ランクに要る貢献度に届いていなければはじく', () => {
    expect(reason(good({ rank: 'S', points: 4499 }))).toBe('rank');
    expect(reason(good({ rank: 'S', points: 4500 }))).toBe('ok');
    // SS は真のエンディング（カードが全部そろう）のあと
    expect(reason(good({ rank: 'SS', points: 6000, cards: 119 }))).toBe('ok');
    expect(reason(good({ rank: 'SS', points: 6000, cards: 118 }))).toBe('rank');
  });
  it('正解数が答えた数より多いジャンルをはじく', () => {
    expect(reason(good({ stats: { ...good().stats, ai: [10, 11] } }))).toBe('stats');
  });
  it('貢献度が正解数のわりに多すぎればはじく', () => {
    // 正解は合わせて 260。260×50 = 13000 を超える
    expect(reason(good({ points: 13001 }))).toBe('points');
    expect(reason(good({ points: 13000 }))).toBe('ok');
  });
  it('正答率が高すぎればはじく（答えた数が少ないうちは見ない）', () => {
    const all = (a: number, c: number) => Object.fromEntries(Object.keys(good().stats).map(g => [g, [a, c]])) as Upload['stats'];
    expect(reason(good({ stats: all(40, 39), points: 4600 }))).toBe('too-strong'); // 97.5%
    expect(reason(good({ stats: all(40, 38), points: 4600 }))).toBe('ok'); // 95%
    expect(reason(good({ rank: 'F', points: 0, cards: 1, dungeon: undefined, arena: undefined, stats: all(1, 1) }))).toBe('ok');
  });
  it('30問以上答えたジャンルで全問正解ならはじく', () => {
    expect(reason(good({ stats: { ...good().stats, basic: [30, 30] } }))).toBe('too-strong');
    expect(reason(good({ stats: { ...good().stats, ai: [29, 29] } }))).toBe('ok');
  });
  it('迷宮の記録：誓約は0〜5、主を倒した問題数は2以上', () => {
    expect(reason(good({ dungeon: { vows: 6, lordQ: 5 } }))).toBe('shape');
    // 奈落の大迷宮：1〜50階と、着いた時刻
    expect(reason(good({ abyss: { best: 23, at: 1_765_000_000_000 } }))).toBe('ok');
    expect(reason(good({ abyss: { best: 51, at: 1 } }))).toBe('shape');
    expect(reason(good({ abyss: { best: 0, at: 1 } }))).toBe('shape');
    expect(reason(good({ abyss: { best: 3, at: -1 } }))).toBe('shape');
    expect(reason(good({ dungeon: { vows: 3, lordQ: 1 } }))).toBe('too-strong');
  });
  describe('闘技場の記録', () => {
    const arena = (over: Partial<NonNullable<Upload['arena']>>) => good({ arena: { ...good().arena!, ...over } });
    // 2026-12-08：闘技場は交換所の招待状で開くので、クリアの前（どのランクでも）に入れる
    it('ランクは問わない', () => {
      expect(reason(good({ rank: 'B', points: 3500 }))).toBe('ok');
      expect(reason(good({ rank: 'E', points: 300 }))).toBe('ok');
    });
    it('答えた数が、お試しの予選（8問）より少なければはじく', () => {
      const few = Object.fromEntries(Object.keys(good().stats).map((g, i) => [g, i === 0 ? [7, 5] : [0, 0]])) as Upload['stats'];
      expect(reason(good({ rank: 'F', stats: few, points: 50, arena: { ...good().arena!, seenOk: [], seenNg: [] } }))).toBe('arena');
      const enough = Object.fromEntries(Object.keys(good().stats).map((g, i) => [g, i === 0 ? [8, 5] : [0, 0]])) as Upload['stats'];
      expect(reason(good({ rank: 'F', stats: enough, points: 50, arena: { ...good().arena!, seenOk: [], seenNg: [] } }))).toBe('ok');
    });
    it('組と称号はあるものだけ', () => {
      expect(reason(arena({ league: 'pro' as never }))).toBe('shape');
      expect(reason(arena({ wearing: 'king' }))).toBe('shape');
      expect(reason(arena({ wearing: null }))).toBe('ok');
    });
    it('問題の ID の形と数', () => {
      expect(reason(arena({ seenOk: ['FL 1'] }))).toBe('shape');
      expect(reason(arena({ seenOk: ['a'.repeat(33)] }))).toBe('shape');
      expect(reason(arena({ seenOk: Array.from({ length: 3001 }, (_, i) => `q-${i}`) }))).toBe('shape');
    });
    it('答えたことのある問題が答えた数より多ければはじく', () => {
      const ids = Array.from({ length: 400 }, (_, i) => `q-${i}`);
      expect(reason(arena({ seenOk: ids.slice(0, 250), seenNg: ids.slice(250) }))).toBe('stats');
    });
    it('最後に正解した問題が正解数より多ければはじく', () => {
      expect(reason(arena({ seenOk: Array.from({ length: 261 }, (_, i) => `q-${i}`), seenNg: [] }))).toBe('stats');
    });
    it('速さの割合が速すぎればはじく（5問より少ない答え方は見ない）', () => {
      expect(reason(arena({ pace: { choice: [10, 0.9] } }))).toBe('too-strong');
      expect(reason(arena({ pace: { choice: [4, 0.2] } }))).toBe('ok');
      expect(reason(arena({ pace: { choice: [10, 1.0] } }))).toBe('ok');
    });
    it('組ごとの最高点：組はあるものだけ、点は決勝の上限まで、時刻は0以上の整数', () => {
      expect(reason(arena({ best: { unit: [712, 1_765_000_000_000], system: [FINAL_POINTS_MAX, 1] } }))).toBe('ok');
      expect(reason(arena({ best: { pro: [700, 1] } as never }))).toBe('shape');
      expect(reason(arena({ best: { unit: [FINAL_POINTS_MAX + 1, 1] } }))).toBe('shape');
      expect(reason(arena({ best: { unit: [700.5, 1] } }))).toBe('shape');
      expect(reason(arena({ best: { unit: [700, -1] } }))).toBe('shape');
      // 前の版のゲームは送らない
      expect(reason(arena({ best: undefined }))).toBe('ok');
    });
    it('組ごとの最高点は、知っている組だけを写して返す', () => {
      const r = checkUpload(arena({ best: { integration: [640, 9] } }));
      expect(r.ok && r.value.arena?.best).toEqual({ integration: [640, 9] });
    });
    it('割合の合計が数より大きい（1を超える）ものはおかしい', () => {
      expect(reason(arena({ pace: { choice: [10, 11] } }))).toBe('shape');
    });
  });
  it('通した記録は、名前の前後の空白を落として返す', () => {
    const r = checkUpload(good({ name: ' テスト太郎 ' }));
    expect(r.ok && r.value.name).toBe('テスト太郎');
  });
});

describe('問題の正誤を「,」でつないだ文字列', () => {
  it('頭と終わりにも「,」を付ける', () => {
    expect(joinIds(['a-1', 'b-2'])).toBe(',a-1,b-2,');
    expect(joinIds([])).toBe(',');
  });
  it('14問それぞれの最後の正誤を引く（答えていなければ null）', () => {
    expect(knownOf(joinIds(['a-1', 'b-2']), joinIds(['c-3']), ['a-1', 'c-3', 'a-10', 'b-2'])).toEqual([1, 0, null, 1]);
  });
});
