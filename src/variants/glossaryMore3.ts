// 闘技場の新しい4択（2回目の束・gc）：ISTQB 用語集にあり、書庫には無いが章の問題の答えになっている用語を「説明 → 用語」で問う（2026-12-12）
// 章の問題と同じことを同じ向きで聞く用語は作らない。出典は用語集。定義を写さず、自分の言葉で並びも変えて書く
import type { GlossaryQuestion } from './types';

const GL = 'ISTQB用語集 v4.8.2';
const GL_URL = 'https://glossary.istqb.org/ja_JP/term/';

export const GLOSSARY_MORE_3: GlossaryQuestion[] = [
  // ===== basic =====
  {
    id: 'arena-gc-1', genre: 'terms', shelf: 'basic', type: 'choice', terms: ['V字モデル'],
    text: '開発の各フェーズと、それに対応するテストレベルを1対1で結び付けて示す開発ライフサイクルモデルは？',
    choices: ['ウォーターフォールモデル', 'インクリメンタル開発モデル', 'V字モデル', 'イテレーティブ開発モデル'], answer: 2,
    explain: 'V字モデルは、要件定義から実装までの各フェーズに、受け入れテストからコンポーネントテストまでのテストレベルを対応させる。ウォーターフォールモデルもフェーズを順に進めるが、テストはコードができてからまとめて行う。',
    source: `${GL} V字モデル（V-model）`, sourceUrl: `${GL_URL}vv-model`,
  },
  {
    id: 'arena-gc-2', genre: 'terms', shelf: 'basic', type: 'choice', terms: ['ドライバー'],
    text: 'テストアイテムを単独で動かすために、それを呼び出す側のコンポーネントの代わりを一時的に務める部品やツールは？',
    choices: ['ドライバー', 'スタブ', 'モック', 'テストハーネス'], answer: 0,
    explain: 'ドライバーは、テストアイテムを呼び出したり制御したりして、単独でテストできるようにする。スタブは逆に、テストアイテムから呼ばれる側の代わりで、あらかじめ決めた応答を返す。',
    source: `${GL} ドライバー（driver）`, sourceUrl: `${GL_URL}driver`,
  },
  {
    id: 'arena-gc-3', genre: 'terms', shelf: 'basic', type: 'choice', terms: ['トレーサビリティ'],
    text: '要件とテストケース、テスト結果とリスクのように、関係する作業成果物どうしをはっきり結び付けておける能力は？',
    choices: ['トレーサビリティマトリクス', 'トレーサビリティ', '監査可能性', 'カバレッジ'], answer: 1,
    explain: 'トレーサビリティがあると、要件のカバー状況や残存リスク、変更の影響を評価しやすくなる。トレーサビリティマトリクスは、2つのものの関係をまとめた2次元の表で、結び付けておける能力そのものではない。',
    source: `${GL} トレーサビリティ`, sourceUrl: `${GL_URL}-53`,
  },
  // ===== mgmt =====
  {
    id: 'arena-gc-5', genre: 'terms', shelf: 'mgmt', type: 'choice', terms: ['テストスケジュール'], group: 'test-schedules',
    text: 'テストの活動やマイルストーンが、いつ始まりいつ終わり、何に依存するかを並べたものは？',
    choices: ['テスト実行スケジュール', 'テスト計画書', 'テストスケジュール', 'テストプロシジャー'], answer: 2,
    explain: 'テストスケジュールは、テストの活動やマイルストーンを、日付と依存関係で示す。テスト実行スケジュールは、テストサイクルの中でテストスイートをいつ流すかの予定で、テストプロセス全体の日程ではない。',
    source: `${GL} テストスケジュール`, sourceUrl: `${GL_URL}test-schedule`,
  },
  // ===== design =====
  {
    id: 'arena-gc-7', genre: 'terms', shelf: 'design', type: 'choice', terms: ['テストサイクル'], group: 'test-run-units',
    text: '特定の1つのリリースに対して、テストプロセスをひと通り実行することを何という？',
    choices: ['テストラン', 'テストサイクル', 'テストセッション', 'テスト実行'], answer: 1,
    explain: 'テストサイクルは、1つのリリースを相手に、テストプロセス全体を実行すること。テストランは、ある版のテスト対象にテストスイートを流すことで、テストプロセス全体を回すことより狭い。',
    source: `${GL} テストサイクル（test cycle）`, sourceUrl: `${GL_URL}test-cycle`,
  },
  // ===== tech =====
  {
    id: 'arena-gc-9', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['セキュリティ監査'], group: 'pentest-family',
    text: 'プロセスとインフラストラクチャの両面から、組織のセキュリティへの取り組みを評価するものは？',
    choices: ['セキュリティ監査', '侵入テスト', 'セキュリティテスト', 'プロセスアセスメント'], answer: 0,
    explain: 'セキュリティ監査は、組織がセキュリティを守るための手順や基盤が適切かを評価する。プロセスアセスメントも組織のプロセスを評価するが、参照モデルに照らしてソフトウェアプロセスの統制の度合いを見るもので、セキュリティやインフラストラクチャに絞った評価ではない。',
    source: `${GL} セキュリティ監査（security audit）`, sourceUrl: `${GL_URL}security-audit`,
  },
  // ===== auto =====
  {
    id: 'arena-gc-10', genre: 'terms', shelf: 'auto', type: 'choice', terms: ['アサーション'], apart: ['arena-tr-7'],
    text: 'テストやコードに書き込んでおく式で、ソフトウェアが正しく動いていれば真、そうでなければ偽になるはずのものは？',
    choices: ['事後条件', 'テストオラクル', '不可分条件', 'アサーション'], answer: 3,
    explain: 'アサーションは、自動テストやテスト対象のコードに書き込み、結果や状態が期待どおりかを確かめるのに使う。テストオラクルは、期待結果を決めるための拠り所（仕様書や人の知識など）で、真偽を返す式そのものではない。',
    source: `${GL} アサーション（assertion）`, sourceUrl: `${GL_URL}assertion`,
  },
];
