// 戦闘中に大きく出す文字（エフェクトの文字）。ただの文字ではなく、Codex CLI で描いた書き文字の絵にして出す（public/assets/words/）
// 絵はタイトルロゴと同じ画風（厚みのある金属の字に、濃い色のふちどり）。色は意味でそろえる：
// 勝ち・正解は金、まちがい・時間切れ・力尽きたはえんじ、道具は青緑、ボスの決まりはピンク、守るは青、攻めるは赤、回復は緑

/** 文字と、その絵（public/assets から） */
export const WORD_ART: Readonly<Record<string, string>> = {
  // 答えの判定
  '正解！': 'words/correct.webp',
  'CRITICAL!!': 'words/critical.webp',
  'ざんねん！': 'words/miss.webp',
  '時間切れ！': 'words/timeout.webp',
  // 倒したとき
  '討伐成功！': 'words/victory.webp',
  'ルートコーズ撃破！': 'words/boss_down.webp',
  // 作戦
  '守る！': 'words/guard.webp',
  'ふつう！': 'words/normal.webp',
  '攻める！': 'words/attack.webp',
  // 戦闘中に使う道具のカード
  '切り分け！': 'words/cut.webp',
  'デバッガ！': 'words/debugger.webp',
  'リトライ！': 'words/retry.webp',
  'ダメージなし': 'words/no_damage.webp',
  '背水！': 'words/last_stand.webp',
  '踏みとどまった！': 'words/held_on.webp',
  // ボスの決まり
  '効いてない！': 'words/no_effect.webp',
  '2問続けて正解しよう': 'words/two_in_a_row.webp',
  '予告はウソ！': 'words/liar.webp',
  '起き上がった！': 'words/revived.webp',
  'この問題、あとでまた聞かれる！': 'words/asked_again.webp',
  // 自分のこと・連続正解
  '力尽きた…': 'words/down.webp',
  '自動で修復': 'words/repair.webp',
  '難問！': 'words/hard.webp',
  '問連続正解！': 'words/streak.webp',
  'リベンジ成功！': 'words/revenge.webp',
  'COMBO!': 'words/combo.webp',
  // 決着の一問（言い負かす問題）：敵の言い張りはボスの決まりと同じピンク、プレイヤーの決め所と勝ちは金（2026-12-13、ユーザー）
  '言い張っている！': 'words/retort_insist.webp',
  '言い負かす一問！': 'words/retort_chance.webp',
  '言い負かした！': 'words/retort_win.webp',
  '言い張った': 'words/retort_insisted.webp',
  'K.O.': 'words/knockout.webp',
};

/** 数字の絵の色：敵へのダメージは白、自分が食らったダメージは赤、回復は緑、金の字の横（コンボ・連続正解）とクリティカルのダメージは金 */
export type DigitColor = 'white' | 'red' | 'green' | 'gold';
/** 数字の絵がある色（全部） */
export const DIGIT_COLORS: readonly DigitColor[] = ['white', 'red', 'green', 'gold'];
/** 絵のある数字と記号 */
export const DIGITS = '0123456789+-';
const SIGN_NAME: Record<string, string> = { '+': 'plus', '-': 'minus' };
/** 出す場所（文字の要素の class）ごとの、数字の色。金の字の横に並ぶ数字は、金にそろえる */
export function digitColorFor(className: string): DigitColor {
  const has = (c: string) => className.split(' ').includes(c);
  if (has('player-damage')) return 'red';
  if (has('heal-pop')) return 'green';
  if (has('combo') || has('streak') || (has('damage') && has('critical'))) return 'gold';
  return 'white';
}

/** 数字1字の絵 */
export const digitArt = (ch: string, color: DigitColor) => `words/num_${color}_${SIGN_NAME[ch] ?? ch}.webp`;

/** 並べる1つ：絵（数字の絵は digit）か、絵の無い文字 */
export type ArtPiece = { src: string; digit?: boolean } | { text: string };

/**
 * 文字を、絵の並びに分ける。空白で区切った1つずつが、絵のある文字・数字（+・- つき）・数字のあとに絵のある文字が続くもの
 * （「3問連続正解！」「12 COMBO!」）のどれか。絵の無い文字は、そのまま文字で出す
 */
export function artPieces(text: string, color: DigitColor = 'white'): ArtPiece[] {
  return text.split(' ').filter(Boolean).flatMap((token): ArtPiece[] => {
    if (WORD_ART[token]) return [{ src: WORD_ART[token] }];
    const m = token.match(/^([+-]?\d+)(.*)$/);
    if (!m) return [{ text: token }];
    const digits = [...m[1]].map(ch => ({ src: digitArt(ch, color), digit: true }));
    if (!m[2]) return digits;
    return [...digits, WORD_ART[m[2]] ? { src: WORD_ART[m[2]] } : { text: m[2] }];
  });
}

/** 全部が絵になる（文字のまま出すところが無い）か */
export const allArt = (pieces: ArtPiece[]) => pieces.length > 0 && pieces.every(p => 'src' in p);
