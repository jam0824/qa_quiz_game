// 闘技場の新しい4択（2回目の束・gt）：ISTQB 用語集にあり、書庫には無いが問題文・選択肢・解説に出てくる用語を「説明 → 用語」で問う（2026-12-12）
// 文はシラバスや用語集を写さず自分の言葉で書く
import type { GlossaryQuestion } from './types';

export const GLOSSARY_MORE_5: GlossaryQuestion[] = [
  {
    id: 'arena-gt-1', genre: 'terms', shelf: 'basic', type: 'choice', terms: ['テスト実行スケジュール'],
    text: '1つのテストサイクルの中で、どのテストスイートをどんな順番で流すかを決めたものは？',
    choices: ['テストスケジュール', 'テストプロシジャー', 'テスト実行スケジュール', 'テストハーネス'], answer: 2,
    explain: 'テスト実行スケジュールは、テストスイートを実行の順番に並べて配置したもの。テストプロシジャーが決めるのは、1つ1つのテストケースを実行する順序のほう。',
    source: `Foundation Level（CTFL）v4.0 5.1.5 テストケースの優先順位付け（p.51）`,
  },
  {
    id: 'arena-gt-2', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['攻撃ベクトル'],
    text: '悪意のある者が、システムに不正にアクセスするために使う経路や手口は？',
    choices: ['セキュリティ攻撃', '攻撃ベクトル', '脆弱性', 'セキュリティリスク'], answer: 1,
    explain: '攻撃ベクトルは、攻撃者がシステムへ入るのに使う経路や手段。セキュリティ攻撃は、不正なアクセスを成功させようとする試みそのもので、そのために使う経路や手段ではない。',
    source: `ISTQB用語集 v4.8.2 攻撃ベクトル（attack vector）`,
    sourceUrl: 'https://glossary.istqb.org/ja_JP/term/attack-vector',
  },
];
