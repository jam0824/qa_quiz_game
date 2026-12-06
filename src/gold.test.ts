import { describe, it, expect } from 'vitest';
import { gold } from './gold';
import { splitCount } from './countUp';

describe('賞金の額の書き方', () => {
  it('数のうしろに単位の G を付ける', () => {
    expect(gold(0)).toBe('0G');
    expect(gold(60)).toBe('60G');
  });

  it('4桁からは3桁ごとに区切る', () => {
    expect(gold(1200)).toBe('1,200G');
  });

  it('結果の表で数え上げるとき、G は数のうしろの字として残る', () => {
    expect(splitCount(`+ ${gold(1200)}`)).toEqual({ before: '+ ', n: 1200, after: 'G' });
    expect(splitCount(`${gold(40)}（+${gold(15)}）`)).toEqual({ before: '', n: 40, after: 'G（+15G）' });
  });
});
