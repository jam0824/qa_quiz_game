// 闘技場の実況のおねーさん「キララ」の台詞。ギルド直属の実況係で、闘技場の司会兼実況。
// 元にしたのは『幽☆遊☆白書』の暗黒武術会の審判兼実況（小兎）の役どころと性格の向きだけ：公平でプロ意識が強く、場を盛り上げ、たまに私情が漏れる。
// 見た目・名前・台詞・口ぐせはまねしない（docs/decisions.md の「闘技場」）。
// 台詞は「言葉と表情の組」。場面ごとに、くり返し遊んでもかぶらないよう数を用意し、src/lines.ts の pickLine で選ぶ。
// どの場面の台詞を出すかは、画面の事実（点差・残りの問題・答えた秒数）から決める（chooseReaction など。25回目のプレイテストで食い違いが出たため）

/** 表情（立ち絵の種類） */
export type Cheer = 'shout' | 'smile' | 'point' | 'cheer' | 'surprise' | 'wink' | 'blush' | 'sorry' | 'serious';
export type Line = readonly [text: string, mood: Cheer];

export const ANNOUNCER = 'キララ';
export const ANNOUNCER_ROLE = '実況';

/** 立ち絵と顔のアイコン */
export const ANNOUNCER_STANDS: Record<Cheer, string> = {
  shout: 'announcer_shout.webp', smile: 'announcer_smile.webp', point: 'announcer_point.webp', cheer: 'announcer_cheer.webp', surprise: 'announcer_surprise.webp',
  wink: 'announcer_wink.webp', blush: 'announcer_blush.webp', sorry: 'announcer_sorry.webp', serious: 'announcer_serious.webp',
};
export const ANNOUNCER_FACES: Record<Cheer, string> = Object.fromEntries(
  Object.keys(ANNOUNCER_STANDS).map(k => [k, `face_announcer_${k}.webp`]),
) as Record<Cheer, string>;

// ===== どの台詞を出すか（画面の事実から決める） =====
/** 1問の最高点（予選100・決勝150）。逆転できるかを数えるのに使う */
const MAX_POINTS = { prelim: 100, final: 150 } as const;
/** 制限時間のこの割合より速くいちばんに正解したら「目にも止まらぬ早押し」と言ってよい */
const QUICK_RATIO = 0.25;

/** 自分が答えたあとの1問の場面 */
export type ReactionCtx = {
  kind: 'prelim' | 'final';
  /** 何問目か（0から）と、その回の問題数 */
  index: number;
  count: number;
  /** 席の数と、その問題に正解した人数 */
  seats: number;
  correctCount: number;
  meCorrect: boolean;
  /** いちばん速く正解した人（いなければ undefined）。ratio は答えた秒数÷制限時間 */
  fastest?: { me: boolean; ratio: number };
  /** この問題のあとの点（高い順） */
  standings: number[];
  /** 自分の順位（1から） */
  meRank: number;
  /** トップの席が、前の問題のあとと替わったか */
  leaderChanged: boolean;
};
export type Reaction =
  | 'allmiss' | 'lead-me' | 'lead' | 'border' | 'fast-me' | 'quick-me' | 'fast'
  | 'miss-me' | 'miss-me-late' | 'miss-hard' | 'miss-me-top' | 'miss-me-in'
  | 'prelim-end' | 'final-end-me' | 'final-end-other' | 'final-end-me-reversal' | 'final-end-other-reversal';

/** 残りの問題を全部いちばんに取れば、target の点に届くか */
const canCatch = (gap: number, left: number, kind: 'prelim' | 'final') => gap <= left * MAX_POINTS[kind];

export function chooseReaction(c: ReactionCtx): Reaction {
  const left = c.count - c.index - 1;
  // 最後の問題のあとは、予選なら予選の終わり、決勝なら決着を言う（「次の1問が勝負」「追いかけろ」と言っていた。26回目のプレイテスト）
  const [top, second = 0] = c.standings;
  if (left === 0) {
    if (c.kind === 'prelim') return 'prelim-end';
    // 最後の問題で単独のトップが入れ替わったら逆転の決着（逆転した人に「逃げ切りました」と言っていた。27回目）
    const reversal = c.leaderChanged && top > second;
    if (c.meRank === 1) return reversal ? 'final-end-me-reversal' : 'final-end-me';
    return reversal ? 'final-end-other-reversal' : 'final-end-other';
  }
  if (!c.correctCount) return 'allmiss';
  // トップの入れ替わりは、2問目から、単独のトップになったときだけ（1問目はその前にトップがいない。同点は入れ替わりではない）
  if (c.leaderChanged && c.index >= 1 && top > second) return c.meRank === 1 ? 'lead-me' : 'lead';
  const me = c.standings[c.meRank - 1] ?? 0;
  // 予選の終わりごろ、自分が決勝の境目（4位・5位）で、境目の点差が1問ぶんより小さければ、その争いを実況する
  if (c.kind === 'prelim' && left <= 2 && (c.meRank === 4 || c.meRank === 5)) {
    const edge = Math.abs((c.standings[3] ?? 0) - (c.standings[4] ?? 0));
    if (edge <= MAX_POINTS.prelim) return 'border';
  }
  if (c.fastest?.me) return c.fastest.ratio <= QUICK_RATIO ? 'fast-me' : 'quick-me';
  if (!c.meCorrect) {
    // 半分より多くの人がまちがえた問題なら「難しかった」
    if (c.correctCount * 2 < c.seats) return 'miss-hard';
    // 1位のまま・予選で決勝圏内（4位まで）なら「追い上げられる」とは言わない（1位なのに言っていた。26回目）
    if (c.meRank === 1) return 'miss-me-top';
    if (c.kind === 'prelim' && c.meRank <= 4) return 'miss-me-in';
    // 追う相手：予選は決勝に残る4位、決勝はトップ。残りを全部取っても届かなければ「挽回できる」とは言わない
    const target = c.kind === 'prelim' ? (c.meRank <= 4 ? 0 : c.standings[3] ?? 0) : c.meRank === 1 ? 0 : top;
    const gap = Math.max(0, target - me);
    return left > 0 && canCatch(gap, left, c.kind) ? 'miss-me' : 'miss-me-late';
  }
  return 'fast';
}

