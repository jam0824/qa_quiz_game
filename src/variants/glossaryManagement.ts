// 闘技場の新しい4択：ISTQB 用語集の「マネジメント・プロセス改善・テストの進め方」の用語を「説明 → 用語」で問う（2026-12-12）
// シラバスが意味を説明している用語はシラバスを、そうでない用語は用語集を出典にする。文はどちらも写さず自分の言葉で書く
import type { GlossaryQuestion } from './types';

const TA = 'Advanced Level テストアナリスト（CTAL-TA）v4.0';
const MAT = 'モバイルアプリケーションテスト担当者（CT-MAT）2019';
const GL = 'ISTQB用語集 v4.8.2';
const GL_URL = 'https://glossary.istqb.org/ja_JP/term/';

export const GLOSSARY_MANAGEMENT: GlossaryQuestion[] = [
  // ===== mgmt：テストプロセス改善 =====
  {
    id: 'arena-gm-1', genre: 'terms', shelf: 'mgmt', type: 'choice', terms: ['クリティカルテストプロセス'], group: 'content-based-models',
    text: 'テスト改善のモデルのうち、テストの中でも特に重要なプロセスを選び出し、それらを改善の中身として示すものは？',
    choices: ['テスト成熟度モデル統合', '体系的テストと評価プロセス', 'IDEAL', 'クリティカルテストプロセス'], answer: 3,
    explain: 'クリティカルは「決定的に重要な」の意味で、このモデルは12の重要なテストプロセスを改善の中身として示す。体系的テストと評価プロセスも中身で示すモデルだが、もとはテストの方法論。成熟度モデル統合は成熟度の段階で組み立てる。',
    source: `${GL} クリティカルテストプロセス（Critical Testing Processes）`, sourceUrl: `${GL_URL}critical-testing-processes`,
  },
  {
    id: 'arena-gm-2', genre: 'terms', shelf: 'mgmt', type: 'choice', terms: ['体系的テストと評価プロセス'], group: 'content-based-models',
    text: 'もとはテストの方法論で、改善を決まった順に進めなくてよい、テスト改善のコンテンツベースドモデルは？',
    choices: ['テスト成熟度モデル統合', '体系的テストと評価プロセス', 'TPI NEXT', 'IDEAL'], answer: 1,
    explain: '体系的テストと評価プロセスは、体系的なテストの方法論で、改善を決まった順に進めなくてよい。テスト成熟度モデル統合は、5つの成熟度レベルで構成されるモデル。',
    source: `${GL} 体系的テストと評価プロセス（STEP）`, sourceUrl: `${GL_URL}step`,
  },
  {
    id: 'arena-gm-4', genre: 'terms', shelf: 'mgmt', type: 'choice', terms: ['テストプロセスグループ'],
    text: '専門家が集まり、組織が使うテストのやり方の改善や維持、定義づくりを後押しする集団は？',
    choices: ['テストプロセスグループ', '欠陥マネジメント委員会', '選定委員会', '独立テストラボ'], answer: 0,
    explain: 'テストプロセスグループは、組織のテストプロセスを定め、保ち、改善するのを後押しする専門家の集団。欠陥マネジメント委員会は、欠陥マネジメントを行う機能横断のチーム。',
    source: `${GL} テストプロセスグループ（TPG）`, sourceUrl: `${GL_URL}tpg`,
  },

  // ===== mgmt：品質の考え方 =====
  {
    id: 'arena-gm-6', genre: 'terms', shelf: 'mgmt', type: 'choice', terms: ['総合的品質管理'], group: 'quality-culture-tqm',
    text: '従業員の参加を土台に、顧客の満足を通じて長く成功し続けることを目指す、品質への取り組み方は？',
    choices: ['品質文化', '品質の作り込み', '品質コーチング', '総合的品質管理'], answer: 3,
    explain: '総合的品質管理は、従業員の参加を土台にした組織全体の品質の管理の仕方で、顧客満足による長期の成功を目指す。品質文化は、品質を築いて改善し続ける環境を生む組織の価値観。',
    source: `${GL} 総合的品質管理（TQM）`, sourceUrl: `${GL_URL}tqm`,
  },
  {
    id: 'arena-gm-8', genre: 'terms', shelf: 'mgmt', type: 'choice', terms: ['品質的負債'],
    text: '品質保証の活動を後に回したせいで生じる、目に見えないコストは？',
    choices: ['品質コスト', '外部失敗コスト', '内部失敗コスト', '品質的負債'], answer: 3,
    explain: '品質的負債は、品質保証の活動を延ばしたことで生じる暗黙のコスト。外部失敗コストは、リリース後に見つかった欠陥による損失や修正のコストで、欠陥が表に出てからかかる。',
    source: `${GL} 品質的負債`, sourceUrl: `${GL_URL}-35`,
  },
  {
    id: 'arena-gm-9', genre: 'terms', shelf: 'mgmt', type: 'choice', terms: ['リスク選好'],
    text: 'どれだけの、どんな種類のリスクなら、組織として進んで取ったり抱えたりするかを表す言葉は？',
    choices: ['リスク選好', 'リスクレベル', 'リスク可能性', 'リスクマネジメント'], answer: 0,
    explain: 'リスク選好は、組織が追い求めたり持ち続けたりするリスクの量と種類。リスクレベルは、個々のリスクについて影響度と可能性から決める尺度。',
    source: `${GL} リスク選好`, sourceUrl: `${GL_URL}-78`,
  },
  {
    id: 'arena-gm-11', genre: 'terms', shelf: 'mgmt', type: 'choice', terms: ['製造ベースの品質'], group: 'quality-views',
    text: '設計や要件にどれだけ合っているかを、使ったプロセスに照らしてはかる品質の見方は？',
    choices: ['製造ベースの品質', 'プロダクトベースの品質', '超越的品質', 'バリューベースの品質'], answer: 0,
    explain: '製造ベースの品質は、プロセスにもとづき、意図した設計や要件への適合の度合いを見る。プロダクトベースの品質は、厳密に定義した品質特性をどれだけ満たすかを見る。',
    source: `${GL} 製造ベースの品質`, sourceUrl: `${GL_URL}-14`,
  },

  // ===== basic =====

  // ===== design =====
  {
    id: 'arena-gm-14', genre: 'terms', shelf: 'design', type: 'choice', terms: ['プロパティベースのテスト'],
    text: '入力と期待結果のあいだで成り立つべき関係をテスト対象について定め、満たさなければ不合格とするテストオラクルの決め方は？',
    choices: ['疑似オラクル', 'アサーション', 'プロパティベースのテスト', 'モデルベースドテスト'], answer: 2,
    explain: 'プロパティベースのテストは、テスト対象に定めたプロパティで入力と期待結果の関係を確かめ、自動化に向く。疑似オラクルは、同じ仕様を満たすよう別に作ったシステムと結果を比べる。',
    source: `${TA} 1.3.4 テストオラクルの決定（p.19）`,
  },
  {
    id: 'arena-gm-15', genre: 'terms', shelf: 'design', type: 'choice', terms: ['クラシフィケーションツリー技法'],
    text: 'テスト対象のデータの領域を表した図をもとに、テストケースを設計するブラックボックスのやり方は？',
    choices: ['同値分割法', 'デシジョンテーブルテスト', 'クラシフィケーションツリー技法', '状態遷移テスト'], answer: 2,
    explain: 'クラシフィケーションツリー技法は、テストデータの領域を表した木の図を使ってテストケースを設計する。同値分割法もデータの領域を分けるが、パーティションごとに代表の値を確かめる技法。',
    source: `${GL} クラシフィケーションツリー技法（classification tree technique）`, sourceUrl: `${GL_URL}classification-tree-technique`,
  },
  {
    id: 'arena-gm-16', genre: 'terms', shelf: 'design', type: 'choice', terms: ['テストボーディング'],
    text: '見える化の技法のうち、機能ごとの主な流れと別の流れを書き出して、何をテストするかを並べるものは？',
    choices: ['トレーサビリティマトリクス', 'テストヒストグラム', 'ダッシュボード', 'テストボーディング'], answer: 3,
    explain: 'テストボーディングは、テストする機能ごとにメインシナリオと代替シナリオを描き出す。トレーサビリティマトリクスは、要件とテストケースのように2つのものを関係づける2次元の表。',
    source: `${GL} テストボーディング`, sourceUrl: `${GL_URL}-141`,
  },
  {
    id: 'arena-gm-18', genre: 'terms', shelf: 'design', type: 'choice', terms: ['モブテスト'],
    text: '1台のコンピューターの1つの画面を少人数のグループで囲んで一緒にテストし、終わったらふりかえるやり方は？',
    choices: ['ペアテスト', 'モブテスト', 'クラウドテスト', 'バグハンティング'], answer: 1,
    explain: 'モブテストは、少人数のグループが1つの画面とコンピューターで同じシステムを一緒にテストし、あとでふりかえる。ペアテストは、2人のチームメンバーが同時に協力してテストする。',
    source: `${GL} モブテスト`, sourceUrl: `${GL_URL}-145`,
  },
  {
    id: 'arena-gm-19', genre: 'terms', shelf: 'design', type: 'choice', terms: ['フォーマルテスト'],
    text: '文書化や追跡のしやすさ、カバレッジを重んじ、厳密な仕様と定めたプロセスに沿って進めるテストのやり方は？',
    choices: ['スクリプトテスト', '形式的レビュー', '系統的テスト戦略', 'フォーマルテスト'], answer: 3,
    explain: 'フォーマルテストは、定めたプロセスと正確な仕様に沿い、文書化・トレーサビリティ・カバレッジを重視するテストアプローチ。スクリプトテストは、テストスクリプトを作って使うやり方で、厳密な仕様や追跡のしやすさまでは含まない。',
    source: `${GL} フォーマルテスト`, sourceUrl: `${GL_URL}-146`,
  },
  {
    id: 'arena-gm-20', genre: 'terms', shelf: 'domain', type: 'choice', terms: ['ニーモニック'], group: 'usability-heuristic',
    text: 'テストの技法や焦点を1文字ずつに当てて並べ、覚えやすくした記憶の助けは？',
    choices: ['ニーモニック', 'ヒューリスティック', 'ツアー', 'テストチャーター'], answer: 0,
    explain: 'ニーモニックは、各文字が技法やテストの方法、焦点を表す。ヒューリスティックは目標に近づくための経験則で、ニーモニックの多くはヒューリスティックとしても使える。',
    source: `${MAT} 3.3 経験ベースのテスト技法（p.35〜36）`,
  },

  // ===== auto =====
  {
    id: 'arena-gm-22', genre: 'terms', shelf: 'auto', type: 'choice', terms: ['テストフック'],
    text: 'テスト対象を自動でテストできるようにするため、特別にあつらえたソフトウェアのインターフェースは？',
    choices: ['テストハーネス', 'テストフック', 'ドライバー', 'テストフィクスチャ'], answer: 1,
    explain: 'テストフックは、テスト対象のテスト自動化を可能にする、カスタマイズしたインターフェース。テストハーネスは、テストスイートの実行に要るドライバーやテストダブルからなるテスト環境。',
    source: `${GL} テストフック（test hook）`, sourceUrl: `${GL_URL}test-hook`,
  },

  // ===== agile =====
  {
    id: 'arena-gm-23', genre: 'terms', shelf: 'agile', type: 'choice', terms: ['ティッシュテスト担当者'],
    text: '早めに意見を返すため、アジャイルチームの外から、対象に触れたことのないまま、計画したテストや開発が進む前に試す人は？',
    choices: ['アジャイルテストチームリーダー', 'アジャイルテストリーダー', 'ティッシュテスト担当者', 'テストアナリスト'], answer: 2,
    explain: 'ティッシュテスト担当者は、チームの外から経験の無い目で試し、早めにフィードバックを返すテスト担当者。アジャイルテストリーダーもチームの外から関わるが、組織レベルでテストと品質を推進する役割。',
    source: `${GL} ティッシュテスト担当者`, sourceUrl: `${GL_URL}-147`,
  },
];
