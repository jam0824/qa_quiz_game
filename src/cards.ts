// コレクションのカード。全部で119枚：No.001 ギルドカード、No.002〜047 討伐（No.042〜046 は言の葉の書庫、No.047 は最後のルートコーズ）、
// No.048〜086 正解、No.087〜119 条件つき（No.090 は情報屋クロウから買うカード、No.091 は交換所で買う闘技場の招待状、No.108〜111 は誓約のカード、No.112〜119 は書庫の栞のカード）
// 討伐のカードは、その敵を初めて倒して持ち帰ったときに手に入る。持っているかどうかは、保存してある「倒した記録」から決める。
// 正解・条件つきのカードは、満たした時点で記録（save.cards）に入れる。一度もらえば無くならない
import { REGIONS, FINAL_BOSS } from './content';
import { RANKS, type Rank, type Save } from './progress';
import type { GenreId, ShelfId } from './questions';
import { mastery } from './pool';
import { ANSWER_CARDS } from './cards-answer';
import type { Mood } from './goddess';

export type Card = {
  no: number;
  /** guild：ギルドカード、hunt：討伐のカード、answer：正解のカード、cond：条件つきのカード */
  kind: 'guild' | 'hunt' | 'answer' | 'cond';
  name: string;
  /** レア度（1〜5）。画面では rarityLabel の字で出す */
  rarity: number;
  /** 言い伝え（世界の中で語られている話） */
  lore: string;
  /** 教え（そのカードが表すテストの知識） */
  lesson: string;
  /** 倒すともらえる敵のクエストID（討伐のカード） */
  source?: string;
  /** 正解のカード：ジャンルと、全部に正解するともらえる問題 */
  genre?: GenreId;
  questions?: string[];
  /** 条件つきのカード：もらえる条件（持っていない枠の手がかりにも出す）と、その判定 */
  condition?: string;
  met?: (s: Save) => boolean;
  /** public/assets からの画像のパス */
  image?: string;
};

