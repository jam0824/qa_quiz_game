// 略語の一覧：問題や解説に、説明の無い略語（TAS・SUT など）が出たら、問題文の下に正式名を小さく出す。
// 1問ずつ問題文に正式名を書き足すと字数の上限を超える問題が多いので、画面のほうでまとめて補う
import type { GenreId } from './questions';

/** 略語と正式名（CTAL-TAE v2.0 の日本語版の訳） */
export const ABBREVIATIONS: Record<string, string> = {
  TAS: 'テスト自動化ソリューション',
  TAF: 'テスト自動化フレームワーク',
  TAE: 'テスト自動化エンジニア',
  TAA: 'テスト自動化アーキテクチャ',
  gTAA: '汎用テスト自動化アーキテクチャ',
  SUT: 'テスト対象システム',
};

/**
 * 画面に出ている文（問題文・選択肢など）に出てくる略語と、その正式名。出てくる順。
 * - 言の葉の書庫では出さない（略語の意味そのものを問う場所なので）
 * - 正式名がすでに出ているときは出さない（括弧で説明済みか、正式名が選択肢＝答えになっている）
 * - 英語の語の一部（gTAA の中の TAA など）は数えない
 */
export function abbrNotes(shown: string, genre: GenreId): [string, string][] {
  if (genre === 'terms') return [];
  const found: { at: number; abbr: string; full: string }[] = [];
  for (const [abbr, full] of Object.entries(ABBREVIATIONS)) {
    const at = shown.search(new RegExp(`(?<![A-Za-z])${abbr}(?![A-Za-z])`));
    if (at < 0) continue;
    // 長い正式名（汎用テスト自動化アーキテクチャ）の中にある短い正式名（テスト自動化アーキテクチャ）は、説明済みと数えない
    const longer = Object.values(ABBREVIATIONS).filter(f => f !== full && f.includes(full));
    const rest = longer.reduce((t, f) => t.split(f).join(''), shown);
    if (!rest.includes(full)) found.push({ at, abbr, full });
  }
  return found.sort((a, b) => a.at - b.at).map(x => [x.abbr, x.full]);
}
