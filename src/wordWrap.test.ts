import { describe, it, expect } from 'vitest';
import { wrapChunks } from './wordWrap';

// 33回目のプレイテスト：決勝の席の2行の名前が「のんびり検／証」「テストベー／スはどこ」と、言葉の途中で折れていた
describe('名前を折ってよい所', () => {
  it('助詞のあとと、漢字・カタカナ・英字で始まる言葉の前で区切る', () => {
    expect(wrapChunks('自動化すれば全部解決')).toEqual(['自動化すれば', '全部', '解決']);
    expect(wrapChunks('テストはあとでいっか')).toEqual(['テストは', 'あとで', 'いっか']);
    expect(wrapChunks('言葉がそろっていない')).toEqual(['言葉が', 'そろっていない']);
    expect(wrapChunks('実機は使っていません')).toEqual(['実機は', '使っていません']);
    expect(wrapChunks('品質はQAの担当')).toEqual(['品質は', 'QAの', '担当']);
    expect(wrapChunks('テストベースはどこ')).toEqual(['テスト', 'ベースは', 'どこ']);
  });
  it('1字の漢字の接尾語（屋・勢・表）は前の言葉から離さない', () => {
    expect(wrapChunks('リグレッション屋')).toEqual(['リグレッション屋']);
    expect(wrapChunks('探索テスト勢')).toEqual(['探索', 'テスト勢']);
    // 1字だけ次の行に出ないよう、1字のかたまりは前につなげる（「直交表の／姫」）
    expect(wrapChunks('直交表の姫')).toEqual(['直交表の姫']);
  });
  it('つなげると元の名前に戻る', () => {
    for (const n of ['のんびり検証', '静的解析おじさん', 'AIが言うなら正しい', 'テスト太郎']) expect(wrapChunks(n).join('')).toBe(n);
  });
});