/** 敵のクエストID → [名前, 言い伝え, 教え]。並びは地域の順（クエスト4つ → ボス）、最後に最後のルートコーズ */
const HUNT: [string, string, string, string][] = [
  ['basic-1', '照合の天秤', '片方の皿に報告を、もう片方に仕様書を載せる天秤。「仕様です」の一言では、針はぴくりとも動かない。', '期待結果はテストベースで決める。ただし仕様書の誤りや、利用者のニーズとのずれも欠陥になりうる。'],
  ['basic-2', '再現の砂時計', '逆さにすると、バグが起きた瞬間までをもう一度流す砂時計。砂粒は手順と環境とデータの記録でできている。', '欠陥レポートには、再現の手順・環境・入力データを書く。'],
  ['basic-3', '波紋の小石', '池に落とすと、思いもよらない岸まで波が届く小石。どこまで届いたかを確かめた者だけが拾える。', '修正は別の場所に影響することがある。リグレッションテストで確かめる。'],
  ['basic-4', '旅する羅針盤', '持ち主の机を離れると針が狂う羅針盤。本番と同じ地に置いたときだけ、まっすぐ北を指す。', 'テスト環境は、できるだけ本番の環境に近づける。'],
  ['basic-boss', 'つもりの仮面', 'かぶると、見ていないものまで見た気になる仮面。外すには、直した場所を自分の目でもう一度確かめるしかない。', '欠陥を直したら、確認テストで本当に直ったかを確かめる。'],
  ['mgmt-1', '実績の物差し', '過去の旅の記録を刻んだ物差し。気合いで測ろうとすると、目盛りがすっと消えてしまう。', '見積りは、過去の実績や三点見積りなど、根拠のある方法で行う。'],
  ['mgmt-2', '楽観の涙', '「たぶん大丈夫です」が倒れる前にこぼした一粒。飲むと、見ないふりをしてきた危険が一つずつ見えてくる。', 'リスクレベルは、起きる可能性と影響の大きさで決める。'],
  ['mgmt-3', '数える燭台', '終わった仕事の数だけ火がともる燭台。「順調です」と何度唱えても、火は一つも増えない。', '進み具合はメトリクスで測り、テスト進捗レポートで伝える。'],
  ['mgmt-4', '終わらない糸車', '最後の一巻きだけが、いつまでも巻き終わらない糸車。止めるには、どこまで巻けば終わりかを先に決めること。', '終了基準を先に決め、それに照らして完了を判断する。'],
  ['mgmt-boss', '白紙の地図帳', '持ち主の頭の中にしか道が描かれていない地図帳。ほかの者が開くと、どの頁も真っ白に見える。', 'テスト計画を書き、目的・範囲・進め方・日程を関係者と共有する。'],
  ['design-1', '境界の水晶', '国境の石に埋めこまれた水晶。線のちょうど上と、そのすぐ隣だけを強く照らす。', '境界値分析では、境界の値と隣の値（2値なら隣のパーティション側、3値なら両隣）をテストする。'],
  ['design-2', '千の引き出しの小箱', '条件の数だけ引き出しが並んだ小箱。すべての開け方を試した者にだけ、底の引き出しが開く。', 'デシジョンテーブルで、条件の組み合わせと結果を洗い出す。'],
  ['design-3', '遷移の鈴', '正しい道を進むと澄んだ音が、ありえない道に踏みこむと濁った音が鳴る鈴。', '状態遷移テストでは、無効な遷移が起きないことも確かめる。'],
  ['design-4', '選びの砂', 'すくうたびに指の間からこぼれる砂。全部をつかもうとする者の手には、何も残らない。', '全部をテストすることはできない。リスクと優先度で絞りこむ。'],
  ['design-boss', '源流の杯', 'どんな水も注げる杯。ただし、どこから来たかわからない水を注ぐと、たちまち濁ってしまう。', '何をテストするかは、テストベース（要件・仕様・設計など）から決める。'],
  ['tech-1', '本番の分銅', '試しの場では羽のように軽く、本番の地に置くと山のように重くなる分銅。', '性能テストは、本番に近い環境と負荷で行う。'],
  ['tech-2', '底なしの革袋', '何を入れてもふくらみ続ける革袋。気づかないうちに、持ち主の力を少しずつ吸い取っていく。', 'メモリリークは長く動かすと表に出る。耐久テストや動的解析で見つける。'],
  ['tech-3', '軋む城門の閂', '一人ずつなら軽く開く城門の閂。千人が押し寄せると、軋んで真っ二つに折れたという。', '負荷テストやコンカレンシーテストで、大勢が同時に使ったときのふるまいを確かめる。'],
  ['tech-4', '裏口の錠前', '表の扉にだけ鍵をかけた屋敷から見つかった錠前。裏口にも付けなければ、何の意味もない。', 'セキュリティテストでは、画面のチェックを迂回した不正な入力でも守られるかを確かめる。'],
  ['tech-boss', '冷えた炉の火種', '火を入れるのを後回しにされた炉に、ひとつだけ残った火種。いざ鍛える日には、炉はもう冷えきっていた。', '性能などの非機能テストも、早い段階から計画する。'],
  ['auto-1', '真名の名札', 'どんな姿に変わっても、その名を呼べば必ず振り向く名札。', '自動テストは、画面の要素を変わりにくい識別子で指定すると壊れにくい。'],
  ['auto-2', '気まぐれな風見鶏', '風もないのに、ときどき向きを変える風見鶏。どちらを指しても、もうだれも信じない。', '結果が安定しないテストは原因を調べて直す。放っておくと結果を信じられなくなる。'],
  ['auto-3', '錆びた大歯車', '回すたびに軋む古い大歯車。油を差す者がいなければ、町の時計はやがて止まる。', 'テストスクリプトにも保守が要る。保守の手間を計画に入れる。'],
  ['auto-4', 'ひとりだけの鍵束', '持ち主にしか見分けのつかない鍵束。持ち主が旅に出ると、町じゅうの扉が開かなくなった。', '手順やテストウェアを文書にして共有し、一人に頼らない。'],
  ['auto-boss', '立ちつくす人形', '何でもできると名乗るからくり人形。何をさせたいか言えない主人の前では、ただ立ちつくす。', 'テスト自動化は、目的と期待する効果を先に決めてから始める。'],
  ['agile-1', 'ふくらむ風船', '息を吹きこむたびにふくらむ風船。止める者がいなければ、いつか村ごと割れてしまう。', '新しい要望はプロダクトバックログに入れ、優先順位を決め直す。'],
  ['agile-2', '完了の印章', '押せば完了の証となる印章。ただし何をもって完了とするかを刻まなければ、押しても何も残らない。', '完了（done）の定義（DoD）をチームで決め、満たしたものだけを完了とする。'],
  ['agile-3', '先送りの暦', 'めくってもめくっても、明日の頁が出てくる暦。今日の頁は、もう二度と戻らない。', 'アジャイルでは、テストを同じイテレーションの中で開発と一緒に進める。'],
  ['agile-4', '結びの組紐', '一本ずつではすぐ切れるが、編み合わせると竜さえつなぎとめる組紐。', '開発者とテスト担当者が近くで協力し、互いの知識を生かし合う。'],
  ['agile-boss', '歩調の風車', '速く回れと叩くほど、軸がきしんで止まる風車。同じ速さで回るときが、いちばん多く粉をひく。', 'アジャイルでは、チームが一定のペースを持続的に保てるようにする。'],
  ['ai-1', '虚言の真珠', '見事に光るが、かむと砂の味がする真珠。光り方が美しいほど、確かめずに飲みこむ者が多い。', '生成AIは、もっともらしい誤り（ハルシネーション）を出すことがある。'],
  ['ai-2', '曇った鏡', '見せられた景色だけを映し続けた鏡。知らない景色の前では、ゆがんだ姿しか返さない。', '学習データにかたよりがあると、AIの判断もかたよる。'],
  ['ai-3', '揺らぐ占い札', '同じ問いを何度しても、めくるたびにちがう札が出る占い札。', 'AIの出力は毎回変わることがある。期待結果との比べ方を工夫する。'],
  ['ai-4', '囁きの巻き貝', '耳に当てると、持ち主ではなく、見知らぬだれかの命令が聞こえてくる巻き貝。', '悪意のある入力でAIが乗っ取られないか（プロンプトインジェクション）を確かめる。'],
  ['ai-boss', '盲信の王冠', 'かぶると、AIの言葉がすべて神のお告げに聞こえてくる王冠。', '自動化バイアスに気をつける。AIの出力をそのまま信じない。'],
  ['domain-1', '消えない狼煙', '雨でも嵐でも消えない狼煙。途切れたら、また上げ直せばいいことを知っている。', 'モバイルでは、通信が切れたり戻ったりしたときのふるまいを確かめる。'],
  ['domain-2', '千の器の棚', '大きさも形もちがう器が並んだ棚。どの器に注いでもこぼれない水だけが、本物とされる。', '端末は、市場カバー率・OSの版・画面サイズ・対象ユーザーにとっての重要性で選ぶ。'],
  ['domain-3', '割りこみの鐘', '鳴ると手を止めずにはいられない鐘。鳴りやんだあと、手の中のものを落としていないかが試される。', '着信や通知の割りこみのあとも、入力や状態が消えないかを確かめる。'],
  ['domain-4', '掟の石板', '港の入口に立つ古い石板。読まずに船を出した者は、二度と港に戻らなかったという。', '自動車ではISO 26262に沿い、ASILに応じてテスト技法と範囲を決める。'],
  ['domain-boss', '硝子の模型船', '本物そっくりに作られた模型の船。どれほど精巧でも、海に浮かべるまで本当の重さはわからない。', 'エミュレーターは実デバイスの完全な代わりにならない。実デバイスでのテストと組み合わせる。'],
  ['terms-1', '三つの名の小瓶', '人のあやまち、作り物の傷、外に現れた不具合。三つの名の札が、一つの小瓶に別々に収まっている。', '人がエラー（誤り）を犯すと欠陥が作りこまれ、欠陥のあるコードを動かすと故障が起きることがある。'],
  ['terms-2', '解き文字の眼鏡', 'かけると、つづめた文字がもとの長い名に戻って見える眼鏡。雰囲気で読んでいた者ほど、驚いて外すという。', '略語は元の言葉と意味まで確かめて使う。雰囲気で読むと、ちがうものを指してしまう。'],
  ['terms-3', '共通語の指輪', '言葉のちがう者どうしが、はめると同じ言葉で話せる指輪。片方だけがはめても、何も起きない。', 'ISTQBの用語集のような共通の定義をもとに、チームで言葉の意味をそろえる。'],
  ['terms-4', '綴じ紐の辞書', '頁を綴じ足せる紐の辞書。最初の一頁を書いた者のもとで、少しずつ厚くなっていく。', 'プロジェクトの用語集は早めに作り、新しい言葉が出るたびに足していく。'],
  ['terms-boss', '言の葉の原典', '書庫の奥に眠る原典。「同じものは同じ名で呼ぶ」という約束が、最初の頁に記されている。', '用語がそろうと、計画やレポートの誤解が減る。話す前に言葉の定義を確かめる。'],
  [FINAL_BOSS.id, 'はじまりの一行', '世界を作った初日、女神が書いた最初の一行。そこにはまだ、「テスト」の三文字が無かった。', 'テストはできるだけ早く始める。早く欠陥を取り除けば、後の故障が減り品質コストも下がる。'],
];

