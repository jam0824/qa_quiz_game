import { describe, it, expect } from 'vitest';
import { keepPops, loadPops, toSaved, fromSaved } from './popStore';
import { CARDS } from './cards';

const memoryStore = () => {
  const raw = new Map<string, string>();
  return { raw, getItem: (k: string) => raw.get(k) ?? null, setItem: (k: string, v: string) => void raw.set(k, v), removeItem: (k: string) => void raw.delete(k) };
};

describe('まだ出していない知らせを残す（読み込み直すと、手に入れたカードや道が開いた知らせが二度と出なかった）', () => {
  it('カード・大きな知らせ・昇格試験・道具・石碑の知らせを残して、同じ形で読み戻せる', () => {
    const store = memoryStore();
    const pops = [
      { card: CARDS[4], mode: 'got' as const, picked: true },
      { news: '港町への道が開いた！', image: 'pop_domain.webp' },
      { exam: 'D' as const, points: 300 },
      { got: 'item' as const, id: 'cut' as const, title: '「切り分け」を拾った！' },
      { stone: 3, was: 7, record: '誓約2つ・主を8問' },
    ];
    keepPops(pops, store);
    expect(loadPops(store)).toEqual(pops);
  });

  it('カードは番号だけを残す（記録の形を変えずに済むように）', () => {
    expect(toSaved({ card: CARDS[9], mode: 'lost' })).toEqual({ cardNo: CARDS[9].no, mode: 'lost' });
    expect(fromSaved({ cardNo: CARDS[9].no, mode: 'lost' })).toEqual({ card: CARDS[9], mode: 'lost' });
  });

  it('全部出し終えたら消す。壊れた中身・無いカードは読まない', () => {
    const store = memoryStore();
    keepPops([{ news: 'x', image: 'y.png' }], store);
    keepPops([], store);
    expect(store.raw.has('qa-isekai-quest/pops')).toBe(false);
    expect(loadPops(store)).toEqual([]);
    store.raw.set('qa-isekai-quest/pops', '{"broken":');
    expect(loadPops(store)).toEqual([]);
    store.raw.set('qa-isekai-quest/pops', JSON.stringify([{ cardNo: 9999, mode: 'got' }, { news: 'ok', image: 'a.png' }, 42]));
    expect(loadPops(store)).toEqual([{ news: 'ok', image: 'a.png' }]);
  });
});
