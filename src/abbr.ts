// 略語の一覧：問題や解説に、説明の無い略語（TAS・SUT など）が出たら、問題文の下に正式名を小さく出す。
// 1問ずつ問題文に正式名を書き足すと字数の上限を超える問題が多いので、画面のほうでまとめて補う
import type { GenreId } from './questions';
import { MEANINGS } from './meanings';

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
  CD: '継続的デリバリー',
  OSS: 'オープンソースソフトウェア',
  ROI: '投資対効果',
  IDE: '統合開発環境',
  MVP: '実用最小限の製品',
  VM: '仮想マシン',
  // 役割・開発のやり方
  TA: 'テストアナリスト',
  TTA: 'テクニカルテストアナリスト',
  SDLC: 'ソフトウェア開発ライフサイクル',
  MBT: 'モデルベースドテスト',
  TDD: 'テスト駆動開発',
  ATDD: '受け入れテスト駆動開発',
  BDD: '振る舞い駆動開発',
  SBE: '実例による仕様',
  DSL: 'ドメイン固有言語',
  CoP: 'プラクティスコミュニティ',
  WBS: 'ワークブレイクダウンストラクチャー',
  SLA: 'サービスレベルアグリーメント',
  GQM: 'ゴール・クエスチョン・メトリクス',
  CRUD: '作成・読み取り・更新・削除',
  'MC/DC': '改良条件判定カバレッジ',
  UAT: 'ユーザー受け入れテスト',
  DDP: '欠陥検出率',
  DRE: '欠陥除去効率',
  PCE: 'フェーズ内封じ込め有効性',
  RCA: '根本原因分析',
  UML: '統一モデリング言語',
  ER: 'エンティティ・リレーションシップ（データのつながりを表す図）',
  FURPS: '機能性・使用性・信頼性・性能・保守のしやすさ（品質の分け方）',
  SUMI: 'Software Usability Measurement Inventory（使用性のアンケート）',
  WAMMI: 'Website Analysis and Measurement Inventory（Web サイトのアンケート）',
  // 資格のシラバス
  'CTAL-TA': 'テストアナリスト（Advanced Level の資格）',
  'CTAL-ATT': 'アジャイルテクニカルテスター（Advanced Level の資格）',
  'CT-ATLaS': '大規模アジャイルテストのリーダーシップ（資格）',
  'CT-MBT': 'モデルベースドテスト担当者（資格）',
  'CTEL-TM': 'テストマネジメント（エキスパートレベルの資格）',
  // マネジメント（CTAL-TM・CTEL-TM）・アジャイル
  XP: 'エクストリームプログラミング',
  CTFL: 'Foundation Level（テストの基礎の資格）',
  FL: 'Foundation Level（テストの基礎の資格）',
  ETM: 'テストマネジメント（エキスパートレベル）のシラバス',
  DBA: 'データベースアドミニストレーター',
  COTS: '市販ソフトウェア',
  FMEA: '故障モード影響解析',
  SME: '有識者',
  DoD: '完了の定義',
  WIP: '仕掛り',
  PM: 'プロジェクトマネージャー',
  QA: '品質保証',
  QC: '品質コントロール',
  OJT: '職場で仕事をしながらの訓練',
  KPI: '重要業績評価指標',
  PDCA: '計画・実行・評価・改善',
  MBTI: 'マイヤーズ=ブリッグス・タイプ指標',
  PRISMA: 'プロダクトリスクマネジメント',
  PRAM: 'プラグマティックリスク分析マネジメント',
  CMMI: '能力成熟度モデル統合',
  TPI: 'テストプロセス改善',
  CLD: '因果ループ図',
  PI: 'プログラムインクリメント',
  SBTM: 'セッションベースのテストマネジメント',
  // 技術・性能（CTAL-TTA・CT-PT・CTAL-TA・MBT）
  BPMN: 'ビジネスプロセスモデリング記法',
  MTBF: '平均故障間隔',
  MTTR: '平均修復時間',
  MTTF: '平均故障時間',
  OLTP: 'オンライントランザクション処理',
  OLAP: 'オンライン分析処理',
  SIL: '安全度水準',
  PTP: '性能テスト計画書',
  DB: 'データベース',
  HW: 'ハードウェア',
  SW: 'ソフトウェア',
  // モバイル（CT-MAT）
  ADB: 'Android Debug Bridge',
  AVD: 'Android Virtual Device',
  SDK: 'ソフトウェア開発キット',
  NFC: '近距離無線通信',
  OCR: '光学文字認識',
  // 自動車（CT-AuT）
  ASIL: '自動車用安全度水準',
  'MISRA-C': 'MISRA（自動車業界の団体）の C 言語のプログラミングガイドライン',
  HiL: 'ハードウェアインザループ',
  MiL: 'モデルインザループ',
  SiL: 'ソフトウェアインザループ',
  ECU: '電子制御ユニット',
  AUTOSAR: '自動車のソフトウェアの標準アーキテクチャ',
  QM: '品質マネジメント（ASIL の付かない要求）',
  ABS: 'アンチロック・ブレーキ・システム',
  XCP: '汎用的測定およびキャリブレーションプロトコル',
  UDS: '統合診断サービス',
  ASAM: '自動車の計測と自動化の標準化団体',
  PA: 'プロセス属性',
  BP: '基本プラクティス',
  'SW-C': 'AUTOSAR のソフトウェアコンポーネント',
  BSW: 'AUTOSAR の基盤ソフトウェア',
  RTE: 'AUTOSAR のランタイム環境',
  ASPICE: 'Automotive SPICE（自動車の開発プロセスの標準）',
  XiL: 'MiL・SiL・HiL などの総称',
  // ASPICE のプロセス群
  SYS: 'システムエンジニアリングプロセス群',
  SWE: 'ソフトウェアエンジニアリングプロセス群',
  MLE: '機械学習エンジニアリングプロセス群',
  HWE: 'ハードウェアエンジニアリングプロセス群',
  VAL: '妥当性確認プロセス群',
  SUP: '支援プロセス群',
  MAN: '管理プロセス群',
  PIM: 'プロセス改善プロセス群',
  ACQ: '取得プロセス群',
  SPL: '供給プロセス群',
  REU: '再利用プロセス群',
  // ゲーム（CT-GaMe）
  LoD: 'レベルオブディテール',
  HP: 'ヘルスポイント',
  // AI（CT-AI・CT-GenAI）
  ML: '機械学習',
  LLM: '大規模言語モデル',
  SLM: '小規模言語モデル',
  MSE: '平均二乗誤差',
  RAG: '検索拡張生成',
  LLMOps: '大規模言語モデル運用',
  ROC: '受信者動作特性',
  MT: 'メタモルフィックテスト',
  DNN: 'ディープニューラルネットワーク',
  NLP: '自然言語処理',
  EDA: '探索的データ分析',
  AIaaS: 'AI as a Service',
  ASIC: '特定用途向け集積回路',
  SoC: 'システムオンチップ',
  OECD: '経済協力開発機構',
  GDPR: 'EU の一般データ保護規則',
  NIST: '米国国立標準技術研究所',
  MR: 'メタモルフィック関係',
  LIME: 'Local Interpretable Model-Agnostic Explanations（説明可能性の手法）',
  NN: 'ニューラルネットワーク',
  XAI: '説明可能な AI',
  DL: 'ディープラーニング',
  SVM: 'サポートベクターマシン',
  TP: '真陽性',
  TN: '真陰性',
  FP: '偽陽性',
  FN: '偽陰性',
  // セキュリティ（ISTQB 用語集。訳は用語集の見出し）
  CVE: '共通脆弱性識別子',
  CWE: '共通脆弱性タイプ一覧',
  CVSS: '共通脆弱性評価システム',
  CAPEC: '一般的な攻撃パターンの列挙と分類',
  // 使用性・分野別（ISTQB 用語集。訳は用語集の見出し。WCAG はゲームのシラバス CTAL-TA の書き方。SUMI・WAMMI は上にある）
  SUS: 'システム使用性尺度',
  WCAG: 'ウェブコンテンツのアクセシビリティガイドライン',
  ITL: '独立テストラボ',
  // Web
  W3C: 'World Wide Web Consortium（Web の標準を決める団体）',
};