/** レア度の字。ランクと同じく S が上から2番目・SS が一番上（ランクの SS は隠し）。札の絵はランクの盾とは変えて、取り違えないようにする */
const RARITY_LABELS = ['C', 'B', 'A', 'S', 'SS'] as const;
export type RarityLabel = (typeof RARITY_LABELS)[number];
export const rarityLabel = (rarity: number): RarityLabel => RARITY_LABELS[rarity - 1];

const rarityOf = (id: string) => {
  if (id === FINAL_BOSS.id) return 5;
  if (id.endsWith('-boss')) return 4;
  return REGIONS.flatMap(r => r.quests).find(q => q.id === id)!.stars;
};

const atLeast = (s: Save, r: Rank) => RANKS.indexOf(s.rank) >= RANKS.indexOf(r);
/** 地図の分野の8地域（八方の王印・満ちる知恵の泉で数える。言の葉の書庫は入れない） */
const GENRES: GenreId[] = ['basic', 'mgmt', 'design', 'tech', 'auto', 'agile', 'ai', 'domain'];
const GENRE_LABEL = Object.fromEntries(REGIONS.map(r => [r.genre, r.label])) as Record<GenreId, string>;

/** 栞のカード：[棚, 名前, 言い伝え, 教え, 絵の説明] */
const MARKS: [ShelfId, string, string, string, string][] = [
  ['basic', '若草の栞', '書庫の「テストの基礎」の棚に挟まっていた若草色の栞。ここで覚えた言葉は、どの地域でも通じる。', 'テストの基礎の用語は、ほかのどの分野の話にも出てくる共通の土台になる。', 'a bookmark made of a pressed young green grass blade with a small meadow flower charm, lying on an open old book'],
  ['mgmt', '王城の栞', '王都の書記が使っていた紅の栞。計画も見積りもリスクも、この栞を挟んだ頁から話が始まる。', 'テスト計画・リスク・メトリクスなどの用語をそろえると、関係者と同じ言葉で話せる。', 'a crimson silk bookmark with a tiny golden castle crest tassel, lying on an open old book'],
  ['design', '賢者の栞', '塔の賢者が、技法の名を一つずつ書きこんだ栞。名を知っている技法だけが、手の中で使える。', 'テスト技法は、名前と「何を見つけるのに向くか」を結びつけて覚える。', 'a violet parchment bookmark covered in tiny sage handwriting with a small star-topped tower charm, lying on an open old book'],
  ['tech', '鍛冶の栞', '炉の熱でも焦げない鉄の栞。性能・セキュリティ・保守性と、品質の特性の名が刻まれている。', '非機能の品質特性は、名前と、それを確かめるテストの種類をセットで覚える。', 'a thin hammered iron bookmark glowing faintly orange at the edges with a tiny anvil charm, lying on an open old book'],
  ['auto', '歯車の栞', '歯車の形をした真鍮の栞。挟むと、頁が一枚ずつ正確に送られていく。', 'テスト自動化の用語で、仕組みの部品と役割を言い分けると、設計の話が通じる。', 'a brass bookmark shaped like a slender chain of small interlocking gears, lying on an open old book'],
  ['agile', '風車の栞', '風車の羽根を削って作った栞。頁をめくる風が、いつも次のイテレーションへ吹いている。', 'ユーザーストーリーや完了の定義などの用語は、チームの共通語になる。', 'a light wooden bookmark carved like a windmill sail with a small woven ribbon, lying on an open old book'],
  ['ai', '水晶の栞', '水晶を薄く磨いた栞。透かして見ると、学習やモデルの言葉が光って浮かぶ。', 'AIのテストでは、学習データ・モデル・ハルシネーションなどの用語を正しく押さえる。', 'a thin translucent crystal bookmark with faint glowing letters inside it, lying on an open old book'],
  ['domain', '港の栞', '船乗りが航海日誌に挟んでいた栞。端末・車・ゲームと、寄った港の数だけ言葉が増える。', '分野ごとに独自の用語がある。モバイル・自動車・ゲームの言葉は、その分野の意味で使う。', 'a sea-blue rope-braided bookmark with a tiny ship anchor charm, lying on an open old book'],
];