/** 最後の問題の前の台詞：予選の最後は「決勝に進む4人が決まる」、決勝は点差で逆転がありえるかを見る */
export function lastQuestionLine(kind: 'prelim' | 'final', standings: number[], meRank: number): 'prelim-last' | 'final-open' | 'final-locked-me' | 'final-locked-other' | 'final-locked-last' {
  if (kind === 'prelim') return 'prelim-last';
  const [top, second = 0] = standings;
  if (meRank === 1) return top - second > MAX_POINTS.final ? 'final-locked-me' : 'final-open';
  const me = standings[meRank - 1] ?? 0;
  if (top - me <= MAX_POINTS.final) return 'final-open';
  // 1位に届かず、ひとつ上の順位にも届かないなら「順位を上げにいこう」とも言わない（26回目）
  return (standings[meRank - 2] ?? top) - me > MAX_POINTS.final ? 'final-locked-last' : 'final-locked-other';
}

/**
 * 「わずか」「あとほんの少し」と言ってよい点差。決着・準優勝でそろえる
 * （決着は30点、準優勝は75点、最後の問題の前は150点以内で「わずか」と言い、40点差・131点差で「わずか」が出ていた。27回目）
 */
export const CLOSE_GAP = 30;

/** 決勝の決着：1位と2位の差が CLOSE_GAP までなら「わずか N点差」 */
export const finalMargin = (standings: number[]): 'close' | 'clear' => ((standings[0] ?? 0) - (standings[1] ?? 0) <= CLOSE_GAP ? 'close' : 'clear');

/** 準優勝の台詞：1位との差が CLOSE_GAP までなら「あとほんの少し」 */
export const runnerUpLine = (gap: number): 'close' | 'far' => (gap <= CLOSE_GAP ? 'close' : 'far');

/** 台詞の中の呼び名。ルートコーズの名前は文になっているので「」で囲む（「性能はリリース後に」が正解！） */
export const speaker = (name: string, quote: boolean) => (quote ? `「${name}」` : name);

// ===== 説明・入口 =====
/** はじめて闘技場に入ったときの説明（押すたびに1つずつ）。{name} はプレイヤーの名前 */
export const TUTORIAL: Line[] = [
  ['はーい、いらっしゃいませー！ ようこそ、ギルド闘技場へ！！', 'shout'],
  ['わたしは実況担当のキララ！ ギルド直属で、この闘技場の司会と実況をやってます！', 'wink'],
  ['あなたが最後のルートコーズを倒した{name}さんですね！？ うわぁ……本物だ……！', 'blush'],
  ['……コホン。失礼しました。ここは、腕に覚えのある転生者が、テストの知識を競う場所です！', 'serious'],
  ['1回の大会は8人で戦います！ まず予選8問、上位4人だけが決勝6問に進めます！', 'point'],
  ['全員が全問に答えるので、1問まちがえても終わりじゃありません！ 最後まで、あきらめないでくださいね！', 'smile'],
  ['点は、正解すれば半分は必ず入ります！ 残りの半分は速さ！ 速く正解するほど、高い点です！', 'point'],
  ['同じ点なら、正解の数が多いほうが上。それも同じなら、答えた時間の合計が短いほうが上です！', 'point'],
  ['決勝の点は1.5倍！ 予選の点は持ち越さないので、決勝は一発勝負ですよ！', 'shout'],
  ['大会には「組」があって、最初は単体組から。優勝すると結合組、総合組へと上がっていきます！', 'point'],
  ['ただし、2回続けて予選で落ちると、組が1つ下がっちゃいます。気をつけて！', 'sorry'],
  ['挑戦料は賞金で払います。勝っても負けても返しませんし、賞金も出ません！', 'serious'],
  ['そのかわり！ 勝ち上がると「称号」がもらえます！ 名乗れば、大会の席や結果に出ますよ！', 'cheer'],
  ['結果はSNSで自慢もできます！ ぜひ、わたしの実況ごと広めてくださいね！', 'wink'],
  ['今日は特別に、1回目は挑戦料なしのお試しです！ さっそく単体組で腕試し、いってみましょう！！', 'shout'],
];
/** 記録の置き場がある版だけ、説明の「SNS」の次に足す（記録がほかの人の大会に出ることを、先に知らせる。docs/backend.md） */
export const TUTORIAL_GHOST: Line = ['この闘技場には、ほかの転生者の記録も出場します！ あなたの記録も、ほかの人の大会に出ますよ。止めたいときはギルド名簿で！', 'point'];
/** 最初の説明の台詞。online なら、ほかの転生者の記録が出ることを足す */
export const tutorialLines = (online: boolean): Line[] => (online ? [...TUTORIAL.slice(0, -1), TUTORIAL_GHOST, TUTORIAL[TUTORIAL.length - 1]] : TUTORIAL);

