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
/** 決勝の途中で、自分のいるトップ争いを実況する点差（1問の最高点 150 よりずっと小さい、競り合いの差） */
const DUEL_GAP = 10;
/** 連続正解を褒める節目（毎問言うと、ほかの実況が出なくなる） */
export const STREAK_MILESTONES = [3, 7, 12];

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
  /** 自分が続けて正解している数（この大会で、いまの答えまで）と、ここまで全問正解か */
  meStreak?: number;
  perfect?: boolean;
  /** この問題の前の自分の順位 */
  prevMeRank?: number;
  /** この問題で、自分より上にいた本物の転生者（ゴースト）を抜いたか */
  passedGhost?: boolean;
  /** ひとつ上の順位の人との点差（自分が1位なら undefined） */
  aboveGap?: number;
  /** その人との、この問題の前の点差（差が縮んだときだけ「迫る」と言う） */
  aboveGapBefore?: number;
  /** 自分はまちがえたが、2つ選ぶで1つは合っていた */
  meNear?: boolean;
};
export type Reaction =
  | 'allmiss' | 'lead-me' | 'lead' | 'border' | 'fast-me' | 'quick-me' | 'fast'
  | 'miss-me' | 'miss-me-late' | 'miss-hard' | 'miss-me-top' | 'miss-me-in'
  | 'prelim-end' | 'final-end-me' | 'final-end-other' | 'final-end-me-reversal' | 'final-end-other-reversal' | 'duel'
  | 'streak-me' | 'perfect-me' | 'rise-in' | 'pass-ghost' | 'duel-take'
  | 'correct-me' | 'correct-me-top' | 'correct-me-chase' | 'miss-lost-lead' | 'miss-near' | 'miss-close'
  | 'correct-me-overtaken' | 'correct-me-top-close' | 'final-end-lost-lead' | 'final-end-perfect-lost';

/** 残りの問題を全部いちばんに取れば、点差（gap）を埋められるか */
const canCatch = (gap: number, left: number, kind: 'prelim' | 'final') => gap <= left * MAX_POINTS[kind];

export function chooseReaction(c: ReactionCtx): Reaction {
  const left = c.count - c.index - 1;
  // 最後の問題のあとは、予選なら予選の終わり、決勝なら決着を言う（「次の1問が勝負」「追いかけろ」と言っていた。26回目のプレイテスト）
  const [top, second = 0] = c.standings;
  if (left === 0) {
    if (c.kind === 'prelim') return 'prelim-end';
    // 最後の問題で単独のトップが入れ替わったら逆転の決着（逆転した人に「逃げ切りました」と言っていた。27回目）
    const reversal = c.leaderChanged && top > second;
    // 全問正解で優勝を逃したら、自分の全問正解から言う（「逆転ーっ！！ 名無しの転生者が…」と相手から始まった。50回目）
    if (c.meRank > 1 && c.perfect) return 'final-end-perfect-lost';
    // 首位から最後の問題で落ちたら「惜しい」の決着（「土壇場の逆転！ 王座はウサコに！」と相手の話だけだった。33回目）
    if (c.meRank > 1 && c.prevMeRank === 1) return 'final-end-lost-lead';
    if (c.meRank === 1) return reversal ? 'final-end-me-reversal' : 'final-end-me';
    return reversal ? 'final-end-other-reversal' : 'final-end-other';
  }
  if (!c.correctCount) return 'allmiss';
  // 自分のことを、ほかの人の首位交代より先に言う（褒める台詞や点差の実況が、首位交代の台詞に負けていた。31回目のプレイテスト）
  const leadChanged = c.leaderChanged && c.index >= 1 && top > second;
  // 決勝で、自分のいるトップ争いが DUEL_GAP 点差までで首位が入れ替わったら、点差つきで言う（474対473 で「先頭に立ちました！」だけだった。31回目）
  const duelRace = c.kind === 'final' && c.index >= 1 && c.meRank <= 2 && top - second <= DUEL_GAP;
  // 自分も正解したのに速さで抜かれたら、ほかの人の首位交代ではなく、自分の正解から言う（33回目）
  if (duelRace && leadChanged && c.meCorrect && c.meRank > 1) return 'correct-me-overtaken';
  if (duelRace && leadChanged) return 'duel-take';
  // トップの入れ替わりは、2問目から、単独のトップになったときだけ（1問目はその前にトップがいない。同点は入れ替わりではない）
  if (leadChanged && c.meRank === 1) return 'lead-me';
  const me = c.standings[c.meRank - 1] ?? 0;
  // 予選で、5位以下から決勝圏内（4位まで）に上がった
  // （1問目の前は全員0点で順位に意味が無いので、2問目から）
  if (c.kind === 'prelim' && c.index >= 1 && c.prevMeRank !== undefined && c.prevMeRank > 4 && c.meRank <= 4) return 'rise-in';
  // 本物の転生者を抜いた・連続正解の節目は、めったに出ない手柄なので、いちばんに正解した褒め言葉より先に言う
  if (c.meCorrect && c.passedGhost && c.index >= 1) return 'pass-ghost';
  if (c.meCorrect && c.meStreak && STREAK_MILESTONES.includes(c.meStreak)) return c.perfect && c.meStreak >= 4 ? 'perfect-me' : 'streak-me';
  if (c.fastest?.me) return c.fastest.ratio <= QUICK_RATIO ? 'fast-me' : 'quick-me';
  // 予選の終わりごろ、自分が決勝の境目（4位・5位）で、境目の点差が1問ぶんより小さければ、その争いを実況する
  // 自分が正解したときは、境目の争い・トップ争いより自分を褒める（33回目）
  if (!c.meCorrect && c.kind === 'prelim' && left <= 2 && (c.meRank === 4 || c.meRank === 5)) {
    const edge = Math.abs((c.standings[3] ?? 0) - (c.standings[4] ?? 0));
    if (edge <= MAX_POINTS.prelim) return 'border';
  }
  // 決勝で、自分が1位か2位のトップ争いが競っていれば、その点差を言う（僅差の山場を拾っていなかった。30回目）
  if (duelRace && !c.meCorrect) return 'duel';
  // 自分が正解したら、いちばんでなくても自分を褒める。ほかの人の最速・首位交代より先に（プレイヤーびいき。
  // 本人が首位で11問連続正解中でも、ほかの人の最速を褒めていた。32回目のプレイテスト）
  if (c.meCorrect) {
    // 2位と同点のときは「0点差」と言わない
    if (c.meRank === 1) return duelRace && top > second ? 'correct-me-top-close' : 'correct-me-top';
    // 「迫る」は、ひとつ上の人との差が縮んだときだけ（差が開いたのに「詰めました！」と言っていた。33回目）
    const closer = c.aboveGapBefore !== undefined && c.aboveGap !== undefined && c.aboveGap < c.aboveGapBefore;
    return closer && c.aboveGap! > 0 && c.aboveGap! <= CLOSE_GAP ? 'correct-me-chase' : 'correct-me';
  }
  // 自分のミスで首位を明け渡したら、惜しいと寄り添う（ほかの人の首位交代だけを言っていた。32回目）
  if (c.prevMeRank === 1 && c.meRank > 1 && c.index >= 1) return 'miss-lost-lead';
  // 2つ選ぶで1つは合っていた・ひとつ上の人と DUEL_GAP 点差までなら「惜しい！」（何も言っていなかった。32回目）
  if (c.meNear) return 'miss-near';
  if (c.aboveGap !== undefined && c.aboveGap > 0 && c.aboveGap <= DUEL_GAP && c.index >= 1) return 'miss-close';
  if (leadChanged) return 'lead';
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
export function lastQuestionLine(kind: 'prelim' | 'final', standings: number[], meRank: number): 'prelim-last' | 'final-open' | 'final-open-me' | 'final-locked-me' | 'final-locked-other' | 'final-locked-last' {
  if (kind === 'prelim') return 'prelim-last';
  const [top, second = 0] = standings;
  // 首位で迎えるなら、守りきれるかを言う（109点差の首位に「逆転は、まだありえます！」と言っていた。33回目）
  if (meRank === 1) return top - second > MAX_POINTS.final ? 'final-locked-me' : 'final-open-me';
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

/** 「たった N点」と言ってよい点差（1問の速さの差くらい） */
export const NECK_GAP = 5;
/**
 * 点差の段階：同点・たった（NECK_GAP まで）・わずか（CLOSE_GAP まで）・ふつう。
 * 748対747 の1点差で負けても「わずかな差でした」と言うだけで、何点差かを言っていなかった（30回目のプレイテスト）
 */
export type Margin = 'tie' | 'neck' | 'close' | 'clear';
export const marginTier = (gap: number): Margin => (gap <= 0 ? 'tie' : gap <= NECK_GAP ? 'neck' : gap <= CLOSE_GAP ? 'close' : 'clear');

/** 決勝の最後の問題のあと（逆転でないとき）の場面。自分が2位なら、1位との点差の段階で言い分ける */
export function finalEndScene(meRank: number, standings: number[]): `me-${Margin}` | `other-${Exclude<Margin, 'clear'>}` | 'other' {
  const m = marginTier((standings[0] ?? 0) - (standings[1] ?? 0));
  if (meRank === 1) return `me-${m}`;
  return meRank === 2 && m !== 'clear' ? `other-${m}` : 'other';
}

/** 同点のときの決め手（順位は点 → 正解の数 → 答えた時間の合計で決める）。a が上の人 */
export const tieBreakBy = (a: { correct: number; time: number }, b: { correct: number; time: number }): string => (a.correct !== b.correct ? '正解の数' : '答えの速さ');

/**
 * 予選の最後の問題のあとの場面。決勝の境目（4位と5位）との差が CLOSE_GAP までならその点差を、
 * 境目が離れていても上位4人がひしめいていれば「大混戦」を言う（597・596・588・584 の団子を流していた。30回目）。
 * gap は、通った人は5位との差（大混戦なら1位と4位の差）、落ちた人は4位との差
 */
export function prelimEndScene(standings: number[], meRank: number, prevMeRank?: number): { scene: 'in' | 'in-tie' | 'in-close' | 'in-pack' | 'out' | 'out-tie' | 'out-close' | 'out-fell'; gap: number } {
  const me = standings[meRank - 1] ?? 0;
  if (meRank <= 4) {
    const gap = me - (standings[4] ?? 0);
    if (gap <= 0) return { scene: 'in-tie', gap: 0 };
    if (gap <= CLOSE_GAP) return { scene: 'in-close', gap };
    const spread = (standings[0] ?? 0) - (standings[3] ?? 0);
    return spread <= CLOSE_GAP ? { scene: 'in-pack', gap: spread } : { scene: 'in', gap };
  }
  const gap = (standings[3] ?? 0) - me;
  if (gap <= 0) return { scene: 'out-tie', gap: 0 };
  if (gap <= CLOSE_GAP) return { scene: 'out-close', gap };
  // 最後の問題で決勝圏から落ちたら、点差が大きくても「惜しい」（33回目）
  return prevMeRank !== undefined && prevMeRank <= 4 ? { scene: 'out-fell', gap } : { scene: 'out', gap };
}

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
  ['ただし、2回続けて予選で落ちると、組が1つ下がっちゃいます。上がったばかりの組では、最初の2回は落ちても大丈夫ですよ！', 'sorry'],
  ['挑戦料は、手持ちの賞金から払います。勝っても負けても戻りませんし、優勝しても賞金は増えません！', 'serious'],
  ['そのかわり！ 勝ち上がると「称号」がもらえます！ 名乗れば、大会の席や結果に出ますよ！', 'cheer'],
  ['結果はSNSで自慢もできます！ ぜひ、わたしの実況ごと広めてくださいね！', 'wink'],
  ['今日は特別に、1回目は挑戦料なしのお試しです！ さっそく単体組で腕試し、いってみましょう！！', 'shout'],
];
/** 記録の置き場がある版だけ、説明の「SNS」の次に足す（記録がほかの人の大会に出ることを、先に知らせる。docs/backend.md） */
export const TUTORIAL_GHOST: Line = ['この闘技場には、ほかの転生者の記録も出場します！ あなたの記録も、ほかの人の大会に出ますよ。止めたいときはギルド名簿で！', 'point'];
/**
 * 最初の説明で、最後のルートコーズを倒していない人に言う台詞（TUTORIAL の3つ目の代わり）。
 * 闘技場は交換所の招待状で開くので、クリアの前にも入れる（2026-12-08）
 */
export const TUTORIAL_NEWCOMER: Line = ['招待状、たしかに受け取りました！ あなたが{name}さんですね！ ギルドで噂の転生者だ……！', 'blush'];
/** 最初の説明の台詞。online なら、ほかの転生者の記録が出ることを足す。hero（最後のルートコーズを倒した）でなければ、英雄として迎えない */
export const tutorialLines = (online: boolean, hero: boolean): Line[] => {
  const base = hero ? TUTORIAL : TUTORIAL.map((l, i) => (i === 2 ? TUTORIAL_NEWCOMER : l));
  return online ? [...base.slice(0, -1), TUTORIAL_GHOST, base[base.length - 1]] : base;
};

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
  ['{name}さん、いらっしゃいませ！ 今日も最高の実況をお約束します！', 'smile'],
  ['お待ちしてました、{name}さん！ 観客もそわそわしてますよ！', 'wink'],
  ['{name}さんの名前がアナウンスされると、会場がわくんです！', 'cheer'],
  ['今日はどんな戦いを見せてくれるんでしょう！ わくわくします！', 'shout'],
  ['{name}さんの早押し、観客の間で噂になってますよ！', 'wink'],
  ['ようこそ闘技場へ！ 今日の主役は、もちろん{name}さんです！', 'cheer'],
  ['準備はいいですか？ 照明もマイクも、いつでもいけます！', 'point'],
  ['{name}さんが来ると、実況席の空気が明るくなるんです！', 'blush'],
  ['今日もいい顔してますね！ 勝てる気がします！', 'smile'],
  ['挑戦者の控え室、{name}さんの話でもちきりでしたよ！', 'surprise'],
  ['称号、増やしにいきましょう！ 実況席が全力で応援します！', 'shout'],
  ['おかえりなさい、{name}さん！ 闘技場はいつでも開いてます！', 'smile'],
];
/** 入口に来たとき：最終防衛線を名乗っているとき */
export const LOBBY_CHAMPION: Line[] = [
  ['現役の最終防衛線、{name}さんのご来場です！！ 観客席から歓声が！', 'shout'],
  ['最終防衛線の防衛戦、いつでもどうぞ！ 挑戦者たちが手ぐすね引いて待ってますよ！', 'serious'],
  ['王者の風格ですね……！ わたし、今日も実況が楽しみです！', 'blush'],
  ['総合組のみなさん、王者の首を狙ってますよ！ 防衛、できますか！？', 'point'],
  ['王者{name}さんのご来場！！ 総合組の挑戦者たち、緊張してますよ！', 'shout'],
  ['最終防衛線の持ち主、今日も王座を守りに来てくれました！', 'cheer'],
  ['王者の入場は、やっぱり迫力が違いますね……！', 'blush'],
  ['防衛戦の実況、いちばん燃えるんです！ 今日もよろしくお願いします！', 'shout'],
  ['{name}さんの王座、誰が崩しに来るんでしょう！ 見ものです！', 'point'],
  ['現役王者、ご来場！ 観客席は満員です！', 'cheer'],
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
  ['{league}の大会、開幕です！ 今日の主役は誰だ！？', 'shout'],
  ['満員の観客席に囲まれて、{league}の大会が始まります！', 'cheer'],
  ['さあ、{league}の熱い戦いの始まりです！ 選手入場！！', 'shout'],
  ['{league}の大会へようこそ！ 8人の挑戦者、入場です！', 'smile'],
  ['お待ちかね、{league}の大会！ 選手のみなさん、どうぞ！', 'cheer'],
  ['闘技場に歓声がこだまします！ {league}、開幕！！', 'shout'],
];
/** 入場の呼び込み：本物の転生者のゴーストが座っているとき。{n} はその人数 */
export const ENTRANCE_GHOST: Line[] = [
  ['{league}の大会、選手入場です！ 今日は本物の転生者が{n}人、記録を引っさげて参戦！！', 'shout'],
  ['お待たせしました！ {league}の8人が入場！ ほかの世界の転生者も{n}人来ています！', 'cheer'],
  ['観客席がどよめいています！ {league}に、本物の転生者が{n}人！ 選手入場！！', 'surprise'],
  ['実況席のキララです！ {league}の大会、本物の転生者{n}人を迎えて開幕です！！', 'wink'],
  ['照明、落とします！ {league}の大会、本物の転生者が{n}人エントリー！ 選手入場！！', 'serious'],
  ['{league}の舞台に、腕に覚えのある転生者が集まりました！ 本物の挑戦者は{n}人！ 入場！！', 'point'],
  ['{league}に本物の転生者が{n}人！ 今日の大会は一味違います！', 'surprise'],
  ['ほかの世界の腕自慢{n}人が、{league}に挑みに来ました！ 選手入場！！', 'shout'],
  ['本物の記録が{n}人ぶん、{league}の席に座ります！ 開幕です！', 'point'],
  ['{league}の大会、本物の転生者{n}人との真剣勝負！ 入場！！', 'shout'],
  ['観客が待っていたのはこれ！ 本物の転生者{n}人が{league}に参戦！', 'cheer'],
  ['{league}、本物の挑戦者{n}人を迎えて、選手入場です！！', 'shout'],
];
/** 入場：自分の紹介。{title} は名乗っている称号（無ければ空） */
export const ENTRANCE_PLAYER: Line[] = [
  ['……わたしのイチオシ！ あ、いや、公平に紹介します！ {title}{name}！！', 'blush'],
  ['そして、この人の登場です！ {title}{name}！！', 'shout'],
  ['観客席がざわついています！ {title}{name}の入場です！！', 'surprise'],
  ['会場の空気が変わりました！ {title}{name}、入場！！', 'surprise'],
  ['待ってました！ {title}{name}！！', 'cheer'],
  ['みなさん、大きな拍手を！ {title}{name}の登場です！！', 'cheer'],
  ['本日の注目選手！ {title}{name}！！', 'point'],
  ['ギルドが誇る転生者！ {title}{name}！！', 'shout'],
  ['照明、この人に！ {title}{name}！！', 'cheer'],
  ['観客席から名前を呼ぶ声が！ {title}{name}、入場です！！', 'cheer'],
  ['……実況席、ちょっと緊張してます！ {title}{name}！！', 'blush'],
  ['お待たせしました、主役の登場！ {title}{name}！！', 'cheer'],
  ['この人の早押しを見に来た方も多いはず！ {title}{name}！！', 'wink'],
  ['堂々の入場！ {title}{name}！！', 'shout'],
  ['依頼で鍛えた知識、ここで見せてもらいましょう！ {title}{name}！！', 'point'],
  ['観客のみなさん、この名前を覚えてください！ {title}{name}！！', 'cheer'],
  ['今日の台風の目になるか！？ {title}{name}！！', 'surprise'],
  ['シラバスを味方につけた転生者！ {title}{name}！！', 'point'],
  ['拍手でお迎えください！ {title}{name}、入場！！', 'cheer'],
  ['招待状を握りしめて、この人が来た！ {title}{name}！！', 'wink'],
  ['バグ退治の腕は確かな転生者！ {title}{name}！！', 'shout'],
];
/** 自分の入場の紹介：最後のルートコーズを倒した人にだけ混ぜる台詞（クリアの前に入った人を英雄と呼ばない。2026-12-08） */
export const ENTRANCE_PLAYER_HERO: Line[] = [
  ['そして！ 最後のルートコーズを倒した英雄！ {title}{name}！！', 'shout'],
  ['お待ちかね！ 世界を救った転生者！ {title}{name}の登場だーっ！！', 'cheer'],
  ['テストの知識で世界を救った転生者！ {title}{name}！！', 'point'],
  ['世界を救った知識は、闘技場でも健在か！？ {title}{name}！！', 'shout'],
  ['英雄の帰還です！ {title}{name}！！', 'shout'],
  ['あの最後のルートコーズを倒した腕前、今日も見せてくれるか！ {title}{name}！！', 'point'],
  ['最後のルートコーズまで倒した英雄に、ルートコーズたちが震えています！ {title}{name}！！', 'shout'],
];
/** 入場：最終防衛線を持っている人の紹介（防衛戦なのに「今日の台風の目になるか！？」と挑戦者扱いしていた。32回目） */
export const ENTRANCE_PLAYER_CHAMPION: Line[] = [
  ['お待たせしました！ 最終防衛線の防衛戦！ 王者、{title}{name}！！', 'shout'],
  ['挑戦者たちが狙うのはこの人の首！ 現役の王者、{title}{name}！！', 'surprise'],
  ['王者の入場です！ 今日も防衛なるか！ {title}{name}！！', 'cheer'],
  ['総合組の頂点に立つ人！ {title}{name}、防衛戦に登場！！', 'shout'],
  ['観客席、総立ち！ 最終防衛線を背負って、{title}{name}！！', 'cheer'],
  ['この人を倒さない限り、王座は動きません！ {title}{name}！！', 'point'],
  ['王座を守りに来ました！ {title}{name}の入場です！！', 'cheer'],
  ['防衛戦の幕開けです！ 迎え撃つのは王者、{title}{name}！！', 'shout'],
  ['現役の最終防衛線！ {title}{name}が、今日もここに立ちます！！', 'cheer'],
  ['王者の貫禄！ {title}{name}、堂々の入場！！', 'shout'],
  ['……実況席も緊張の防衛戦！ 王者、{title}{name}！！', 'blush'],
  ['王座の主のお出ましです！ {title}{name}！！', 'surprise'],
];
/** 自分の入場の紹介の台詞。hero（最後のルートコーズを倒した）なら英雄の台詞も混ぜる */
export const entrancePlayerLines = (hero: boolean, champion = false): Line[] =>
  champion ? ENTRANCE_PLAYER_CHAMPION : hero ? [...ENTRANCE_PLAYER, ...ENTRANCE_PLAYER_HERO] : ENTRANCE_PLAYER;


