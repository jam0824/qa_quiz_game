// 略語の一覧：問題や解説に、説明の無い略語（TAS・SUT など）が出たら、問題文の下に正式名を小さく出す。
// 1問ずつ問題文に正式名を書き足すと字数の上限を超える問題が多いので、画面のほうでまとめて補う
import type { GenreId } from './questions';

/**
 * 略語と正式名（日本語版シラバスの訳。シラバスごとに訳が違うものは、いちばん多い言い方）。
 * AI・UI・API・OS・ISO のような、ふだんの IT で通じる略語は入れない
 */
export const ABBREVIATIONS: Record<string, string> = {
  // テスト自動化（CTAL-TAE・CT-TAS）
  TAS: 'テスト自動化ソリューション',
  TAF: 'テスト自動化フレームワーク',
  TAE: 'テスト自動化エンジニア',
  TAA: 'テスト自動化アーキテクチャ',
  gTAA: '汎用テスト自動化アーキテクチャ',
  SUT: 'テスト対象システム',
  'CI/CD': '継続的インテグレーション／継続的デリバリー',
  CI: '継続的インテグレーション',
  ROI: '投資対効果',
  // 役割・開発のやり方
  TA: 'テストアナリスト',
  TTA: 'テクニカルテストアナリスト',
  SDLC: 'ソフトウェア開発ライフサイクル',
  MBT: 'モデルベースドテスト',
  TDD: 'テスト駆動開発',
  ATDD: '受け入れテスト駆動開発',
  BDD: 'ビヘイビア駆動開発',
  SBE: '実例による仕様',
  DSL: 'ドメイン固有言語',
  CoP: 'プラクティスコミュニティ',
  WBS: 'ワークブレイクダウンストラクチャー',
  SLA: 'サービスレベルアグリーメント',
  GQM: 'ゴール・クエスチョン・メトリクス',
  CRUD: '作成・読み取り・更新・削除',
  'MC/DC': '改良条件判定カバレッジ',
  // 自動車（CT-AuT）
  ASIL: '自動車用安全度水準',
  HiL: 'ハードウェアインザループ',
  MiL: 'モデルインザループ',
  SiL: 'ソフトウェアインザループ',
  ECU: '電子制御ユニット',
  'SW-C': 'AUTOSAR のソフトウェアコンポーネント',
  BSW: 'AUTOSAR の基盤ソフトウェア',
  RTE: 'AUTOSAR のランタイム環境',
  ASPICE: 'Automotive SPICE',
  // ゲーム（CT-GaMe）
  LoD: 'レベルオブディテール',
  HP: 'ヘルスポイント',
  // AI（CT-AI・CT-GenAI）
  ML: '機械学習',
  LLM: '大規模言語モデル',
  SLM: '小規模言語モデル',
  RAG: '検索拡張生成',
  LLMOps: '大規模言語モデル運用',
  ROC: '受信者動作特性',
  MT: 'メタモルフィックテスト',
  MR: 'メタモルフィック関係',
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/**
 * 画面に出ている文（問題文・選択肢など）に出てくる略語と、その正式名。出てくる順。
 * - 言の葉の書庫では、答える前には出さない（略語の意味そのものを問う場所なので）。answered（答えたあとの解説）なら出す
 * - 正式名がすでに出ているときは出さない（括弧で説明済みか、正式名が選択肢＝答えになっている）
 * - 英語の語の一部や、長い略語の一部（gTAA の TAA、CI/CD の CI、CT-TA の TA）は数えない
 */
export function abbrNotes(shown: string, genre: GenreId, answered = false): [string, string][] {
  if (genre === 'terms' && !answered) return [];
  const hits: { at: number; end: number; abbr: string; full: string }[] = [];
  for (const [abbr, full] of Object.entries(ABBREVIATIONS)) {
    const m = new RegExp(`(?<![A-Za-z\\-/])${escape(abbr)}(?![A-Za-z\\-/])`).exec(shown);
    if (!m) continue;
    // 長い正式名（汎用テスト自動化アーキテクチャ）の中にある短い正式名（テスト自動化アーキテクチャ）は、説明済みと数えない
    const longer = Object.values(ABBREVIATIONS).filter(f => f !== full && f.includes(full));
    const rest = longer.reduce((t, f) => t.split(f).join(''), shown);
    if (!rest.includes(full)) hits.push({ at: m.index, end: m.index + abbr.length, abbr, full });
  }
  // 別の略語の中に入っているもの（CI/CD の中の CI）は外す
  const kept = hits.filter(h => !hits.some(o => o !== h && o.at <= h.at && h.end <= o.end && o.abbr.length > h.abbr.length));
  return kept.sort((a, b) => a.at - b.at).map(x => [x.abbr, x.full]);
}
