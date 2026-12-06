import { describe, it, expect } from 'vitest';
import { MOODS, VOID_TALK } from './goddess';
import { FINAL_BOSS, REGIONS } from './content';

describe('女神の表情', () => {
  it('表情はポーズごとに11通り：にっこり・説明・大喜び・ドヤ顔・ごめんね☆・目をそらす・ちゃっかり・心配・あわあわ・頼んだよ・本心', () => {
    expect([...MOODS]).toEqual(['smile', 'explain', 'joy', 'smug', 'teehee', 'dodge', 'sly', 'worry', 'panic', 'point', 'sincere']);
  });

  it('ルートコーズの前では、自分のやらかしを打ち明ける顔（目をそらす・ごめんね☆・あわあわ）をする', () => {
    for (const b of [...REGIONS.map(r => r.boss), FINAL_BOSS]) expect(['dodge', 'teehee', 'panic'], b.name).toContain(b.mood);
  });
});

describe('白い空間（オープニング）の女神', () => {
  it('台詞ごとに表情とポーズを変える（同じ表情を2回続けない）', () => {
    VOID_TALK.forEach(([, mood], i) => {
      if (i) expect(mood, `${i + 1}番目の台詞`).not.toBe(VOID_TALK[i - 1][1]);
    });
  });

  /** その言葉を含む台詞の表情 */
  const moodOf = (part: string) => VOID_TALK.find(([text]) => text.includes(part))?.[1];

  it('ドジな女神：ホントにうっかり巻き込んで、あわあわしながら飛び込んでくる。次の「しょうがないよね」は目をそらしてごまかす', () => {
    expect(VOID_TALK[0]).toEqual(['ごめーーーん！', 'panic']);
    expect(VOID_TALK[1][0]).toContain('起きちゃったことはしょうがないよね');
    expect(VOID_TALK[1][1]).toBe('dodge');
  });

  it('お調子者：おわびの特典を「うれしいでしょ？」と押しつけ、本音はぽろっと出てごめんね☆、魔物を倒せる話はドヤ顔', () => {
    expect(VOID_TALK.find(([text]) => text.includes('おわびに'))?.[0]).toMatch(/^巻き込んじゃったおわびに.*うれしいでしょ？$/);
    expect(moodOf('テストのできる人が欲しかった')).toBe('teehee');
    expect(moodOf('テストの知識で倒せる')).toBe('smug');
  });

  it('本心の顔はエンディングまでとっておく', () => {
    expect(VOID_TALK.some(([, mood]) => mood === 'sincere')).toBe(false);
  });

  it('押す回数は増やさない（台詞は12まで）', () => {
    expect(VOID_TALK.length).toBeLessThanOrEqual(12);
  });
});