/** 条件つきのカード（No.087〜119）：[名前, レア度, 条件, 言い伝え, 教え, 判定, 絵の説明] */
const COND: [string, number, string, string, string, (s: Save) => boolean, string][] = [
  ['船の切符', 2, '船長の依頼をこなす', '港町へ渡る船の切符。裏には船長の字で「積み荷は、降ろす前に数えろ」とある。', '受け入れテストでは、使う人の立場で、実際の使い方に沿って確かめる。', s => s.keys.includes('ticket'), 'An old paper ship ticket with a wax seal and a small painted sailing ship, slightly worn.'],
  ['水晶の鍵', 2, '森番の依頼をこなす', '水晶の森の門を開く鍵。のぞきこむと、向こうの景色がほんの少しゆがんで見える。', 'AIのテストでは正解を決めにくい。入力と出力の関係（メタモルフィック関係）などで確かめる。', s => s.keys.includes('crystal'), 'An ornate key carved entirely from clear glowing crystal, with prismatic light inside.'],
  ['古い地図', 2, '交換所で古い地図を買う', '地下迷宮の入口が描かれた古い地図。描かれていない通路のほうが、ずっと多い。', '探索的テストでは、テストチャーターで目的と範囲を決めてから歩き回る。', s => s.keys.includes('map'), 'A rolled-out ancient parchment map of an underground labyrinth with a faded compass rose.'],
  // 情報屋クロウから賞金で買う（clues.ts の buyCrowCard）。条件を満たして届くカードではないので、判定はいつも false
  ['渡り鴉の羽根ペン', 4, '情報屋クロウから賞金で買う', '情報屋クロウが帳面に書きつける黒い羽根ペン。これで書いた知らせは、誰が読んでも同じ判断ができるという。', 'テストの報告は、読む人が判断に使える形でまとめる。', () => false, "A black raven-feather quill pen with a dark iron nib resting across a small leather-bound informant's ledger."],
  // 交換所で買う（unlock.ts の buyInvite）。持っていると闘技場に入れる
  ['闘技場の招待状', 3, '交換所で闘技場の招待状を買う', 'ギルド闘技場から届く、赤い封蝋の招待状。封を切った者は、腕に覚えのある転生者として観客の前に立つ。', '経験や得意分野のちがう人と並ぶと、自分が見落としやすいところが分かる。テストのスキルはチームの中で補い合う。', s => s.keys.includes('arena'), 'A thick cream-colored invitation card with gold filigree borders, sealed with red wax bearing an interlocking-gears emblem, tied with a red and gold ribbon.'],
  ['澄んだ鏡の盾', 3, 'ノーミスでボスを倒す（地下迷宮の主も数える）', '一度も曇らせずにルートコーズの前に立った者だけが持てる盾。映るものは、いつも少しだけ足りない。', '欠陥が見つからないことは、欠陥が無いことの証明にはならない。', s => s.tally.perfectBoss > 0, 'A round mirror-polished silver shield, perfectly clear and gleaming, with a thin gold rim.'],
  ['ほつれた命綱', 2, 'HP10以下で戦いに勝つ', '切れる寸前で持ちこたえた命綱。結び目は、いちばん危ない所から順に固めてあった。', 'リスクの高いところから先にテストすれば、時間が尽きても大事な確認は済んでいる。', s => s.tally.closeWin > 0, 'A frayed climbing rope with one strand left intact, tied in a sturdy knot, faintly glowing.'],
  ['連なる星の首飾り', 3, '1つの戦いで10問続けて正解する', '十の星が連なる首飾り。十一個めの星は、同じ形では付けられないという。', '同じテストをくり返すだけでは、新しい欠陥は見つからなくなる。テストは見直して変えていく。', s => s.tally.maxCombo >= 10, 'A delicate necklace of ten small glowing star-shaped gems linked in a row.'],
  ['途切れない轍', 3, '地域の連戦を最初から休まずにルートコーズまで倒しきる', '草原から城まで、一度も止まらずに走りきった馬車の轍。どこで道が切れていたかは、走った者にしかわからない。', 'エンドツーエンドのテストで、業務の流れを最初から最後まで通して確かめる。', s => s.tally.fullRuns > 0, 'A single wooden cart wheel with an iron rim, leaving a glowing track behind it.'],
  ['賞金稼ぎの拍車', 2, '指名手配バグを10体討伐する', '腕利きの賞金稼ぎがつけていた拍車。バグの巣のそばを通ると、ひとりでに鳴る。', '欠陥は一部の場所に集まりやすい。見つかった所のまわりを重点的に調べる。', s => s.tally.hunts >= 10, 'A pair of ornate bronze riding spurs with star-shaped rowels.'],
  ['ギルドの銀星章', 3, 'ギルドの手配書を5枚討伐する', 'ギルドの難しい手配書を片づけた者に贈られる銀の星。裏には、過去に逃げたバグの名が刻んである。', 'エラー推測では、過去の欠陥や経験から、起こりそうな誤りをねらってテストする。', s => s.tally.guildHunts >= 5, 'A silver star-shaped medal hanging from a dark blue ribbon.'],
  ['使いこまれた工具袋', 2, '道具のカードを20枚使う', '中身が何度も入れ替わった工具袋。どの道具も、何に使うかを決めてから入れられた。', 'テストツールは目的に合わせて選び、導入にかかる手間と得られる効果を見積もる。', s => s.tally.itemsUsed >= 20, 'A worn leather tool pouch with several small tools sticking out of its pockets.'],
  ['八つ穴の鞄', 3, '持ち枠を8枠まで広げる', '八つの仕切りがある旅の鞄。何を入れるかは、出発の前に決めておくものだ。', 'テストに要る人・環境・道具などの資源は、計画の段階で見積もっておく。', s => s.slots >= 8, 'A sturdy leather travel satchel with eight small compartments and brass buckles.'],
  ['地底の灯', 3, '地下迷宮の5階を倒す', '地下五階で見つかったランタン。照らした先を見て、次に進む道を決めるための灯。', '探索的テストでは、試しながら学び、その結果から次に試すことを決めていく。', s => s.tally.dungeonBest >= 5, 'An old iron lantern with a warm amber flame, hanging from a short chain.'],
  ['迷宮の主の角笛', 4, '地下迷宮の10階を倒す', '迷宮の主が持っていた角笛。吹くと、まだ歩いていない通路の数だけこだまが返ってくる。', 'すべての組み合わせを試すことはできない。リスクと優先度でテストを絞りこむ。', s => s.tally.dungeonBest >= 10, 'A large curved horn carved with labyrinth patterns, its mouth glowing faintly.'],
  ['若葉のギルド章', 2, 'Dランクになる', 'ひとり立ちした冒険者に配られる若葉の章。品質の番人になる、最初の約束のしるし。', 'テストの目的は欠陥を見つけるだけでなく、品質への信頼を築き、判断の材料を出すことにもある。', s => atLeast(s, 'D'), 'A small enamel badge shaped like a fresh green leaf with a gold edge.'],
  ['銀の天秤章', 3, 'Bランクになる', '作り手とは別の目で量るように、と授けられる銀の章。', 'テストの独立性を高めると、作った人が見落としやすい欠陥を見つけやすくなる。', s => atLeast(s, 'B'), 'A silver badge shaped like a balance scale with two tiny pans.'],
  ['虹の冠章', 4, 'Sランクになる', 'ギルドの歴史に名を残す者の冠。見る場所によって、ちがう色に光る。', 'テストは状況しだい。同じやり方が、どこでも通じるわけではない。', s => atLeast(s, 'S'), 'A small ornate crown badge that shimmers with all the colors of the rainbow.'],
  ['八方の王印', 4, '8地域すべてのルートコーズを倒す', '八つの地域のルートコーズを鎮めた証の印。押すと、八方向に光が伸びる。', '機能だけでなく、性能・使いやすさ・セキュリティなどの品質特性を広く見て、テストの抜けを防ぐ。', s => GENRES.every(g => s.bosses.includes(g)), 'A heavy golden signet seal with an eight-pointed star engraved on its face.'],
  ['知恵の半月', 4, '全体の習得率を50%にする', '知恵の半分を満たした者の手に現れる、半分だけ光る月の飾り。', 'レビューなどの静的テストは、動かす前に欠陥を見つけられ、直すのも安くすむ。', s => { const m = mastery(s.seen); return m.mastered * 2 >= m.total; }, 'A crescent moon ornament, half of it glowing bright silver and half dark.'],
  ['満ちる知恵の泉', 5, 'どれか1つのジャンルの習得率を100%にする', 'ひとつの道を究めた者だけがたどり着く泉。どれほど汲んでも、水はあふれ続ける。', '欠陥が無くても、使う人のニーズに合わなければ、そのシステムは役に立たない。', s => GENRES.some(g => { const m = mastery(s.seen, g); return m.mastered === m.total; }), 'A small ornate stone fountain overflowing with glowing blue water.'],
  // 誓約のカード（No.108〜111）：誓約を立てて地域のルートコーズを倒した数で、1枚ずつ増える
  ['誓いの小指輪', 3, '誓約を1つ以上立てて、地域のルートコーズを倒す', 'みずから枷をはめて旅立った者に、ギルドが贈る細い指輪。内側に、立てた誓いが小さく刻まれている。', 'テストは時間・人手・環境の制約の中で行う。制約を先に確かめ、その中で何を優先するかを決める。', s => s.tally.vowBest >= 1, 'A slender silver ring with a tiny glowing oath rune engraved on the inside, resting on a velvet cushion.'],
  ['二筋の誓い紐', 4, '誓約を2つ以上立てて、地域のルートコーズを倒す', '二つの誓いを編みこんだ組紐。片方がほどけかけても、もう片方が持ち主を支えるという。', '情報や文書が足りないときは、経験とリスクを手がかりに、探索的テストで確かめながら進める。', s => s.tally.vowBest >= 2, 'Two braided cords, one crimson and one gold, tied together in an intricate knot that glows softly.'],
  ['三つ星の誓約書', 4, '誓約を3つ以上立てて、地域のルートコーズを倒す', '三つの誓いに署名した者だけが読める誓約書。開くたびに、署名した日の緊張がよみがえる。', 'すべては試せない。残ったリスクを関係者に伝え、受け入れるかどうかを一緒に判断する。', s => s.tally.vowBest >= 3, 'A rolled parchment oath scroll sealed with red wax, three small glowing stars floating above it.'],
  ['四つ誓いの王冠', 5, '誓約を4つ以上立てて、地域のルートコーズを倒す', '四つの誓いを立て、なお帰ってきた者の頭にだけ載る王冠。その重さは誓いの数と同じ。', 'テストの厳しさは状況で変える。リスクが高いところほど、深く厳密にテストする。', s => s.tally.vowBest >= 4, 'A regal crown with four large gemstones of different colors, radiating golden light.'],
  // 栞のカード（No.112〜119）：言の葉の書庫で、その棚を選んで出発しルートコーズを倒すともらえる
  ...MARKS.map(([shelf, name, lore, lesson, art]): [string, number, string, string, string, (s: Save) => boolean, string] =>
    [name, 3, `言の葉の書庫で「${GENRE_LABEL[shelf]}」の棚を選んで出発し、ルートコーズを倒す`, lore, lesson, s => s.shelfBosses.includes(shelf), art]),
];