/** 予選・決勝の始め */
export const PRELIM_START = ['予選、開始です！ 上位4人が決勝へ！', '予選スタート！ 8問で4人に絞られます！', 'さあ予選開始！ 最初の1問から全力でどうぞ！', '予選、はじめ！ 決勝の照明を浴びるのは誰だ！？'];
/** 決勝の始まり。どれも「全員0点から」を言う（予選の結果の画面に「決勝の点は0から」と書いていたのを、ここで言うことにした） */
export const FINAL_START = ['決勝戦、開始！ 全員0点から、点はすべて1.5倍！', 'いよいよ決勝！ 予選の点はリセット、全員0点からです！', '決勝戦スタート！ 全員0点から、王座に座るのは誰だ！？', '決勝、はじめ！ 全員0点から、ここからが本当の勝負です！'];

// ===== 1問ごとの実況（自分が答えたあと）。{who} は名前、{sec} は秒 =====
/**
 * 自分が速く（制限時間の4分の1より前に）いちばんに正解。
 * 自分がいちばんに正解する問題は1大会に何度もあるので、速いとき・遅めのときとも14本以上にする（6本で、6大会で各3回出た。30回目）
 */
export const REACT_FASTEST_ME: Line[] = [
  ['速いっ！！ 最速正解は{who}！ {sec}秒！！', 'surprise'],
  ['{who}、目にも止まらぬ速さ！ {sec}秒です！', 'shout'],
  ['出ました最速！ {who}、{sec}秒！ 会場がどよめいています！', 'cheer'],
  ['{sec}秒！？ {who}、読み終わる前に分かってたんですか！？', 'surprise'],
  ['最速正解、{who}！ ……かっこいい……！ あっ、実況中でした！', 'blush'],
  ['{who}、迷いがない！ {sec}秒で正解！', 'shout'],
  ['今のは速い！ {who}、{sec}秒！ 観客席から拍手が！', 'cheer'],
  ['電光石火！ {who}、{sec}秒で決めました！', 'shout'],
  ['{who}の早押しが炸裂！ {sec}秒！', 'cheer'],
  ['問題が出たと思ったら、もう{who}が正解しています！', 'surprise'],
  ['{sec}秒！ {who}、キレッキレです！', 'shout'],
  ['{who}、まるで答えを知っていたかのよう！ {sec}秒！', 'surprise'],
  ['ほかの選手がまだ読んでいるうちに、{who}が正解！', 'point'],
  ['{who}、一閃！ {sec}秒で最速正解！', 'shout'],
  ['あまりの速さに、実況が追いつきません！ {who}、{sec}秒！', 'blush'],
  ['{who}、問題文より速いんじゃないですか！？ {sec}秒！', 'surprise'],
  ['神速の早押し！ {who}、{sec}秒で正解！', 'shout'],
  ['{sec}秒！ 観客が息をのみました！ {who}、最速正解！', 'surprise'],
  ['{who}の手が、迷わず動いた！ {sec}秒！', 'shout'],
  ['見ましたか今の！ {who}、{sec}秒の早業です！', 'cheer'],
  ['{who}、圧巻の{sec}秒！ 会場が総立ちです！', 'cheer'],
  ['最速は{who}！ {sec}秒、さすがの一言です！', 'point'],
  ['はやっ！ ……失礼しました！ {who}、{sec}秒で最速正解です！', 'blush'],
  ['{who}、{sec}秒！ ほかの選手を置き去りにしました！', 'shout'],
];
/**
 * 自分がいちばんに正解したが、速くはない（「最速」「慎重」「じっくり」は言わない。速さと褒め方が食い違って聞こえた。26回目）。
 * 「答えが出るのを待ってました！」は、7.4秒（制限29秒）の正解にも出て、遅かったように聞こえたので外した（30回目）
 */
