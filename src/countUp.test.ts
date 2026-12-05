import { describe, it, expect } from 'vitest';
import { countAt, splitCount } from './countUp';

describe('結果の数え上げ', () => {
  describe('値の中の数を取り出す', () => {
    it('最初の数を取り出し、前後の字はそのまま残す', () => {
      expect(splitCount('+ 60')).toEqual({ before: '+ ', n: 60, after: '' });
      expect(splitCount('40（+15）')).toEqual({ before: '', n: 40, after: '（+15）' });
    });

    it('3桁ごとに区切った数も1つの数として読む', () => {
      expect(splitCount('+ 1,200')).toEqual({ before: '+ ', n: 1200, after: '' });
    });

    it('数の無い値は数え上げない', () => {
      expect(splitCount('なし')).toBeUndefined();
    });
  });

  describe('途中の数', () => {
    it('0から始まり、終わりでちょうど目当ての数になる', () => {
      expect(countAt(60, 0)).toBe(0);
      expect(countAt(60, 1)).toBe(60);
    });

    it('途中で減ったり、目当ての数を超えたりしない', () => {
      const steps = [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1].map(t => countAt(60, t));
      expect(steps).toEqual([...steps].sort((a, b) => a - b));
      expect(Math.max(...steps)).toBe(60);
    });

    it('はじめは速く、終わりはゆっくり増える', () => {
      expect(countAt(100, 0.5)).toBeGreaterThan(50);
    });
  });
});
