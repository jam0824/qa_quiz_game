import { describe, it, expect } from 'vitest';
import { ALL_QUESTIONS } from './pool';
import { SYLLABUS_LOS } from './syllabus-los';
import { syllabusPdf } from './syllabusPdf';

describe('出典のシラバスのPDF', () => {
  it('どの問題の出典からも、JSTQB のサイトにあるシラバスのPDFへたどれる', () => {
    const missing = ALL_QUESTIONS.filter(q => !syllabusPdf(q.source)).map(q => `${q.id} ${q.source}`);
    expect(missing).toEqual([]);
    for (const q of ALL_QUESTIONS) expect(syllabusPdf(q.source), q.id).toMatch(/^https:\/\/www\.jstqb\.jp\/.+\.pdf$/);
  });

  it('シラバスごとに別のPDFを指す（16種類のシラバスとFL）', () => {
    const urls = new Set([...SYLLABUS_LOS.map(s => syllabusPdf(`${s.name} 1.1 見出し（p.1）`)), syllabusPdf('Foundation Level（CTFL）v4.0 1.1 見出し（p.1）')]);
    expect(urls.size).toBe(SYLLABUS_LOS.length + 1);
  });

  it('出典のシラバス名の版に合ったPDFを指す', () => {
    expect(syllabusPdf('Advanced Level テストマネジメント（CTAL-TM）v3.0 1.3.4 見出し（p.32）')).toContain('Advanced_TM_VersionV3.0');
    expect(syllabusPdf('Advanced Level テスト自動化エンジニア（CTAL-TAE）v2.0 1.1.1 見出し（p.15）')).toContain('Advanced_TAE_VersionV2.0');
  });

  it('知らないシラバスの出典では、リンクを作らない', () => {
    expect(syllabusPdf('どこにも無いシラバス 1.1 見出し（p.1）')).toBeUndefined();
  });
});