const img = (no: number) => `cards/${String(no).padStart(3, '0')}.webp`;

export const CARDS: Card[] = [
  {
    no: 1, kind: 'guild', name: 'ギルドカード', rarity: 1, lesson: '',
    lore: 'ギルドに登録した転生者に渡される身分証。持ち主の歩みを、そのまま刻んでいく。',
  },
  ...HUNT.map(([source, name, lore, lesson], i): Card => {
    const no = i + 2;
    return { no, kind: 'hunt', name, rarity: rarityOf(source), lore, lesson, source, image: img(no) };
  }),
  ...ANSWER_CARDS.map((a, i): Card => {
    const no = HUNT.length + 2 + i;
    return { no, kind: 'answer', name: a.name, rarity: a.rarity, lore: a.lore, lesson: a.lesson, genre: a.genre, questions: a.questions, image: img(no) };
  }),
  ...COND.map(([name, rarity, condition, lore, lesson, met], i): Card => {
    const no = HUNT.length + ANSWER_CARDS.length + 2 + i;
    return { no, kind: 'cond', name, rarity, lore, lesson, condition, met, image: img(no) };
  }),
];

/** 絵を描くときの説明（正解・条件つきのカード。英語） */
export const CARD_ART: Record<number, string> = Object.fromEntries([
  ...ANSWER_CARDS.map((a, i) => [HUNT.length + 2 + i, a.art]),
  ...COND.map((c, i) => [HUNT.length + ANSWER_CARDS.length + 2 + i, c[6]]),
]);