/** 同じ略語のほかの訳（シラバスによって訳が違う）。どれかが画面にあれば、一覧は出さない（同じ画面で呼び名を2つにしない） */
const ALIASES: Record<string, string[]> = {
  BDD: ['ビヘイビア駆動開発'],
  ASPICE: ['Automotive SPICE'],
  W3C: ['World Wide Web Consortium'],
};

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/**
 * 答える前は、正解の選択肢にしか出てこない略語は説明しない（説明が答えのヒントになるため。
 * 「判定の中の各条件が…確かめるカバレッジは？」で「MC/DC＝改良条件判定カバレッジ」と出ていた。25回目のプレイテスト）。
 * 問題文やまちがいの選択肢にも出てくる略語は、読むのに要るので説明する
 */
export function withoutAnswerOnly(notes: [string, string][], q: { text: string; choices: readonly string[]; answer: number }): [string, string][] {
  const answerOnly = ([abbr]: [string, string]) =>
    !!q.choices[q.answer]?.includes(abbr) && !q.text.includes(abbr) && !q.choices.some((c, i) => i !== q.answer && c.includes(abbr));
  // 伏せるのは、正式名が問題文の言い回しと重なって答えのヒントになるときだけ（MC/DC＝改良条件判定カバレッジ と「判定の中の各条件…カバレッジ」）。
  // 重ならなければ（CoP＝プラクティスコミュニティ）、注は選択肢を読むための説明なので、そろって出す
  // （どの答えでも伏せていたころは、DoD・CoP に注が無く、不慣れの人が読めなかった。30回目のプレイテスト）
  // 正解が文（ひらがなを含む）なら、略語の注は用語を言い当てるヒントにならないので伏せない
  // （「TASの欠陥か、目に見えない不一致」「少ない種類のMRで…」に注が無く、答える前に読めなかった。33回目のプレイテスト）
  const answer = q.choices[q.answer] ?? '';
  // 正解が「確立（改善の計画を立て、…）」のように説明を添えた形なら、括弧の前の用語が正式名に1語として入っている注は伏せる
  // （説明のひらがなで下の判定を抜け、IDEAL の注に順番が出ていた）
  const head = termHead(answer);
  if (head) notes = notes.filter(([, full]) => !namedIn(full, head));
  if (/\p{Script=Hiragana}/u.test(answer)) return notes;
  // 正式名に正解の言葉そのものが入っている注は伏せる（「IDEAL＝開始・診断・確立・行動・学習」で「診断の次」が読めた。50回目のプレイテスト）
  if (answer.length >= 2) notes = notes.filter(([, full]) => !full.includes(answer));
  if (!notes.some(n => answerOnly(n) && echoes(n[1], q.text))) return notes;
  // 正解の略語だけを伏せると、注の無い選択肢が答えだと分かる（HiL・SiL に注があり、正解の MiL にだけ無かった。26回目）。
  // そのときは、選択肢にしか出てこない略語をそろって伏せ、問題文に出てくる略語だけ説明する
  return notes.filter(([abbr]) => q.text.includes(abbr));
}