export const REACT_QUICKEST_ME: Line[] = [
  ['{who}がいちばん乗り！ {sec}秒で正解！', 'smile'],
  ['ほかの選手が迷うなか、{who}が先に決めた！', 'point'],
  ['この1問は{who}のもの！', 'point'],
  ['{who}、落ち着いて正解！ {sec}秒！', 'smile'],
  ['{who}、ここは取った！ {sec}秒！', 'point'],
  ['{who}、確かな手応えで一番手！', 'point'],
  ['先に答えを出したのは{who}！ 見事です！', 'cheer'],
  ['{who}、狙いすました一押し！', 'point'],
  ['{who}、この問題をきっちり先取り！', 'smile'],
  ['正解者の先頭は{who}！ {sec}秒！', 'point'],
  ['{who}、ブレずに正解！ ほかの選手より一足先です！', 'smile'],
  ['いい判断！ {who}が一番に正解しました！', 'wink'],
  ['{who}、問題を読み切って先手！', 'point'],
  ['{who}が先に正解をつかみました！', 'cheer'],
  ['会場から拍手！ この1問、{who}が先んじました！', 'cheer'],
  ['{who}、確実に一番手を取りました！', 'point'],
  ['この問題は{who}が制しました！ 見事です！', 'cheer'],
  ['{who}、ぶれない判断で先手！', 'point'],
  ['ほかの選手より先に、{who}が正解！', 'smile'],
  ['{who}、自信を持って押しました！ 正解です！', 'smile'],
  ['一番手は{who}！ 手堅い！', 'point'],
  ['{who}、いい流れをつかんでいます！ 一番に正解！', 'cheer'],
];
/**
 * ほかの人がいちばんに正解（その問題でいちばんなだけなので、全体の「リード」「抜け出した」とは言わない。26回目）。
 * 自分が正解して最速でなかった問題は全部ここに来るので、1大会に何度も出る。6本だったころは「今日も指がよく動いています！」が
 * 6大会で6〜10回出た（29回目）。速くない正解にも出るので「目にも止まらぬ」のような速さの言い過ぎもしない。秒数は名前と同じ文で言う
 */
export const REACT_FASTEST_OTHER: Line[] = [
  ['最速正解は{who}、{sec}秒！', 'point'],
  ['{who}に{sec}秒で先を越されました！', 'surprise'],
  ['この1問、いちばん乗りは{who}！', 'shout'],
  ['{who}、見事な正解！', 'point'],
  ['{who}が先に決めました！', 'point'],
  ['お見事！ {who}、{sec}秒で決めました！', 'cheer'],
  ['{who}、自信たっぷりの一押し！', 'smile'],
  ['会場がどよめく！ {who}が真っ先に正解！', 'surprise'],
  ['ここは{who}が一歩早かった！', 'shout'],
  ['{who}の答え、ためらいがありません！', 'point'],
  ['{who}、{sec}秒！ この問題はいただきです！', 'wink'],
  ['{who}が一番に答えを出しました！', 'point'],
  ['この問題、{who}の得意分野だったかも？', 'smile'],
  ['{who}、きっちり{sec}秒で仕留めました！', 'shout'],
  ['正解者の中で、いちばん早かったのは{who}！', 'point'],
  ['{who}、押すのが早い！ ほかの選手も負けていられません！', 'serious'],
  ['観客席から{who}コールが起きています！', 'cheer'],
  ['{who}、すばやく正解！ 拍手が起きています！', 'smile'],
];
/** 自分が続けて正解した節目（3・5・7・10・12問）。{n} は連続正解の数 */
export const REACT_STREAK_ME: Line[] = [
  ['{who}、これで{n}問連続正解！！', 'shout'],
  ['{n}問連続！ {who}、止まりません！', 'cheer'],
  ['{who}の連続正解、{n}問目！ 波に乗っています！', 'cheer'],
  ['連続正解、{n}！ {who}、絶好調です！', 'shout'],
  ['{who}、{n}問続けて正解！ 会場から拍手が！', 'cheer'],
  ['止まらない！ {who}、{n}問連続正解！', 'surprise'],
  ['{n}問連続の正解！ {who}、今日は冴えています！', 'point'],
  ['{who}、{n}連続！ この勢いは本物です！', 'shout'],
  ['また正解！ {who}、{n}問連続です！', 'cheer'],
  ['{who}の快進撃！ {n}問連続正解！', 'shout'],
  ['{n}問続けて正解！ {who}の集中力、すごいです！', 'surprise'],
  ['{who}、{n}問連続正解！ 観客も数え始めました！', 'wink'],
  ['連続正解は{n}問に！ {who}、乗ってきました！', 'point'],
  ['{who}、{n}問連続！ ……わたしまでうれしくなっちゃいます！', 'blush'],
  ['ミス無しで{n}問連続！ {who}、さすがです！', 'cheer'],
  ['{who}、{n}問連続で正解を積み上げています！', 'point'],
];
/** ここまで全問正解（節目の5・7・10・12問）。{n} は答えた数 */
export const REACT_PERFECT_ME: Line[] = [
  ['{who}、ここまで{n}問すべて正解！！', 'shout'],
  ['全問正解が続いています！ {who}、{n}問ノーミス！', 'cheer'],
  ['{who}、まだ1問も落としていません！ {n}問全問正解！', 'surprise'],
  ['{n}問、ノーミス！ {who}、完璧な戦いぶりです！', 'cheer'],
  ['ここまでパーフェクト！ {who}、{n}問全部正解です！', 'shout'],
  ['{who}の全問正解が止まりません！ {n}問目もクリア！', 'cheer'],
  ['会場がざわついています……{who}、{n}問全問正解！', 'surprise'],
  ['{who}、{n}問を1問も落とさず！ 見ていて気持ちいいです！', 'point'],
  ['パーフェクトゲームの予感！ {who}、{n}問ノーミス！', 'shout'],
  ['{n}問連続、しかも全問正解！ {who}、すごすぎます！', 'surprise'],
  ['{who}、{n}問全問正解！ ……実況の手が震えてきました！', 'blush'],
  ['{n}問、全部まる！ {who}、今日は冴えわたっています！', 'cheer'],
];
/** 予選で、5位以下から決勝圏内（4位まで）に上がった。{rank} は自分の順位 */
export const REACT_RISE_IN: Line[] = [
  ['{who}、{rank}位に浮上！ 決勝圏内に入りました！', 'cheer'],
  ['決勝の4枠に{who}が滑りこんだ！ いま{rank}位！', 'shout'],
  ['{who}、ここで決勝圏内へ！ {rank}位です！', 'cheer'],
  ['上がってきた！ {who}、{rank}位で決勝の4枠に！', 'shout'],
  ['{who}が決勝圏内に浮上！ このまま守れるか！', 'point'],
  ['巻き返し成功！ {who}、いま{rank}位です！', 'cheer'],
  ['{who}、{rank}位へジャンプアップ！ 決勝が見えてきました！', 'surprise'],
  ['決勝圏内に{who}の名前が！ {rank}位です！', 'point'],
  ['{who}、境目を越えました！ {rank}位！', 'shout'],
  ['いいぞ{who}！ 決勝の照明が近づいてきました！ {rank}位！', 'cheer'],
  ['{who}、4枠の中へ！ いま{rank}位です！', 'point'],
  ['逆襲開始！ {who}が{rank}位まで上がりました！', 'shout'],
];
/**
 * 前にも正解した前提の言い回し。この大会で初めての正解には、これを含む台詞を使わない
 * （大会の1問目に「この問題も逃しません」「まるをもうひとつ！」と言った。50回目のプレイテスト）
 */