/** 説明を聞いたすぐあと（まだ一度も出ていない） */
export const LOBBY_FIRST: Line[] = [
  ['さあ、まずはお試しの1回！「挑戦する」を押したら、選手入場です！', 'shout'],
];
/** 入口に来たとき（ふつう） */
export const LOBBY: Line[] = [
  ['今日も闘技場は満員御礼！ 挑戦、お待ちしてました！', 'shout'],
  ['お、{name}さん！ 今日も挑戦していきますか？', 'smile'],
  ['観客席の熱気、すごいでしょ！ みんな、強い転生者を見に来てるんです！', 'wink'],
  ['実況席から見てると、みんなの成長がよく分かるんですよ。……あ、{name}さんのことも、ちゃんと見てます！', 'blush'],
  ['称号の一覧は「称号・記録」から見られます！ まだ取ってない称号も、条件とあと何回かが書いてありますよ！', 'point'],
  ['公平がモットーの闘技場です！ 実況も判定も、えこひいきはしません！ ……たぶん！', 'wink'],
  ['決勝の照明、もう準備できてますよ！ あとは主役が上がってくるだけです！', 'shout'],
  ['予選は8問、決勝は6問！ 集中力の勝負ですよ！', 'serious'],
  ['今日の観客席には、ルートコーズのファンも来てるらしいです。……どういう人たちなんでしょう？', 'surprise'],
  ['ここだけの話、{name}さんの試合のとき、実況にちょっと力が入っちゃうんです。……ナイショですよ？', 'blush'],
  ['速く答えるのも大事ですけど、まずは正解！ 正解すれば半分は必ず入りますからね！', 'point'],
  ['控え室の転生者たち、みんなシラバスを読みこんでましたよ。手ごわいですよ〜！', 'wink'],
];
/** 入口に来たとき：最終防衛線を名乗っているとき */
export const LOBBY_CHAMPION: Line[] = [
  ['現役の最終防衛線、{name}さんのご来場です！！ 観客席から歓声が！', 'shout'],
  ['最終防衛線の防衛戦、いつでもどうぞ！ 挑戦者たちが手ぐすね引いて待ってますよ！', 'serious'],
  ['王者の風格ですね……！ わたし、今日も実況が楽しみです！', 'blush'],
  ['総合組のみなさん、王者の首を狙ってますよ！ 防衛、できますか！？', 'point'],
];
/** 賞金が足りないとき */
export const LOBBY_POOR: Line[] = [
  ['あれれ、挑戦料が足りないみたいです……。クエストで賞金を集めてから、また来てくださいね！', 'sorry'],
  ['挑戦料が足りません！ 地域の連戦や手配書で、賞金を稼いできましょう！ 待ってますから！', 'smile'],
];

// ===== 入場 =====
/** 大会が始まる（入場の呼び込みの最初） */
export const ENTRANCE: Line[] = [
  ['さあ、まもなく{league}の大会が始まります！ 選手入場です！！', 'shout'],
  ['お待たせしました！ {league}の大会、8人の挑戦者の入場です！', 'shout'],
  ['観客のみなさん、拍手でお迎えください！ {league}、選手入場！！', 'cheer'],
  ['照明、落とします！ {league}の大会、開幕です！！', 'serious'],
  ['{league}の舞台に、今日も8人の転生者が集まりました！ 選手、入場！！', 'shout'],
  ['実況席のキララです！ {league}の大会、まもなく始まります！ 選手入場！！', 'wink'],
];
/** 入場の呼び込み：本物の転生者のゴーストが座っているとき。{n} はその人数 */
export const ENTRANCE_GHOST: Line[] = [
  ['{league}の大会、選手入場です！ 今日は本物の転生者が{n}人、記録を引っさげて参戦！！', 'shout'],
  ['お待たせしました！ {league}の8人が入場！ ほかの世界を救った転生者も{n}人来ています！', 'cheer'],
  ['観客席がどよめいています！ {league}に、本物の転生者が{n}人！ 選手入場！！', 'surprise'],
  ['実況席のキララです！ {league}の大会、本物の転生者{n}人を迎えて開幕です！！', 'wink'],
  ['照明、落とします！ {league}の大会、本物の転生者が{n}人エントリー！ 選手入場！！', 'serious'],
  ['{league}の舞台に、腕に覚えのある転生者が集まりました！ 本物の挑戦者は{n}人！ 入場！！', 'point'],
];
/** 入場：自分の紹介。{title} は名乗っている称号（無ければ空） */
export const ENTRANCE_PLAYER: Line[] = [
  ['そして！ 最後のルートコーズを倒した英雄！ {title}{name}！！', 'shout'],
  ['お待ちかね！ 世界を救った転生者！ {title}{name}の登場だーっ！！', 'cheer'],
  ['……わたしのイチオシ！ あ、いや、公平に紹介します！ {title}{name}！！', 'blush'],
  ['最後に登場は、この人！ {title}{name}！！', 'shout'],
  ['観客席がざわついています！ {title}{name}の入場です！！', 'surprise'],
  ['テストの知識で世界を救った転生者！ {title}{name}！！', 'point'],
];