/** 「確立（改善の計画を立て、…）」のように説明を添えた選択肢の、括弧の前の用語。説明が無い・用語が1字なら空 */
export function termHead(choice: string): string {
  const head = choice.split('（')[0].trim();
  return head !== choice && head.length >= 2 ? head : '';
}

/** 用語が文の中に1語として出てくるか。漢字の熟語の一部（重要業績評価指標 の 評価）は数えない */
export function namedIn(text: string, term: string): boolean {
  const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<!\\p{Script=Han})${esc}(?!\\p{Script=Han})`, 'u').test(text);
}

/** 正式名の言い回しが問題文に重なるか：正式名の2字のかたまり（かな・漢字）が、問題文に2つ以上出てくる */
function echoes(full: string, text: string): boolean {
  const chars = [...full];
  const pairs = new Set(chars.slice(0, -1).map((c, i) => c + chars[i + 1]).filter(p => /^[\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}ー]{2}$/u.test(p)));
  return [...pairs].filter(p => text.includes(p)).length >= 2;
}

/**
 * 言の葉の書庫で、答える前に伏せる言葉（問う用語）。4択・並べ替えは選択肢・項目も問う用語として扱う。
 * 組み合わせは左の列が問う用語で、右の列は説明なので、右の列の略語（TAS など）は説明する
 * （右の列の略語まで伏せていて、「テスト自動化フレームワークまわりの用語と…」の TAS・TAF に注が無かった。30回目のプレイテスト）
 */
export function askedOf(q: { type: string; terms?: readonly string[]; choices?: readonly string[]; items?: readonly string[]; pairs?: readonly (readonly [string, string])[] }): string[] {
  const parts = q.type === 'match' ? (q.pairs ?? []).map(p => p[0]) : q.type === 'order' ? [...(q.items ?? [])] : [...(q.choices ?? [])];
  return [...parts, ...(q.terms ?? [])];
}

/**
 * 画面に出ている文（問題文・選択肢など）に出てくる略語と、その正式名。出てくる順。
 * - 言の葉の書庫では、答える前は、用語の選択肢や問う用語（asked のうち文でないもの）がその略語そのもの（TAF・テスト自動化フレームワーク（TAF））なら出さない。
 *   問題文（text）に無く、用語の選択肢の一部にだけ出る略語（MBT モデル）も、どれが答えかの手がかりになるので出さない。
 *   それ以外（問題文の SUT、文の選択肢の中の ASIL、どの選択肢にもある ML）は出す（47回目のプレイテスト：伏せすぎて読めなかった）。
 *   asked を渡さなければ、答える前は何も出さない。answered（答えたあとの解説）なら出す
 * - 正式名がすでに出ているときは出さない（括弧で説明済みか、正式名が選択肢＝答えになっている）
 * - 英語の語の一部や、長い略語の一部（gTAA の TAA、CI/CD の CI、CT-TA の TA）は数えない
 */
/**
 * 注に出す略語：一覧の略語と、用語の辞書にある略語（英大文字2つ以上の語。AUC・RACI・IDEAL など）。辞書の略語は、辞書の意味を注に出す。
 * 辞書の意味は問題文の中で触ったときしか出ず、選択肢にだけある略語は答える前に読めなかった（48回目のプレイテスト）
 */
const NOTED: Record<string, string> = {
  ...Object.fromEntries(Object.entries(MEANINGS).filter(([k]) => /^[A-Za-z][A-Za-z0-9\-/]*$/.test(k) && (k.match(/[A-Z]/g)?.length ?? 0) >= 2)),
  ...ABBREVIATIONS,
};

export function abbrNotes(shown: string, genre: GenreId, answered = false, asked?: readonly string[], text = '', answer?: string): [string, string][] {
  const hideAsked = genre === 'terms' && !answered;
  if (hideAsked && !asked) return [];
  // 文の選択肢（ひらがなを含む）は、略語を言い当てる用語ではない
  const termLike = (asked ?? []).filter(a => !/\p{Script=Hiragana}/u.test(a));
  // 4択の正解に略語が入っていなければ、まちがいの選択肢そのものの略語（LLMOps・RAG）は答える前に説明してよい。
  // 正解が略語なら、正式名で答えが分かるので、注の有る無しで透けないよう選択肢の略語はそろって伏せる（50回目のプレイテスト）
  const answerPlain = answer !== undefined && !Object.keys(NOTED).some(k => new RegExp(`(?<![A-Za-z\\-])${escape(k)}(?![A-Za-z\\-])`).test(answer));
  const hits: { at: number; end: number; abbr: string; full: string }[] = [];
  /** 選択肢（問う用語）の側にだけ出る略語と、そのどれかを伏せたか */
  const choiceSide = new Set<string>();
  let choiceHidden = false;
  for (const [abbr, full] of Object.entries(NOTED)) {
    // 「LLM/SLM」のように斜線で並べた略語も、それぞれ数える（CI/CD のように斜線ごと一覧にあるものは、下で長いほうを残す。33回目）
    const m = new RegExp(`(?<![A-Za-z\\-])${escape(abbr)}(?![A-Za-z\\-])`).exec(shown);
    if (!m) continue;
    // 長い正式名（汎用テスト自動化アーキテクチャ）の中にある短い正式名（テスト自動化アーキテクチャ）は、説明済みと数えない
    const longer = Object.values(ABBREVIATIONS).filter(f => f !== full && f.includes(full));
    const rest = longer.reduce((t, f) => t.split(f).join(''), shown);
    const names = [full, ...(ALIASES[abbr] ?? [])];
    if (hideAsked) {
      const has = (s: string) => new RegExp(`(?<![A-Za-z\\-])${escape(abbr)}(?![A-Za-z\\-])`).test(s);
      const inText = has(text);
      const itself = termLike.some(a => a === abbr || names.some(n => a.includes(n)) || a.includes(`（${abbr}）`) || a.includes(`(${abbr})`));
      const some = termLike.some(has) && !termLike.every(has) && !inText;
      // 問う用語そのものの略語は伏せる。ただし、問題文に無く（「CWE」の説明は？ のように聞いていない）、正解が略語でなく、
      // 正式名が問題文と重ならなければ、まちがいの選択肢（LLMOps・RAG）を読むための説明になるので出す（50回目のプレイテスト）
      const hideItself = itself && (inText || !answerPlain || echoes(full, text));
      // 4択で一部の用語の選択肢にだけ出る略語は、正式名が問題文の言い回しと重なるとき（MBT モデル）だけ伏せる（RACI マトリクスは出す。50回目）。
      // 組み合わせ・並べ替えでは、左の列の用語はどれも問う用語で、注が右の列と結ぶヒントになるので伏せる
      const hideSome = some && (answer === undefined || echoes(full, text));
      if (!inText && (itself || some)) choiceSide.add(abbr);
      if (hideItself || hideSome) {
        if (choiceSide.has(abbr)) choiceHidden = true;
        continue;
      }
    }
    // 答えたあとは、正式名がかっこで並べて書いてあるときだけ説明済みと数える（正式名が別の所に出ているだけでは、
    // TAF とテスト自動化フレームワークが同じものだと分からなかった。50回目のプレイテスト）
    const explained = answered
      ? names.some(n => new RegExp(`${escape(n)}\\s*[（(]${escape(abbr)}[）)]|${escape(abbr)}\\s*[（(]${escape(n)}`).test(rest))
      : names.some(n => rest.includes(n));
    if (!explained) hits.push({ at: m.index, end: m.index + abbr.length, abbr, full });
  }
  // 選択肢の略語を1つでも伏せたら、選択肢の側の略語はそろって伏せる（注の無い略語が正解だと分かる。26回目の HiL・SiL・MiL と同じ）
  const fair = choiceHidden ? hits.filter(h => !choiceSide.has(h.abbr)) : hits;
  // 別の略語の中に入っているもの（CI/CD の中の CI）は外す
  const kept = fair.filter(h => !fair.some(o => o !== h && o.at <= h.at && h.end <= o.end && o.abbr.length > h.abbr.length));
  return kept.sort((a, b) => a.at - b.at).map(x => [x.abbr, x.full]);
}
