import { describe, it, expect } from 'vitest';
import { abbrNotes, ABBREVIATIONS } from './abbr';
import { ALL_QUESTIONS } from './pool';

describe('略語の一覧（問題文の下に出す）', () => {
  it('画面に出ている略語の、正式名を返す', () => {
    expect(abbrNotes('TASを設計中。SUTとの間にファイアウォールがある', 'auto')).toEqual([
      ['TAS', 'テスト自動化ソリューション'],
      ['SUT', 'テスト対象システム'],
    ]);
  });

  it('略語が無ければ、何も返さない', () => {
    expect(abbrNotes('テスト自動化の目的は？', 'auto')).toEqual([]);
  });

  it('言の葉の書庫では、答える前には出さない（略語の意味そのものを問う場所なので）。答えたあとの解説では出す', () => {
    expect(abbrNotes('TAE とは？', 'terms')).toEqual([]);
    expect(abbrNotes('TAE とは？', 'terms', true)).toEqual([['TAE', 'テスト自動化エンジニア']]);
  });

  it('自動化のほか、分野別・アジャイル・AI などの略語も出す', () => {
    expect(abbrNotes('ASIL D の HiL テストで、TA が MBT を使う', 'domain').map(([a]) => a)).toEqual(['ASIL', 'HiL', 'TA', 'MBT']);
  });

  it('長い略語の一部は、短い略語として数えない（CI/CD の CI、CT-TA の TA）', () => {
    expect(abbrNotes('CI/CD のパイプラインで CT-TA の考えを使う', 'auto')).toEqual([['CI/CD', '継続的インテグレーション／継続的デリバリー']]);
  });

  it('正式名がすでに画面に出ているとき（括弧で説明済み・選択肢にある）は出さない', () => {
    expect(abbrNotes('テスト自動化エンジニア（TAE）の役割は？', 'auto')).toEqual([]);
    expect(abbrNotes('TAF の正式名は？ テスト自動化フレームワーク／テスト自動化ファイル', 'auto')).toEqual([]);
  });

  it('英語の語の一部は数えない（gTAA の中の TAA、STATUS の中の TAS）', () => {
    expect(abbrNotes('gTAA のインターフェース。STATUS を見る', 'auto')).toEqual([['gTAA', '汎用テスト自動化アーキテクチャ']]);
  });

  it('長い正式名の一部に短い正式名が入っていても、その略語は出す（gTAA が説明済みでも TAA は出す）', () => {
    expect(abbrNotes('汎用テスト自動化アーキテクチャ（gTAA）をもとに TAA を設計する', 'auto')).toEqual([['TAA', 'テスト自動化アーキテクチャ']]);
  });

  it('自動化の問題に出てくる TAS・TAE・SUT・TAF は、どれも一覧で読める', () => {
    const auto = ALL_QUESTIONS.filter(q => q.genre === 'auto');
    for (const abbr of ['TAS', 'TAE', 'SUT', 'TAF']) {
      expect(ABBREVIATIONS[abbr], abbr).toBeTruthy();
      expect(auto.some(q => abbrNotes(q.text, q.genre).some(([a]) => a === abbr)), abbr).toBe(true);
    }
  });
});
