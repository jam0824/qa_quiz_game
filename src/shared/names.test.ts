import { describe, expect, it } from 'vitest';
import { nameAllowed, normalizeName } from './names';

describe('名前の照らし方', () => {
  it('字の形をそろえ、カタカナをひらがなに、空白と記号を取る', () => {
    expect(normalizeName('ﾊﾞｶ')).toBe('ばか');
    expect(normalizeName('バ カ！')).toBe('ばか');
    expect(normalizeName('Ｆｕｃｋ')).toBe('fuck');
    expect(normalizeName('テスト・太郎')).toBe('てすと太郎');
  });
  it('ふつうの名前は通す', () => {
    for (const n of ['テスト太郎', 'りん', 'よしねこ', 'シネマ好き', 'ばかうけ', 'Shitake', 'みかん']) expect(nameAllowed(n), n).toBe(true);
  });
  it('NG の言葉を含む名前は通さない', () => {
    for (const n of ['ﾊﾞｶ', 'バカ', 'しね', '死ね', 'ころすぞ', 'f u c k', 'FUCKER']) expect(nameAllowed(n), n).toBe(false);
  });
});
