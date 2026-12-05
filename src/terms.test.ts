import { describe, it, expect } from 'vitest';
import { SHELVES } from './terms';
import { SYLLABUS_LOS } from './syllabus-los';
import type { ShelfId } from './questions';

// 棚ごとの出典にしてよいシラバス（地域の問題と同じ分け方）と、そのページ数
const FL = 'Foundation Level（CTFL）v4.0';
const PAGES: Record<string, number> = { [FL]: 73, ...Object.fromEntries(SYLLABUS_LOS.map(s => [s.name, s.pages])) };
const SYLLABI: Record<ShelfId, string[]> = {
  basic: [FL],
  mgmt: ['Advanced Level テストマネジメント（CTAL-TM）v3.0', 'Expert Level テストマネジメント（CTEL-TM）2011'],
  design: ['Advanced Level テストアナリスト（CTAL-TA）v4.0', 'モデルベースドテスト担当者（CT-MBT）v1.1'],
  tech: ['Advanced Level テクニカルテストアナリスト（CTAL-TTA）v4.0', 'Foundation Level Specialist 性能テスト担当者（CT-PT）2018'],
  auto: ['Advanced Level テスト自動化エンジニア（CTAL-TAE）v2.0', 'テスト自動化戦略スペシャリスト（CT-TAS）v1.0'],
  agile: ['アジャイルテスト担当者（CTFL-AT）2014', 'Advanced Level アジャイルテクニカルテスト担当者（CTAL-ATT）v1.1', '大規模アジャイルテストのリーダーシップ（CT-ATLaS）v2.0'],
  ai: ['AIテスティング（CT-AI）v1.0', '生成AIを使用したテスト（CT-GenAI）v1.0'],
  domain: ['モバイルアプリケーションテスト担当者（CT-MAT）2019', '自動車ソフトウェアテスト担当者（CT-AuT）v2.1.1', 'ゲームテスト（CT-GaMe）v1.0.1'],
};

describe('言の葉の書庫の棚', () => {
  it('棚は8つで、世界地図の分野の地域と同じ並び', () => {
    expect(SHELVES.map(s => s.shelf)).toEqual(['basic', 'mgmt', 'design', 'tech', 'auto', 'agile', 'ai', 'domain']);
  });

  for (const shelf of SHELVES) {
    const syllabi = SYLLABI[shelf.shelf];
    const keywords = new Set(shelf.keywords.flatMap(k => k.terms));
    const skipped = new Set(shelf.skipped.map(s => s.term));

    describe(`${shelf.shelf} の棚`, () => {
      it('棚のどのシラバスからも、章の頭のキーワードを集めている', () => {
        for (const name of syllabi) expect(shelf.keywords.some(k => k.syllabus === name), name).toBe(true);
        for (const k of shelf.keywords) {
          expect(syllabi, `${k.chapter} のシラバスがこの棚のものでない：${k.syllabus}`).toContain(k.syllabus);
          expect(k.terms.length, `${k.syllabus} ${k.chapter}`).toBeGreaterThan(0);
          expect(k.page, `${k.syllabus} ${k.chapter}`).toBeGreaterThanOrEqual(1);
          expect(k.page, `${k.syllabus} ${k.chapter}`).toBeLessThanOrEqual(PAGES[k.syllabus]);
        }
      });

      it('問題にしなかったキーワードは、理由つきで、全体の4分の1まで', () => {
        for (const s of shelf.skipped) {
          expect(keywords.has(s.term), `キーワードに無い：${s.term}`).toBe(true);
          expect(s.reason, s.term).not.toBe('');
        }
        expect(skipped.size * 4).toBeLessThanOrEqual(keywords.size);
      });

      it('問題にしたキーワードは、どれも1問以上で問われている', () => {
        const asked = new Set(shelf.questions.flatMap(q => q.terms ?? []));
        const missing = [...keywords].filter(t => !skipped.has(t) && !asked.has(t));
        expect(missing).toEqual([]);
      });

      it('問題は書庫のジャンルとこの棚のもので、問うキーワードがこの棚にある', () => {
        expect(shelf.questions.length).toBeGreaterThan(0);
        for (const q of shelf.questions) {
          expect(q.genre, q.id).toBe('terms');
          expect(q.shelf, q.id).toBe(shelf.shelf);
          expect(q.id, q.id).toMatch(new RegExp(`^term-${shelf.shelf}-\\d+$`));
          expect(q.terms?.length, q.id).toBeGreaterThan(0);
          for (const t of q.terms!) expect(keywords.has(t), `${q.id} の「${t}」がこの棚のキーワードに無い`).toBe(true);
        }
      });

      it('出典は棚のシラバスの節・見出し・ページで、ページはそのシラバスの範囲内', () => {
        for (const q of shelf.questions) {
          const name = syllabi.find(n => q.source.startsWith(`${n} `));
          expect(name, `${q.id} の出典がこの棚のシラバスでない：${q.source}`).toBeDefined();
          const m = q.source.slice(name!.length + 1).match(/^\S+ .+（p\.(\d+)(?:〜(\d+))?）$/);
          expect(m, `${q.id} の出典に節・見出し・ページが無い：${q.source}`).not.toBeNull();
          const [from, to] = [Number(m![1]), Number(m![2] ?? m![1])];
          expect(from, q.id).toBeGreaterThanOrEqual(1);
          expect(to, q.id).toBeGreaterThanOrEqual(from);
          expect(to, q.id).toBeLessThanOrEqual(PAGES[name!]);
        }
      });

      it('組み合わせの左はキーワード、4択の正解の位置は1か所にかたよらない', () => {
        for (const q of shelf.questions) {
          if (q.type === 'match') for (const [l] of q.pairs) expect(q.terms, `${q.id} の左「${l}」`).toContain(l);
        }
        const answers = shelf.questions.flatMap(q => (q.type === 'choice' && q.choices[0] !== '○' ? [q.answer] : []));
        if (answers.length >= 8) {
          const most = Math.max(...[0, 1, 2, 3].map(i => answers.filter(a => a === i).length));
          expect(most / answers.length).toBeLessThanOrEqual(0.4);
        }
      });
    });
  }
});
