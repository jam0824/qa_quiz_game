// 正解のカード（No.048〜086）：関係する問題にすべて正解するともらえる。並びはジャンルの順
import type { GenreId } from './questions';

export type AnswerCard = {
  genre: GenreId;
  /** 宝物らしい名前（自分たちで考えた名前。ほかの作品の名前は使わない） */
  name: string;
  /** 言い伝え：世界の中で語られている話（1〜2文） */
  lore: string;
  /** 教え：そのカードが表すテストの知識（1文） */
  lesson: string;
  /** この問題すべてに正解するともらえる（2〜3問、同じジャンル・同じテーマ） */
  questions: string[];
  /** レア度 1〜4（問う学習目標のKレベル：K1=1, K2=2, K3=3, K4以上=4） */
  rarity: 1 | 2 | 3 | 4;
  /** カードの絵の説明（英語。1つの物の宝物アイテム。文字・人物なし） */
  art: string;
};

export const ANSWER_CARDS: AnswerCard[] = [
  // ===== テストの基礎 =====
  {
    genre: 'basic', name: '沈黙の投網',
    lore: 'どれほど打っても魚がかからなかった投網。それでも漁師たちは、この湖に魚がいないとは決して言わなかった。',
    lesson: 'テストで示せるのは欠陥があることまでで、見つからなくても欠陥が無いとは言いきれない。',
    questions: ['fl-1', 'fl-2'], rarity: 2,
    art: 'An old empty fishing net draped in a heap, its glass floats glowing faintly.',
  },
  {
    genre: 'basic', name: '根掘りの銀鋤',
    lore: '枯れた葉をいくら摘んでも、木はまた病む。この鋤で根まで掘った者だけが、同じ病を断ちきった。',
    lesson: '人のエラーが欠陥を作り、欠陥を含むコードが動くと故障になるので、根本原因まで取り除けば同じ欠陥を減らせる。',
    questions: ['fl-3', 'fl-4'], rarity: 2,
    art: 'A silver garden spade with gnarled roots coiled around its blade, the tip glowing.',
  },
  {
    genre: 'basic', name: '透かし見の虫眼鏡',
    lore: 'まだ建っていない塔の図面にかざすと、いつか入るはずのひびが浮かび上がる虫眼鏡。',
    lesson: '静的テストはプログラムを動かさずに調べるので、仕様書や設計などコード以外の成果物にも使える。',
    questions: ['fl-12', 'fl-43', 'fl-44'], rarity: 2,
    art: 'An ornate brass magnifying glass with a carved handle and a softly glowing lens.',
  },
  {
    genre: 'basic', name: '仕分けの三つ鉢',
    lore: '豆を流しこむと、同じ扱いをされる粒ごとに鉢へ分かれる。どの鉢からも一粒ずつ味見すれば、全部を食べなくても済む。',
    lesson: '同値分割法では、同じ扱いになる値をパーティションにまとめ、それぞれから1つずつ値を選ぶ。',
    questions: ['fl-17', 'fl-48'], rarity: 3,
    art: 'Three linked ceramic bowls on a small wooden stand, each holding beans of a different color.',
  },
  {
    genre: 'basic', name: '古傷の杖',
    lore: 'いくつもの迷宮を歩いた冒険者の杖。罠のありそうな床に近づくと、柄に刻まれた傷がうずく。',
    lesson: '経験ベースのテストでは、知識や過去の欠陥をもとに、仕様からは出てこない故障をねらう。',
    questions: ['fl-20', 'fl-56', 'fl-57'], rarity: 2,
    art: 'A weathered wooden walking staff covered in old scratches and notches, a small gem glowing at its top.',
  },
  {
    genre: 'basic', name: '辿り糸の糸巻き',
    lore: '迷宮の入口に結んでおく糸巻き。糸をたどれば、どの部屋がどの約束から生まれたかがわかる。',
    lesson: 'テストベースとテストケースや結果を結びつけておくと（トレーサビリティ）、カバーの状況や変更の影響がわかる。',
    questions: ['fl-31', 'fl-32'], rarity: 2,
    art: 'A wooden spool wound with glowing golden thread, one loose strand trailing away.',
  },

  // ===== マネジメント =====
  {
    genre: 'mgmt', name: '刻限の矢',
    lore: 'いつまでに、何を、どれだけ射抜くかを矢羽に刻んでから放つ矢。刻まずに放つと、どこへ飛んだかだれにもわからない。',
    lesson: 'テストの目的は、具体的で測れて期限のある形（スマートの法則）で書く。',
    questions: ['tm-36', 'tm-37'], rarity: 3,
    art: 'A single elegant arrow with five distinct feathers and a glowing silver arrowhead.',
  },
  {
    genre: 'mgmt', name: '四つ仕切りの金貨袋',
    lore: '中が四つに仕切られた金貨袋。いちばん奥の「外で壊れたぶん」の仕切りは、ほかを合わせたよりも重い。',
    lesson: '品質コストは予防・評定・内部失敗・外部失敗に分けられ、ふつうはリリース後の外部失敗コストが最も重い。',
    questions: ['tm-10', 'tm-80'], rarity: 2,
    art: 'A leather coin pouch divided into four compartments, one of them bulging with gold coins.',
  },
  {
    genre: 'mgmt', name: '書き足しの値札',
    lore: '店先では安く見えるが、使いこなすまでの日々と手間が、あとからこっそり書き足されていく値札。',
    lesson: 'ツールの費用対効果は、導入や教育などの最初だけかかるコストと、使う組織の成熟度まで含めて考える。',
    questions: ['tm-6', 'tm-46'], rarity: 4,
    art: 'An antique brass price tag hanging from a ribbon, covered in intricate glowing engravings.',
  },
  {
    genre: 'mgmt', name: '渇きの水差し',
    lore: '空になると旅人はたちまち気力をなくすが、満たしただけで歌いだした者はいなかったという水差し。',
    lesson: '働く環境などの衛生要因は欠けるとやる気を下げるが、満たすだけでは上がらず、承認や成長の機会がやる気を高める。',
    questions: ['tm-78', 'tm-79'], rarity: 2,
    art: 'A clay water pitcher with a silver rim, cool water glinting inside.',
  },
  {
    genre: 'mgmt', name: '偽らぬ鐘',
    lore: '王が「鳴らすな」と命じた夜にも、悪い知らせをそのまま告げた鐘。だれか一人の名を呼んで責めたことは、一度もない。',
    lesson: 'テストの状況は、不評でも事実にもとづいて正直に伝え、個人を責める形では報告しない。',
    questions: ['etm-86', 'etm-87', 'etm-88'], rarity: 4,
    art: 'A bronze bell with a clear crystal clapper, hanging from a carved wooden frame.',
  },

  // ===== 分析・設計 =====
  {
    genre: 'design', name: '対の組み札',
    lore: '札を二枚ずつ組み合わせて並べる遊びの札。全部の並びを試さなくても、災いの多くはこの二枚の組から見つかる。',
    lesson: '故障の多くは1〜2個のパラメーターの組み合わせで起きるので、全組み合わせでなく組み合わせテスト技法で数を絞る。',
    questions: ['ta-5', 'ta-28'], rarity: 3,
    art: 'A fan of ornate blank-faced cards bound with a red cord, two cards glowing side by side.',
  },
  {
    genre: 'design', name: '映し身の双子鏡',
    lore: '片方の像を少し変えると、もう片方の像も決まった形で変わる双子の鏡。正解を知らなくても、ふたつのずれで嘘がわかる。',
    lesson: 'メタモルフィックテストでは、正解を決められなくても、入力の変え方と出力の変わり方の関係で確かめる。',
    questions: ['ta-36', 'ta-37'], rarity: 3,
    art: 'A pair of hinged twin hand mirrors in silver frames, reflecting each other.',
  },
  {
    genre: 'design', name: '分かれ道の道標',
    lore: '本道は一本だけだが、寄り道の先がまた本道に戻るのか、行き止まりなのかを教えてくれる道標。',
    lesson: 'ユースケーステストでは、メインシナリオに加えて、ゴールに着く代わりの流れと、着かない例外の流れも確かめる。',
    questions: ['ta-33', 'ta-34'], rarity: 3,
    art: 'A wooden crossroads signpost with several blank arrow-shaped boards and small lanterns hanging from it.',
  },
  {
    genre: 'design', name: '赤星の星図',
    lore: '星の数ではなく、ひときわ赤く光る星と、まだだれも見ていない空を探せと教える星図。',
    lesson: 'テストの結果は件数だけで読まず、欠陥の重さやテストの通っていない変更箇所を見て、次にテストを集める場所を決める。',
    questions: ['ta-56', 'ta-57', 'ta-58'], rarity: 4,
    art: 'An unrolled parchment star chart without writing, a few of its stars glowing bright red.',
  },
  {
    genre: 'design', name: '雛形の箱庭',
    lore: 'まだ建っていない町を小さく写した箱庭。道の選び方を変えるだけで、何通りもの旅路を描き出せる。',
    lesson: 'モデルベースドテストでは、モデルからテストを作るので、実装を待たずに検討でき、選び方を変えて目的に合うテストを作り直せる。',
    questions: ['mbt-1', 'mbt-2'], rarity: 2,
    art: 'A miniature diorama of a tiny village inside a wooden box, glowing paths winding between the houses.',
  },

  // ===== 技術・非機能 =====
  {
    genre: 'tech', name: '一つ替えの分銅',
    lore: '分銅を一つだけ替えて皿が傾けば、その分銅は役目を果たしている。どの分銅も一度はそう示さなければならない。',
    lesson: 'MC/DCでは、各条件がそれだけで判定結果を変えることを示すテストを用意する。',
    questions: ['tta-14', 'tta-15', 'tta-16'], rarity: 3,
    art: 'A set of brass balance weights in a velvet-lined case, one weight glowing.',
  },
  {
    genre: 'tech', name: '止まらぬ水車',
    lore: 'ときどき羽根が外れるが、すぐ元に戻るので、粉ひきの日はめったに休まない水車。',
    lesson: '信頼性は成熟性・可用性・障害許容性・回復性に分けて考え、可用性は動いている時間の割合（MTTFとMTTR）で表す。',
    questions: ['tta-6', 'tta-47', 'tta-48'], rarity: 2,
    art: 'A small wooden water wheel with silver-rimmed paddles, water splashing off it.',
  },
  {
    genre: 'tech', name: '水脈の彫り石',
    lore: '水が湧く場所から汲まれる場所まで、一本ずつ流れを彫りこんだ石。汲む前に涸れた井戸も、ひと目でわかる。',
    lesson: 'データフロー解析では、変数の定義・使用・削除が正しい順に起きているかを、パスに沿って調べる。',
    questions: ['tta-25', 'tta-26', 'tta-27'], rarity: 3,
    art: 'A flat slate stone carved with branching channels of glowing blue water.',
  },
  {
    genre: 'tech', name: '伝書の銀筒',
    lore: '鳩の足に結ぶ小さな筒。便りが途中で落ちることも、同じ便りが二度届くことも知っている者だけが、正しく使える。',
    lesson: 'APIテストでは、ふつうの呼び出しに加えて、想定外の入力や、やり取りの欠落・重複への備えも確かめる。',
    questions: ['tta-3', 'tta-18', 'tta-19'], rarity: 2,
    art: 'A small engraved silver message tube with a leather strap and a wax seal.',
  },
  {
    genre: 'tech', name: '見極めの篩',
    lore: '砂金をふるう前に、途中で砕けた粒と、ひときわ大きな石を取り除く篩。そうしないと、金の重さを見誤る。',
    lesson: '性能テストの結果は、まずエラーや失敗が無いかを確かめ、平均だけでなくパーセンタイルでも読む。',
    questions: ['pt-60', 'pt-61', 'pt-62'], rarity: 4,
    art: 'A round wooden sieve with fine silver mesh, flakes of gold caught in it.',
  },

  // ===== 自動化 =====
  {
    genre: 'auto', name: '礎の石塔',
    lore: '土台が広いほど揺るがない石の塔。逆さに積んだ塔は、溶けかけた氷菓子のように崩れたという。',
    lesson: '自動テストは、速くて小さい下の層を厚く、遅い上の層を薄くする（テストピラミッド）。',
    questions: ['tas-1', 'tas-15'], rarity: 2,
    art: 'A small three-tiered stone pyramid with a wide glowing base.',
  },
  {
    genre: 'auto', name: '三段の工具箱',
    lore: '上の段の道具は下の段の道具を使って働き、いちばん下の段の道具は、どの工房へ持って行っても使える工具箱。',
    lesson: 'テスト自動化フレームワークは層に分け、テスト対象に依存しない部品は下の層に置いて使い回す。',
    questions: ['tae-2', 'tae-19'], rarity: 3,
    art: 'A three-tiered wooden toolbox with its drawers open, small glowing tools inside.',
  },
  {
    genre: 'auto', name: '審美の片眼鏡',
    lore: 'からくりの番兵には見えないものを見るための片眼鏡。色の美しさや手ざわりは、かけた者の目でしか確かめられない。',
    lesson: '見た目や使い心地のような主観的な確認や、長い待ち時間に頼るテストは自動化に向かないので、見分けて扱う。',
    questions: ['tas-3', 'auto-2', 'tas-28'], rarity: 2,
    art: 'A gold-rimmed monocle on a delicate chain, its lens softly glowing.',
  },
  {
    genre: 'auto', name: '三叉の探り針',
    lore: '故障の知らせが来たら、品物・作業場・道具のどれが悪いかを順に探る針。いきなり品物を責めると、針はあらぬ方を指す。',
    lesson: '自動テストが失敗したら、テスト対象だけでなく、テスト環境や自動化のしくみ自体の不具合も疑って切り分ける。',
    questions: ['tae-36', 'tae-37', 'tae-38'], rarity: 4,
    art: 'A three-pronged silver probe with a carved handle, its tips glowing.',
  },
  {
    genre: 'auto', name: '約定の割り符',
    lore: '二つに割った木の札。持ち寄って合わせ、ぴたりとはまれば、取り引きの約束が守られている証になる。',
    lesson: '契約テストでは、サービス同士がやり取りの約束（契約）どおりに通信できるかを確かめる。',
    questions: ['tae-32', 'tae-33'], rarity: 2,
    art: 'A wooden tally stick split into two notched halves that fit together perfectly.',
  },

  // ===== アジャイル =====
  {
    genre: 'agile', name: '確かめの封蝋',
    lore: '物語を書いた手紙を閉じる封蝋。合否を決められる約束が書かれていないと、蝋はいつまでも固まらない。',
    lesson: 'ユーザーストーリーの受け入れ基準は、合否を判定できる具体的な条件にし、チームで一緒に決める。',
    questions: ['at-2', 'at-13', 'at-14'], rarity: 3,
    art: 'A brass wax seal stamp with a starburst pattern, a blob of red wax at its base.',
  },
  {
    genre: 'agile', name: '巡りの灯籠',
    lore: '旅のひと区切りごとに灯す灯籠。照らすのは歩いた道のうち、二つか三つの曲がり角だけでいい。',
    lesson: 'ふりかえりはイテレーションごとに開き、出た改善は2〜3個に絞って続ける。',
    questions: ['at-3', 'at-15'], rarity: 2,
    art: 'A stone garden lantern with warm light glowing from its windows.',
  },
  {
    genre: 'agile', name: '双色のランタン',
    lore: 'まず赤く灯り、仕事を終えると緑に変わるランタン。緑のまま形を整えた者だけが、次の灯をともせる。',
    lesson: 'TDDでは、失敗するテストを先に書き（レッド）、通し（グリーン）、テストが通ったまま整える（リファクタリング）を繰り返す。',
    questions: ['att-14', 'att-15', 'att-16'], rarity: 3,
    art: 'An iron lantern with one red glass pane and one green glass pane, both glowing.',
  },
  {
    genre: 'agile', name: '利子の壺',
    lore: '少し借りるたびに、気づかないうちに中身がふくらんでいく壺。早く返すほど、返す量は少なくて済む。',
    lesson: '安易な解決で生まれた技術的負債は早めに返し、すぐ直せないなら対処のタスクをバックログに積んでおく。',
    questions: ['att-37', 'att-38', 'att-39'], rarity: 4,
    art: 'A heavy clay jar overflowing with copper coins, cracks glowing along its sides.',
  },
  {
    genre: 'agile', name: '蝋細工の城',
    lore: 'まだ建っていない隣国の城を、蝋で写した細工。中に要る部屋だけがあれば、使者の通り道を試すには十分だった。',
    lesson: 'サービス仮想化では、完成していない外部サービスの代わりに、テストに要る部分だけをまねた仮想サービスを使う。',
    questions: ['att-2', 'att-61', 'att-62'], rarity: 2,
    art: 'A small detailed wax model of a castle on a wooden base, partly unfinished.',
  },

  // ===== AI =====
  {
    genre: 'ai', name: '写しすぎの鋳型',
    lore: '見本の傷までそっくり写しとる鋳型。見本以外の品を流しこむと、どうしても形がゆがむ。',
    lesson: '訓練データに合わせすぎるとオーバーフィッティング、単純すぎるとアンダーフィッティングになり、どちらも新しいデータで外れる。',
    questions: ['cai-2', 'cai-40'], rarity: 2,
    art: 'A heavy iron casting mold opened in two halves, molten metal glowing inside.',
  },
  {
    genre: 'ai', name: '三つ目盛りの量り匙',
    lore: '何を量るかで目盛りが変わる匙。見逃しを恐れる者と、取りちがえを恐れる者とでは、使う目盛りがちがう。',
    lesson: 'MLの評価では、見逃しと誤検知のどちらが痛いかで、適合率・再現率・F1スコアを選び分ける。',
    questions: ['cai-59', 'cai-60', 'cai-61'], rarity: 4,
    art: 'A set of three nested silver measuring spoons hanging on a ring.',
  },
  {
    genre: 'ai', name: '色あせる海図',
    lore: '描いた日には正しかった海図。海は少しずつ、ときには一夜で姿を変えるので、古い海図を頼る船は浅瀬に乗り上げる。',
    lesson: '運用環境が変わるとMLモデルの精度は落ちていく（コンセプトドリフト）ので、定期的にテストする。',
    questions: ['cai-80', 'cai-81'], rarity: 2,
    art: 'A faded sea chart on old parchment without writing, with a brass compass rose drawn on it.',
  },
  {
    genre: 'ai', name: '六つ鍵の宝箱',
    lore: '役割・背景・指示・入力・制約・形の六つの鍵をそろえて差すと、問いかけた者の望む答えが開く宝箱。',
    lesson: 'テストに使うプロンプトは、役割・コンテキスト・指示・入力データ・制約・出力形式の要素をそろえて組み立てる。',
    questions: ['genai-2', 'genai-13'], rarity: 2,
    art: 'An ornate treasure chest with six differently shaped glowing keyholes.',
  },

  // ===== 分野別 =====
  {
    genre: 'domain', name: '分相応の通行手形',
    lore: '入ってよい部屋の扉だけを開ける通行手形。欲ばって城じゅうの鍵を求めた者には、一つの扉も開かない。',
    lesson: 'モバイルアプリは機能に要る権限だけを求め、許可が取り消されても、原因の分からない失敗をせずに許可を求め直す。',
    questions: ['mat-25', 'mat-26'], rarity: 3,
    art: 'A carved wooden travel pass tablet with an emblem and a silk tassel, glowing faintly.',
  },
  {
    genre: 'domain', name: '背中合わせの懐中時計',
    lore: '同じ職人が作った二つの時計。針がずれたときは、どちらが正しいかより先に、なぜずれたかを調べる。',
    lesson: 'バックツーバックテストでは、同じ要件から作った2つの対象に同じテストを流し、一方を答え合わせ役にして結果の差を調べる。',
    questions: ['aut-3', 'aut-70', 'aut-71'], rarity: 2,
    art: 'Two antique pocket watches joined back to back by a silver chain.',
  },
  {
    genre: 'domain', name: '異国渡りの羽ペン',
    lore: '異国の言葉で書くと、文字が化けていないか、言葉の形が崩れていないかを教えてくれる羽ペン。',
    lesson: 'ローカライゼーションのテストでは、訳の誤りだけでなく、文字化けや、言語ごとに変わる語形の扱いも確かめる。',
    questions: ['game-83', 'game-84', 'game-85'], rarity: 2,
    art: 'An elegant quill pen with an iridescent feather and a glowing silver nib.',
  },
  {
    genre: 'domain', name: '隠し目の骰子',
    lore: '振ると、見えている目のほかに、だれにも見えない目が出る骰子。その目を確かめるには、帳簿の奥をのぞくしかない。',
    lesson: 'ゲームのパラメータは、表示やヒントと実際の効果を比べ、画面に出ない隠しパラメータもデータを見て確かめる。',
    questions: ['game-24', 'game-25', 'game-26'], rarity: 3,
    art: 'A carved bone die with faintly glowing hidden pips on one face.',
  },
];
