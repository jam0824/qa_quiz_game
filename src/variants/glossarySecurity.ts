// 闘技場の新しい4択：ISTQB 用語集のセキュリティの用語（ゲームの17シラバスには出てこないもの）を「説明 → 用語」で問う（2026-12-12）
// 出典は用語集。定義を写さず、自分の言葉で並びも変えて書く
import type { GlossaryQuestion } from './types';

const GL = 'ISTQB用語集 v4.8.2';
const GL_URL = 'https://glossary.istqb.org/ja_JP/term/';

export const GLOSSARY_SECURITY: GlossaryQuestion[] = [
  {
    id: 'arena-gs-1', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['アカウントハーベスティング'],
    text: '利用者のログイン用の情報を、当たるまで何度も試して手に入れ、のちの攻撃に役立てようとするやり方は？',
    choices: ['フィッシング', 'アカウントハーベスティング', '偵察', 'ソーシャルエンジニアリング'], answer: 1,
    explain: 'アカウントハーベスティングは、試行錯誤を繰り返してユーザーアカウントの情報を手に入れる。フィッシングは、信頼される相手になりすました電子的なやり取りで情報を取る試みで、試して当てていくものではない。',
    source: `${GL} アカウントハーベスティング`, sourceUrl: `${GL_URL}account-harvesting`,
  },
  {
    id: 'arena-gs-2', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['コンピュータフォレンジクス'], group: 'pentest-family',
    text: '攻撃を受けたあとで、その攻撃がどう成功したのかを突き止め、出た被害を見積もる作業は？',
    choices: ['セキュリティ監査', '偵察', 'システムハードニング', 'コンピュータフォレンジクス'], answer: 3,
    explain: 'コンピュータフォレンジクスは、攻撃がどう成功したかを調べ、出た被害を評価する。偵察は、攻撃の前に、役立つ情報を得るため標的の領域を探ることで、起きた攻撃の被害を調べる作業ではない。',
    source: `${GL} コンピュータフォレンジクス（computer forensics）`, sourceUrl: `${GL_URL}computer-forensics`,
  },
  {
    id: 'arena-gs-3', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['システムハードニング'], group: 'pentest-family',
    text: '脆弱性を一段ずつ減らしていくために、セキュリティポリシーを当てはめ、防御を何層にも重ねるプロセスは？',
    choices: ['システムハードニング', '侵入テスト', 'セキュリティ監査', 'マルウェアスキャニング'], answer: 0,
    explain: 'システムハードニングは、ポリシーと多層防御で脆弱性を段階的に減らす。侵入テストは、攻撃者をまねて弱点や脆弱性を評価するテストで、脆弱性を減らしていくプロセスではない。',
    source: `${GL} システムハードニング`, sourceUrl: `${GL_URL}system-hardening`,
  },
  {
    id: 'arena-gs-5', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['ソーシャルエンジニアリング'],
    text: 'だまして聞き出すことで、パスワードなど攻撃に使える情報を手に入れようとする試みは？',
    choices: ['ソーシャルエンジニアリング', 'アカウントハーベスティング', 'パスワードクラック', '偵察'], answer: 0,
    explain: 'ソーシャルエンジニアリングは、攻撃に使える情報を詐取する試み。パスワードクラックは、システムに保存された、または送信中の秘密のパスワードを復元する攻撃方法で、だまして聞き出すものではない。',
    source: `${GL} ソーシャルエンジニアリング（social engineering）`, sourceUrl: `${GL_URL}social-engineering`,
  },
  {
    id: 'arena-gs-6', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['ソルト付与'],
    text: 'パスワードなどをハッシュにかける前に、ランダムなデータを混ぜ込んでおく暗号の技法は？',
    choices: ['暗号化', 'データ難読化', '匿名化', 'ソルト付与'], answer: 3,
    explain: 'ソルト付与は、混ぜたデータ（ソルト）ごとハッシュ処理する。暗号化は、認可されたものだけが復号キーなどで元の情報を読めるように情報をエンコードするプロセスで、ハッシュの前にデータを混ぜる技法ではない。',
    source: `${GL} ソルト付与（salting）`, sourceUrl: `${GL_URL}salting`,
  },
  {
    id: 'arena-gs-9', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['ハッシュ化'],
    text: '入力の長さがまちまちでも、いつも同じ長さの値やキーを返す変換のプロセスは？',
    choices: ['データ難読化', '暗号化', 'ハッシュ化', '匿名化'], answer: 2,
    explain: 'ハッシュ化は、可変長の文字列を固定長の値やキーにする。暗号化は、認可されたものが元の情報を読めるように情報をエンコードするプロセスで、決まった長さにそろえる変換ではない。',
    source: `${GL} ハッシュ化（hashing）`, sourceUrl: `${GL_URL}hashing`,
  },
  {
    id: 'arena-gs-10', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['ファーミング'],
    text: 'Webサイトへの通信を、利用者が気づかず同意もしないうちに、不正なWebサイトへ回してしまう攻撃方法は？',
    choices: ['ファーミング', 'フィッシング', 'クロスサイトスクリプティング', 'ソーシャルエンジニアリング'], answer: 0,
    explain: 'ファーミングは、利用者に知られないまま通信の行き先を不正なサイトへ変える。フィッシングは、信頼される相手になりすました電子的なやり取りで個人情報や機密情報を取ろうとする試みで、通信の行き先は変えない。',
    source: `${GL} ファーミング（pharming）`, sourceUrl: `${GL_URL}pharming`,
  },
  {
    id: 'arena-gs-11', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['ボットネット'],
    text: 'マルウェアやスパムの送信、攻撃の実行に使われる、乗っ取られて第三者に操られているコンピュータの集まりは？',
    choices: ['ネットワークゾーン', '非武装地帯', 'ボットネット', 'システムオブシステムズ'], answer: 2,
    explain: 'ボットネットは、侵害されて第三者に操られるコンピュータのネットワーク。ネットワークゾーンは、信頼のレベルを決めて分けたサブネットワークで、乗っ取られたコンピュータの集まりではない。',
    source: `${GL} ボットネット（botnet）`, sourceUrl: `${GL_URL}botnet`,
  },
  {
    id: 'arena-gs-12', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['侵入検知システム'],
    text: 'セキュリティポリシーに反するふるまいを見つけ出すために、活動を見張り続ける仕組みは？',
    choices: ['ファイアウォール', '侵入検知システム', 'アンチマルウェア', 'セキュリティ監査'], answer: 1,
    explain: '侵入検知システムは、活動を監視してセキュリティポリシーの違反を検出する。アンチマルウェアは、マルウェアを見つけて止めるソフトウェアで、ポリシーに反する活動を広く見張るものではない。',
    source: `${GL} 侵入検知システム`, sourceUrl: `${GL_URL}intrusion-detection-system`,
  },
  {
    id: 'arena-gs-15', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['マルウェアスキャニング'],
    text: '外から受け取ったデータに、害をなすコードが紛れていないかを、動かさずに調べる解析は？',
    choices: ['ファジング', 'マルウェアのサンドボックス解析', '静的アプリケーションセキュリティテスト', 'マルウェアスキャニング'], answer: 3,
    explain: 'マルウェアスキャニングは、受け取ったものに悪意のあるコードが無いかを静的解析で調べる。静的アプリケーションセキュリティテストも静的解析だが、探すのは自分のコードの脆弱性。ファジングとサンドボックス解析は、動かして調べる。',
    source: `${GL} マルウェアスキャニング`, sourceUrl: `${GL_URL}-59`,
  },
  {
    id: 'arena-gs-16', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['レッドチーミング'], group: 'pentest-family',
    text: 'システムを攻めて、有害な出力や望ましくない出力をわざと出させようとするテストアプローチは？',
    choices: ['侵入テスト', 'レッドチーミング', 'コンピュータフォレンジクス', 'セキュリティ監査'], answer: 1,
    explain: 'レッドチーミングは、攻撃でシステムに有害な結果や望ましくない結果をわざと出させる。侵入テストは、攻撃者をまねて弱点や脆弱性を評価する動的なテストで、システムに有害な出力をさせることが狙いではない。',
    source: `${GL} レッドチーミング`, sourceUrl: `${GL_URL}-123`,
  },
  // 17〜20 は選択肢が同じ略語の仲間で、並ぶと前の解説で後の誤答が消えるので、同じ大会には1問まで
  {
    id: 'arena-gs-17', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['一般的な攻撃パターンの列挙と分類'], group: 'vuln-catalogs',
    text: '知られているサイバー攻撃の手口を集め、攻撃を防ぐのに使うカタログは？',
    choices: ['CVE', 'CWE', 'CAPEC', 'CVSS'], answer: 2,
    explain: 'CAPEC（一般的な攻撃パターンの列挙と分類）は、既知の攻撃パターンのカタログ。CWE（共通脆弱性タイプ一覧）は、よくあるソフトウェアやハードウェアの弱点のリストで、攻撃の手口をまとめたものではない。',
    source: `${GL} 一般的な攻撃パターンの列挙と分類`, sourceUrl: `${GL_URL}-79`,
  },
  {
    id: 'arena-gs-18', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['共通脆弱性タイプ一覧（CWE）'], group: 'vuln-catalogs',
    text: '多くの人が持ち寄って作った、ソフトウェアやハードウェアで起きがちな弱点の種類の一覧は？',
    choices: ['CWE', 'CVE', 'CVSS', 'CAPEC'], answer: 0,
    explain: 'CWE（共通脆弱性タイプ一覧）は、よくある弱点をまとめたリスト。CVE（共通脆弱性識別子）は、公開されたソフトウェアパッケージの個々の脆弱性を一意に識別して記録するカタログで、弱点の一覧ではない。',
    source: `${GL} 共通脆弱性タイプ一覧（CWE）`, sourceUrl: `${GL_URL}cwe`,
  },
  {
    id: 'arena-gs-19', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['共通脆弱性評価システム（CVSS）'], group: 'vuln-catalogs',
    text: 'セキュリティ脆弱性の深刻度を、攻撃のしやすさと影響の大きさから評価する、無料で公開された業界標準は？',
    choices: ['CVE', 'CVSS', 'CWE', 'CAPEC'], answer: 1,
    explain: 'CVSS（共通脆弱性評価システム）は、脆弱性の深刻度を評価するオープンな業界標準。CVE（共通脆弱性識別子）は、公開された脆弱性を一意に識別して記録するカタログで、深刻度を評価するものではない。',
    source: `${GL} 共通脆弱性評価システム（CVSS）`, sourceUrl: `${GL_URL}cvss`,
  },
  {
    id: 'arena-gs-20', genre: 'terms', shelf: 'tech', type: 'choice', terms: ['共通脆弱性識別子（CVE）'], group: 'vuln-catalogs',
    text: '1件ずつ見分けがつくように記録していく、公表済みのソフトウェアの脆弱性のカタログは？',
    choices: ['CWE', 'CAPEC', 'CVSS', 'CVE'], answer: 3,
    explain: 'CVE（共通脆弱性識別子）は、公開された脆弱性を一意に識別して記録する。CWE（共通脆弱性タイプ一覧）は、ソフトウェアやハードウェアによくある弱点をまとめたリストで、個々の脆弱性を記録するものではない。',
    source: `${GL} 共通脆弱性識別子（CVE）`, sourceUrl: `${GL_URL}cve`,
  },
];
