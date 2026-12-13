import { describe, expect, it } from 'vitest';
import * as QL from './questLines';
import * as DL from './dungeonLines';
import { RELIC_SETS, SET_IDS } from './relicSets';
import * as AB from './abyssLines';

// 女神のランダムな台詞は、どの場面も2倍に増やした（2026-12-12。前は91のリストで1011本）。
// 下の数は「その場面の台詞の本数の下限」。前の本数の2倍。同じ台詞を何度も読んで一周しないように
const MIN: Record<'QL' | 'DL' | 'AB', Record<string, number>> = {
  QL: {
    'ANSWER_CARD': 16,
    'BOSS_CARD': 16,
    'BOSS_FALLEN': 20,
    'BOSS_NEXT': 20,
    'BOSS_NEXT_HURT': 20,
    'EXAM_FAILED': 16,
    'EXAM_FAILED_CLOSE': 16,
    'EXAM_READY': 16,
    'FINAL_FALLEN': 16,
    'QUEST_EXHAUSTED': 20,
    'QUEST_FALLEN': 30,
    'QUEST_PICKED': 52,
    'QUEST_WON': 80,
    'QUEST_WON_HURT': 40,
    'QUEST_WON_SHAKY': 40,
    'REGION_CLEAR': 16,
    'SPECIAL_WON': 16,
    'WANTED_LOST_LEAD': 36,
    'WANTED_WON_GUILD': 36,
    'WANTED_WON_OWN': 36,
  },
  DL: {
    'CHEST_INTRO': 36,
    'CHEST_RELIC': 30,
    'CHEST_SKIP': 24,
    'CHEST_TRAP': 30,
    'DELVE_CLEARED': 30,
    'DELVE_EXHAUSTED': 20,
    'DELVE_FALLEN': 30,
    'ELITE_WON': 30,
    'EVENT_DECLINED': 30,
    'EVENT_TAKEN.debt': 20,
    'EVENT_TAKEN.trap': 20,
    'EVENT_TAKEN.pair': 20,
    'EVENT_TAKEN.review': 20,
    'EVENT_TAKEN.flaky': 20,
    'EVENT_TEXT.debt': 24,
    'EVENT_TEXT.trap': 24,
    'EVENT_TEXT.pair': 24,
    'EVENT_TEXT.regression': 24,
    'EVENT_TEXT.review': 24,
    'EVENT_TEXT.outage': 24,
    'EVENT_TEXT.flaky': 24,
    'FLAKY_LEFT': 12,
    'GATE_FIRST': 20,
    'GATE_OPEN': 30,
    'GENRE_INTRO': 30,
    'LORD_FRONT': 20,
    'OUTAGE_LOST': 20,
    'OUTAGE_WON': 20,
    'REGRESSION_LOST': 20,
    'REGRESSION_WON': 20,
    'RELIC_CHAT': 20,
    'RELIC_DEEP': 10,
    'RELIC_FIRST': 2,
    'RELIC_GOT': 36,
    'RELIC_LOW_HP': 10,
    'RELIC_SKIP': 12,
    'RELIC_TALK.deathmarch': 6,
    'RELIC_TALK.exhaustive': 6,
    'RELIC_TALK.profiler': 6,
    'RELIC_TALK.mock': 6,
    'RELIC_TALK.smoke': 6,
    'RELIC_TALK.budget': 6,
    'RELIC_TALK.harness': 6,
    'RELIC_TALK.assertion': 6,
    'RELIC_TALK.hammer': 6,
    'RELIC_TALK.log': 6,
    'RELIC_TALK.lamp': 6,
    'RELIC_TALK.toggle': 6,
    'RELIC_TALK.canary': 6,
    'RELIC_TALK.ci': 6,
    'RELIC_TALK.gate': 6,
    'RELIC_TALK.regression': 6,
    'RELIC_TALK.pyramid': 6,
    'RELIC_TALK.rca': 6,
    'RESTED': 30,
    'REST_INTRO': 30,
    'REST_INTRO_RETRY': 30,
    'RETRY_LOST': 24,
    'RETRY_WON': 24,
    'REWARD_HEALED': 50,
    'REWARD_INTRO': 80,
    'REWARD_INTRO_DOUBLED': 20,
    'REWARD_INTRO_HALVED': 20,
    'REWARD_ITEM': 50,
    'REWARD_MONEY': 50,
    'SHOP_LEAVE': 22,
    'SHOP_LEAVE_BROWSED': 14,
    'SHOP_LEAVE_TRADED': 14,
    'TRAP_LAMP_TAKEN': 12,
    'TRAP_LAMP_TEXT': 12,
  },
  AB: {
    'CLEARED': 12,
    'GATE': 20,
    'GATE_FIRST': 12,
    'GATE_PAUSED': 12,
    'LORD_FRONT': 16,
    'LORD_WON': 16,
  },
};

const lengthOf = (mod: Record<string, unknown>, key: string): number => {
  const [a, b] = key.split('.');
  const v = b ? (mod[a] as Record<string, unknown>)[b] : mod[a];
  return (v as readonly unknown[]).length;
};

describe('女神のランダムな台詞の本数（前の2倍）', () => {
  for (const [name, mod] of [['QL', QL], ['DL', DL], ['AB', AB]] as const) {
    for (const [key, min] of Object.entries(MIN[name])) {
      it(`${name}.${key} は ${min} 本以上`, () => {
        expect(lengthOf(mod as Record<string, unknown>, key)).toBeGreaterThanOrEqual(min);
      });
    }
  }

  it('遺物の組み合わせの台詞も、組み合わせごとに4本以上（前は2本ずつ）', () => {
    for (const p of DL.RELIC_PAIRS) expect(p.lines.length, p.pair.join('+')).toBeGreaterThanOrEqual(4);
  });

  it('組の台詞は、効き目のある遺物の組（relicSets.ts）ごとに1つずつある', () => {
    expect(DL.RELIC_PAIRS.map(p => p.set).sort()).toEqual([...SET_IDS].sort());
    for (const p of DL.RELIC_PAIRS) expect(p.pair).toEqual(RELIC_SETS[p.set].pair);
  });
});