/** 予選・決勝の始め */
export const PRELIM_START = ['予選、開始です！ 上位4人が決勝へ！', '予選スタート！ 8問で4人に絞られます！', 'さあ予選開始！ 最初の1問から全力でどうぞ！', '予選、はじめ！ 決勝の照明を浴びるのは誰だ！？'];
/** 決勝の始まり。どれも「全員0点から」を言う（予選の結果の画面に「決勝の点は0から」と書いていたのを、ここで言うことにした） */
export const FINAL_START = ['決勝戦、開始！ 全員0点から、点はすべて1.5倍！', 'いよいよ決勝！ 予選の点はリセット、全員0点からです！', '決勝戦スタート！ 全員0点から、王座に座るのは誰だ！？', '決勝、はじめ！ 全員0点から、ここからが本当の勝負です！'];

// ===== 1問ごとの実況（自分が答えたあと）。{who} は名前、{sec} は秒 =====
/** 自分が速く（制限時間の4分の1より前に）いちばんに正解 */
export const REACT_FASTEST_ME: Line[] = [
  ['速いっ！！ 最速正解は{who}！ {sec}秒！！', 'surprise'],
  ['{who}、目にも止まらぬ速さ！ {sec}秒です！', 'shout'],
  ['出ました最速！ {who}、{sec}秒！ 会場がどよめいています！', 'cheer'],
  ['{sec}秒！？ {who}、読み終わる前に分かってたんですか！？', 'surprise'],
  ['最速正解、{who}！ ……かっこいい……！ あっ、実況中でした！', 'blush'],
  ['{who}、迷いがない！ {sec}秒で正解！', 'shout'],
  ['今のは速い！ {who}、{sec}秒！ 観客席から拍手が！', 'cheer'],
];
/** 自分がいちばんに正解したが、速くはない（「最速」「慎重」「じっくり」は言わない。速さと褒め方が食い違って聞こえた。26回目） */
export const REACT_QUICKEST_ME: Line[] = [
  ['{who}がいちばん乗り！ {sec}秒で正解！', 'smile'],
  ['ほかの選手が迷うなか、{who}が先に決めた！', 'point'],
  ['この1問は{who}のもの！', 'point'],
  ['{who}、落ち着いて正解！ {sec}秒！', 'smile'],
  ['答えが出るのを待ってました！ {who}、正解！', 'wink'],
  ['{who}、ここは取った！ {sec}秒！', 'point'],
];
/** ほかの人がいちばんに正解（その問題でいちばんなだけなので、全体の「リード」「抜け出した」とは言わない。26回目） */
export const REACT_FASTEST_OTHER: Line[] = [
  ['最速正解は{who}！ {sec}秒！', 'point'],
  ['{who}が速い！', 'shout'],
  ['{sec}秒！ {who}に先を越されました！', 'surprise'],
  ['{who}、この1問は速さで制しました！', 'shout'],
  ['早押しなら{who}！ 今日も指がよく動いています！', 'smile'],
  ['{who}、迷わず正解！', 'point'],
];
/** 自分がまちがえたが、まだ追いつける */
export const REACT_MISS_ME: Line[] = [
  ['おっと、{who}は今の1問を落とした！ まだまだ挽回できます！', 'sorry'],
  ['{who}、痛い1問！ 勝負はこれから！', 'serious'],
  ['{who}、次で取り返しましょう！', 'smile'],
  ['今のは{who}、届かず！', 'serious'],
  ['ああっと、{who}！ 切り替えていきましょう！', 'sorry'],
  ['{who}、ここは我慢！ 残りの問題で追い上げられます！', 'point'],
];
/** 自分がまちがえ、もう追いつけない（最後の問題・点差が大きい） */
export const REACT_MISS_ME_LATE: Line[] = [
  ['{who}、この問題は落としてしまいました……。', 'sorry'],
  ['{who}、手が届きませんでした……。', 'sorry'],
  ['{who}、今の問題は残念！ でも最後まで見届けますよ！', 'serious'],
  ['ああっ、{who}、まちがえました……！ 次の大会で取り返しましょう！', 'sorry'],
  ['{who}、この1問は取れず……。', 'sorry'],
  ['くやしい1問！ {who}、ここは届きませんでした！', 'sorry'],
];
/** 半分より多くの人がまちがえた問題で、自分もまちがえた */
export const REACT_MISS_HARD: Line[] = [
  ['今のは難しかった！ 正解できた選手は少数です！', 'surprise'],
  ['これは難問！ 多くの選手が落としました！', 'serious'],
  ['会場もざわついています！ 正解者が半分もいない難問でした！', 'surprise'],
  ['引っかかった選手が続出！', 'surprise'],
  ['今の問題、選手たちも首をかしげています……！', 'serious'],
  ['正解者は少なめ！ ここで差がつきました！', 'point'],
];
export const REACT_ALL_MISS: Line[] = [
  ['なんと、全員まちがい！ 難問です！ 解説をよく読んでおきましょう！', 'surprise'],
  ['誰も正解できず！ 今の1問、闘技場の歴史に残る難問かも……！', 'surprise'],
  ['全員まちがい！ 実況席も答えを聞いて驚いています！', 'surprise'],
  ['正解者なし！ シラバスの奥深さを見せつけられました！', 'surprise'],
  ['今の問題、全員そろって撃沈です……！', 'sorry'],
  ['全員が落とした！ 次の1問で、誰が抜け出すか！？', 'point'],
];
export const REACT_LEAD_ME: Line[] = [
  ['ここで{who}がトップに立ったーっ！！', 'shout'],
  ['順位が動いた！ トップは{who}！', 'cheer'],
  ['{who}、ついに単独トップ！！', 'shout'],
  ['抜いた！ {who}がトップに躍り出ました！', 'cheer'],
  ['トップ交代！ 先頭は{who}です！', 'shout'],
  ['{who}、首位に浮上！ このまま逃げ切れるか！？', 'point'],
];
export const REACT_LEAD_OTHER: Line[] = [
  ['トップが入れ替わった！ 先頭は{who}！', 'shout'],
  ['{who}がトップに躍り出た！ 追いかけろ！', 'point'],
  ['首位交代！ {who}が単独トップです！', 'shout'],
  ['{who}、ここでトップを奪いました！', 'surprise'],
  ['順位が動いた！ いまのトップは{who}！', 'point'],
  ['{who}が単独トップ！ 残りの問題で巻き返せるか！？', 'serious'],
];
/** 自分が1位のままでまちがえた */
export const REACT_MISS_ME_TOP: Line[] = [
  ['首位の{who}、ここでつまずいた！', 'surprise'],
  ['{who}、まちがえてもまだ首位！ 貯金が効いています！', 'serious'],
  ['{who}、まちがえました！ 後ろが迫ってきますよ！', 'surprise'],
  ['まさかの1問落とし！ {who}、首位は守れるか！？', 'surprise'],
  ['ここで首位が足踏み！ {who}、1位は守りきれるか！？', 'serious'],
  ['会場がざわついています！ トップの{who}が落としました！', 'surprise'],
];
/** 予選で決勝に残れる順位（4位まで）にいて、まちがえた */
export const REACT_MISS_ME_IN: Line[] = [
  ['{rank}位の{who}、ここは落とした！ でもまだ決勝圏内です！', 'serious'],
  ['{who}はいま{rank}位、決勝の4枠にはまだ入っています！', 'serious'],
  ['決勝圏内の{who}、ここで足踏み！ 守りきれるか！？', 'surprise'],
  ['{rank}位の{who}、気を抜けません！', 'serious'],
  ['{who}、まちがえましたが、まだ{rank}位です！', 'sorry'],
  ['{who}、1問落としました！ 後ろが追い上げてきますよ！', 'surprise'],
];
/** 予選の最後の問題のあと：自分が決勝に残った・残れなかった。{rank} は自分の順位 */
export const PRELIM_END_IN: Line[] = [
  ['予選終了！ {who}は{rank}位で、決勝進出です！', 'cheer'],
  ['予選、全8問が終わりました！ {who}、{rank}位で決勝へ！', 'shout'],
  ['これで予選終了！ {who}は{rank}位、決勝の舞台に立ちます！', 'cheer'],
  ['予選が終わりました！ {who}、{rank}位で4枠に入りました！', 'shout'],
  ['予選終了です！ {who}、決勝進出決定！ {rank}位です！', 'cheer'],
  ['全8問、終了！ {who}は{rank}位、決勝へ駒を進めます！', 'shout'],
];
export const PRELIM_END_OUT: Line[] = [
  ['予選終了……！ {who}は{rank}位、決勝には届きませんでした……。', 'sorry'],
  ['予選、全8問が終わりました。{who}は{rank}位……。', 'sorry'],
  ['これで予選終了です。{who}、{rank}位で今回はここまで……。', 'sorry'],
  ['予選終了！ {who}は{rank}位。決勝の4枠には入れませんでした……。', 'sorry'],
  ['全8問、終了。{who}、{rank}位……くやしい結果です。', 'sorry'],
  ['予選が終わりました。{who}は{rank}位、次の大会で決勝を目指しましょう！', 'smile'],
];
/** 決勝の最後の問題のあと：自分の優勝が決まった（{gap} は2位との差） */
export const FINAL_END_ME_CLOSE: Line[] = [
  ['決着ーっ！！ わずか{gap}点差で、{who}が逃げ切りました！！', 'surprise'],
  ['決まった！ その差{gap}点！ {who}、競り勝ちました！！', 'cheer'],
  ['{gap}点差の大接戦！ 制したのは{who}！！', 'surprise'],
  ['決勝終了！ {who}、{gap}点差で優勝をつかみました！！', 'cheer'],
  ['わずか{gap}点！ {who}、薄氷の勝利です！！', 'surprise'],
  ['手に汗にぎる{gap}点差！ 勝ったのは{who}！！', 'cheer'],
];
export const FINAL_END_ME_CLEAR: Line[] = [
  ['決着！ {who}、{gap}点差で文句なしの優勝です！！', 'cheer'],
  ['決勝終了！ {who}が{gap}点差で優勝を決めました！！', 'shout'],
  ['最後まで崩れず！ {who}、{gap}点差の完勝です！！', 'cheer'],
  ['これで決着！ 優勝は{who}！ 2位とは{gap}点差！！', 'shout'],
  ['{who}、堂々の逃げ切り！ {gap}点差です！！', 'cheer'],
  ['決勝終了！ 王座は{who}のもの！ {gap}点差！！', 'shout'],
];
/** 決勝の最後の問題のあと：ほかの人の優勝が決まった。{winner} は優勝した人、{gap} は自分との差、{rank} は自分の順位 */
export const FINAL_END_OTHER: Line[] = [
  ['決着！ 優勝は{winner}！ {who}は{rank}位、その差{gap}点！', 'serious'],
  ['決勝終了！ 王座は{winner}に！ {who}は{gap}点差の{rank}位！', 'serious'],
  ['これで決着！ {winner}の優勝です！ {who}、{rank}位でした！', 'sorry'],
  ['勝ったのは{winner}！ {who}は{rank}位、{gap}点及びませんでした！', 'sorry'],
  ['決勝終了です！ {winner}が逃げ切りました！ {who}は{rank}位！', 'serious'],
  ['決勝が終わりました！ 優勝は{winner}！ {who}は{gap}点差の{rank}位！', 'serious'],
];
/** 決勝の最後の問題で、自分がトップを奪って優勝した（{gap} は2位との差） */
export const FINAL_END_ME_REVERSAL: Line[] = [
  ['ぎゃ、逆転ーっ！！ 最後の1問で、{who}がトップを奪いました！！', 'surprise'],
  ['大逆転！！ ラスト1問でひっくり返した！ 優勝は{who}！！', 'shout'],
  ['最後の最後で逆転！ {who}、{gap}点差で優勝です！！', 'cheer'],
  ['信じられません！ {who}、最後の1問で首位に立ちました！！', 'surprise'],
  ['土壇場の逆転劇！ 王座は{who}のもの！ {gap}点差！！', 'shout'],
  ['ひっくり返したーっ！！ {who}、逆転優勝です！！', 'cheer'],
];
/** 決勝の最後の問題で、ほかの人がトップを奪って優勝した。{winner} は優勝した人 */
export const FINAL_END_OTHER_REVERSAL: Line[] = [
  ['逆転ーっ！！ 最後の1問で{winner}がトップを奪いました！ {who}は{rank}位！', 'surprise'],
  ['ラスト1問でひっくり返った！ 優勝は{winner}！ {who}は{gap}点差の{rank}位！', 'surprise'],
  ['土壇場の逆転！ 王座は{winner}に！ {who}は{rank}位でした！', 'serious'],
  ['最後の最後で{winner}が逆転優勝！ {who}、{rank}位です！', 'sorry'],
  ['まさかの逆転劇！ {winner}が首位に立って決着！ {who}は{rank}位！', 'surprise'],
  ['ひっくり返したのは{winner}！ {who}は{gap}点及ばず{rank}位！', 'sorry'],
];
/** 予選の終わりごろ、自分が決勝の境目（4位・5位）で競っている。{rank} は自分の順位 */
export const REACT_BORDER: Line[] = [
  ['決勝の境目は大混戦！ {who}はいま{rank}位！', 'serious'],
  ['4位と5位がせめぎあっています！ {who}は{rank}位！ 次の1問が勝負！', 'serious'],
  ['ボーダー争い、目が離せません！ {who}、いま{rank}位です！', 'surprise'],
  ['決勝の4枠目は誰の手に！？ {who}は{rank}位！', 'point'],
  ['ここが分かれ目！ {who}は{rank}位で決勝の境目にいます！', 'serious'],
  ['予選の残りわずか！ {who}、{rank}位で境目の争い！', 'shout'],
];

