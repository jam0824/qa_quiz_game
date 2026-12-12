import { describe, it, expect } from 'vitest';
import { chooseGuildLine, COMPLETE_LINE, GUILD_COMPLETE, GUILD_S_HINT, SS_REVEAL_LINE, GUILD_HERO, GUILD_IDLE, LIBRARY_LINE, RANK_UP, SPECIAL_ACCEPT } from './guildLines';
import type { ClerkLine } from './uiArt';

const first = (list: readonly ClerkLine[]) => list[0];
const STATE: ClerkLine = ['あとはボスを2体倒せば、Dランクの昇格試験を受けられますよ。', 'smile'];

describe('ギルドに戻ったときの受付のひと言の選び方（28回目：書庫の案内が 11/25、昇格の条件が 5/5 で、30本が出なかった）', () => {
  it('昇格の条件などの知らせは、初めては必ず言い、言った記録を返す', () => {
    const r = chooseGuildLine({ state: { key: 'bosses:D:2', line: STATE }, told: [], rng: () => 0.9, pick: first });
    expect(r.line).toBe(STATE);
    expect(r.tell).toBe('bosses:D:2');
  });

  it('一度言った知らせは、3回に1回くらいだけ言い、ほかはふだんのひと言にする', () => {
    const o = { state: { key: 'bosses:D:2', line: STATE }, told: ['bosses:D:2'], pick: first };
    expect(chooseGuildLine({ ...o, rng: () => 0.2 }).line).toBe(STATE);
    expect(chooseGuildLine({ ...o, rng: () => 0.5 }).line).toBe(GUILD_IDLE[0]);
    expect(chooseGuildLine({ ...o, rng: () => 0.5 }).tell).toBeUndefined();
  });

  it('知らせが変わったら（残りのボスの数が減ったなど）、また初めとして言う', () => {
    const r = chooseGuildLine({ state: { key: 'bosses:D:1', line: STATE }, told: ['bosses:D:2'], rng: () => 0.9, pick: first });
    expect(r.tell).toBe('bosses:D:1');
  });

  it('書庫で遊んでいない人への書庫の案内は、先に出すのは1回だけ（あとはふだんのひと言の中に混ざる）', () => {
    expect(chooseGuildLine({ library: true, told: [], rng: () => 0.9, pick: first })).toEqual({ line: LIBRARY_LINE, tell: 'library' });
    expect(chooseGuildLine({ library: true, told: ['library'], rng: () => 0.9, pick: first }).line).toBe(GUILD_IDLE[0]);
    expect(GUILD_IDLE).toContain(LIBRARY_LINE);
  });

  it('最後のルートコーズを倒したあとは、英雄への台詞をふだんの台詞に混ぜて選ぶ', () => {
    let offered: readonly ClerkLine[] = [];
    chooseGuildLine({ hero: true, told: [], rng: () => 0.9, pick: list => (offered = list)[0] });
    expect(offered).toEqual([...GUILD_HERO, ...GUILD_IDLE]);
  });

  it('真のエンディングを見たあとは、最初の1回だけ、これから遊べるものを案内する', () => {
    expect(chooseGuildLine({ hero: true, complete: true, told: [], rng: () => 0.9, pick: first })).toEqual({ line: COMPLETE_LINE, tell: 'complete' });
    expect(chooseGuildLine({ hero: true, complete: true, told: ['complete'], rng: () => 0.9, pick: first }).tell).toBeUndefined();
  });

  it('真のエンディングを見たあとは、コンプリートした人への台詞も混ぜて選ぶ（ふだんの台詞のままだった）', () => {
    let offered: readonly ClerkLine[] = [];
    chooseGuildLine({ hero: true, complete: true, told: ['complete'], rng: () => 0.9, pick: list => (offered = list)[0] });
    expect(offered).toEqual([...GUILD_COMPLETE, ...GUILD_HERO, ...GUILD_IDLE]);
  });

  it('真のエンディングの前のSランクには、S の上（隠しの SS）をほのめかす台詞も混ぜる', () => {
    let offered: readonly ClerkLine[] = [];
    chooseGuildLine({ hero: true, hint: true, told: [], rng: () => 0.9, pick: list => (offered = list)[0] });
    expect(offered).toEqual([...GUILD_S_HINT, ...GUILD_HERO, ...GUILD_IDLE]);
    expect(GUILD_S_HINT.length).toBeGreaterThan(0);
  });

  it('SSランクの試験が開いたときの受付の知らせは、S の上の試験があることを話す', () => {
    expect(SS_REVEAL_LINE[0]).toContain('SSランク');
  });

  it('書庫の案内は、地図の書庫の場所と合う言い方にする（書庫は地図のまん中より右。まん中は最後のルートコーズ）', () => {
    expect(LIBRARY_LINE[0]).not.toMatch(/まん中あたり/);
  });
});

describe('節目のミーナの台詞（1本の型のままだった。28回目）', () => {
  it('昇格のお祝いと、特別依頼を受ける前のひと言は、何本かから選ぶ。お祝いはそのランクの名前で言う', () => {
    expect(RANK_UP.length).toBeGreaterThanOrEqual(12);
    expect(SPECIAL_ACCEPT.length).toBeGreaterThanOrEqual(12);
    for (const f of [...RANK_UP.map(l => l('C')), ...SPECIAL_ACCEPT.map(l => l('PLACE'))]) expect(f[0].length).toBeLessThanOrEqual(60);
    expect(RANK_UP.some(f => f('C')[0].includes('Cランク'))).toBe(true);
    for (const f of SPECIAL_ACCEPT) expect(f('PLACE')[0]).not.toMatch(/HPは満タン/);
  });
});