export const CARD_TOTAL = CARDS.length;

/** 誓約を n 個立ててルートコーズを倒すと届く、いちばん上の誓約のカード（No.108〜111。4つ以上は No.111） */
const VOW_FIRST = CARDS.findIndex(c => c.name === '誓いの小指輪');
export function vowCard(n: number): Card | undefined {
  return n >= 1 ? CARDS[VOW_FIRST + Math.min(n, 4) - 1] : undefined;
}

/** 持っていない枠を押したときに出す、入手の手がかり */
export function cardHint(c: Card): string {
  if (c.kind === 'hunt') {
    if (c.source === FINAL_BOSS.id) return '世界の中心にいる、最後のルートコーズを倒す';
    const r = REGIONS.find(x => c.source!.startsWith(`${x.genre}-`))!;
    // 地図の札は分野の名前で出るので、場所の名前に分野の名前を添える（34回目のプレイテスト）
    const where = `${r.place}（${r.label}）`;
    return c.source!.endsWith('-boss') ? `${where}のルートコーズを倒す` : `${where}にいるバグが落とす（倒すと半分の確率で落ちる）。拾ってギルドへ持ち帰る`;
  }
  if (c.kind === 'answer') return `「${GENRE_LABEL[c.genre!]}」の、ある知識の問題に全部正解する`;
  if (c.kind === 'cond') return c.condition!;
  return 'ギルドに登録する';
}