/** 最後の問題の前 */
export const LAST_PRELIM: Line[] = [
  ['予選、最後の問題です！ 決勝に進む4人が、これで決まります！', 'serious'],
  ['予選ラスト1問！ 決勝の4枠を勝ち取るのは誰だ！？', 'serious'],
  ['予選の最後の問題！ 境目の選手は、ここが勝負です！', 'serious'],
  ['予選もいよいよ最後の1問！ 決勝への切符をつかめ！', 'shout'],
  ['最後の1問で、決勝の顔ぶれが決まります！', 'serious'],
  ['予選ラスト！ 全員、集中してください！', 'serious'],
];
export const LAST_FINAL_OPEN: Line[] = [
  ['最後の問題です！ 泣いても笑っても、これで決まります！', 'serious'],
  ['ラスト1問！ 逆転は、まだありえます！', 'serious'],
  ['いよいよ最後の問題！ 会場が静まり返りました……！', 'serious'],
  ['決勝、最後の問題！ 優勝の行方は、この1問に！', 'serious'],
  ['ラスト1問！ まだ何が起きてもおかしくありません！', 'surprise'],
  ['最後の問題です！ 1.5倍の点が、すべてを決めます！', 'serious'],
];
/** 最後の問題の前、自分がもう逃げ切りを決めている */
export const LAST_FINAL_LOCKED_ME: Line[] = [
  ['最後の問題です！ {who}、優勝はほぼ手の中！ 最後まで決めきって！', 'serious'],
  ['ラスト1問！ {who}の独走、このまま締めくくれるか！', 'point'],
  ['最後の問題！ {who}、王座が見えています！', 'wink'],
  ['決勝ラスト！ {who}の優勝は目前！ きれいに決めましょう！', 'serious'],
  ['最後の1問！ 大差のトップ、{who}！', 'shout'],
  ['ラスト1問です！ {who}、満点で締めて記録を伸ばせ！', 'point'],
];
/** 最後の問題の前、自分は1位にも、ひとつ上の順位にも届かない */
export const LAST_FINAL_LOCKED_LAST: Line[] = [
  ['最後の問題です！ 優勝は{who}が濃厚！ 最後の1問、しっかり決めて締めくくりましょう！', 'serious'],
  ['ラスト1問！ 決勝の舞台の最後、悔いの残らない1問を！', 'serious'],
  ['最後の問題！ 結果はほぼ見えましたが、全問正解で締めましょう！', 'point'],
  ['決勝ラスト！ 最後の1問、味わって解いてください！', 'smile'],
  ['最後の1問です！ 決勝の経験を、次の大会につなげましょう！', 'smile'],
  ['ラスト1問！ 最後まで全力で！', 'serious'],
];
/** 最後の問題の前、自分はもう1位に届かない */
export const LAST_FINAL_LOCKED_OTHER: Line[] = [
  ['最後の問題です！ 1点でも多く、順位を上げにいきましょう！', 'serious'],
  ['ラスト1問！ 優勝は{who}が濃厚ですが、2位争いはまだ分かりません！', 'serious'],
  ['最後の問題！ ひとつでも上の順位へ！', 'point'],
  ['決勝ラスト！ トップの{who}を、せめて追い詰めたい！', 'serious'],
  ['最後の1問！ 表彰台の順番は、まだ動きます！', 'point'],
  ['ラスト1問です！ 悔いの残らない1問を！', 'serious'],
];

