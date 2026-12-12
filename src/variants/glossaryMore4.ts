// 闘技場の新しい4択（2回目の束・ge）：ISTQB 用語集にあり、書庫には無いが章の問題の答えになっている用語を「説明 → 用語」で問う（2026-12-12）
// 章の問題とは別の知識（定義の言い分け）を聞く。文は用語集・シラバスを写さず自分の言葉で書き、表記はゲームのシラバス（CTAL-TA の「合成データ」など）に合わせる
import type { GlossaryQuestion } from './types';

const TA = 'Advanced Level テストアナリスト（CTAL-TA）v4.0';
const GL = 'ISTQB用語集 v4.8.2';
const GL_URL = 'https://glossary.istqb.org/ja_JP/term/';

export const GLOSSARY_MORE_4: GlossaryQuestion[] = [
  // ===== basic =====
  {
    id: 'arena-ge-1', genre: 'terms', shelf: 'basic', type: 'choice', terms: ['優先度'], group: 'severity-priority',
    text: '欠陥ごとに、ビジネス上の事情から割り当てるレベルは？',
    choices: ['重要度', 'リスクレベル', 'リスク可能性', '優先度'], answer: 3,
    explain: '優先度は、欠陥などのアイテムにビジネス上の事情から割り当てるレベルで、どれから直すかを決めるのに使う。重要度は、欠陥がステークホルダーの利益や要件に与える影響の度合いを表す。',
    source: `${GL} 優先度（priority）`, sourceUrl: `${GL_URL}priority`,
  },
  {
    id: 'arena-ge-2', genre: 'terms', shelf: 'basic', type: 'choice', terms: ['重要度'], group: 'severity-priority',
    text: '欠陥が、システムの開発や運用にどれほど響くかを表す度合いは？',
    choices: ['リスクレベル', '重要度', '優先度', 'リスク可能性'], answer: 1,
    explain: '重要度は、欠陥がシステムの開発や運用に与える影響の度合い。優先度は、欠陥などにビジネス上の事情から割り当てるレベルで、影響の大きさそのものを表すものではない。',
    source: `${GL} 重要度（severity）`, sourceUrl: `${GL_URL}severity`,
  },

  // ===== tech =====
  {
    id: 'arena-ge-3', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['匿名化'], group: 'test-data-privacy',
    text: '元に戻せないやり方でデータを消したり書きかえたりして、だれのデータか分からなくするプロセスは？',
    choices: ['仮名化', 'データの最小化', '匿名化', '暗号化'], answer: 2,
    explain: '匿名化は、個人を特定できないようにデータを削除・変更する、元に戻せないプロセス。仮名化も個人を特定できなくするが、識別子を人工的なデータに置き換えるもので、元に戻せる。',
    source: `${GL} 匿名化`, sourceUrl: `${GL_URL}-152`,
  },
  {
    id: 'arena-ge-4', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['故障モード'],
    text: '実行の打ち切り、誤った出力、遅い動作のように、システムの不調がどんな形で表に出るかを表す言葉は？',
    choices: ['エラー', '故障率', '故障モード', '欠陥分類法'], answer: 2,
    explain: '故障モードは、故障が物理的・機能的にどんな形で現れるかを表す。エラーは、欠陥を引き起こす人間の行為で、誤った出力のような現れ方を指す言葉ではない。',
    source: `${GL} 故障モード（failure mode）`, sourceUrl: `${GL_URL}failure-mode`,
  },

  // ===== design =====
  {
    id: 'arena-ge-5', genre: 'terms', shelf: 'design', type: 'choice', terms: ['合成データ'], group: 'test-data-privacy',
    text: '実際の利用で出るデータのパターンや分布を映しつつ、値のばらつきを思いどおりに変えられるテストデータは？',
    choices: ['合成データ', '本番データ', '匿名化データ', '仮名化データ'], answer: 0,
    explain: '合成データは作って用意するので、ばらつきをコントロールできるが、実世界のデータでしか起きない欠陥を見落とすことがある。本番データは実世界を映すが、ばらつきに乏しいことがある。',
    source: `${TA} 1.3.5 テストデータ要件（p.20）`,
  },
];