export const AGAIN_WORDS = /この問題も|もうひとつ|また正解|今日も/;
/** 自分が正解した（いちばんではない・ほかに言うことがない）。毎問出るので本数を多く */
export const REACT_CORRECT_ME: Line[] = [
  ['{who}、正解！ いいですよ！', 'cheer'],
  ['{who}もしっかり正解！', 'point'],
  ['正解！ {who}、落ち着いています！', 'smile'],
  ['{who}、取りました！ ナイス！', 'cheer'],
  ['{who}、まる！ 確実に積み上げます！', 'point'],
  ['さすが{who}！ この問題も正解！', 'cheer'],
  ['{who}、正解です！ 知識が光っています！', 'smile'],
  ['よし！ {who}、この1問をものにしました！', 'shout'],
  ['{who}、正解！ 点が伸びていきます！', 'point'],
  ['{who}、正解！ 見事です！', 'cheer'],
  ['いい判断！ {who}、正解です！', 'point'],
  ['{who}、ばっちり！ この調子！', 'wink'],
  ['{who}、正解をつかみました！', 'cheer'],
  ['これは{who}の得意分野でしょうか！ 正解！', 'smile'],
  ['{who}、まるです！ 実況席もにっこり！', 'wink'],
  ['正解ーっ！ {who}、いい流れです！', 'shout'],
  ['{who}、確かな知識！ 正解です！', 'point'],
  ['{who}、しっかり取りきりました！', 'cheer'],
  ['お見事！ {who}、正解！', 'cheer'],
  ['{who}、点を積みました！ ここから上を狙えます！', 'point'],
  ['{who}、正解！ 勉強の成果が出ています！', 'smile'],
  ['{who}、まる！ 会場から拍手です！', 'cheer'],
  ['ナイス正解、{who}！', 'wink'],
  ['{who}、ひっかからずに正解！', 'point'],
  ['{who}、この問題も逃しません！', 'shout'],
  ['正解です！ {who}、着実に前へ！', 'point'],
  ['{who}、さすがの一手！', 'cheer'],
  ['{who}、正解！ 頼もしい！', 'smile'],
  ['いいぞ{who}！ 正解です！', 'shout'],
  ['{who}、ぴたりと正解！', 'cheer'],
  ['{who}、まるをもうひとつ！', 'wink'],
  ['{who}、正解！ 次もこの調子で！', 'smile'],
];
/** 自分が首位で正解した（首位を守った）。毎問出るので本数を多く */
export const REACT_CORRECT_TOP: Line[] = [
  ['{who}、正解！ トップの座は譲りません！', 'cheer'],
  ['首位の{who}、きっちり正解！', 'point'],
  ['{who}、トップを守りました！', 'cheer'],
  ['さすが首位！ {who}、この問題も正解！', 'smile'],
  ['{who}、正解！ トップの貫禄です！', 'point'],
  ['首位の{who}、崩れません！', 'shout'],
  ['{who}、トップのまま点を積みます！', 'point'],
  ['強い！ {who}、首位で正解！', 'shout'],
  ['{who}、正解！ 追う人たちはたまりません！', 'wink'],
  ['トップの{who}、今日も安定しています！', 'smile'],
  ['{who}、正解！ 先頭を走り続けます！', 'cheer'],
  ['{who}、首位をがっちりキープ！', 'point'],
  ['トップの{who}、この1問もものにしました！', 'cheer'],
  ['{who}、正解！ 首位の席が似合います！', 'wink'],
  ['首位の{who}、隙を見せません！', 'serious'],
  ['{who}、まる！ 先頭をゆずりません！', 'shout'],
  ['{who}、正解！ 王者の戦い方です！', 'cheer'],
  ['首位の{who}、また正解！ 止まりません！', 'surprise'],
  ['{who}、トップで正解！ 会場が沸いています！', 'cheer'],
  ['{who}、首位のまま突き進みます！', 'point'],
  ['さすがトップの{who}！ 正解です！', 'smile'],
  ['{who}、正解！ この大会の主役です！', 'cheer'],
];
/** 自分が正解し、ひとつ上の人に CLOSE_GAP 点まで迫っている。{rival} はひとつ上の人、{gap} は点差（1以上） */
export const REACT_CORRECT_CHASE: Line[] = [
  ['{who}、正解！ {rival}まで、あと{gap}点！', 'point'],
  ['迫ってきた！ {who}、{rival}との差は{gap}点！', 'shout'],
  ['{who}、正解！ {rival}の背中が見えます！ その差{gap}点！', 'cheer'],
  ['あと{gap}点！ {who}、{rival}をとらえられるか！', 'point'],
  ['{who}、詰めました！ {rival}まで{gap}点！', 'cheer'],
  ['{who}、正解！ {rival}とはわずか{gap}点差！', 'surprise'],
  ['射程圏内！ {who}、{rival}まであと{gap}点です！', 'shout'],
  ['{who}、じわじわ迫ります！ {rival}との差、{gap}点！', 'point'],
  ['{who}、正解！ 次で{rival}を抜けるかも！ 差は{gap}点！', 'cheer'],
  ['{rival}、うかうかしていられません！ {who}が{gap}点差まで来ました！', 'surprise'],
  ['{who}、追い上げ！ {rival}まで{gap}点！', 'shout'],
  ['正解！ {who}、{rival}のすぐ後ろ！ {gap}点差です！', 'point'],
  ['{who}、ぴたりとつけています！ {rival}まで{gap}点！', 'cheer'],
  ['{who}、正解で{rival}に迫る！ あと{gap}点！', 'shout'],
  ['あと{gap}点で{rival}に並びます！ {who}、いけます！', 'cheer'],
  ['{who}、正解！ {rival}との{gap}点差、ひっくり返せます！', 'point'],
  ['{who}、{rival}を追いつめています！ その差{gap}点！', 'surprise'],
  ['もうひと押し！ {who}、{rival}まで{gap}点！', 'shout'],
];
/** 自分がまちがえて、首位を明け渡した。{lead} は新しい首位、{gap} はその人との点差（1以上） */
export const REACT_MISS_LOST_LEAD: Line[] = [
  ['惜しい！ {who}、首位を{lead}に明け渡しました！ でも差は{gap}点！', 'sorry'],
  ['ああっ、惜しい！ トップが{lead}に！ {who}、すぐ取り返しましょう！', 'sorry'],
  ['惜しかった{who}！ {lead}が前へ、その差{gap}点！', 'serious'],
  ['{who}、惜しくもトップから一歩後退！ {lead}まで{gap}点です！', 'sorry'],
  ['惜しい1問！ 首位は{lead}へ！ {who}、まだ{gap}点差！', 'point'],
  ['{who}、惜しい！ でもトップの{lead}とは{gap}点、すぐ届きます！', 'point'],
  ['ここは惜しい！ {lead}が首位に！ {who}、取り返しにいきましょう！', 'serious'],
  ['惜しいっ！ {who}、首位を譲りました！ 差は{gap}点、まだまだ！', 'sorry'],
  ['{who}、惜しかった！ {lead}に先を越されましたが、勝負はこれから！', 'smile'],
  ['惜しい！ 首位は{lead}へ！ でも{who}、まだまだ巻き返せます！', 'point'],
  ['あっ、惜しい！ {who}、トップを{lead}に譲りました！ 次で取り返しましょう！', 'sorry'],
  ['惜しい1問！ {lead}が前に出ました！ {who}、ここからが見せどころです！', 'serious'],
  ['うーん惜しい！ {who}、{lead}を{gap}点差で追う形に！', 'serious'],
];
/** 決勝で自分も正解したが、速さで首位を取られた（DUEL_GAP 点差まで）。{lead} は首位、{gap} は首位との点差 */
export const REACT_CORRECT_OVERTAKEN: Line[] = [
  ['{who}も正解！ でも速さで{lead}が前へ！ その差{gap}点！', 'serious'],
  ['正解したのに、首位は{lead}に！ {who}、わずか{gap}点差です！', 'surprise'],
  ['{who}、正解！ ただ{lead}がひと足早かった！ 差は{gap}点！', 'point'],
  ['ふたりとも正解！ 速さで{lead}がトップへ、{who}は{gap}点差！', 'shout'],
  ['{who}、しっかり正解！ {lead}とは{gap}点、まだまだ分かりません！', 'point'],
  ['{who}も譲りません、正解！ でも首位は{lead}、その差{gap}点！', 'serious'],
  ['正解の{who}、{lead}と{gap}点差の大接戦！', 'shout'],
];
/** 決勝で首位のまま正解し、2位と DUEL_GAP 点差まで。{chase} は2位 */
export const REACT_CORRECT_TOP_CLOSE: Line[] = [
  ['{who}、正解で首位を守りました！ 2位{chase}とは{gap}点差！', 'point'],
  ['首位の{who}、譲りません！ {chase}とは{gap}点の一騎打ち！', 'shout'],
  ['{who}、正解！ トップのまま、{chase}との差は{gap}点！', 'cheer'],
  ['守った！ 首位{who}、{chase}を{gap}点差で抑えています！', 'shout'],
  ['{who}、正解で首位キープ！ {chase}との{gap}点差、目が離せません！', 'serious'],
  ['さすが{who}、首位で正解！ {chase}も{gap}点差で食らいつく！', 'point'],
  ['{who}、トップを渡しません！ {chase}とは{gap}点！', 'cheer'],
];
/** 決勝の最後の問題で決着し、全問正解なのに優勝を逃した。自分の全問正解から言う。{winner} は優勝した人、{rank} は自分の順位 */
export const FINAL_END_PERFECT_LOST: Line[] = [
  ['{who}、全問正解で走りきりました！ 優勝は{winner}、{who}は{rank}位！', 'serious'],
  ['ひとつもまちがえなかった{who}！ 王座は速さで{winner}に、{rank}位です！', 'sorry'],
  ['{who}、14問ノーミス！ 優勝は{winner}、差がついたのは速さだけでした！', 'serious'],
  ['{who}は全問正解！ それでも優勝は{winner}……！ {rank}位、胸を張ってください！', 'sorry'],
  ['{who}、全問正解！ 正しさでは負けていません！ 優勝は{winner}、{who}は{rank}位！', 'cheer'],
  ['{who}、最後まで1問も落としませんでした！ 王座は{winner}に、{rank}位です！', 'smile'],
];
/** 決勝の最後の問題で、首位から落ちた。{winner} は優勝した人、{rank} は自分の順位（点差は言わない） */
export const FINAL_END_LOST_LEAD: Line[] = [
  ['ああっ、惜しい！ 最後の1問で{winner}が王座へ！ {who}は{rank}位！', 'sorry'],
  ['惜しい……！ ここまで首位だった{who}、最後の最後で{winner}に！', 'sorry'],
  ['本当に惜しい！ {who}、あと1問で優勝でした……！ 王座は{winner}に！', 'sorry'],
  ['惜しかった！ {who}、最後まで首位を走ってきました！ 優勝は{winner}！', 'serious'],
  ['あと少しだったのに……惜しい！ {winner}の逆転優勝、{who}は{rank}位！', 'sorry'],
  ['くやしい、惜しい！ {who}、決勝を引っぱったのはあなたです！ 優勝は{winner}！', 'smile'],
];
/** 最後の問題でほかの人が逆転した決着で、自分との差が CLOSE_GAP より大きい（点差の数字を言わない。33回目） */
export const FINAL_END_OTHER_REVERSAL_FAR: Line[] = [
  ['逆転ーっ！！ 最後の1問で{winner}がトップを奪いました！ {who}は{rank}位！', 'surprise'],
  ['ラスト1問でひっくり返った！ 優勝は{winner}！ {who}は{rank}位、よく戦いました！', 'surprise'],
  ['土壇場の逆転！ 王座は{winner}に！ {who}、決勝{rank}位です！', 'serious'],
  ['最後の最後で{winner}が逆転優勝！ {who}は{rank}位、次こそ王座を！', 'sorry'],
  ['まさかの逆転劇！ {winner}が首位に立って決着！ {who}は{rank}位！', 'surprise'],
  ['ひっくり返したのは{winner}！ {who}、決勝の舞台を戦い抜きました！', 'smile'],
];
/** 予選の最後の問題で、決勝圏（4位まで）から落ちた */
export const PRELIM_END_OUT_FELL: Line[] = [
  ['ああっ、惜しい！ 最後の1問で、{who}が決勝の4枠からこぼれました……！', 'sorry'],
  ['惜しい……！ ずっと決勝圏にいた{who}、最後で{rank}位に……！', 'sorry'],
  ['本当に惜しい！ {who}、あと1問で決勝でした……！', 'sorry'],
  ['惜しかった！ {who}は{rank}位、最後の1問でひっくり返されました……！', 'serious'],
  ['くやしい、惜しい！ {who}、決勝の切符まであと少しでした！', 'sorry'],
  ['惜しい！ 最後まで決勝圏で戦った{who}、次は逃げ切りましょう！', 'smile'],
];
/** 決勝の最後の問題の前、自分が首位で、まだ逆転がありえる */
export const LAST_FINAL_OPEN_ME: Line[] = [
  ['最後の問題です！ 首位の{who}、このまま王座へ！', 'serious'],
  ['ラスト1問！ {who}、首位で迎えます！ 決めて締めくくれるか！', 'point'],
  ['いよいよ最後の問題！ トップの{who}、ここを取れば優勝はぐっと近づきます！', 'serious'],
  ['決勝、最後の問題！ 首位の{who}、王座まであと1問！', 'shout'],
  ['ラスト1問！ {who}、首位を守りきれるか！', 'serious'],
  ['最後の問題です！ {who}、トップのまま走り抜けましょう！', 'cheer'],
];
/** 予選で落ちたが、正解の数は決勝に残った人と同じ（予選の結果の画面）。{n} は正解の数 */
export const PRELIM_OUT_SAME: Line[] = [
  ['正解は{n}問！ 決勝に残った人と同じ数です！ 届かなかったのは速さだけ！', 'serious'],
  ['{n}問正解は、決勝に進んだ選手と互角！ 惜しかった！', 'sorry'],
  ['正しさでは決勝の選手と同じ{n}問！ 次は速さで追いつきましょう！', 'point'],
  ['{n}問正解！ 決勝の人と並んでいました！ 胸を張って！', 'cheer'],
  ['同じ{n}問正解で、差がついたのは速さだけ……！ くやしい！', 'sorry'],
  ['{n}問正解、決勝に残った人と同じ数です！ 知識は十分！', 'smile'],
];
/** 自分はまちがえたが、2つ選ぶで1つは合っていた */
export const REACT_MISS_NEAR: Line[] = [
  ['惜しい！ {who}、1つは合っていました！', 'sorry'],
  ['あと1つ！ {who}、惜しかった！', 'sorry'],
  ['惜しいっ！ {who}、半分は正解でしたよ！', 'point'],
  ['{who}、惜しい！ 1つは見抜いていました！', 'serious'],
  ['惜しかった！ {who}、ほとんど分かっていましたね！', 'smile'],
  ['ああっ、惜しい！ {who}、もう1つが合っていれば！', 'sorry'],
  ['{who}、惜しい！ 片方はばっちりでした！', 'point'],
  ['惜しい1問！ {who}、次は2つとも当てましょう！', 'smile'],
  ['うーん、惜しい！ {who}、あと一歩でした！', 'sorry'],
];
/** 自分はまちがえたが、ひとつ上の人と DUEL_GAP 点差まで。{rival} はひとつ上の人、{gap} は点差（1以上） */
export const REACT_MISS_CLOSE: Line[] = [
  ['惜しい！ でも{who}、{rival}まで、たった{gap}点！', 'point'],
  ['{who}、惜しい1問！ {rival}とは{gap}点差、すぐ届きます！', 'point'],
  ['惜しかった{who}！ {rival}の背中まで{gap}点です！', 'serious'],
  ['ああ、惜しい！ {who}と{rival}、その差わずか{gap}点！', 'surprise'],
  ['{who}、惜しい！ {rival}まであと{gap}点、次で抜けます！', 'cheer'],
  ['惜しい！ {rival}とは{gap}点しか離れていません！ {who}、いけます！', 'point'],
  ['{who}、惜しい！ {gap}点差なら、1問でひっくり返せます！ {rival}を追って！', 'shout'],
  ['惜しいっ！ {who}、{rival}まで{gap}点！ まだまだ！', 'point'],
  ['{who}、惜しい！ {rival}のすぐ後ろ、{gap}点差です！', 'serious'],
];
/** この問題で、自分より上にいた本物の転生者（ゴースト）を抜いた。{rival} は抜いた人 */
export const REACT_PASS_GHOST: Line[] = [
  ['{who}、本物の転生者の{rival}を抜きました！！', 'shout'],
  ['{rival}をかわした！ {who}、本物相手に一歩前へ！', 'cheer'],
  ['{who}が{rival}を逆転！ 本物の記録を超えていきます！', 'surprise'],
  ['本物の転生者、{rival}を抜き去った！ {who}、見事です！', 'cheer'],
  ['{who}、{rival}の上に立ちました！ 本物同士の勝負、熱い！', 'shout'],
  ['{rival}の記録を、{who}が上回りました！', 'point'],
  ['抜いた！ {who}が本物の転生者、{rival}の前へ！', 'shout'],
  ['{who}、{rival}を追い越しました！ 観客もどよめいています！', 'surprise'],
  ['本物の転生者にも負けません！ {who}、{rival}を抜きました！', 'cheer'],
  ['{rival}、抜かれた！ {who}の勢いが止まりません！', 'surprise'],
  ['{who}、本物の{rival}をとらえました！ 順位逆転です！', 'point'],
  ['ほかの世界の腕自慢、{rival}を{who}がかわしました！', 'cheer'],
];
/** 自分がまちがえたが、まだ追いつける */
export const REACT_MISS_ME: Line[] = [
  ['おっと、{who}は今の1問を落とした！ まだまだ挽回できます！', 'sorry'],
  ['{who}、痛い1問！ 勝負はこれから！', 'serious'],
  ['{who}、次で取り返しましょう！', 'smile'],
  ['今のは{who}、届かず！', 'serious'],
  ['ああっと、{who}！ 切り替えていきましょう！', 'sorry'],
  ['{who}、ここは我慢！ 残りの問題で追い上げられます！', 'point'],
  ['{who}、今のは仕方なし！ 次の1問で取り返せます！', 'smile'],
  ['落としても大丈夫！ {who}、まだ問題は残っています！', 'point'],
  ['{who}、深呼吸！ ここから巻き返しましょう！', 'smile'],
  ['今の1問は相手が上手でした！ {who}、次いきましょう！', 'serious'],
  ['{who}、1問で流れは変わります！ あきらめないで！', 'point'],
  ['ドンマイ、{who}！ 実況席はまだ期待してますよ！', 'wink'],
];
/** 自分がまちがえ、もう追いつけない（最後の問題・点差が大きい） */
export const REACT_MISS_ME_LATE: Line[] = [
  ['{who}、この問題は落としてしまいました……。', 'sorry'],
  ['{who}、手が届きませんでした……。', 'sorry'],
  ['{who}、今の問題は残念！ でも最後まで見届けますよ！', 'serious'],
  ['ああっ、{who}、まちがえました……！ このくやしさは、きっと次に生きます！', 'sorry'],
  ['{who}、この1問は取れず……。', 'sorry'],
  ['くやしい1問！ {who}、ここは届きませんでした！', 'sorry'],
  ['{who}、まちがえましたが、ここまでの戦いは見事でした！', 'smile'],
  ['{who}、この1問は届かず……。でも、堂々とした戦いぶりです！', 'serious'],
  ['{who}、今のはくやしい！ でも、いい勝負をしています！', 'sorry'],
  ['{who}、まちがえちゃいましたね……。最後まで見せてください！', 'smile'],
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
  ['{who}、首位に立ちました！ 会場の視線を独り占めです！', 'cheer'],
  ['先頭は{who}！ この流れ、止められるか！？', 'shout'],
  ['{who}がトップへ！ 実況席も思わず身を乗り出しました！', 'surprise'],
  ['見事な追い上げ！ {who}、いま1位です！', 'cheer'],
  ['トップ浮上！ {who}の名前が、いちばん上に光っています！', 'point'],
  ['{who}、ここで首位奪取！！', 'shout'],
  ['来ました！ {who}が先頭に立ちました！', 'cheer'],
  ['順位表のいちばん上は{who}！ 堂々たる首位です！', 'point'],
  ['{who}、ついに先頭へ！ いまのトップです！', 'shout'],
  ['首位交代！ 主役は{who}です！！', 'cheer'],
  ['{who}がトップに！ ……やった！ あっ、実況中でした！', 'blush'],
  ['ここから{who}の時間です！ 首位に躍り出ました！', 'shout'],
  ['{who}、一気にトップへ！ 会場がわき立っています！', 'cheer'],
  ['トップの座は{who}のもの！ このまま走り切れるか！', 'point'],
  ['{who}が単独首位！ 実力を見せつけます！', 'shout'],
  ['お見事、{who}！ いまトップに立っています！', 'smile'],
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
  ['予選終了！ {who}、{rank}位で堂々の決勝進出！', 'cheer'],
  ['決勝の4人が決まりました！ {who}は{rank}位で通過！', 'shout'],
  ['予選、全問終了！ {who}、{rank}位で決勝の舞台へ！', 'cheer'],
  ['{who}、{rank}位で予選突破！ お見事です！', 'cheer'],
  ['予選終了！ 決勝進出者に{who}の名前が！ {rank}位です！', 'shout'],
  ['{who}、余裕の{rank}位通過！ 決勝が楽しみです！', 'point'],
  ['予選終了です！ {who}、{rank}位！ 決勝の照明が待っています！', 'cheer'],
  ['これで予選は終わり！ {who}、{rank}位で勝ち抜けました！', 'shout'],
];
export const PRELIM_END_OUT: Line[] = [
  ['予選終了……！ {who}は{rank}位、決勝には届きませんでした……。', 'sorry'],
  ['予選、全8問が終わりました。{who}は{rank}位……。', 'sorry'],
  ['これで予選終了です。{who}、{rank}位で今回はここまで……。', 'sorry'],
  ['予選終了！ {who}は{rank}位。決勝の4枠には入れませんでした……。', 'sorry'],
  ['全8問、終了。{who}、{rank}位……くやしい結果です。', 'sorry'],
  ['予選が終わりました。{who}は{rank}位、次の大会で決勝を目指しましょう！', 'smile'],
];
/** 予選の最後の問題のあと：通ったが、5位との差が CLOSE_GAP まで（{gap} は5位との差） */
export const PRELIM_END_IN_CLOSE: Line[] = [
  ['予選終了！ {who}は{rank}位で決勝へ！ 5位とはわずか{gap}点差！', 'surprise'],
  ['決勝進出！ {who}、{rank}位！ 境目との差は{gap}点、ひやひやしました！', 'surprise'],
  ['予選終了です！ {who}、5位を{gap}点かわして{rank}位通過！', 'shout'],
  ['{gap}点差で決勝の4枠を死守！ {who}は{rank}位です！', 'cheer'],
  ['全8問、終了！ {who}は{rank}位、5位とは{gap}点差の決勝進出！', 'shout'],
  ['{gap}点差のせめぎあいを抜けて、{who}が{rank}位で決勝へ！', 'cheer'],
];
/** 予選の最後の問題のあと：通ったが、5位と同点（決め手で上回った） */
export const PRELIM_END_IN_TIE: Line[] = [
  ['予選終了！ 5位と同点！ 決め手で上回った{who}が、{rank}位で決勝へ！', 'surprise'],
  ['同点の境目を制しました！ {who}、{rank}位で決勝進出！', 'shout'],
  ['なんと同点！ {who}、ぎりぎりで決勝の4枠に滑りこみ！', 'surprise'],
];
/** 予選の最後の問題のあと：通った。境目は離れているが、上位4人がひしめいている（{gap} は1位と4位の差） */
export const PRELIM_END_IN_PACK: Line[] = [
  ['予選終了！ 上位4人が{gap}点差にひしめく大混戦！ {who}は{rank}位で決勝へ！', 'surprise'],
  ['大混戦の予選！ 1位から4位まで{gap}点差！ {who}、{rank}位通過！', 'shout'],
  ['予選終了！ 上位4人の差は{gap}点！ {who}は{rank}位で決勝へ！', 'surprise'],
  ['団子のまま予選が終わりました！ 4人が{gap}点差！ {who}、{rank}位で決勝へ！', 'cheer'],
  ['予選終了！ 上位は{gap}点差の大接戦！ {who}は{rank}位！', 'shout'],
  ['4人が{gap}点差に並んで決勝へ！ {who}、{rank}位通過です！', 'cheer'],
];
/** 予選の最後の問題のあと：落ちたが、4位との差が CLOSE_GAP まで（{gap} は4位との差） */
export const PRELIM_END_OUT_CLOSE: Line[] = [
  ['予選終了……！ 惜しい！ {who}は{rank}位、4位まであと{gap}点でした……！', 'sorry'],
  ['惜しい！ 決勝まで、わずか{gap}点……！ {who}、{rank}位です……。', 'sorry'],
  ['予選終了。{who}、{gap}点差で決勝の4枠に届かず……！ 本当に惜しい！', 'sorry'],
  ['あと{gap}点……！ {who}は{rank}位、惜しい！ 本当に紙一重でした！', 'surprise'],
  ['予選、終了です。4位とは{gap}点差、{who}は{rank}位……惜しかった！', 'sorry'],
  ['全8問、終了。{who}、{rank}位。決勝の背中は{gap}点先でした……惜しい！', 'sorry'],
];
/** 予選の最後の問題のあと：4位と同点で、決め手で落ちた */
export const PRELIM_END_OUT_TIE: Line[] = [
  ['予選終了……！ 4位と同点！ でも決め手で一歩及ばず、{who}は{rank}位……惜しい！', 'sorry'],
  ['なんと4位と同点！ {who}、惜しい！ 紙一重で決勝に届きませんでした……！', 'surprise'],
  ['同点の境目で涙……！ 惜しかった、{who}は{rank}位です……。', 'sorry'],
];
/** 決勝の最後の問題のあと：自分の優勝が決まった（{gap} は2位との差） */
export const FINAL_END_ME_CLOSE: Line[] = [
  ['決着ーっ！！ わずか{gap}点差で、{who}が逃げ切りました！！', 'surprise'],
  ['決まった！ その差{gap}点！ {who}、競り勝ちました！！', 'cheer'],
  ['{gap}点差の大接戦！ 制したのは{who}！！', 'surprise'],
  ['決勝終了！ {who}、{gap}点差で優勝をつかみました！！', 'cheer'],
  ['わずか{gap}点！ {who}、薄氷の勝利です！！', 'surprise'],
  ['手に汗にぎる{gap}点差！ 勝ったのは{who}！！', 'cheer'],
  ['逃げ切った！ {who}、{gap}点差で優勝！！', 'cheer'],
  ['しびれる決着！ {gap}点差で{who}の優勝です！！', 'surprise'],
  ['最後まで目が離せませんでした！ {who}、{gap}点差の勝利！！', 'cheer'],
  ['接戦を制したのは{who}！ その差{gap}点！！', 'shout'],
  ['{gap}点を守りきりました！ {who}、優勝です！！', 'cheer'],
  ['ハラハラしました……！ {who}、{gap}点差で優勝！！', 'blush'],
  ['競り合いの末、{who}が{gap}点差で王座へ！！', 'shout'],
  ['{who}、紙一重の勝負を{gap}点差で制しました！！', 'surprise'],
];
/** 自分の優勝、2位と同点（{by} は決め手：正解の数・答えの速さ） */
export const FINAL_END_ME_TIE: Line[] = [
  ['同点ーっ！！ {by}の差で、{who}が優勝をつかみました！！', 'surprise'],
  ['決勝は同点！ 決め手は{by}！ 王座は{who}のもの！！', 'shout'],
  ['なんと同点決着！ {by}で上回った{who}の優勝です！！', 'surprise'],
  ['同点！ 最後は{by}がものを言いました！ 優勝は{who}！！', 'cheer'],
  ['同点の死闘を{by}で制しました！ {who}、優勝！！', 'shout'],
  ['点は同点の互角！ でも{by}で上回った{who}が王座へ！！', 'cheer'],
  ['同点決着！！ {by}の差で、優勝は{who}！！', 'surprise'],
];
/** 自分の優勝、2位との差が NECK_GAP まで */
export const FINAL_END_ME_NECK: Line[] = [
  ['たった{gap}点！！ {who}、ぎりぎりで逃げ切りました！！', 'surprise'],
  ['その差、たった{gap}点！ {who}、執念の優勝です！！', 'shout'],
  ['{gap}点差の決着！ 心臓に悪い！ 優勝は{who}！！', 'surprise'],
  ['たった{gap}点が王座を分けました！ {who}、優勝です！！', 'cheer'],
  ['たった{gap}点の差で、王座は{who}のもの！！', 'cheer'],
  ['{gap}点！ たった{gap}点で逃げ切りました！ {who}、優勝！！', 'surprise'],
  ['ギリギリ、たった{gap}点差！ {who}、守りきりました！！', 'shout'],
  ['勝負はたった{gap}点！ {who}、優勝おめでとうございます！！', 'cheer'],
];
export const FINAL_END_ME_CLEAR: Line[] = [
  ['決着！ {who}、{gap}点差で文句なしの優勝です！！', 'cheer'],
  ['決勝終了！ {who}が{gap}点差で優勝を決めました！！', 'shout'],
  ['最後まで崩れず！ {who}、{gap}点差の完勝です！！', 'cheer'],
  ['これで決着！ 優勝は{who}！ 2位とは{gap}点差！！', 'shout'],
  ['{who}、堂々の逃げ切り！ {gap}点差です！！', 'cheer'],
  ['決勝終了！ 王座は{who}のもの！ {gap}点差！！', 'shout'],
  ['決着！ {who}、{gap}点差の圧勝です！！', 'shout'],
  ['決勝終了！ {who}、2位に{gap}点差をつけて優勝！！', 'cheer'],
  ['強い！ {who}、{gap}点差で王座へ！！', 'shout'],
  ['決まりました！ {who}の優勝！ 2位とは{gap}点の大差！！', 'cheer'],
  ['{who}、終わってみれば{gap}点差！ 見事な優勝です！！', 'cheer'],
  ['これぞ実力！ {who}、{gap}点差で決着！！', 'shout'],
  ['決勝終了！ {who}、ひとり抜けた{gap}点差の優勝！！', 'cheer'],
  ['{who}の独壇場！ {gap}点差で優勝です！！', 'shout'],
];
/** 決勝の最後の問題のあと：ほかの人の優勝が決まった。{winner} は優勝した人、{gap} は自分との差、{rank} は自分の順位 */
export const FINAL_END_OTHER: Line[] = [
  ['決着！ 優勝は{winner}！ {who}は{rank}位、よく戦いました！', 'serious'],
  ['決勝終了！ 王座は{winner}に！ {who}、決勝の{rank}位です！', 'serious'],
  ['これで決着！ {winner}の優勝です！ {who}、{rank}位でした！', 'sorry'],
  ['勝ったのは{winner}！ {who}は{rank}位、次こそ王座を！', 'sorry'],
  ['決勝終了です！ {winner}が逃げ切りました！ {who}は{rank}位！', 'serious'],
  ['決勝が終わりました！ 優勝は{winner}！ {who}、決勝まで来たのは立派です！', 'smile'],
  ['決着です！ 優勝は{winner}！ {who}、くやしさは次の大会でぶつけましょう！', 'serious'],
  ['決勝終了！ {winner}の優勝！ {who}は{rank}位、決勝の舞台を戦い抜きました！', 'smile'],
];
/** ほかの人の優勝、自分は2位で同点（{by} は決め手） */
export const FINAL_END_OTHER_TIE: Line[] = [
  ['同点ーっ！！ でも{by}で{winner}が上！ {who}は2位！', 'surprise'],
  ['なんと同点！ 決め手の{by}で、王座は{winner}に……！ {who}、くやしい2位！', 'sorry'],
  ['同点決着！ {by}の差で{winner}の優勝！ {who}、本当に紙一重でした！', 'surprise'],
  ['点は同点！ {by}で{winner}が王座へ！ {who}は2位です！', 'serious'],
];
/** ほかの人の優勝、自分は2位で、差が NECK_GAP まで */
export const FINAL_END_OTHER_NECK: Line[] = [
  ['たった{gap}点！！ 優勝は{winner}、{who}は{gap}点及ばず2位！', 'surprise'],
  ['その差、たった{gap}点……！ {winner}の優勝！ {who}、あと少しの速さでした！', 'sorry'],
  ['{gap}点差の決着！ 王座は{winner}に！ {who}、本当に惜しい2位！', 'surprise'],
  ['勝負を分けたのは、たった{gap}点！ {winner}が優勝、{who}は2位！', 'serious'],
];
/** ほかの人の優勝、自分は2位で、差が CLOSE_GAP まで */
export const FINAL_END_OTHER_CLOSE: Line[] = [
  ['決着！ 優勝は{winner}！ {who}はわずか{gap}点差の2位！', 'serious'],
  ['{gap}点差の大接戦を制したのは{winner}！ {who}、惜しい2位！', 'surprise'],
  ['わずか{gap}点！ 王座は{winner}に！ {who}、あと一歩でした！', 'sorry'],
  ['決勝終了！ {winner}と{who}の差は、わずか{gap}点！', 'serious'],
  ['手に汗にぎる{gap}点差！ 優勝は{winner}、{who}は2位！', 'surprise'],
  ['{who}、{gap}点差まで迫りました！ 優勝は{winner}！', 'serious'],
];
/** 決勝の最後の問題で、自分がトップを奪って優勝した（{gap} は2位との差） */
export const FINAL_END_ME_REVERSAL: Line[] = [
  ['ぎゃ、逆転ーっ！！ 最後の1問で、{who}がトップを奪いました！！', 'surprise'],
  ['大逆転！！ ラスト1問でひっくり返した！ 優勝は{who}！！', 'shout'],
  ['最後の最後で逆転！ {who}、{gap}点差で優勝です！！', 'cheer'],
  ['信じられません！ {who}、最後の1問で首位に立ちました！！', 'surprise'],
  ['土壇場の逆転劇！ 王座は{who}のもの！ {gap}点差！！', 'shout'],
  ['ひっくり返したーっ！！ {who}、逆転優勝です！！', 'cheer'],
  ['まくったーっ！！ 最後の1問で、{who}が優勝をさらいました！！', 'shout'],
  ['これが逆転劇！！ {who}、最後の最後でトップに！！', 'surprise'],
  ['ラスト1問の大逆転！！ {who}、{gap}点差で優勝です！！', 'cheer'],
  ['{who}、土壇場で首位を奪って優勝！！', 'shout'],
  ['うそでしょ！？ 最後の1問で{who}が逆転！！ 優勝です！！', 'surprise'],
  ['最後に笑ったのは{who}！！ 逆転優勝！！', 'cheer'],
  ['見事な逆転！！ {who}、最後の1問で王座をつかみました！！', 'shout'],
  ['鳥肌が立ちました……！ {who}、最後の1問で逆転優勝！！', 'blush'],
];
/** 決勝の最後の問題で、ほかの人がトップを奪って優勝した。{winner} は優勝した人 */
export const FINAL_END_OTHER_REVERSAL: Line[] = [
  ['逆転ーっ！！ 最後の1問で{winner}がトップを奪いました！ {who}は{gap}点差の{rank}位！', 'surprise'],
  ['ラスト1問でひっくり返った！ 優勝は{winner}！ {who}は{gap}点差の{rank}位！', 'surprise'],
  ['土壇場の逆転！ 王座は{winner}に！ {who}は{gap}点差の{rank}位でした！', 'serious'],
  ['最後の最後で{winner}が逆転優勝！ {who}、{gap}点及ばず{rank}位です！', 'sorry'],
  ['まさかの逆転劇！ {winner}が首位に立って決着！ {who}は{rank}位、その差{gap}点！', 'surprise'],
  ['ひっくり返したのは{winner}！ {who}は{gap}点及ばず{rank}位！', 'sorry'],
];
/** 決勝の途中、自分のいるトップ争いが DUEL_GAP 点差まで。{lead} は1位、{chase} は2位、{gap} は点差 */
export const REACT_DUEL: Line[] = [
  ['トップ争いは{gap}点差！ {lead}を{chase}が追う！', 'serious'],
  ['決勝はデッドヒート！ {lead}と{chase}、その差わずか{gap}点！', 'surprise'],
  ['{lead}が首位、{chase}が{gap}点差で食らいつく！', 'shout'],
  ['目が離せません！ 首位{lead}と2位{chase}の差は{gap}点！', 'serious'],
  ['{gap}点差の一騎打ち！ {lead}か、{chase}か！', 'shout'],
  ['優勝争いは{lead}と{chase}！ その差、{gap}点！', 'point'],
];
/** 決勝の途中、自分のいるトップ争いで、DUEL_GAP 点差までで首位が入れ替わった。{lead} は新しい首位 */
export const REACT_DUEL_TAKE: Line[] = [
  ['{lead}がトップを奪った！ {chase}との差は、わずか{gap}点！', 'shout'],
  ['首位交代！ {lead}が{gap}点差で{chase}の前へ！', 'surprise'],
  ['入れ替わった！ 先頭は{lead}、{chase}とは{gap}点差！', 'shout'],
  ['{gap}点差の首位争い！ いま前にいるのは{lead}！', 'serious'],
  ['{lead}が抜き返した！ その差{gap}点、まだ分かりません！', 'surprise'],
  ['首位は{lead}へ！ {chase}は{gap}点差で追いかけます！', 'point'],
];
/** 決勝の途中、自分のいるトップ争いが同点 */
export const REACT_DUEL_TIE: Line[] = [
  ['{lead}と{chase}、同点でトップに並んだ！', 'surprise'],
  ['首位は同点！ {lead}と{chase}、一歩も譲りません！', 'shout'],
  ['同点の首位争い！ {lead}と{chase}、どちらが抜け出す！？', 'serious'],
  ['並んだーっ！ {lead}と{chase}が同点でトップ！', 'shout'],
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
  ['予選の最後の問題！ 最後まで何が起きるかわかりません！', 'serious'],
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
  ['最後の問題です！ 最後の1問まで、全力でいきましょう！', 'serious'],
];
/** 最後の問題の前、自分がもう逃げ切りを決めている */
export const LAST_FINAL_LOCKED_ME: Line[] = [
  ['最後の問題です！ {who}、優勝はほぼ手の中！ 最後まで決めきって！', 'serious'],
  ['ラスト1問！ {who}の独走、このまま締めくくれるか！', 'point'],
  ['最後の問題！ {who}、王座が見えています！', 'wink'],
  ['決勝ラスト！ {who}の優勝は目前！ きれいに決めましょう！', 'serious'],
  ['最後の1問！ 大差のトップ、{who}！', 'shout'],
  ['ラスト1問です！ {who}、満点で締めて記録を伸ばせ！', 'point'],
  ['最後の問題です！ {who}、優勝まであと1問！', 'shout'],
  ['ラスト1問！ {who}、王座はもう目の前です！', 'cheer'],
  ['決勝最後の問題！ {who}、最後まで強いところを見せて！', 'point'],
  ['ラスト！ {who}、この1問で有終の美を！', 'smile'],
];
/** 最後の問題の前、自分は1位にも、ひとつ上の順位にも届かない */
export const LAST_FINAL_LOCKED_LAST: Line[] = [
  ['最後の問題です！ 最後の1問、しっかり決めて締めくくりましょう！', 'serious'],
  ['ラスト1問！ 決勝の舞台の最後、悔いの残らない1問を！', 'serious'],
  ['最後の問題！ 気持ちよく正解して、決勝を締めくくりましょう！', 'point'],
  ['決勝ラスト！ 最後の1問、味わって解いてください！', 'smile'],
  ['最後の1問です！ ここまでの戦いぶり、見事でした！ 最後まで！', 'smile'],
  ['ラスト1問！ 最後まで全力で！', 'serious'],
];
/** 最後の問題の前、自分はもう1位に届かない */
export const LAST_FINAL_LOCKED_OTHER: Line[] = [
  ['最後の問題です！ 1点でも多く、順位を上げにいきましょう！', 'serious'],
  ['ラスト1問！ 優勝争いは{who}が前！ ひとつ上の順位は、まだ動きます！', 'serious'],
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
  ['決勝進出おめでとうございます！ 照明が{name}さんを照らします！', 'cheer'],
  ['予選突破！ ここからが本当の勝負です！', 'shout'],
  ['見事な予選でした！ 決勝でも同じ戦いを！', 'smile'],
  ['決勝の4人入り！ 観客の期待が高まっています！', 'cheer'],
  ['{name}さん、決勝の舞台へようこそ！', 'wink'],
  ['予選を勝ち抜きました！ 王座まで、あと6問です！', 'point'],
  ['決勝進出！ 実況席から見ていて、しびれました！', 'blush'],
  ['予選通過！ 決勝の空気、味わってきてください！', 'wink'],
  ['決勝の舞台が{name}さんを呼んでいます！', 'cheer'],
  ['予選突破、お見事です！ 優勝、狙えますよ！', 'point'],
];
export const PRELIM_PASS_EDGE: Line[] = [
  ['4位、ぎりぎりで予選通過！ 心臓が止まるかと思いました……！', 'surprise'],
  ['滑りこみセーフ！ 4位通過です！ ……わたし、いま声が裏返ってました？', 'blush'],
  ['境目を守りきりました！ 4位で決勝へ！', 'surprise'],
  ['4位で決勝へ！ 粘り勝ちです！', 'cheer'],
  ['ギリギリの4位通過！ でも決勝は全員0点から、勝負はここから！', 'point'],
  ['境目の争いを制しました！ 決勝で大暴れしましょう！', 'shout'],
  ['4位通過！ ここから王座を狙う物語、好きです！', 'blush'],
  ['4位から優勝したら……特別な称号が待ってますよ！', 'wink'],
];
export const PRELIM_OUT: Line[] = [
  ['予選敗退……。またの挑戦を待ってます！', 'sorry'],
  ['今回はここまで……。くやしいときほど、次は強くなれますよ！', 'sorry'],
  ['予選敗退です……。でも観客席から、拍手が聞こえます！ いい勝負でした！', 'sorry'],
  ['今日は届きませんでした……。次は決勝の照明の下で会いましょう！', 'smile'],
  ['予選敗退……。でも、今日の答えはちゃんと記録に残りました！', 'smile'],
  ['今回はここまで！ 決勝の照明は、次の大会まで取っておきます！', 'wink'],
  ['くやしいですね……！ 実況席は、また挑戦を待ってます！', 'sorry'],
  ['強い相手と戦った経験は残ります！ また来てください！', 'smile'],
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
  ['5位……！ 決勝の4枠まで、本当にあと少しでした！', 'sorry'],
  ['あとひとつ上なら決勝でした……！ 次は届きます！', 'point'],
  ['境目で涙の5位……。でも、決勝に手が届く実力は見せてくれました！', 'smile'],
];

