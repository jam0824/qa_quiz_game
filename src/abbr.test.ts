import { describe, it, expect } from 'vitest';
import { abbrNotes, ABBREVIATIONS, withoutAnswerOnly } from './abbr';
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

  it('言の葉の書庫でも、答える前に、選択肢や問う用語に入っていない略語は出す（問題文の TAE が説明なしだった）', () => {
    const text = 'ドライバースクリプトなどからなり、TAEが自動テストを作る足場になるものは？';
    const asked = ['テスト自動化フレームワーク（TAF）', 'テスト自動化アーキテクチャ'];
    expect(abbrNotes(text, 'terms', false, asked)).toEqual([['TAE', 'テスト自動化エンジニア']]);
    // 選択肢や問う用語に入っている略語は、答えを教えてしまうので出さない
    expect(abbrNotes('TAF を使う人は？', 'terms', false, ['テスト自動化フレームワーク（TAF）'])).toEqual([]);
  });

  it('答える前は、正解の選択肢にしか出てこない略語は説明しない（「MC/DC＝改良条件判定カバレッジ」が答えのヒントになっていた）', () => {
    const notes: [string, string][] = [['MC/DC', '改良条件判定カバレッジ'], ['SUT', 'テスト対象システム']];
    const q = { text: 'SUT の判定の中の各条件が、それぞれ単独で判定結果を変えられることを確かめるカバレッジは？', choices: ['MC/DCカバレッジ', 'ステートメントカバレッジ'], answer: 0 };
    expect(withoutAnswerOnly(notes, q)).toEqual([['SUT', 'テスト対象システム']]);
  });

  it('正解の選択肢の略語を伏せるときは、ほかの選択肢にしか出ない略語も伏せる（注の有る無しで答えが分かっていた）', () => {
    const notes: [string, string][] = [['ECU', '電子制御ユニット'], ['HiL', 'Hardware in the Loop'], ['SiL', 'Software in the Loop'], ['MiL', 'Model in the Loop']];
    const q = { text: 'ECU の診断機能を確かめるのが不可能とされる環境は？', choices: ['HiL', 'SiL', 'MiL'], answer: 2 };
    // 問題文の ECU だけ残し、選択肢にしか出ない HiL・SiL・MiL はそろって伏せる
    expect(withoutAnswerOnly(notes, q)).toEqual([['ECU', '電子制御ユニット']]);
  });

  it('まちがいの選択肢にも出てくる略語や、問題文に出てくる略語は説明する', () => {
    const notes: [string, string][] = [['SUT', 'テスト対象システム']];
    expect(withoutAnswerOnly(notes, { text: 'どれ？', choices: ['SUT を見る', 'SUT を見ない'], answer: 0 })).toEqual(notes);
    expect(withoutAnswerOnly(notes, { text: 'SUT は？', choices: ['SUT', 'ほか'], answer: 0 })).toEqual(notes);
  });

  it('自動化のほか、分野別・アジャイル・AI などの略語も出す', () => {
    expect(abbrNotes('ASIL D の HiL テストで、TA が MBT を使う', 'domain').map(([a]) => a)).toEqual(['ASIL', 'HiL', 'TA', 'MBT']);
  });

  it('BDD は「振る舞い駆動開発」と出し、選択肢や問題文に「振る舞い駆動開発」「ビヘイビア駆動開発」のどちらかがあれば出さない（同じ画面で呼び名を2つにしない）', () => {
    expect(abbrNotes('BDD のシナリオを書く', 'agile')).toEqual([['BDD', '振る舞い駆動開発']]);
    expect(abbrNotes('BDD を使う / 振る舞い駆動開発（BDD）', 'agile')).toEqual([]);
    expect(abbrNotes('BDD を使う / ビヘイビア駆動開発', 'agile')).toEqual([]);
  });

  it('20回目のプレイテストで抜けていた略語も出す（DDP・DRE・UAT・SVM・IDE・TP・FN）', () => {
    expect(abbrNotes('DDP と DRE、UAT、SVM、IDE、TP÷(TP＋FN)', 'design').map(([a]) => a)).toEqual(['DDP', 'DRE', 'UAT', 'SVM', 'IDE', 'TP', 'FN']);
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