/** 満たした正解・条件つきのカードを記録に入れる。新しく満たしたものが無ければ、記録は変えない */
export function earnCards(s: Save): Save {
  const has = new Set(s.cards);
  const got = CARDS.filter(c => {
    if (has.has(c.no)) return false;
    if (c.kind === 'answer') return c.questions!.every(id => s.seen[id]?.ok);
    if (c.kind === 'cond') return c.met!(s);
    return false;
  }).map(c => c.no);
  return got.length ? { ...s, cards: [...s.cards, ...got] } : s;
}

export const cardOf = (source: string) => CARDS.find(c => c.source === source);

/** 持っているカードの番号（小さい順） */
export function ownedCards(s: Save): number[] {
  const got = new Set(s.cards);
  return CARDS.filter(c => {
    if (c.kind === 'guild') return true;
    if (c.kind === 'hunt') return c.source === FINAL_BOSS.id ? s.finalDefeated : s.huntCards.includes(c.source!);
    return got.has(c.no);
  }).map(c => c.no);
}

/** before から after のあいだに初めて手に入れたカード */
export function newCards(before: Save, after: Save): Card[] {
  const had = new Set(ownedCards(before));
  return ownedCards(after).filter(no => !had.has(no)).map(no => CARDS[no - 1]);
}

/** before から after で初めて手に入れたカードを、図鑑でまだ見ていないカード（unseenCards）に足す */
export function noteNewCards(before: Save, after: Save): Save {
  const got = newCards(before, after).map(c => c.no).filter(no => !after.unseenCards.includes(no));
  return got.length ? { ...after, unseenCards: [...after.unseenCards, ...got] } : after;
}

export const collectionRate = (s: Save) => ({ owned: ownedCards(s).length, total: CARD_TOTAL });