/**
 * 予選の結果の画面の場面。正しく答えたことを先に言う：予選を全問正解・落ちたが正解の数で決勝に残った人を上回った
 * （正解の数で勝って速さで落ちたときも、全問正解で4位通過のときも、何も触れなかった。31回目のプレイテスト）
 */
export function prelimResultScene(o: { pass: boolean; place: number; correct: number; total: number; finalistMinCorrect: number }):
  'pass-perfect' | 'pass-edge' | 'pass' | 'out-perfect' | 'out-more' | 'out-same' | 'out-edge' | 'out' {
  const perfect = o.correct === o.total;
  if (o.pass) return perfect ? 'pass-perfect' : o.place === 4 ? 'pass-edge' : 'pass';
  if (perfect) return 'out-perfect';
  if (o.correct > o.finalistMinCorrect) return 'out-more';
  // 正解の数が決勝に残った人と同じ（多いときだけ慰めていた。33回目）
  if (o.correct === o.finalistMinCorrect) return 'out-same';
  return o.place === 5 ? 'out-edge' : 'out';
}
/** 予選を全問正解で通った */
export const PRELIM_PASS_PERFECT: Line[] = [
  ['予選8問、全問正解での通過です！ 文句なし！', 'cheer'],
  ['全問正解で決勝へ！ 正しさは、もう証明済みです！', 'shout'],
  ['8問ノーミスの予選突破！ 決勝でも、この調子で！', 'cheer'],
  ['予選パーフェクト！ 実況席から拍手を送ります！', 'blush'],
  ['1問も落とさずに予選通過！ 決勝の照明が待ってます！', 'shout'],
  ['全問正解の予選、お見事でした！ あとは決勝で速さを見せるだけ！', 'point'],
];
/** 予選を全問正解したが、速さで落ちた */
export const PRELIM_OUT_PERFECT: Line[] = [
  ['8問全部正解したのに……！ 今日は速さの勝負でした。正しさは本物です！', 'sorry'],
  ['全問正解での予選敗退……！ こんなにくやしいことはありません！', 'sorry'],
  ['1問もまちがえていません！ 届かなかったのは、ほんの少しの速さだけ！', 'serious'],
  ['全問正解！ ……なのに予選で落ちるなんて、今日の予選はレベルが高すぎます！', 'surprise'],
  ['正しさは満点でした！ 次は、あと少し早く押してみましょう！', 'point'],
  ['8問ノーミス、胸を張ってください！ 速さがついてくれば、決勝はすぐです！', 'smile'],
];
/** 予選で落ちたが、正解の数は決勝に残った人より多かった。{n} は自分の正解の数 */
export const PRELIM_OUT_MORE: Line[] = [
  ['正解は{n}問！ 決勝に残った人より多かったんです！ 届かなかったのは速さだけ！', 'serious'],
  ['{n}問正解で予選敗退……。正しさでは決勝の選手に勝っていました！', 'sorry'],
  ['くやしい！ {n}問正解は、決勝進出者より上なんです！ 次は速さで追いつきましょう！', 'point'],
  ['{n}問正解！ 知識は十分、あとは速さだけです！', 'smile'],
  ['正解の数なら{n}問で、決勝の人に負けていません！ 胸を張って！', 'cheer'],
  ['{n}問も正解したのに……！ 今日は速さの差が出ました！', 'sorry'],
];
/** 決勝で全問正解したのに、優勝を逃した（結果の画面） */
export const PERFECT_NOT_WIN: Line[] = [
  ['全14問、ひとつも落としませんでした！ 今日の差は速さだけです！', 'serious'],
  ['14問全問正解！ 正しさでは、誰にも負けていません！', 'cheer'],
  ['全問正解で、この順位……！ それだけ強い大会でした！', 'surprise'],
  ['1問もまちがえずに戦い抜きました！ これは自慢していいやつです！', 'wink'],
  ['14問ノーミス！ あとは速さがついてくれば、王座はすぐそこです！', 'point'],
  ['全問正解、お見事！ 実況席は、ちゃんと見てましたよ！', 'blush'],
];

