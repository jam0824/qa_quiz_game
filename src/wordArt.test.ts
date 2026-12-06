import { describe, it, expect } from 'vitest';
import { WORD_ART, DIGITS, DIGIT_COLORS, digitArt, digitColorFor, artPieces, allArt } from './wordArt';
import { TACTICS, TACTIC_IDS } from './battle';
import { ITEMS } from './items';

const srcs = (text: string, color?: Parameters<typeof artPieces>[1]) => artPieces(text, color).map(p => ('src' in p ? p.src : `文字:${p.text}`));

describe('戦闘中に出す文字の絵', () => {
  it('絵のある文字は、その絵1枚にする', () => {
    expect(srcs('正解！')).toEqual([WORD_ART['正解！']]);
    expect(srcs('CRITICAL!!')).toEqual([WORD_ART['CRITICAL!!']]);
  });

  it('空白で区切った文字は、それぞれの絵を並べる', () => {
    expect(srcs('リトライ！ ダメージなし')).toEqual([WORD_ART['リトライ！'], WORD_ART['ダメージなし']]);
    expect(srcs('効いてない！ 2問続けて正解しよう')).toEqual([WORD_ART['効いてない！'], WORD_ART['2問続けて正解しよう']]);
  });

  it('数字は1字ずつ数字の絵にする。色は、敵へのダメージは白・食らったダメージは赤・回復は緑', () => {
    expect(srcs('120')).toEqual([digitArt('1', 'white'), digitArt('2', 'white'), digitArt('0', 'white')]);
    expect(srcs('-25', 'red')).toEqual([digitArt('-', 'red'), digitArt('2', 'red'), digitArt('5', 'red')]);
    expect(srcs('+8 自動で修復', 'green')).toEqual([digitArt('+', 'green'), digitArt('8', 'green'), WORD_ART['自動で修復']]);
  });

  it('数字の色は出す場所で決める：食らったダメージは赤、回復は緑。コンボ・連続正解・クリティカルのダメージは、横の金の字に合わせて金。ほかは白', () => {
    expect(digitColorFor('pop-text player-damage')).toBe('red');
    expect(digitColorFor('pop-text heal-pop')).toBe('green');
    expect(digitColorFor('combo')).toBe('gold');
    expect(digitColorFor('pop-text rule-pop streak')).toBe('gold');
    expect(digitColorFor('pop-text damage big critical')).toBe('gold');
    expect(digitColorFor('pop-text damage big')).toBe('white');
    expect(srcs('2 COMBO!', 'gold')).toEqual([digitArt('2', 'gold'), WORD_ART['COMBO!']]);
  });

  it('数字のすぐあとに続く文字も絵にする（「3問連続正解！」「5 COMBO!」）', () => {
    expect(srcs('3問連続正解！ 難問！')).toEqual([digitArt('3', 'white'), WORD_ART['問連続正解！'], WORD_ART['難問！']]);
    expect(srcs('12 COMBO!')).toEqual([digitArt('1', 'white'), digitArt('2', 'white'), WORD_ART['COMBO!']]);
  });

  it('絵の無い文字は、文字のまま出す（絵が抜けても何も出ないことはない）', () => {
    expect(srcs('ふしぎな文字')).toEqual(['文字:ふしぎな文字']);
    expect(allArt(artPieces('ふしぎな文字'))).toBe(false);
  });

  it('戦闘で出す文字は、全部が絵になる（作戦・戦闘中に使う道具の名前も）', () => {
    const shown = [
      '正解！', 'CRITICAL!!', 'ざんねん！', '時間切れ！', '討伐成功！', 'ルートコーズ撃破！',
      'リトライ！ ダメージなし', '効いてない！ 2問続けて正解しよう', '予告はウソ！', '起き上がった！',
      'この問題、あとでまた聞かれる！', '力尽きた…', '+8 自動で修復', '3問連続正解！ 難問！', '5 COMBO!', '120', '-30',
      ...TACTIC_IDS.map(id => `${TACTICS[id].name}！`),
      ...Object.values(ITEMS).filter(i => i.timing === 'battle').map(i => `${i.name}！`),
    ];
    for (const text of shown) expect(allArt(artPieces(text)), text).toBe(true);
  });

  it('絵のファイルがそろっている（文字の絵と、4色の数字の絵）', () => {
    expect([...DIGIT_COLORS]).toEqual(['white', 'red', 'green', 'gold']);
    const files = new Set(Object.keys(import.meta.glob('../public/assets/words/*.webp')).map(f => f.replace('../public/assets/', '')));
    const need = [...Object.values(WORD_ART), ...DIGIT_COLORS.flatMap(c => [...DIGITS].map(ch => digitArt(ch, c)))];
    expect(need.filter(f => !files.has(f))).toEqual([]);
  });
});