// ===== カードを手に入れた・失ったときに、女神が話すひとこと（なぜもらえたかが分かるように） =====
/** 条件つきのカード：カードの名前 → 手に入れたときのひとこと */
const COND_LINES: Record<string, string> = {
  船の切符: '船長さんの依頼、おつかれさま！ お礼に船の切符をもらえたよ。これで港町へ渡れるね！',
  水晶の鍵: '森番さんの依頼をこなしたから、水晶の鍵を預けてくれたよ！ これで森の門が開くね！',
  古い地図: '古い地図、買っちゃったね……！ 地下迷宮の入口が描いてある。ワタシの消し忘れ、見つかっちゃう……。',
  渡り鴉の羽根ペン: 'クロウさんの羽根ペン、買っちゃったね！ これで書いた報告は、読んだ人が迷わないんだって。',
  闘技場の招待状: '闘技場の招待状、買ったんだね！ ギルドの奥の闘技場で、ほかの転生者と腕くらべができるよ。……ワタシの作った問題で戦うの、ちょっと照れるね。',
  澄んだ鏡の盾: 'ノーミスでボスを倒しちゃうなんて！ 鏡みたいに澄んだ戦いぶりだったから、盾が出てきたよ！',
  ほつれた命綱: 'HP10以下から勝ちきるなんて、ヒヤヒヤしたよ〜！ 切れる寸前で持ちこたえた命綱、キミにぴったり。',
  連なる星の首飾り: '1つの戦いで10問続けて正解！ 星が10個つながって、首飾りになったよ！',
  途切れない轍: '一度も帰らずに、ルートコーズまで走りきったね！ 止まらなかった馬車の轍が、カードに残ったよ。',
  賞金稼ぎの拍車: '指名手配のバグを10体も討伐したね！ もう立派な賞金稼ぎ。この拍車をどうぞ！',
  ギルドの銀星章: 'ギルドの手配書を5枚も片づけたから、ギルドが銀の星を贈ってくれたよ！',
  使いこまれた工具袋: '道具のカードを20枚使ったね！ 使いこんだ工具袋が、すっかり手になじんでる。',
  八つ穴の鞄: '持ち枠を8枠まで広げたね！ 仕切りが8つある旅の鞄、これで準備は万全！',
  地底の灯: '地下迷宮の5階を突破！ 暗い通路で見つけたランタンだよ。この灯で、次の道を決めてね。',
  迷宮の主の角笛: '迷宮の主まで倒して、10階を踏破！ 主が持ってた角笛だよ……ワタシの試作品、片づいちゃった。',
  若葉のギルド章: 'Dランク昇格、おめでとう！ ひとり立ちした冒険者の証、若葉の章だよ！',
  銀の天秤章: 'Bランクに昇格！ 作った人とは別の目で量れる人に贈られる、銀の天秤章だよ。',
  虹の冠章: 'Sランク……！ ギルドの歴史に名前が残っちゃうね！ 虹の冠章、とっても似合ってる！',
  八方の王印: '8つの地域のルートコーズを全部倒したね！ 世界じゅうのバグが止まった証の王印だよ！',
  知恵の半月: '全体の習得率が50%に届いたよ！ 知恵が半分満ちて、半月が光りだしたね。',
  満ちる知恵の泉: 'ひとつのジャンルの問題を全部覚えたね！ 知恵があふれて、泉になったよ！',
  誓いの小指輪: '誓約を立てたまま、ルートコーズを倒したね！ 自分で枷をはめて勝った人だけの指輪だよ。',
  二筋の誓い紐: '誓約を2つも立てて勝ちきるなんて！ 2本の紐が、ほどけずにしっかり結ばれたよ。',
  三つ星の誓約書: '誓約3つでルートコーズを撃破！ この誓約書、ワタシにはとても署名できないよ……。',
  四つ誓いの王冠: '誓約を4つも立てて勝っちゃった……！ 四つの誓いの王冠、キミのものだよ！',
  ...Object.fromEntries(MARKS.map(([shelf, name]) => [name, `「${GENRE_LABEL[shelf]}」の棚のルートコーズを倒したよ！ 本の最後の頁に「${name}」が挟まってたの！`])),
};

/** カードを手に入れたときに、女神が理由を話すひとこと */
export function gotLine(c: Card): string {
  if (c.kind === 'hunt') {
    if (c.source === FINAL_BOSS.id) return '最後のルートコーズを倒したら……ワタシが最初に書いた一行が、カードになって戻ってきたよ。';
    const r = REGIONS.find(x => c.source!.startsWith(`${x.genre}-`))!;
    if (c.source === r.boss.id) return `${r.boss.name}を倒した証だよ！ 「${c.name}」、きらきら光ってる……！`;
    const q = r.quests.find(x => x.id === c.source)!;
    return `${q.name}を倒したら、「${c.name}」を落としていったよ！`;
  }
  if (c.kind === 'answer') return `${GENRE_LABEL[c.genre!]}の、つながった問題に全部正解したね！ 知識がひとつにまとまって、「${c.name}」になったよ！`;
  if (c.kind === 'cond') return COND_LINES[c.name];
  return 'ギルドへようこそ！ これがあなたのギルドカードだよ。';
}

/** 条件つきのカードを手に入れたときの女神の表情（ここに無いカードは大喜び）。自分のやらかしが見つかったときは、ごまかす */
const COND_MOODS: Record<string, Mood> = {
  古い地図: 'dodge',
  渡り鴉の羽根ペン: 'smile',
  闘技場の招待状: 'smile',
  地底の灯: 'smile',
  迷宮の主の角笛: 'teehee',
  知恵の半月: 'smile',
  三つ星の誓約書: 'dodge',
};

/** カードを手に入れたときの女神の表情。ふつうは大喜び。最後のルートコーズのカード（女神が最初に書いた一行）だけは本心の顔 */
export function gotMood(c: Card): Mood {
  if (c.kind === 'hunt' && c.source === FINAL_BOSS.id) return 'sincere';
  if (c.kind === 'cond') return COND_MOODS[c.name] ?? 'joy';
  if (c.kind === 'guild') return 'smile';
  return 'joy';
}

/** 連戦で倒れて、拾ったカードを失ったときのひとこと */
export const lostLine = (c: Card) => `「${c.name}」……落としちゃった。また倒しに行こうね。`;

/** 連戦で倒れたけれど、保険でカードを守ったときのひとこと */
export const keptLine = (c: Card) => `保険のおかげで、「${c.name}」は失わずにすんだよ！`;