/** 全問正解で優勝した（結果の画面。負けたときだけ褒めて、勝ったときに黙っていた。32回目） */
export const PERFECT_WIN: Line[] = [
  ['しかも全14問、ひとつも落とさず！！ 完全優勝です！！', 'cheer'],
  ['14問全問正解での優勝！！ 文句なしの強さです！！', 'shout'],
  ['1問もまちがえずに頂点へ！！ これ以上ない勝ち方です！！', 'cheer'],
  ['全問正解、そして優勝！！ 実況席、鳥肌が立ちました！！', 'surprise'],
  ['14問ノーミスの優勝！！ これは自慢していいやつです！！', 'wink'],
  ['予選から決勝まで、全問正解！！ 完璧な大会でした！！', 'cheer'],
  ['全問正解での優勝！！ 正しさも速さも、今日はあなたのものです！！', 'shout'],
  ['全問正解の優勝なんて、そうそう見られません！！ ありがとうございます！！', 'blush'],
  ['14問すべて正解！！ 完全無欠のチャンピオンです！！', 'cheer'],
];
/** 決勝の正解の数が優勝した人と同じで、速さで負けた（結果の画面）。{winner} は優勝した人、{n} は決勝の正解の数 */
export const SAME_CORRECT_LOST: Line[] = [
  ['決勝の正解は{n}問、優勝の{winner}と同じです！ 差がついたのは速さだけ！', 'serious'],
  ['正しさでは{winner}と互角！ 決勝で{n}問正解、あとは速さです！', 'point'],
  ['決勝の{n}問正解は、優勝した{winner}と同じ数！ 知識は負けていません！', 'cheer'],
  ['{winner}と同じ{n}問正解！ 今日はほんの少し、速さで届きませんでした！', 'sorry'],
  ['正解の数は優勝と同じ{n}問！ 次は速さで{winner}を超えましょう！', 'point'],
  ['決勝の正解の数、{winner}と並んでいました！ 胸を張ってください！', 'smile'],
  ['{n}問正解で、優勝の{winner}と同じ！ 王座はすぐそこです！', 'cheer'],
];