// ===== 予選の結果 =====
export const PRELIM_PASS: Line[] = [
  ['予選通過、おめでとうございます！ 決勝でも暴れてください！', 'cheer'],
  ['決勝進出です！ 決勝の照明が{name}さんを待ってますよ！', 'shout'],
  ['予選、堂々の通過！ このまま優勝まで駆け上がりましょう！', 'wink'],
  ['決勝の4人に残りました！ ここからは一発勝負です！', 'point'],
];
export const PRELIM_PASS_EDGE: Line[] = [
  ['4位、ぎりぎりで予選通過！ 心臓が止まるかと思いました……！', 'surprise'],
  ['滑りこみセーフ！ 4位通過です！ ……わたし、いま声が裏返ってました？', 'blush'],
  ['境目を守りきりました！ 4位で決勝へ！', 'surprise'],
];
export const PRELIM_OUT: Line[] = [
  ['予選敗退……。またの挑戦を待ってます！', 'sorry'],
  ['今回はここまで……。くやしいときほど、次は強くなれますよ！', 'sorry'],
  ['予選敗退です……。でも観客席から、拍手が聞こえます！ いい勝負でした！', 'sorry'],
  ['今日は届きませんでした……。次は決勝の照明の下で会いましょう！', 'smile'],
];
/**
 * 予選で落ちたときの、結果の画面の最初の台詞。予選の結果の画面で慰めているので、ここでは慰めをくり返さず、結果を見せる言葉にする
 * （実況の吹き出し・予選の結果・結果の画面と、慰めが3回続いていた。2026-12-08）
 */
