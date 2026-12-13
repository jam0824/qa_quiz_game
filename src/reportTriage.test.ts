import { describe, it, expect } from 'vitest';
import DOC from '../docs/report-triage.md?raw';
import { ALL_QUESTIONS } from './pool';
import { ARENA_ONLY_QUESTIONS } from './variants';
import { RETORT_QUESTIONS } from './retorts';

// 問題のまちがいの報告は、クラウドの定期タスクが docs/report-triage.md のとおりに処理する。
// 手順書が見る場所に無い問題へ報告が来ると、「その ID の問題は無い」で ok の印を付けて閉じてしまう（印は付け直せない）。
// 報告できる問題（questionOf で引けるもの）は、どれも手順書に書いた場所のファイルに `id: '<qid>'` の形で1回だけ書いてあること
const raw = (files: Record<string, string>) => Object.entries(files).filter(([f]) => !f.endsWith('.test.ts'));
/** 手順書の「問題のある場所」の表と同じ並び。場所を足したら、ここと表の両方に足す */
const PLACES: Record<string, [string, string][]> = {
  'src/questions-*.ts': raw(import.meta.glob<string>('./questions-*.ts', { query: '?raw', import: 'default', eager: true })),
  'src/terms/*.ts': raw(import.meta.glob<string>('./terms/*.ts', { query: '?raw', import: 'default', eager: true })),
  'src/multi/*.ts': raw(import.meta.glob<string>('./multi/*.ts', { query: '?raw', import: 'default', eager: true })),
  'src/retorts-*.ts': raw(import.meta.glob<string>('./retorts-*.ts', { query: '?raw', import: 'default', eager: true })),
  'src/variants/*.ts': raw(import.meta.glob<string>('./variants/*.ts', { query: '?raw', import: 'default', eager: true })),
};

describe('報告の処理の手順書と問題の場所', () => {
  it('手順書の「問題のある場所」の表が、このテストの場所と同じ', () => {
    const inDoc = [...DOC.matchAll(/^\| `(src\/[^`]+)` \|/gm)].map(m => m[1]);
    expect(inDoc).toEqual(Object.keys(PLACES));
    for (const [p, files] of Object.entries(PLACES)) expect(files.length, p).toBeGreaterThan(0);
  });

  it('報告できる問題は、どれも手順書の場所のファイルに1回だけ書いてある', () => {
    const texts = Object.values(PLACES).flat();
    const missing: string[] = [];
    const twice: string[] = [];
    for (const q of [...ALL_QUESTIONS, ...ARENA_ONLY_QUESTIONS, ...RETORT_QUESTIONS]) {
      const hits = texts.filter(([, t]) => t.includes(`id: '${q.id}'`)).length;
      if (hits === 0) missing.push(q.id);
      if (hits > 1) twice.push(q.id);
    }
    expect(missing).toEqual([]);
    expect(twice).toEqual([]);
  });
});