// ===== 決勝の結果 =====
export const CHAMPION: Line[] = [
  ['優勝はーーっ！！ {name}！！ おめでとうございまーす！！', 'cheer'],
  ['決まったーっ！！ {league}の頂点に立ったのは、{name}！！', 'cheer'],
  ['優勝！ {name}！！ 会場、総立ちです！！', 'shout'],
  ['やったぁ！ ……あっ、失礼しました！ 優勝は{name}！！ 実況、つい喜んじゃいました！', 'blush'],
  ['{league}、制覇！！ {name}、おめでとうございます！！', 'cheer'],
  ['王座に座ったのは{name}！！ 見事な優勝です！！', 'shout'],
  ['優勝！！ {name}、{league}の頂点です！！', 'cheer'],
  ['おめでとうございます！！ 今日の主役は{name}！！', 'shout'],
  ['{league}の王座は{name}のもの！！ 文句なしです！！', 'cheer'],
  ['優勝おめでとうございます！！ ……実況、泣きそうです！', 'blush'],
  ['見事な優勝！！ {name}の名前が、闘技場に刻まれました！！', 'shout'],
  ['{name}、優勝！！ 観客席から紙吹雪が止まりません！！', 'cheer'],
  ['チャンピオン誕生！！ {league}を制したのは{name}！！', 'shout'],
  ['勝ったーっ！！ {name}、優勝です！！', 'cheer'],
  ['この大会、{name}のためにあったと言っても過言ではありません！！', 'shout'],
  ['{league}の頂点に、{name}の旗が立ちました！！', 'cheer'],
  ['会場を沸かせっぱなしでした！！ 優勝は{name}！！', 'cheer'],
  ['優勝インタビュー、したいくらいです！！ {name}、おめでとう！！', 'wink'],
  ['堂々の優勝！！ {name}、胸を張ってください！！', 'smile'],
  ['今日いちばん輝いたのは、{name}です！！', 'cheer'],
];
/** 準優勝で、1位と同点（{by} は決め手） */
export const RUNNER_UP_TIE: Line[] = [
  ['同点の準優勝！ {by}の差だけでした……！ 次は勝てます！', 'sorry'],
  ['点は1位と同点！ {by}で分かれた2位です！', 'point'],
  ['同点、{by}で2位！ ここまで競った決勝は、なかなかありません！', 'surprise'],
];
/** 準優勝で、1位との差が NECK_GAP まで */
export const RUNNER_UP_NECK: Line[] = [
  ['準優勝！ 優勝まで、たった{gap}点でした……！', 'sorry'],
  ['たった{gap}点差の2位！ 次はその{gap}点を取りにいきましょう！', 'point'],
  ['{gap}点差の準優勝！ 実況席も思わず立ち上がりました！', 'surprise'],
];
/** 準優勝で、1位との差が CLOSE_GAP まで（何点差かを言う。30回目） */
export const RUNNER_UP_CLOSE: Line[] = [
  ['準優勝！ 優勝まで、わずか{gap}点でした！ 堂々の2位です！', 'smile'],
  ['惜しくも2位！ その差わずか{gap}点！', 'sorry'],
  ['準優勝！ わずか{gap}点差、次はあの1位の席に座りましょう！', 'point'],
];
export const RUNNER_UP_FAR: Line[] = [
  ['準優勝です！ 決勝で2位、立派な成績ですよ！', 'smile'],
  ['2位！ 今日の優勝者は強かった……！ 次は追いつきましょう！', 'point'],
  ['準優勝！ 表彰台の2段目です！', 'smile'],
  ['準優勝！ 決勝の2番手、誇っていい結果です！', 'smile'],
  ['2位！ 優勝者に食らいついた戦い、見事でした！', 'point'],
  ['準優勝おめでとうございます！ 堂々の2位です！', 'wink'],
  ['堂々の2位！ 次はあの1位の席を取りにいきましょう！', 'point'],
  ['準優勝！ 今日の決勝を盛り上げたのは、{name}さんです！', 'cheer'],
];
export const FINAL_REST: Line[] = [
  ['決勝の舞台に立っただけでも、すごいことです！ 次は優勝の席へ！', 'smile'],
  ['今回は{place}位！ 決勝の経験は、次の大会で生きますよ！', 'point'],
  ['{place}位で決勝を終えました！ 決勝の照明、似合ってましたよ！', 'wink'],
  ['{place}位！ 決勝の舞台で戦い抜きました！ 立派です！', 'smile'],
  ['決勝進出だけでも胸を張れます！ 今日は{place}位！', 'point'],
  ['{place}位でフィニッシュ！ 決勝の空気、次につながりますよ！', 'wink'],
  ['決勝の4人に残った実力は本物です！ {place}位、おつかれさまでした！', 'smile'],
  ['今日は{place}位！ 次の大会でも決勝で会いましょう！', 'cheer'],
  ['決勝の照明の下で戦った{place}位！ かっこよかったですよ！', 'blush'],
  ['{place}位！ 強い相手ばかりの決勝で、よく戦いました！', 'point'],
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
  ['昇格おめでとうございます！ {league}の舞台が{name}さんを待っています！', 'cheer'],
  ['{name}さん、{league}へステップアップ！ 強くなりましたね！', 'smile'],
  ['{league}へ昇格！ 観客席の声援も、ひとつ大きくなりますよ！', 'shout'],
  ['勝ち上がりました！ 次は{league}で暴れてください！', 'cheer'],
  ['{league}昇格！ 実況にも気合いが入ります！', 'shout'],
  ['{name}さん、{league}の仲間入りです！ おめでとうございます！', 'cheer'],
  ['優勝で{league}へ！ 新しい紋章、かっこいいですよ！', 'wink'],
  ['{league}への昇格決定！ ここからの戦い、楽しみです！', 'point'],
];
/** 総合組へ上がった（いちばん上の組。ルートコーズたちが待つ） */
export const PROMOTE_SYSTEM: Line[] = [
  ['ついに総合組へ昇格！！ そこには、ルートコーズたちが待ち構えています！', 'surprise'],
  ['総合組！ 闘技場のいちばん上の組です！ 最終防衛線の称号を目指しましょう！', 'shout'],
  ['総合組へ昇格！！ 闘技場の頂点まで、あと一歩です！', 'cheer'],
  ['ついに総合組！！ 最強の転生者とルートコーズが待つ舞台です！', 'shout'],
  ['総合組入り、おめでとうございます！！ ここで勝てば、最終防衛線の称号が！', 'cheer'],
  ['総合組の扉が開きました！！ 実況も最高の舞台を用意して待ってます！', 'wink'],
];
export const DEMOTE: Line[] = [
  ['2回続けて予選敗退なので、{league}へ……。でも、すぐに戻ってこられます！', 'sorry'],
  ['{league}で、もう一度鍛え直しです！ わたし、ちゃんと実況してますから！', 'smile'],
  ['いったん{league}へ。助走をつけて、また上がってきましょう！', 'smile'],
  ['{league}から出直しです！ 実況席から見守ってますね！', 'point'],
  ['{league}で、もう一度勢いをつけましょう！ すぐ戻れますよ！', 'smile'],
  ['いったん{league}へ。でも、実力はみんな知ってますから！', 'wink'],
  ['{league}からの再出発！ 戻ってくる日を楽しみにしてます！', 'point'],
  ['組は{league}へ。ここで勝って、また上がっていきましょう！', 'smile'],
];
/** 称号を手に入れた（ふつう） */
export const NEW_TITLE: Line[] = [
  ['称号【{title}】を手に入れました！ さっそく名乗ってみませんか！？', 'cheer'],
  ['出ました、新しい称号！ 【{title}】！ 胸を張って名乗ってください！', 'wink'],
  ['【{title}】の称号、獲得です！ これは自慢していいやつです！', 'shout'],
  ['称号【{title}】！ 記録の一覧に、新しい名前が並びました！', 'point'],
  ['【{title}】、いただきました！ 札を押せば名乗れますよ！', 'smile'],
  ['新しい称号【{title}】！ 名乗ってくれたら、次の入場でわたしが呼びます！', 'wink'],
  ['【{title}】！ その名に恥じない戦いぶりでした！', 'shout'],
  ['称号【{title}】、獲得！ 会場から拍手が送られています！', 'cheer'],
  ['【{title}】、出ました！ 結果を共有して自慢しちゃいましょう！', 'wink'],
  ['おお、【{title}】！ 名乗ったら、観客がざわつきますよ！', 'surprise'],
  ['【{title}】、おめでとうございます！ その称号、ぴったりです！', 'cheer'],
  ['称号【{title}】、ゲットです！ 名乗れば観客が覚えてくれますよ！', 'wink'],
  ['きました、【{title}】！ 胸を張って名乗ってください！', 'shout'],
  ['【{title}】！ 実況席からも拍手を送ります！', 'cheer'],
  ['新しい称号【{title}】！ 今日の戦いの証です！', 'point'],
  ['【{title}】を手に入れました！ かっこいい……！', 'blush'],
  ['称号【{title}】！ ほかの転生者がうらやましがりますよ！', 'wink'],
  ['【{title}】、獲得おめでとうございます！ 記録に刻まれました！', 'cheer'],
  ['お見事！ 称号【{title}】です！', 'shout'],
  ['【{title}】の名にふさわしい活躍でした！', 'smile'],
];
/** 珍しい称号（虹の札） */
export const NEW_TITLE_RARE: Line[] = [
  ['こ、これは……！ 虹の札、【{title}】！！ 闘技場でもめったに見られません！！', 'surprise'],
  ['虹色の称号【{title}】！！ 読み上げる声が震えちゃいます……！', 'blush'],
  ['【{title}】！！ 伝説級の称号です！！ 会場、大歓声！！', 'cheer'],
  ['虹の札が光っています……！ 【{title}】！！', 'surprise'],
  ['とんでもないものが出ました！！ 【{title}】！！', 'surprise'],
  ['【{title}】！！ 闘技場の歴史に残る瞬間です！！', 'cheer'],
  ['会場が静まり返って……大歓声！！ 【{title}】です！！', 'shout'],
  ['実況人生でも数えるほどしか見てません……！ 【{title}】！！', 'blush'],
  ['虹色に輝く【{title}】！！ 名乗ったら、きっと伝説になります！！', 'wink'],
  ['選ばれし者の称号、【{title}】！！', 'shout'],
];
/** 最終防衛線：守った・外れた */
export const DEFENDED: Line[] = [
  ['最終防衛線、防衛成功！！ 王者の座は揺るがない！！', 'cheer'],
  ['防衛成功です！ この人の前では、どんなバグも通れません！', 'shout'],
  ['王者、健在！ 最終防衛線は破られませんでした！', 'cheer'],
  ['王座防衛！！ 最終防衛線、今日も破られず！！', 'shout'],
  ['さすが王者！！ 挑戦者を退けての防衛成功です！！', 'cheer'],
  ['防衛成功！！ この強さ、本物です！！', 'shout'],
  ['最終防衛線、守り抜きました！！ 会場、総立ち！！', 'cheer'],
  ['王者はやっぱり強かった！！ 防衛成功、おめでとうございます！！', 'cheer'],
  ['防衛成功！ ……かっこよすぎて、実況を忘れそうでした！', 'blush'],
  ['挑戦者たちの壁は高かった！ 王者、防衛です！！', 'shout'],
];
export const LOST_CHAMPION: Line[] = [
  ['あなたの【最終防衛線】は、いったんお預けです……。総合組で優勝すれば、取り返せます！', 'sorry'],
  ['防衛ならず……。【最終防衛線】は外れました。でも、また奪い返せます！', 'sorry'],
  ['王座陥落……！ 【最終防衛線】を取り返す物語は、ここからです！', 'serious'],
  ['今回は防衛できず、【最終防衛線】は外れました……。次の挑戦、待ってます！', 'sorry'],
  ['【最終防衛線】はひとまずお休み！ 総合組で優勝して、また名乗りましょう！', 'wink'],
  ['くやしい防衛戦でした……！ 【最終防衛線】が外れても、実況席は王者の帰還を信じてます！', 'sorry'],
];
/** 最終防衛線が外れて、名乗る称号を替えた（黙って替わっていた。32回目）。{title} は替えた先 */
export const REWORE: Line = ['名乗る称号は【{title}】にしておきました！ 「称号・記録」で、いつでも変えられます！', 'point'];

