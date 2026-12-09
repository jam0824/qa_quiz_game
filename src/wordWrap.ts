// 名前を折り返してよい所を決める（決勝の席の2行の名前。CSS の word-break: keep-all と、区切りの <wbr> を組み合わせる）
// 33回目のプレイテスト：「のんびり検／証」「テストベー／スはどこ」と、言葉の途中で折れていた

/** 前の言葉のあとで折ってよい助詞 */
const PARTICLES = new Set(['は', 'が', 'の', 'を', 'に', 'で', 'と', 'も', 'へ', 'や']);
const HIRAGANA = /^\p{Script=Hiragana}/u;
const KANJI1 = /^\p{Script=Han}$/u;
const SEGMENTER = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('ja', { granularity: 'word' }) : null;

/**
 * 名前を、折り返してよい所で区切ったかたまりにする（つなげると元の名前）。
 * 区切るのは、助詞のあとと、漢字・カタカナ・英字で始まる言葉の前。ただし1字の漢字の接尾語（屋・勢）は前から離さない。
 * 言葉の区切りが分からない環境では、区切らない
 */
export function wrapChunks(name: string): string[] {
  if (!SEGMENTER) return [name];
  const chunks: string[] = [];
  let prev = '';
  for (const { segment } of SEGMENTER.segment(name)) {
    const startsContent = !HIRAGANA.test(segment);
    const suffix = KANJI1.test(segment) && prev !== '' && !HIRAGANA.test(prev.slice(-1));
    const canBreak = chunks.length > 0 && ((startsContent && !suffix) || PARTICLES.has(prev));
    if (canBreak) chunks.push(segment);
    else if (chunks.length) chunks[chunks.length - 1] += segment;
    else chunks.push(segment);
    prev = segment;
  }
  // 1字だけのかたまりは前につなげる（1字だけ次の行に出ると読みにくい。「直交表の／姫」）
  return chunks.reduce<string[]>((out, c) => {
    if (out.length && [...c].length === 1) out[out.length - 1] += c;
    else out.push(c);
    return out;
  }, []);
}
