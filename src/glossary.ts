// 用語の1行の意味：問題文と解説に出てくる用語に点線を引き、押すと1行の意味を出す。
// 略語は abbr.ts の一覧で正式名を常に出しているので、ここには入れない
import type { QuizQuestion } from './questions';
import { MEANINGS } from './meanings';
import { ASKED_TERMS } from './meanings/asked';
import { namedIn, termHead } from './abbr';

/** 用語と、その1行の意味（シラバスを写さず、自分の言葉で書いたもの） */
export const GLOSSARY: Record<string, string> = MEANINGS;

export type TermHit = { at: number; end: number; term: string; meaning: string };

const KATAKANA = /[\p{Script=Katakana}ー]/u;
const LATIN = /[A-Za-z0-9]/;

/** 用語の端の字と、その外の字が同じ語の続き（カタカナどうし・英数字どうし）か */
const joined = (edge: string, outside: string | undefined) =>
  !!outside && ((KATAKANA.test(edge) && KATAKANA.test(outside)) || (LATIN.test(edge) && LATIN.test(outside)));

/**
 * 文に出てくる用語を、出てくる順に返す。
 * - 同じ所に重なる用語は長いほう（テストベースの中のテストは拾わない）
 * - カタカナ語・英字の語の途中は拾わない（モデルベースドテストの中のモデル）
 * - 同じ用語は最初の1回だけ（点線だらけにしない）
 */
export function findTerms(text: string, dict: Record<string, string> = GLOSSARY): TermHit[] {
  const terms = Object.keys(dict).sort((a, b) => b.length - a.length);
  const hits: TermHit[] = [];
  const seen = new Set<string>();
  for (let at = 0; at < text.length; ) {
    const term = terms.find(
      t => !seen.has(t) && text.startsWith(t, at) && !joined(t[0], text[at - 1]) && !joined(t[t.length - 1], text[at + t.length]),
    );
    if (!term) {
      at++;
      continue;
    }
    seen.add(term);
    hits.push({ at, end: at + term.length, term, meaning: dict[term] });
    at += term.length;
  }
  return hits;
}

/** 答えの候補として画面に出る文（選択肢・並べ替えの項目・組み合わせの両側）。○×の記号は1字なので外す */
function answerParts(q: QuizQuestion): string[] {
  const parts = q.type === 'order' ? q.items : q.type === 'match' ? q.pairs.flat() : q.choices;
  return parts.filter(p => p.length >= 2);
}

/**
 * その問題で意味を出してよい用語。
 * 答える前は、答えが分かってしまう用語を外す：選択肢などに出てくる用語、意味の文に選択肢が入っている用語、
 * 問題が問うている用語（書庫の terms と、meanings/asked.ts で問題ごとに決めたもの）。
 * 言の葉の書庫は用語の意味を問う場所なので、答える前は何も出さない（略語の一覧と同じ）
 */
export function termsFor(
  q: QuizQuestion,
  answered: boolean,
  dict: Record<string, string> = GLOSSARY,
  askedTerms: Record<string, string[]> = ASKED_TERMS,
): Record<string, string> {
  if (answered) return dict;
  if (q.genre === 'terms') return {};
  const parts = answerParts(q);
  // 「確立（改善の計画を立て、…）」の形の選択肢は、括弧の前の用語も見る（IDEAL の意味に段階の順番が出ていた。arena-om-4）
  const heads = parts.map(termHead).filter(Boolean);
  const asked = new Set([...(q.terms ?? []), ...(askedTerms[q.id] ?? [])]);
  return Object.fromEntries(
    Object.entries(dict).filter(([term, meaning]) =>
      !asked.has(term) && !parts.some(p => p.includes(term) || meaning.includes(p)) && !heads.some(h => namedIn(meaning, h))),
  );
}