/** 決勝の点が自己ベストを超えた（結果の画面）。{points} は決勝の点 */
export const NEW_BEST: Line[] = [
  ['しかも決勝{points}点は、自己ベスト更新です！！', 'cheer'],
  ['決勝{points}点！ これまでの最高を超えました！ 自己ベストです！', 'shout'],
  ['記録更新！ 決勝{points}点は、自分史上最高です！', 'cheer'],
  ['自己ベストの{points}点！ 強くなってますね！', 'smile'],
  ['決勝{points}点、自己ベスト更新！ 実況席も鼻が高いです！', 'blush'],
  ['今日の決勝{points}点、自己最高記録です！ おめでとうございます！', 'cheer'],
  ['自己ベスト、塗り替えました！ 決勝{points}点です！', 'shout'],
  ['{points}点！ 記録の一覧の最高点が書き換わりました！', 'point'],
  ['決勝{points}点の自己ベスト！ この成長、見逃せません！', 'wink'],
  ['新記録です！ 決勝{points}点、これまででいちばん！', 'cheer'],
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
  duel: REACT_DUEL.length, duelTake: REACT_DUEL_TAKE.length, finalEndOtherClose: FINAL_END_OTHER_CLOSE.length,
  streakMe: REACT_STREAK_ME.length, perfectMe: REACT_PERFECT_ME.length, riseIn: REACT_RISE_IN.length, passGhost: REACT_PASS_GHOST.length,
  perfectWin: PERFECT_WIN.length, sameCorrectLost: SAME_CORRECT_LOST.length, lostChampion: LOST_CHAMPION.length, entranceChampion: ENTRANCE_PLAYER_CHAMPION.length,
  correctOvertaken: REACT_CORRECT_OVERTAKEN.length, correctTopClose: REACT_CORRECT_TOP_CLOSE.length, finalEndLostLead: FINAL_END_LOST_LEAD.length, finalEndPerfectLost: FINAL_END_PERFECT_LOST.length,
  finalEndOtherReversalFar: FINAL_END_OTHER_REVERSAL_FAR.length, prelimEndOutFell: PRELIM_END_OUT_FELL.length, lastOpenMe: LAST_FINAL_OPEN_ME.length, prelimOutSame: PRELIM_OUT_SAME.length,
  missNear: REACT_MISS_NEAR.length, missClose: REACT_MISS_CLOSE.length,
  correctMe: REACT_CORRECT_ME.length, correctTop: REACT_CORRECT_TOP.length, correctChase: REACT_CORRECT_CHASE.length, missLostLead: REACT_MISS_LOST_LEAD.length,
  prelimEndInClose: PRELIM_END_IN_CLOSE.length, prelimEndInPack: PRELIM_END_IN_PACK.length, prelimEndOutClose: PRELIM_END_OUT_CLOSE.length,
};

/** 文の中の {name} などを差しこむ */
export function fill(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
}
