// 共有の決まり（src/shared）は Worker でも使うので、ゲームの重いモジュールを読み込まずに値を写している。
// 写した値がゲームの値とずれていないかを確かめる
import { describe, expect, it } from 'vitest';
import { ABYSS_FLOOR_COUNT, CARD_COUNT, FINAL_POINTS_MAX, FORM_IDS, GENRE_IDS, LEAGUE_KEYS, RANK_IDS, RANK_MIN_POINTS, TITLE_KEYS, VOW_COUNT } from './record';
import { ABYSS_FLOORS } from '../dungeon';
import { EXAM_POINTS, RANKS } from '../progress';
import { LEAGUE_IDS, GENRE_LABEL, FINAL_MAX } from '../arena';
import { TITLE_IDS } from '../arenaTitles';
import { CARD_TOTAL } from '../cards';
import { VOW_IDS } from '../battle';
import { ALL_QUESTIONS } from '../pool';
import { formOf } from '../forms';

describe('共有の決まりとゲームの値がそろっている', () => {
  it('ランクと、そのランクにいるのに要る貢献度（前のランクの昇格試験）', () => {
    expect([...RANK_IDS]).toEqual([...RANKS]);
    RANKS.forEach((r, i) => expect(RANK_MIN_POINTS[r]).toBe(i === 0 ? 0 : EXAM_POINTS[RANKS[i - 1]]));
  });
  it('ジャンル・組・答え方・称号・カードの数・誓約の数', () => {
    expect([...GENRE_IDS].sort()).toEqual(Object.keys(GENRE_LABEL).sort());
    expect([...LEAGUE_KEYS]).toEqual(LEAGUE_IDS);
    expect([...FORM_IDS].sort()).toEqual([...new Set(ALL_QUESTIONS.map(formOf))].sort());
    expect([...TITLE_KEYS].sort()).toEqual([...TITLE_IDS].sort());
    expect(CARD_COUNT).toBe(CARD_TOTAL);
    expect(VOW_COUNT).toBe(VOW_IDS.length);
    expect(ABYSS_FLOOR_COUNT).toBe(ABYSS_FLOORS);
    expect(FINAL_POINTS_MAX).toBe(FINAL_MAX);
  });
  it('問題の ID は、送るときの決まり（英小文字・数字・「-」で32字まで）に収まる', () => {
    const bad = ALL_QUESTIONS.map(q => q.id).filter(id => !/^[a-z0-9-]{1,32}$/.test(id));
    expect(bad).toEqual([]);
  });
});