export const PRELIM_OUT_RESULT: Line[] = [
  ['おつかれさまでした！ 今日の成績はこちらです！', 'smile'],
  ['本日の記録をお見せします！', 'point'],
  ['おつかれさまでした！ また実況させてくださいね！', 'wink'],
  ['大会、おつかれさまでした！ これが今日の結果です！', 'smile'],
  ['今日の戦いの記録です！ 1問ずつ、ちゃんと見てましたよ！', 'point'],
  ['おつかれさまでした！ 会場の片づけが始まる前に、結果をどうぞ！', 'wink'],
];

/** 結果の画面の最初の台詞の場面：優勝・準優勝・決勝のそれ以下・予選で落ちた */
export const resultOpening = (place: number, finalist: boolean): 'champion' | 'second' | 'rest' | 'out' =>
  !finalist ? 'out' : place === 1 ? 'champion' : place === 2 ? 'second' : 'rest';

/** 予選を5位で落ちた（決勝まであと一歩） */
export const PRELIM_OUT_EDGE: Line[] = [
  ['惜しい！ 5位、決勝まであと一歩でした！', 'sorry'],
  ['あとひとつ順位が上なら決勝でした……！ 次こそ！', 'sorry'],
];

// ===== 決勝の結果 =====
export const CHAMPION: Line[] = [
  ['優勝はーーっ！！ {name}！！ おめでとうございまーす！！', 'cheer'],
  ['決まったーっ！！ {league}の頂点に立ったのは、{name}！！', 'cheer'],
  ['優勝！ {name}！！ 会場、総立ちです！！', 'shout'],
  ['やったぁ！ ……あっ、失礼しました！ 優勝は{name}！！ 実況、つい喜んじゃいました！', 'blush'],
  ['{league}、制覇！！ {name}、おめでとうございます！！', 'cheer'],
  ['王座に座ったのは{name}！！ 見事な優勝です！！', 'shout'],
];
export const RUNNER_UP_CLOSE: Line[] = [
  ['準優勝！ 優勝まで、あとほんの少しでした！ 堂々の2位です！', 'smile'],
  ['惜しくも2位！ わずかな差でした！', 'sorry'],
  ['準優勝！ 次は、あの1位の席に座りましょう！', 'point'],
];
export const RUNNER_UP_FAR: Line[] = [
  ['準優勝です！ 決勝で2位、立派な成績ですよ！', 'smile'],
  ['2位！ 今日の優勝者は強かった……！ 次は追いつきましょう！', 'point'],
  ['準優勝！ 表彰台の2段目です！', 'smile'],
];
export const FINAL_REST: Line[] = [
  ['決勝の舞台に立っただけでも、すごいことです！ 次は優勝の席へ！', 'smile'],
  ['今回は{place}位！ 決勝の経験は、次の大会で生きますよ！', 'point'],
  ['{place}位で決勝を終えました！ 決勝の照明、似合ってましたよ！', 'wink'],
];

