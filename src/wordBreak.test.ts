import { describe, it, expect } from 'vitest';
import { breakUnits, breaksMidWord, compoundWords } from './wordBreak';

describe('複合語の切れ目', () => {
  it('カタカナと漢字の複合語を語ごとに分ける', () => {
    expect(compoundWords('プロジェクトマネジメントスキル')).toEqual([['プロジェクト', 'マネジメント', 'スキル']]);
    expect(compoundWords('品質特性')).toEqual([['品質', '特性']]);
  });

  it('ひらがなの前後では分けない（助詞を行の頭に送らない。文節の切れ目は CSS が折る）', () => {
    expect(compoundWords('テストモニタリングとコントロール')).toEqual([['テスト', 'モニタリング'], ['と'], ['コントロール']]);
  });

  it('つなげると元の文に戻る', () => {
    const text = '成果を伝え、決定に責任を持つ力';
    expect(compoundWords(text).flat().join('')).toBe(text);
  });

  it('記号やかっこの前後では分けない', () => {
    expect(compoundWords('[resources]').every(c => c.length === 1)).toBe(true);
    expect(compoundWords('テスト→コード').every(c => c.length === 1)).toBe(true);
  });

  it('辞書に無いカタカナ語は、細切れにされても分けない', () => {
    expect(compoundWords('カバレッジ')).toEqual([['カバレッジ']]);
    expect(compoundWords('ローカライゼーション')).toEqual([['ローカライゼーション']]);
    expect(compoundWords('ファットクライアント')).toEqual([['ファットクライアント']]);
  });

  it('1字の接頭語・接尾語は、前後の語から離さない', () => {
    expect(compoundWords('テスト担当者')).toEqual([['テスト', '担当者']]);
    expect(compoundWords('非機能テストツール')).toEqual([['非機能', 'テスト', 'ツール']]);
  });

  it('1字の接尾語の後ろでは分ける', () => {
    expect(compoundWords('ブラウザ間互換性')).toEqual([['ブラウザ間', '互換性']]);
    expect(compoundWords('分析的テスト戦略')).toEqual([['分析的', 'テスト', '戦略']]);
  });

  it('英字とカタカナの複合語も分ける', () => {
    expect(compoundWords('Webアプリ')).toEqual([['Web', 'アプリ']]);
  });
});

describe('折れない単位', () => {
  it('複合語は語ごと、ひらがなは前の語に付けて分ける', () => {
    expect(breakUnits('テストモニタリングとコントロール')).toEqual(['テスト', 'モニタリングと', 'コントロール']);
    expect(breakUnits('テスト戦略をつくる概念的な知識')).toEqual(['テスト', '戦略をつくる', '概念的な', '知識']);
  });

  it('つなげると元の文に戻る', () => {
    const text = 'NIST AI リスク管理フレームワーク';
    expect(breakUnits(text).join('')).toBe(text);
  });
});

describe('語の途中で折れたか', () => {
  it('単位の中の、漢字・カタカナどうしの間で折れたら、語の途中', () => {
    // 「コンポーネン／トテスト」
    expect(breaksMidWord('コンポーネントテスト', [6])).toBe(true);
    // 「品／質特性」
    expect(breaksMidWord('欠陥の種類や影響した品質特性', [11])).toBe(true);
  });

  it('単位の切れ目で折れたのは、語の途中ではない', () => {
    // 「コンポーネント／テスト」「テスト／モニタリングと／コントロール」
    expect(breaksMidWord('コンポーネントテスト', [7])).toBe(false);
    expect(breaksMidWord('テストモニタリングとコントロール', [3, 10])).toBe(false);
  });

  it('ひらがなの前後で折れたのは、文節の切れ目として許す', () => {
    // 「部品をひとつずつ単独で／確かめる」
    expect(breaksMidWord('部品をひとつずつ単独で確かめる', [11])).toBe(false);
  });

  it('ひらがなの語の途中で折れたのも、語の途中とみなす', () => {
    // 「活用できていな／い人材」（39回目のプレイテストのあと、317幅の組み合わせで字を縮めたときに折れた）
    expect(breaksMidWord('活用できていない人材', [7])).toBe(true);
    // 「活用できていない／人材」は単位の切れ目
    expect(breaksMidWord('活用できていない人材', [8])).toBe(false);
  });

  it('1行に収まっていれば折れていない', () => {
    expect(breaksMidWord('テスト計画', [])).toBe(false);
  });
});
