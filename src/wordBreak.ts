// 狭い枠に入りきらない複合語（「プロジェクトマネジメントスキル」など）を、語の切れ目で折るための区切り。
// 文全体は CSS の word-break: auto-phrase で文節ごとに折るが、1つの文節が枠より長いと、
// ブラウザは「テストモニタリ／ングと」のように語の途中で切ってしまう

/** 語に分けられるか（Intl.Segmenter の無い古いブラウザでは分けず、CSS の折り返しに任せる） */
export const canSegment = typeof Intl.Segmenter === 'function';
const segmenter = canSegment ? new Intl.Segmenter('ja', { granularity: 'word' }) : undefined;

/** 漢字・カタカナ・英字・数字。この字どうしが隣り合う語の切れ目が、複合語の中の切れ目 */
const WORD_CHAR = /[\p{Script=Han}\p{Script=Katakana}\p{Script=Latin}\p{N}ー々]/u;
const KATAKANA = /^[\p{Script=Katakana}ー]+$/u;
const HAN = /^\p{Script=Han}$/u;

/**
 * 複合語の中の、隣り合う2語の間で折ってよいか。
 * 1字の語は接頭語・接尾語（「非」「者」「性」）なので離さない。ただし前の語に付いた1字の漢字（接尾語）の後ろでは折る
 * （「ブラウザ間／互換性」）。
 * 辞書に無いカタカナ語は「カバ|レ|ッ|ジ」「ファ|ッ|トク|ライアン|ト」のように短く刻まれるので、
 * カタカナどうしは両側が3字以上のときだけ折る
 */
function breakable(a: string, b: string, aIsSuffix: boolean): boolean {
  if (b.length < 2) return false;
  if (a.length < 2) return aIsSuffix && HAN.test(a);
  if (KATAKANA.test(a) && KATAKANA.test(b)) return a.length >= 3 && b.length >= 3;
  return true;
}

/**
 * 文を、複合語ごとのまとまりに分ける。まとまりの中の要素は、その複合語を作る語。
 * まとまりの中の語の間だけが、新しく折ってよい所（ひらがな・記号の前後は文節の切れ目として CSS が扱う）
 */
export function compoundWords(text: string): string[][] {
  const out: string[][] = [];
  let prev = '';
  let suffix = false;
  for (const { segment } of segmenter?.segment(text) ?? [{ segment: text }]) {
    const group = out[out.length - 1];
    // 漢字・カタカナ・英字どうしが続く所（複合語の中）
    const inner = !!group && WORD_CHAR.test(prev.slice(-1)) && WORD_CHAR.test(segment[0]);
    const glued: boolean = inner && !breakable(prev, segment, suffix);
    if (!inner) out.push([segment]);
    else if (glued) group[group.length - 1] += segment;
    else group.push(segment);
    suffix = glued;
    prev = segment;
  }
  return out;
}

/**
 * 文を、途中で折りたくない単位に分ける：複合語の中の1語と、文節の頭の語（後ろのひらがな・記号はその語に付ける）。
 * 組み合わせの列の幅を、いちばん長い単位が入るだけは取るのに使う
 */
export function breakUnits(text: string): string[] {
  const units: string[] = [];
  for (const group of compoundWords(text)) {
    group.forEach((word, i) => {
      if (!units.length || i > 0 || WORD_CHAR.test(word[0])) units.push(word);
      else units[units.length - 1] += word;
    });
  }
  return units;
}

/**
 * 実際に折れた位置（2行目以降の頭が、文の何字目か）に、語の途中で折れた所があるか。
 * 漢字・カタカナ・英字どうしの間で、breakUnits の単位の切れ目でない所と、
 * 1語（Intl.Segmenter の語）の途中（「活用できていな／い人材」の「な／い」）を、語の途中とみなす
 */
export function breaksMidWord(text: string, lineStarts: readonly number[]): boolean {
  const bounds = new Set<number>();
  let at = 0;
  for (const unit of breakUnits(text)) bounds.add((at += unit.length));
  const words = new Set<number>([0]);
  at = 0;
  for (const { segment } of segmenter?.segment(text) ?? []) words.add((at += segment.length));
  return lineStarts.some(i => !bounds.has(i) && ((WORD_CHAR.test(text[i - 1] ?? '') && WORD_CHAR.test(text[i] ?? '')) || (!!segmenter && !words.has(i))));
}
