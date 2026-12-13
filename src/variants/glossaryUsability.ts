// 闘技場の新しい4択：ISTQB 用語集の使用性・分野別の用語を「説明 → 用語」で問う（2026-12-12）
// シラバスが意味を説明している用語はシラバスを、名前を挙げるだけ・出てこない用語は用語集を出典にする。文はどちらも写さず自分の言葉で書く
import type { GlossaryQuestion } from './types';

const TA = 'Advanced Level テストアナリスト（CTAL-TA）v4.0';
const GL = 'ISTQB用語集 v4.8.2';
const GL_URL = 'https://glossary.istqb.org/ja_JP/term/';

export const GLOSSARY_USABILITY: GlossaryQuestion[] = [
  // ===== design（使用性） =====
  {
    id: 'arena-gu-3', genre: 'terms', shelf: 'design', type: 'choice', terms: ['システム使用性尺度（SUS）'],
    text: '10項目の簡単な質問への答えから、使い勝手についての主観的な評価を、全体としての1つの見方にまとめるものは？',
    choices: ['Webサイト解析と測定一覧表（WAMMI）', 'ソフトウェア使用性測定一覧表（SUMI）', 'ヒューリスティック評価', 'システム使用性尺度（SUS）'], answer: 3,
    explain: 'SUSは、10項目の簡単な質問から使用性の主観的な評価を総合する態度尺度。SUMIもアンケートに基づくツールだが、ユーザー体験を測って評価するもので、10項目の尺度とは定められていない。',
    source: `${GL} システム使用性尺度（System Usability Scale）`, sourceUrl: `${GL_URL}system-usability-scale`,
  },
  {
    id: 'arena-gu-4', genre: 'terms', shelf: 'design', type: 'choice', terms: ['ウェブコンテンツのアクセシビリティガイドライン'],
    text: '障がいのある人などがどこまで使えるかを、A・AA・AAAの3つの適合レベルで示すものは？',
    choices: ['Webサイト解析と測定一覧表（WAMMI）', 'ウェブコンテンツのアクセシビリティガイドライン', '米国人障害者法', 'ユーザインターフェースガイドライン'], answer: 1,
    explain: 'WCAGは、ウェブコンテンツのアクセシビリティの程度をA・AA・AAAの3つの適合レベルで示す国際標準。米国人障害者法も障がいのある人の利用にかかわるが、米国の国内標準で、この適合レベルを定めたものではない。',
    source: `${TA} 4.2 使用性テスト（p.42）`,
  },
  {
    id: 'arena-gu-5', genre: 'terms', shelf: 'design', type: 'choice', terms: ['ヒューリスティック評価'], group: 'usability-heuristic',
    text: '使い勝手についての経験則を集めた一式に照らし合わせて、作業成果物を見ていくレビュー技法は？',
    choices: ['シナリオベースドレビュー', 'ヒューリスティック評価', 'パースペクティブベースドリーディング', 'アドホックレビュー'], answer: 1,
    explain: 'ヒューリスティック評価は使用性レビューの技法で、ヒューリスティック（経験則）の一式を基準に評価する。パースペクティブベースドリーディングは、テスト担当者などの立場で、そこから作るはずの成果物を試しに作りつつ読む技法。',
    source: `${GL} ヒューリスティック評価（heuristic evaluation）`, sourceUrl: `${GL_URL}heuristic-evaluation`,
  },
  {
    id: 'arena-gu-6', genre: 'terms', shelf: 'design', type: 'choice', terms: ['ユーザインターフェースガイドライン'], group: 'usability-heuristic',
    text: '組織が作るシステムの外観とふるまいをそろえるために使う、解釈の余地がほとんど無い細かな設計の決まりは？',
    choices: ['ユーザインターフェースガイドライン', 'ヒューリスティック', 'コーディング標準', 'ウェブコンテンツのアクセシビリティガイドライン'], answer: 0,
    explain: 'ユーザインターフェースガイドラインは低位レベルの具体的なルールで、設計者が違っても同じ実装になる。ヒューリスティックも設計の手がかりになるが、目標の達成に役立つ一般的な経験則で、細かなルールではない。',
    source: `${GL} ユーザインターフェースガイドライン（user interface guideline）`, sourceUrl: `${GL_URL}user-interface-guideline`,
  },
  {
    id: 'arena-gu-7', genre: 'terms', shelf: 'design', type: 'choice', terms: ['人間中心設計'],
    text: '使いやすさを高めるため、製品がどう使われるかに重点を置き、人間工学や使用性の知識を当てはめて進める製品づくりの考え方は？',
    choices: ['人間工学テスト', '受け入れテスト駆動開発', '人間中心設計', 'ユーザーベースの品質'], answer: 2,
    explain: '人間中心設計は、使用に重点を置き、人的要因や人間工学の知識を生かして使用性を高める設計のアプローチ。人間工学テストは、製品と入力デバイスが正しい姿勢で適切に使われているかを調べるテスト。',
    source: `${GL} 人間中心設計（human-centered design）`, sourceUrl: `${GL_URL}human-centered-design`,
  },
  {
    id: 'arena-gu-8', genre: 'terms', shelf: 'design', type: 'choice', terms: ['使用性テストスクリプト'],
    text: 'モデレーターが、最初の説明、セッション前後のインタビューの質問、各タスクの進み具合を追うのに使う文書は？',
    choices: ['テストチャーター', '使用性テストスクリプト', 'テストプロシジャー', 'テスト計画書'], answer: 1,
    explain: '使用性テストスクリプトは、ブリーフィングからセッション後のインタビューまでの流れを決めた文書。テストプロシジャーも手順を決めたものだが、テストケースの実行順序と前後の準備・終了の活動で、インタビューの質問は持たない。',
    source: `${GL} 使用性テストスクリプト（usability test script）`, sourceUrl: `${GL_URL}usability-test-script`,
  },
  {
    id: 'arena-gu-11', genre: 'terms', shelf: 'design', type: 'choice', terms: ['インタラクション容易性'], group: 'usability-traits',
    text: '使用性テストで見る点のうち、ある使い方の場面で、利用者が目的の作業を確実かつむだなく、満足して終えられることは？',
    choices: ['ユーザーエクスペリエンス', 'アクセシビリティ', 'インタラクション容易性', '運用操作性'], answer: 2,
    explain: 'インタラクション容易性は、タスクを効果的・効率的・満足に終えられること（用語集の見出しはインタラクション能力）。アクセシビリティは、障がいや文化・言語の壁がある利用者も効果的・効率的に使えること。',
    source: `${TA} 4.2 使用性テスト（p.42）`,
  },
  {
    id: 'arena-gu-12', genre: 'terms', shelf: 'design', type: 'choice', terms: ['ユーザー制御性'], group: 'usability-traits',
    text: '利用者が、ちょうどよいときにシステムの動作に割って入れる度合いは？',
    // 介入可能性（運用者が危害を防ぐために介入できる度合い）は、「利用者」の一語でしか見分けられなかったので選択肢から外した（54回目のプレイテスト）
    choices: ['ユーザーエラー防止性', '干渉のレベル', 'アクセシビリティ', 'ユーザー制御性'], answer: 3,
    explain: 'ユーザー制御性は、利用者が適切なときにシステムの動作へ介入できる度合い。ユーザーエラー防止性は利用者のまちがいを防ぐ度合い、アクセシビリティは障がいなどの有無にかかわらず使える度合いで、動作に割って入ることとは別。',
    source: `${GL} ユーザー制御性`, sourceUrl: `${GL_URL}-119`,
  },
  {
    id: 'arena-gu-14', genre: 'terms', shelf: 'design', type: 'choice', terms: ['形成的評価'],
    text: 'コンポーネントやシステムがまだ設計の途中にある間に、その品質を良くするために行う評価は？',
    choices: ['形成的評価', 'リスクアセスメント', '総括的評価', 'プロセスアセスメント'], answer: 0,
    explain: '形成的評価は、設計中のものの品質を改善するために行う。総括的評価は、設計がほぼ終わったあとに品質についての結論を集めるためのもので、改善を目的にしたものではない。',
    source: `${GL} 形成的評価（formative evaluation）`, sourceUrl: `${GL_URL}formative-evaluation`,
  },

  // ===== domain（分野別） =====
  {
    id: 'arena-gu-18', genre: 'terms', shelf: 'domain', type: 'choice', terms: ['クロスデバイステスト'],
    text: '想定する範囲のさまざまな機器で、コンポーネントやシステムが正しく動くかを判断するテストは？',
    choices: ['デバイスベースドテスト', 'フィールドテスト', 'クロスデバイステスト', 'ユーザーエージェントベースドテスト'], answer: 2,
    explain: 'クロスデバイステストは、対象とする機器の範囲全体で正しく動くかを確かめる。デバイスベースドテストは、テストを実機や仮想の機器の上で動かすやり方を指し、機器の幅広さを問うものではない。',
    source: `${GL} クロスデバイステスト`, sourceUrl: `${GL_URL}-134`,
  },
  {
    id: 'arena-gu-19', genre: 'terms', shelf: 'domain', type: 'choice', terms: ['パーシートテスト'], group: 'gambling-tests',
    text: 'ゲームが正しい計算結果を、画面と、プレイヤーのアカウント、カジノのアカウントへ返すかを確かめるテストは？',
    choices: ['プレイヤー視点のテスト', '標準適合性テスト', 'パーシートテスト', 'マルチプレイヤーテスト'], answer: 2,
    explain: 'パーシートテストは、計算結果が画面と両方のアカウントに正しく返るかを確かめるテストタイプ。プレイヤー視点のテストは、テスト担当者がプレイヤーの立場から満足度を確かめるテスト。',
    source: `${GL} パーシートテスト`, sourceUrl: `${GL_URL}par-sheet-testing`,
  },
  {
    id: 'arena-gu-20', genre: 'terms', shelf: 'domain', type: 'choice', terms: ['マステスト'], group: 'gambling-tests',
    text: '配当表（ペイテーブル）の実装、乱数ジェネレーターの結果、プレイヤーへ戻す計算が正しいかを判断するテストは？',
    choices: ['マステスト', 'マルチプレイヤーテスト', '標準適合性テスト', 'プレイヤー視点のテスト'], answer: 0,
    explain: 'マステストは、ペイテーブルの実装・乱数ジェネレーターの結果・プレイヤーへ戻す計算の正確さを判断するテストタイプ。標準適合性テストは、標準や規則に適合しているかを判定するテスト。',
    source: `${GL} マステスト`, sourceUrl: `${GL_URL}-164`,
  },
  {
    id: 'arena-gu-22', genre: 'terms', shelf: 'domain', type: 'choice', terms: ['独立テストラボ（ITL）'],
    text: 'ソフトやハード、OSなどが、使われる各地域の管轄の規則すべてに合っているかを、テストして認証する組織は？',
    choices: ['独立テストラボ（ITL）', 'リモートテストラボ', '標準適合性テスト', 'ユーザビリティラボ'], answer: 0,
    explain: '独立テストラボは、地域ごとの管轄の規則への準拠をテストし、認証する組織。リモートテストラボは、手元に無い端末やネットワークへ遠隔でつないで試すための施設で、認証のための組織ではない。',
    source: `${GL} 独立テストラボ（ITL）`, sourceUrl: `${GL_URL}independent-test-labitl`,
  },
];
