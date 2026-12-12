// 闘技場の新しい4択（2回目の束・gb）：ISTQB 用語集にあり、書庫にも章の問題にも出ていない用語を「説明 → 用語」で問う（2026-12-12）
// 出典は用語集。文は定義を写さず自分の言葉で書く
import type { GlossaryQuestion } from './types';

export const GLOSSARY_MORE_2: GlossaryQuestion[] = [
  {
    id: 'arena-gb-1', genre: 'terms', shelf: 'mgmt', type: 'choice', terms: ['プロダクトベースの品質'], group: 'quality-views',
    text: '信頼性や性能などの品質特性を厳密に定め、それをどこまで満たすかで品質を測る見方は？',
    choices: ['製造ベースの品質', 'ユーザーベースの品質', 'プロダクトベースの品質', 'バリューベースの品質'], answer: 2,
    explain: 'プロダクトベースの品質は、厳密に定義した品質特性を満たす度合いで品質を測る。製造ベースの品質は、使うプロセスにもとづき、意図した設計や要件に合っているかで測る見方。',
    source: 'ISTQB用語集 v4.8.2 プロダクトベースの品質', sourceUrl: 'https://glossary.istqb.org/ja_JP/term/-15',
  },
  {
    id: 'arena-gb-2', genre: 'terms', shelf: 'mgmt', type: 'choice', terms: ['能力成熟度モデル統合'],
    text: '計画・エンジニアリング・マネジメントのベストプラクティスを集め、製品を効率よく開発・保守するためのプロセスの要所を示すフレームワークは？',
    choices: ['テスト成熟度モデル統合', 'IDEAL', 'TPI NEXT', '能力成熟度モデル統合'], answer: 3,
    explain: '能力成熟度モデル統合（CMMI）は、製品の開発と保守のプロセスのベストプラクティスをまとめたもの。テスト成熟度モデル統合（TMMi）は、もとはCMMIを補うために作られた、テストプロセス改善のモデル。',
    source: 'ISTQB用語集 v4.8.2 能力成熟度モデル統合（Capability Maturity Model Integration)', sourceUrl: 'https://glossary.istqb.org/ja_JP/term/capability-maturity-model-integration',
  },
];