// ===== 組・称号 =====
/** 組が上がった。{league} は上がった先の組 */
export const PROMOTE: Line[] = [
  ['そして！ {name}さんは{league}へ昇格です！！ 次の相手は、もっと手ごわいですよ！', 'shout'],
  ['昇格！ {league}への挑戦権を手に入れました！ 新しい組で待ってます！', 'cheer'],
  ['{league}へ昇格！ 組の紋章も、ひとつ豪華になりました！', 'cheer'],
  ['おめでとうございます！ 次の舞台は{league}です！', 'shout'],
  ['{name}さん、{league}入り！ 観客の期待も高まります！', 'wink'],
  ['{league}への扉が開きました！ ここからが本番ですよ！', 'point'],
];
/** 総合組へ上がった（いちばん上の組。ルートコーズたちが待つ） */
export const PROMOTE_SYSTEM: Line[] = [
  ['ついに総合組へ昇格！！ そこには、更生したルートコーズたちが待っています！', 'surprise'],
  ['総合組！ 闘技場のいちばん上の組です！ 最終防衛線の称号を目指しましょう！', 'shout'],
];
export const DEMOTE: Line[] = [
  ['2回続けて予選敗退なので、{league}へ……。でも、すぐに戻ってこられます！', 'sorry'],
  ['{league}で、もう一度鍛え直しです！ わたし、ちゃんと実況してますから！', 'smile'],
  ['いったん{league}へ。助走をつけて、また上がってきましょう！', 'smile'],
  ['{league}から出直しです！ 実況席から見守ってますね！', 'point'],
];
/** 称号を手に入れた（ふつう） */
export const NEW_TITLE: Line[] = [
  ['称号【{title}】を手に入れました！ さっそく名乗ってみませんか！？', 'cheer'],
  ['出ました、新しい称号！ 【{title}】！ 似合ってますよ！', 'wink'],
  ['【{title}】の称号、獲得です！ これは自慢していいやつです！', 'shout'],
  ['称号【{title}】！ 記録の一覧に、また一つ札が並びました！', 'point'],
  ['【{title}】、いただきました！ 札を押せば名乗れますよ！', 'smile'],
  ['新しい称号【{title}】！ 次の入場で、わたしが呼んじゃいます！', 'wink'],
  ['【{title}】！ その名に恥じない戦いぶりでした！', 'shout'],
  ['称号【{title}】、獲得！ 会場から拍手が送られています！', 'cheer'],
  ['【{title}】の札が出ました！ 結果を共有して自慢しちゃいましょう！', 'wink'],
  ['おお、【{title}】！ 名乗ったら、観客がざわつきますよ！', 'surprise'],
];
/** 珍しい称号（虹の札） */
export const NEW_TITLE_RARE: Line[] = [
  ['こ、これは……！ 虹の札、【{title}】！！ 闘技場でもめったに見られません！！', 'surprise'],
  ['虹色の称号【{title}】！！ 読み上げる声が震えちゃいます……！', 'blush'],
  ['【{title}】！！ 伝説級の称号です！！ 会場、大歓声！！', 'cheer'],
];
/** 最終防衛線：守った・外れた */
export const DEFENDED: Line[] = [
  ['最終防衛線、防衛成功！！ 王者の座は揺るがない！！', 'cheer'],
  ['防衛成功です！ この人の前では、どんなバグも通れません！', 'shout'],
  ['王者、健在！ 最終防衛線は破られませんでした！', 'cheer'],
];
export const LOST_CHAMPION: Line[] = [
  ['最終防衛線の称号は、いったんお預けです……。取り返しに来てくださいね！', 'sorry'],
  ['王座は明け渡しに……。でも、また奪い返せます！', 'sorry'],
];

/** 大会中によく出る場面の台詞の数（かぶりにくさのテストに使う） */
export const LINES_PER_SCENE: Record<string, number> = {
  entrance: ENTRANCE.length, entranceGhost: ENTRANCE_GHOST.length, entrancePlayer: ENTRANCE_PLAYER.length, fastestMe: REACT_FASTEST_ME.length, quickestMe: REACT_QUICKEST_ME.length,
  fastestOther: REACT_FASTEST_OTHER.length, missMe: REACT_MISS_ME.length, missMeLate: REACT_MISS_ME_LATE.length, missHard: REACT_MISS_HARD.length,
  allMiss: REACT_ALL_MISS.length, leadMe: REACT_LEAD_ME.length, leadOther: REACT_LEAD_OTHER.length, border: REACT_BORDER.length,
  lastPrelim: LAST_PRELIM.length, lastOpen: LAST_FINAL_OPEN.length, lastLockedMe: LAST_FINAL_LOCKED_ME.length, lastLockedOther: LAST_FINAL_LOCKED_OTHER.length,
  champion: CHAMPION.length, promote: PROMOTE.length, newTitle: NEW_TITLE.length,
  missMeTop: REACT_MISS_ME_TOP.length, missMeIn: REACT_MISS_ME_IN.length, prelimEndIn: PRELIM_END_IN.length, prelimEndOut: PRELIM_END_OUT.length, prelimOutResult: PRELIM_OUT_RESULT.length,
  finalEndMeClose: FINAL_END_ME_CLOSE.length, finalEndMeClear: FINAL_END_ME_CLEAR.length, finalEndOther: FINAL_END_OTHER.length, lastLockedLast: LAST_FINAL_LOCKED_LAST.length,
  finalEndMeReversal: FINAL_END_ME_REVERSAL.length, finalEndOtherReversal: FINAL_END_OTHER_REVERSAL.length,
};

/** 文の中の {name} などを差しこむ */
export function fill(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
}
