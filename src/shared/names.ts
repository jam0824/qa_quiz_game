// ほかの人の画面に出る名前の確かめ（docs/backend.md の「ほかの人に出る名前を確かめる」）。登録の用紙と Worker の両方で使う

/**
 * NG の言葉（照らす形にそろえたもの）。「=」で始まるものは、名前全体がその言葉のときだけ当てる
 * （「しね」を含むだけで当てると「よしねこ」も当たるため、短い言葉は名前全体で見る）。
 * はじめの一覧。すり抜けたものは管理で止め、ここに足していく
 */
const NG_WORDS = [
  '=ばか', '=あほ', '=しね', '=くず', '=かす', '=ぶす', '=shit', '=ass',
  'ばかやろ', 'しねよ', '死ね', 'ころす', '殺す', 'きちがい', '気違い', 'がいじ', 'ちんこ', 'ちんぽ', 'まんこ', 'せっくす', 'れいぷ', 'うんこ',
  'fuck', 'bitch', 'nigger', 'nigga', 'cunt', 'penis', 'vagina', 'porn', 'sex',
];

/** 照らす形にそろえる：字の形（NFKC）・小文字・カタカナをひらがなに・空白と記号を取る */
export function normalizeName(name: string): string {
  return name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(/[^\p{L}\p{N}]/gu, '');
}

/** ほかの人の画面に出してよい名前か */
export function nameAllowed(name: string): boolean {
  const n = normalizeName(name);
  return !NG_WORDS.some(w => (w.startsWith('=') ? n === w.slice(1) : n.includes(w)));
}
