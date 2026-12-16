import { describe, it, expect } from 'vitest';
import { abbrNotes, ABBREVIATIONS, withoutAnswerOnly, askedOf } from './abbr';
import { ALL_QUESTIONS } from './pool';
import { GLOSSARY } from './glossary';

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

  // 47回目のプレイテスト：書庫で、問題文の SUT・選択肢の文の中の TAS・ASIL・MISRA-C・LLM まで伏せていて、読めなかった
  it('書庫で答える前に伏せるのは、用語の選択肢がその略語そのもののときと、一部の用語の選択肢にだけ出るときだけ', () => {
    // 選択肢が文なら、その中の略語は説明する
    const sut = { text: 'SUTの「テスト可能性」とは？', choices: ['テストケースが多いこと', 'テストを支えるインターフェースをSUTが備えていること'], terms: ['テスト可能性'] };
    expect(abbrNotes(`${sut.text} / ${sut.choices.join(' / ')}`, 'terms', false, askedOf({ type: 'choice', ...sut }), sut.text)).toEqual([['SUT', 'テスト対象システム']]);
    const table = { text: 'ISO 26262 に出てくる「手法テーブル」とは？', choices: ['ASILごとの推奨手法を示す表', 'MISRA-Cのルールを集めた表'], terms: ['手法テーブル'] };
    expect(abbrNotes(`${table.text} / ${table.choices.join(' / ')}`, 'terms', false, askedOf({ type: 'choice', ...table }), table.text).map(([a]) => a)).toEqual(['ASIL', 'MISRA-C']);
    // 問題文にも出てくる略語は、用語の選択肢の一部に入っていても説明する（LLM＝大規模言語モデル は、どれが答えかを教えない）
    const llm = { text: 'テスト担当者が LLM とじかにやりとりできる会話型のインターフェースは？', choices: ['LLM 搭載エージェント', 'RAG', 'AI チャットボット'], terms: ['AI チャットボット'] };
    expect(abbrNotes(`${llm.text} / ${llm.choices.join(' / ')}`, 'terms', false, askedOf({ type: 'choice', ...llm }), llm.text)).toEqual([['LLM', '大規模言語モデル']]);
    // 用語の選択肢の一部にだけ出る略語（MBT モデル）は、どれが答えかの手がかりになるので伏せる
    const mbt = { text: 'テストケースを導き出すために作る作業成果物は？', choices: ['MBT モデル', 'テストチャーター'], terms: ['MBT モデル'] };
    expect(abbrNotes(`${mbt.text} / ${mbt.choices.join(' / ')}`, 'terms', false, askedOf({ type: 'choice', ...mbt }), mbt.text)).toEqual([]);
  });

  // 50回目のプレイテスト：まちがいの選択肢の「RACI マトリクス」「LLMOps」に、答える前の注が無かった
  it('用語の選択肢の一部にだけ出る略語でも、正式名が問題文と重ならなければ答える前に説明する', () => {
    const raci = { text: 'テスト組織のミッションとゴールを、測定できる形で書いた文書は？', choices: ['テスト戦略', 'RACI マトリクス', 'テストポリシー'], terms: ['テストポリシー'] };
    expect(abbrNotes(`${raci.text} / ${raci.choices.join(' / ')}`, 'terms', false, askedOf({ type: 'choice', ...raci }), raci.text, 'テストポリシー').map(([a]) => a)).toEqual(['RACI']);
    const ops = { text: 'LLM をテストプロセスに組み込むためのしくみは？', choices: ['LLMOps', 'ベクトルデータベース', 'テストインフラストラクチャ'], terms: ['テストインフラストラクチャ'] };
    expect(abbrNotes(`${ops.text} / ${ops.choices.join(' / ')}`, 'terms', false, askedOf({ type: 'choice', ...ops }), ops.text, 'テストインフラストラクチャ').map(([a]) => a)).toEqual(['LLM', 'LLMOps']);
    // 正解が略語なら、選択肢の略語はそろって伏せる（正式名で答えが分かる。注の有る無しで正解が透けないよう、まちがいの側も伏せる）
    const cat = { text: '知られている攻撃の手口を集めたカタログは？', choices: ['CVE', 'CAPEC', 'CVSS'], terms: ['CAPEC'] };
    expect(abbrNotes(`${cat.text} / ${cat.choices.join(' / ')}`, 'terms', false, askedOf({ type: 'choice', ...cat }), cat.text, 'CAPEC')).toEqual([]);
    // 問題文で聞いている略語（「CWE」の説明は？）は、正解が文でも伏せる
    const cwe = { text: '「CWE」の説明として正しいのは？', choices: ['公開された脆弱性を一つずつ記録するカタログ', '起きがちな弱点の種類の一覧'], terms: ['CWE'] };
    expect(abbrNotes(`${cwe.text} / ${cwe.choices.join(' / ')}`, 'terms', false, askedOf({ type: 'choice', ...cwe }), cwe.text, cwe.choices[1])).toEqual([]);
    // 選択肢の略語を1つでも伏せたら、ほかの選択肢の略語もそろって伏せる（MBT だけ注が無いと、MBT モデルが正解だと分かる）
    const mix = { text: 'テストケースを導き出すために作る作業成果物は？', choices: ['MBT モデル', 'RACI マトリクス', 'テストチャーター'], terms: ['MBT モデル'] };
    expect(abbrNotes(`${mix.text} / ${mix.choices.join(' / ')}`, 'terms', false, askedOf({ type: 'choice', ...mix }), mix.text, 'MBT モデル')).toEqual([]);
  });

  // 50回目のプレイテスト：答えたあとも、TAF・TAA に注が無かった（正式名が別の所に出ているので説明済みと数えていた）
  it('答えたあとは、正式名がかっこで並んでいなければ、ほかの所に出ていても説明する', () => {
    expect(abbrNotes('テスト自動化フレームワーク / テストランナーとも呼ばれ、TAFに含まれる', 'terms', true).map(([a]) => a)).toEqual(['TAF']);
    expect(abbrNotes('テスト自動化フレームワーク（TAF） / TAFに含まれる', 'terms', true)).toEqual([]);
    // 答える前は、これまでどおり正式名が出ていれば説明しない（正式名が選択肢＝答えになっていることがある）
    expect(abbrNotes('テスト自動化フレームワーク / TAFに含まれる', 'auto', false)).toEqual([]);
  });

  it('答える前は、正解の選択肢にしか出てこない略語は説明しない（「MC/DC＝改良条件判定カバレッジ」が答えのヒントになっていた）', () => {
    const notes: [string, string][] = [['MC/DC', '改良条件判定カバレッジ'], ['SUT', 'テスト対象システム']];
    const q = { text: 'SUT の判定の中の各条件が、それぞれ単独で判定結果を変えられることを確かめるカバレッジは？', choices: ['MC/DCカバレッジ', 'ステートメントカバレッジ'], answer: 0 };
    expect(withoutAnswerOnly(notes, q)).toEqual([['SUT', 'テスト対象システム']]);
  });

  it('正解の選択肢の略語を伏せるときは、ほかの選択肢にしか出ない略語も伏せる（注の有る無しで答えが分かっていた）', () => {
    const notes: [string, string][] = [['MC/DC', '改良条件判定カバレッジ'], ['SUT', 'テスト対象システム'], ['DC', '判定カバレッジ']];
    const q = { text: 'SUT の判定の中の各条件が、それぞれ単独で判定結果を変えられることを確かめるカバレッジは？', choices: ['MC/DCカバレッジ', 'DCカバレッジ'], answer: 0 };
    expect(withoutAnswerOnly(notes, q)).toEqual([['SUT', 'テスト対象システム']]);
  });

  // 30回目のプレイテスト：「価値主導型の組織での、組織的なテスト戦略の作り方は？」の選択肢の CoP（正解）・DoD に注が無く、不慣れには読めなかった。
  // 正式名が問題文の言い回しと重ならなければ、注は答えのヒントにならないので、選択肢の略語もそろって説明する
  // 33回目のプレイテスト：「TASの欠陥か、目に見えない不一致」「少ない種類のMRで…」のように、正解が文のときも注を伏せていて、答える前に読めなかった
  it('正解の選択肢が用語でなく文なら、略語の注は答えのヒントにならないので説明する', () => {
    const notes: [string, string][] = [['SUT', 'テスト対象システム'], ['TAS', 'テスト自動化ソリューション']];
    const q = { text: '故障したテストを調べると、SUTの実際の結果は期待結果と一致していた。故障の原因として考えられるのは？', choices: ['TASの欠陥か、目に見えない不一致', 'SUTに残っている未知の欠陥'], answer: 0 };
    expect(withoutAnswerOnly(notes, q)).toEqual(notes);
  });
  // 50回目のプレイテスト：「IDEAL モデルで『診断』の次に来る段階は？」の注「IDEAL＝開始・診断・確立・行動・学習」に、答えの順番がそのまま書いてあった
  it('注の正式名に正解の言葉が入っていれば、答える前は伏せる', () => {
    const notes: [string, string][] = [['IDEAL', '開始・診断・確立・行動・学習']];
    const q = { text: 'テストプロセス改善の IDEAL モデルで、「診断」の次に来る段階は？', choices: ['行動', '学習', '確立', '開始'], answer: 2 };
    expect(withoutAnswerOnly(notes, q)).toEqual([]);
  });
  // 選択肢に段階の中身を添えた形（「確立（改善の計画を立て、…）」）では、正解にひらがなが入り、注が伏せられずに順番が読めた
  it('正解が「用語（説明）」の形でも、注の正式名に括弧の前の用語が入っていれば伏せる', () => {
    const notes: [string, string][] = [['IDEAL', '開始・診断・確立・行動・学習']];
    const q = { text: 'テストプロセス改善の IDEAL モデルで、「診断」（今のプロセスを評価し、改善できる所を見つける）の次に来る段階は？', choices: ['行動（計画を実装し、改善を展開する）', '学習（得られた利益を確かめて学ぶ）', '確立（改善の計画を立て、優先度を付ける）', '開始（改善の目的と範囲を合意する）'], answer: 2 };
    expect(withoutAnswerOnly(notes, q)).toEqual([]);
  });
  it('括弧の前の用語が、正式名の熟語の一部（評価 と 重要業績評価指標）なら、注は伏せない', () => {
    const notes: [string, string][] = [['KPI', '重要業績評価指標']];
    const q = { text: 'MBT を組織に導入する段階で、「試用」（KPI を決め、パイロットで改善を測る）の直前に来るのは？', choices: ['興味（MBT の考え方を詳しく学ぶ）', '評価（自分たちのプロジェクトに合うか分析する）', '採用（スキルと働き方を組織に根付かせる）'], answer: 1 };
    expect(withoutAnswerOnly(notes, q)).toEqual(notes);
  });

  it('斜線で並べた略語（LLM/SLM）も説明し、MSE・XP にも注がある', () => {
    expect(abbrNotes('LLM/SLM を評価するベンチマーク', 'ai').map(n => n[0])).toEqual(['LLM', 'SLM']);
    expect(abbrNotes('CI/CD のパイプライン', 'auto').map(n => n[0])).toEqual(['CI/CD']);
    expect(ABBREVIATIONS.MSE).toBeTruthy();
    expect(ABBREVIATIONS.XP).toBeTruthy();
    expect(abbrNotes('XPath で要素を探す', 'auto')).toEqual([]);
  });

  it('正解の略語の正式名が問題文の言い回しと重ならなければ、選択肢の略語もそろって説明する', () => {
    const notes: [string, string][] = [['CoP', 'プラクティスコミュニティ'], ['DoD', '完了の定義']];
    const q = { text: '価値主導型の組織での、組織的なテスト戦略の作り方として正しいものはどれ？', choices: ['CoPの関係者が起案し、更新し続ける', 'テスト部門が詳細に定め、各チームに配る', 'DoDとは別の文書として固定しておく'], answer: 0 };
    expect(withoutAnswerOnly(notes, q)).toEqual(notes);
    // HiL・SiL・MiL も、そろって説明する（どれかだけ注が無いことはない）
    const ecu: [string, string][] = [['ECU', '電子制御ユニット'], ['HiL', 'Hardware in the Loop'], ['SiL', 'Software in the Loop'], ['MiL', 'Model in the Loop']];
    expect(withoutAnswerOnly(ecu, { text: 'ECU の診断機能を確かめるのが不可能とされる環境は？', choices: ['HiL', 'SiL', 'MiL'], answer: 2 })).toEqual(ecu);
  });

  // 30回目のプレイテスト：書庫の組み合わせ問題「テスト自動化フレームワークまわりの用語と…」で、説明の側の TAS・TAF に注が無かった
  it('書庫の組み合わせ問題で伏せるのは、左の列で問う用語にかかわる略語だけ', () => {
    const q = { type: 'match' as const, terms: ['テスト自動化フレームワーク', 'テストハーネス'], pairs: [['テスト自動化フレームワーク', 'TASの土台'], ['テストハーネス', 'テストランナーとも呼ばれ、TAFに含まれる']] as [string, string][] };
    const asked = askedOf(q);
    // TAS は説明する。TAF の正式名は問う用語そのものなので伏せる
    expect(abbrNotes('テスト自動化フレームワークまわりの用語と… / TASの土台 / TAFに含まれる', 'terms', false, asked)).toEqual([['TAS', 'テスト自動化ソリューション']]);
    // 4択では、これまでどおり選択肢も問う用語として扱う
    expect(askedOf({ type: 'choice', choices: ['TAF', 'TAS'], terms: [] })).toEqual(['TAF', 'TAS']);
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

// 47回目のプレイテスト：MISRA-C・CTEL-TM など、一覧に無い略語が説明なしで出ていた
describe('問題に出てくる略語', () => {
  /**
   * 一覧に入れない語：ふだんの IT で通じる略語、製品・団体・規格の名前、問題の中で文字ごとに説明する語呂合わせ、コードの名前
   */
  const EXEMPT = new Set([
    'AI', 'API', 'UI', 'UX', 'UI/UX', 'OS', 'GUI', 'CPU', 'GPU', 'RAM', 'ID', 'PC', 'IT', 'URL', 'HTML', 'CSS', 'HTTP', 'HTTPS', 'XML', 'PDF', 'IP', 'IoT', 'GPS', 'SMS', 'BGM', 'EC', 'B2B', 'EU', 'UTF', 'SaaS', 'DevOps', 'JavaScript', 'XPath', 'JUnit', 'TensorFlow', 'PyTorch', 'NVIDIA', 'ImageNet', 'BERT', 'GPT', 'COVID-19', 'FaceID', 'MLCommons', 'DAWNBench', 'DeepXplore', 'VFX', 'UV',
    'ON', 'OFF', 'AND', 'OR', 'IF', 'ELSE', 'WHILE', 'FOR', 'IN', 'OUT', 'NEXT', 'MUST', 'SHOULD', 'CASE', 'ToDo',
    'ISO', 'IEC', 'IEEE', 'ISO/IEC', 'ISO/IEC/IEEE', 'ISTQB', 'JSTQB', 'TC-12', 'MCD-3', 'SOVD', 'SPICE',
    // 通信のプロトコルの名前（性能テストで、使うプロトコルを並べる問題）
    'REST', 'RESTful', 'SOAP', 'SMTP', 'IMAP', 'FTP', 'LDAP', 'ODBC', 'JDBC', 'ICA', 'OSI', 'WebSocket',
    'IDEAL', 'INVEST', 'SMART', 'FIRST', 'SOLID', 'SFiDPOT', 'SLICED', 'UP', 'FUN',
    'CreateUser', 'InsertUserRecord', 'PostUserRequest', 'SubmitUserForm',
  ]);
  const TOKEN = /(?<![A-Za-z\-])[A-Z][A-Za-z0-9]*[A-Z][A-Za-z0-9/\-]*(?![A-Za-z])/g;
  const shown = (q: (typeof ALL_QUESTIONS)[number]) => [q.text, ...(q.type === 'order' ? q.items : q.type === 'match' ? q.pairs.flat() : q.choices), q.explain].join(' / ');
  /** 問題の中で正式名を添えてある：「因果ループ図（CLD）」「PDCA（計画・実行・評価・改善）」 */
  const spelled = (t: string, s: string) => [`（${t}`, `(${t}`, `${t}（`, `${t}(`, `${t} (`].some(x => s.includes(x));

  it('一覧か用語の辞書にあるか、問題の中で正式名を添えてあるか、ふだん使いの語や名前として外してある', () => {
    const missing = new Set<string>();
    for (const q of ALL_QUESTIONS) {
      const s = shown(q);
      for (const m of s.matchAll(TOKEN)) {
        const whole = m[0].replace(/[-/]+$/, '');
        const parts = whole in ABBREVIATIONS || EXEMPT.has(whole) ? [whole] : whole.split('/');
        for (const p of parts) {
          // 番号つき（BP4）は番号を外して見る
          const t = p in ABBREVIATIONS || EXEMPT.has(p) ? p : p.replace(/-?\d+$/, '');
          if (t.length < 2 || t in ABBREVIATIONS || t in GLOSSARY || EXEMPT.has(t) || spelled(t, s)) continue;
          missing.add(`${t}（${q.id}）`);
        }
      }
    }
    expect([...missing]).toEqual([]);
  });
});

// 48回目のプレイテスト：用語の辞書にある略語（AUC・RACI・FIU・IDEAL）は、問題文の中で触ったときしか意味が出ず、選択肢にだけあると答える前に読めなかった
describe('用語の辞書にある略語も、問題文の下の注に出す', () => {
  it('辞書にある略語（英大文字2つ以上）は、辞書の意味で注に出す', () => {
    expect(abbrNotes('AUC と RACI と IDEAL', 'ai').map(([a]) => a)).toEqual(['AUC', 'RACI', 'IDEAL']);
    expect(abbrNotes('AUC を見る', 'ai')[0][1]).toContain('見分け');
  });

  it('略語でない辞書の用語（テストベースなど）は注に出さない', () => {
    expect(abbrNotes('テストベースを読む', 'basic')).toEqual([]);
  });
});
