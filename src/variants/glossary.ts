// 闘技場の新しい4択：ISTQB 用語集にあり、言の葉の書庫ではまだ問うていない用語を「説明 → 用語」で問う（2026-12-12）
// シラバスが意味を説明している用語はシラバスを、名前を挙げるだけの用語は用語集を出典にする。文はどちらも写さず自分の言葉で書く
import type { GlossaryQuestion } from './types';

const TM = 'Advanced Level テストマネジメント（CTAL-TM）v3.0';
const TA = 'Advanced Level テストアナリスト（CTAL-TA）v4.0';
const GL = 'ISTQB用語集 v4.8.2';
const GL_URL = 'https://glossary.istqb.org/ja_JP/term/';

export const GLOSSARY_QUESTIONS: GlossaryQuestion[] = [
  // ===== design =====
  {
    id: 'arena-gl-1', genre: 'terms', shelf: 'design', type: 'choice', terms: ['Nスイッチカバレッジ'],
    text: '状態遷移テストで、決めた長さの連続する有効な遷移の並び（例えば遷移2つの並び）を、それぞれカバレッジアイテムにする基準は？',
    choices: ['ラウンドトリップカバレッジ', '全状態カバレッジ', 'Nスイッチカバレッジ', '有効遷移カバレッジ'], answer: 2,
    explain: 'Nスイッチカバレッジは連続する遷移の並びを網羅し、0スイッチは有効遷移カバレッジと同じ。ラウンドトリップカバレッジは、始まりと終わりが同じ状態になるループをカバレッジアイテムにする。',
    source: `${TA} 3.2.2 状態遷移テスト（p.32）`,
  },
  {
    id: 'arena-gl-2', genre: 'terms', shelf: 'design', type: 'choice', terms: ['ベースチョイスカバレッジ'],
    text: '各パラメーターで最も重要な値を選んで値の組を1つ作り、そこから1つのパラメーターずつ別の値に替えていく組み合わせの基準は？',
    choices: ['ペアワイズカバレッジ', 'ベースチョイスカバレッジ', 'イーチチョイスカバレッジ', '複合条件カバレッジ'], answer: 1,
    explain: 'ベースチョイスは、ベースの値がほかの値より重要だと考える基準。ペアワイズは、任意の2つのパラメーターの値の組をすべて通す基準で、ベースの値は決めない。',
    source: `${TA} 3.1.2 組み合わせテスト（p.29）`,
  },
  {
    id: 'arena-gl-4', genre: 'terms', shelf: 'design', type: 'choice', terms: ['欠陥検出率'],
    text: 'あるテストレベルとそれより後のレベルで見つかった欠陥の合計のうち、そのレベル自身で見つけた欠陥が占める割合は？',
    choices: ['欠陥の到着率', '欠陥検出率（DDP）', '欠陥の再オープン率', '欠陥密度'], answer: 1,
    explain: 'DDPは、そのレベルで見つけた欠陥を、そのレベルと後のレベルで見つけた欠陥の合計で割り、後へ流さずに捕らえた割合を見る。後の欠陥を、そのレベルで見つけられたものに絞って数える流儀もある。欠陥の到着率は、一定の期間に新しく報告される欠陥の数で、後のレベルと比べた割合ではない。',
    source: `${GL} 欠陥検出率（defect detection percentage）`, sourceUrl: `${GL_URL}defect-detection-percentage`,
  },
  {
    id: 'arena-gl-5', genre: 'terms', shelf: 'design', type: 'choice', terms: ['原因結果グラフ'],
    text: 'テストケースを作るために、テスト対象の出力が、どの入力や刺激から生まれるかを図に描いたものは？',
    choices: ['アクティビティ図', '特性要因図', '原因結果グラフ', 'クラス図'], answer: 2,
    explain: '原因結果グラフは、入力（原因）と出力（結果）の関係を図にし、テストケースを導くのに使う。特性要因図は、問題の根本原因を分類して整理する図で、テスト対象の入出力は表さない。',
    source: `${GL} 原因結果グラフ（cause-effect graph）`, sourceUrl: `${GL_URL}cause-effect-graph`,
  },
  {
    id: 'arena-gl-6', genre: 'terms', shelf: 'design', type: 'choice', terms: ['テストラン'], group: 'test-run-units',
    text: '用意したテストスイートを、テスト対象のある版に対して流すことを何という？',
    choices: ['テストセッション', 'テストプロシジャー', 'テスト実行スケジュール', 'テストラン'], answer: 3,
    explain: 'テストランは、特定の版のテスト対象でテストスイートを実行すること。テストセッションは探索的テストなどで区切った時間、テスト実行スケジュールはスイートを流す順や時期を決めた計画で、流すことそのものではない。',
    source: `${GL} テストラン`, sourceUrl: `${GL_URL}-1`,
  },
  {
    id: 'arena-gl-8', genre: 'terms', shelf: 'design', type: 'choice', terms: ['使用コンテキスト'],
    text: 'どんな物理的・社会的な環境で、どんな機器で、どんなユーザーが何のタスクを行うか。その全体を何という？',
    choices: ['運用プロファイル', '使用コンテキスト', 'ペルソナ', '運用環境'], answer: 1,
    explain: '使用コンテキストは、ユーザー・タスク・機器と、物理的・社会的な環境の全体。運用環境は、システムを動かす側の環境で、ユーザーやタスクまでは含まない。',
    source: `${GL} 使用コンテキスト（context of use）`, sourceUrl: `${GL_URL}context-of-use`,
  },

  // ===== mgmt =====
  {
    id: 'arena-gl-9', genre: 'terms', shelf: 'mgmt', type: 'choice', terms: ['レベルテスト計画書'],
    text: 'マスターテスト計画書とは別に、システムテストや統合テストなどのそれぞれについて、必要なら作る計画書は？',
    choices: ['イテレーションテスト計画書', 'セキュリティテスト計画書', 'レベルテスト計画書', 'プロジェクトテスト計画書'], answer: 2,
    explain: 'テスト計画書は、マスターテスト計画書のほか、必要ならテストレベルごとのレベルテスト計画書として作る。プロジェクトテスト計画書はマスターテスト計画書の別名で、レベルごとの計画書ではない。',
    source: `${TM} 1.4.3 テスト目的の定義（p.37）`,
  },
  {
    id: 'arena-gl-10', genre: 'terms', shelf: 'mgmt', type: 'choice', terms: ['偽陰性結果'],
    text: '欠陥が故障を起こしていたのに、テスト担当者がそのおかしな振る舞いに気づかず合格にした。この判定を何という？',
    choices: ['偽陰性結果', '偽陽性結果', '真陰性', '真陽性'], answer: 0,
    explain: '偽陰性結果は、あるはずの欠陥をテストが見つけられなかった結果。偽陽性結果はその逆で、欠陥が無いのに欠陥として報告してしまう結果。',
    source: `${TM} 2.3.1 欠陥のライフサイクル（p.58）`,
  },
  {
    id: 'arena-gl-11', genre: 'terms', shelf: 'mgmt', type: 'choice', terms: ['構造カバレッジ'],
    text: 'コンポーネントテストのステートメントカバレッジや、コンポーネント統合テストのインターフェースカバレッジをまとめて何という？',
    choices: ['要件カバレッジ', 'リスクカバレッジ', '構造カバレッジ', 'モデルカバレッジ'], answer: 2,
    explain: '構造カバレッジは、テストがテスト対象の構造をどれだけ動かしたかを表し、低いレベルのテストに向く。要件カバレッジは、要件がテストベースになる高いレベルのテストで見るもの。',
    source: `${TM} 2.1.3 テスト報告（p.52）`,
  },
  {
    id: 'arena-gl-12', genre: 'terms', shelf: 'mgmt', type: 'choice', terms: ['テスト仕様書'],
    text: 'テストケースとテストプロシジャーに、そのもとになるテスト設計まで加えて、テストアイテムごとにまとめた文書は？',
    choices: ['テスト仕様書', 'テスト計画書', 'テストチャーター', 'テストスイート'], answer: 0,
    explain: 'テスト仕様書は、1つのテストアイテムについて、設計からテストプロシジャーまでをまとめた文書。テストスイートは、テストランで実行するスクリプトやプロシジャーの集まりで、テスト設計は含まない。',
    source: `${GL} テスト仕様書（test specification）`, sourceUrl: `${GL_URL}test-specification`,
  },
  {
    id: 'arena-gl-13', genre: 'terms', shelf: 'mgmt', type: 'choice', terms: ['テストアイテム'],
    text: 'テスト対象を部分に分けたとき、テストで個別に扱うその一つを何という？',
    choices: ['テストアイテム', 'テスト条件', 'カバレッジアイテム', 'テストベース'], answer: 0,
    explain: 'テストアイテムは、コンポーネントやフィーチャーのように、テスト対象を分けたひとつ。テスト条件は、テスト対象の中でテストできる側面で、テスト対象の部品そのものではない。',
    source: `${GL} テストアイテム（test item）`, sourceUrl: `${GL_URL}test-item`,
  },
  {
    id: 'arena-gl-15', genre: 'terms', shelf: 'mgmt', type: 'choice', terms: ['発見事項'],
    text: 'アセスメントなどの評価を通じて特定した、重要な懸念・問題、または改善の機会の一つひとつを何という？',
    choices: ['推奨事項', '不正', '欠陥', '発見事項'], answer: 3,
    explain: '発見事項は、評価で特定した懸念や問題に加え、良くする機会も含む。推奨事項は、発見事項をもとに何をすべきかを勧めるもので、特定した事柄そのものではない。',
    source: `${GL} 発見事項（finding）`, sourceUrl: `${GL_URL}finding`,
  },

  // ===== tech =====
  {
    id: 'arena-gl-16', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['測定値'],
    text: 'ある対象の特性に、決めた目盛りと手順に沿って割り当てた数や区分を何という？',
    choices: ['メトリクス', '測定値', 'ベースライン', 'しきい値'], answer: 1,
    explain: '測定値は、測って対象に付けた数や区分そのもので、CTAL-TM の日本語版では「尺度」と訳す。メトリクスは、どんな目盛りと方法で測るかの決まりで、性能テストでは測定値から導いて結果を評価する。',
    source: `${GL} 測定値（measure）`, sourceUrl: `${GL_URL}measure`,
  },
  {
    id: 'arena-gl-17', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['ユーザーエラー防止性'], group: 'usability-traits',
    text: '削除の前に確かめる画面を出す、ありえない日付を選べなくする、といった作りで高まる使用性の副特性は？',
    choices: ['ユーザーエラー防止性', '運用操作性', '習得性', 'ユーザーインターフェース快美性'], answer: 0,
    explain: 'ユーザーエラー防止性は、ユーザーの誤操作そのものを防ぐ度合い。運用操作性は、操作や制御のしやすさの度合いで、誤りを防ぐことに焦点を当てたものではない。',
    source: `${GL} ユーザーエラー防止性（user error protection）`, sourceUrl: `${GL_URL}user-error-protection`,
  },

  // ===== auto =====
  {
    id: 'arena-gl-19', genre: 'terms', shelf: 'auto', type: 'choice', terms: ['干渉のレベル'], group: 'usability-traits',
    text: 'テストしやすくするために、テスト対象にどれだけ手を加えたかを表す度合いは？',
    choices: ['可観測性', '干渉のレベル', '制御性', 'テスト可能性'], answer: 1,
    explain: '干渉のレベルが高いと、本番では出ない故障がテスト中に出ることがある。テスト可能性は、テスト対象がどれだけテストしやすいかを表すもので、手を加えた量ではない。',
    source: `${GL} 干渉のレベル（level of intrusion）`, sourceUrl: `${GL_URL}level-of-intrusion`,
  },
  {
    id: 'arena-gl-20', genre: 'terms', shelf: 'auto', type: 'choice', terms: ['事後条件'],
    text: 'テスト環境とテストアイテムが、あるテストを実行し終えた時点で満たしているべきだと決めた状態は？',
    choices: ['終了基準', '事前条件', '期待結果', '事後条件'], answer: 3,
    explain: '事後条件は、テストを実行し終えたときの対象と環境の状態。終了基準は、テスト活動を終えてよいかを決める条件で、個々のテストを終えた後の状態ではない。',
    source: `${GL} 事後条件`, sourceUrl: `${GL_URL}postcondition`,
  },
];
