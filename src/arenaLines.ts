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
  // 2026-12-12 に足した
  ['あっ、{name}さん！ ちょうど今、控え室に顔を出そうと思ってたんです。', 'smile'],
  ['今日はどの称号を狙ってるんですか？ わたしにだけ、こっそり！', 'wink'],
  ['ギルド闘技場へようこそ！ 奥の席まで、わたしの声、届いてますかーっ！', 'shout'],
  ['優勝は、{name}っ！！ ……あっ、ご本人だ。今のは練習です！', 'blush'],
  ['{name}さん、上の席からのぞいてみます？ 選手の顔がよく見えるんですよ！', 'point'],
  ['早押しの前に、ちょっと手を温めていきませんか？', 'smile'],
  ['うわっ、もうこんなに人が！ みなさん、順にお通ししますね！', 'surprise'],
  ['わたし、入場のときに名前を呼ぶのが好きなんです。{name}さんは、呼ばれるとき、どんな気分ですか？', 'wink'],
  ['さあ、腕試しといきますか！ わたしもひとつ、声を張りますよ！', 'cheer'],
  ['んんっ、あー、あー。……はい、マイクの調子は上々です！', 'serious'],
  ['大声で実況したあとのお水、おいしいんですよねえ……。', 'blush'],
  ['{name}さんなら、どんな問題が出るとうれしいですか？', 'smile'],
  ['あれっ、もう出番！？ ……ふう、{name}さんでしたか。びっくりしたあ！', 'surprise'],
  ['観客席の前のほう、早押しのまねをしてる子がいますよ！', 'point'],
  ['今のうちに深呼吸、いっしょにどうです？ すうっ……。', 'wink'],
  ['本日もギルド闘技場から、キララがお届けします！！', 'shout'],
  ['おや、いいところに！ {name}さんの席、空いてますよ！', 'smile'],
  ['接戦になると、わたしまで息を止めちゃうんです。実況なのに……。', 'blush'],
  ['お客さんの手拍子、ここまで聞こえてきますね！', 'cheer'],
  ['難しい称号は、呼ぶ前に小声で三度読んでおくんです。仕事のこつです！', 'serious'],
  ['わたし、休みの日にもここに来るんです。客席でつい実況しちゃって、すぐばれるんですよね……。', 'smile'],
  ['{name}さん、今日はわたしと早口勝負……あっ、早押しでした！', 'wink'],
  ['控え室はこちらです！ 出番の前に、ひと息いれていきますか？', 'point'],
  ['わたしも一度、あの席で答えてみたいなあ。……実況、誰か代わってくれます？', 'blush'],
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
  // 2026-12-12 に足した
  ['王者のお着きです！ 防衛戦の幕、開けますか？', 'cheer'],
  ['王者をお迎えするのって、何度やっても緊張しますね……。', 'blush'],
  ['{name}さん、今日も総合組のいちばん上、狙いますよね？', 'point'],
  ['「防衛成功！」のひと言に備えて、喉を温めておきましたよ！', 'wink'],
  ['王者を迎える拍手って、ひときわ長く続くんですよね。', 'smile'],
  ['総合組の王座を懸けた一戦、わたしが見届けます。', 'serious'],
  ['王者に挑むみなさーん！ ご本人がいらっしゃいましたよーっ！', 'shout'],
  ['あっ、王者！ ……控え室まで静かになりましたね。', 'surprise'],
  ['{name}さん、王座に座ってみて、眺めはどうですか？', 'smile'],
  ['連覇のかかった大会です！ わたしも気合いが入ります！', 'cheer'],
];
/** 賞金が足りないとき */
export const LOBBY_POOR: Line[] = [
  ['あれれ、挑戦料が足りないみたいです……。クエストで賞金を集めてから、また来てくださいね！', 'sorry'],
  ['挑戦料が足りません！ 地域の連戦や手配書で、賞金を稼いできましょう！ 待ってますから！', 'smile'],
  // 2026-12-12 に足した
  ['あっ、まだ挑戦料には届きませんね……。ギルドの手配書に、腕を振るえそうな相手はいますか？', 'sorry'],
  ['挑戦料のぶん、もうひと稼ぎですね。地域の連戦で賞金を手にしたら、その足で闘技場へどうぞ！', 'point'],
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
  // 2026-12-12 に足した
  ['大きく門が開きました！ {league}の選手たちが姿を見せます！', 'shout'],
  ['{league}の顔ぶれをご覧いただきましょう！ まずは入場です！', 'point'],
  ['手拍子、お願いします！ その調子で、{league}の8人をお迎えしましょう！', 'cheer'],
  ['ギルド闘技場からお届けします、{league}の早押し大会です！', 'smile'],
  ['どの席から王者が生まれるのか！？ {league}、入場の時間です！', 'shout'],
  ['お席にご注目！ {league}の大会に出場する選手をご紹介します！', 'point'],
  ['おおっ、地響きみたいな拍手です！ {league}の選手が出てきました！', 'surprise'],
  ['静かに出番を待つ8人。さあ、{league}の戦いへ、いざ入場！', 'serious'],
  ['{league}のみなさん、客席に手を振るなら今ですよ！ 入場です！', 'wink'],
  ['本日の舞台はギルド闘技場！ {league}の頂点を争う8人、出てこーい！', 'shout'],
  ['{league}の開幕を告げる声、客席のみなさんもご一緒に！ 選手入場！！', 'cheer'],
  ['わたし、キララが{league}の早押しを実況します！ 8人の入場です！', 'smile'],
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
  // 2026-12-12 に足した
  ['青白く光る紋章にご注目！ {league}に、ほかの転生者{n}人の記録が届いています！', 'point'],
  ['世界をまたいで早押し勝負！ 転生者{n}人の記録も交えて、{league}が始まります！', 'shout'],
  ['{league}に届いたのは、本物の転生者{n}人ぶんの記録！ 拍手をどうぞ！', 'cheer'],
  ['おおっ、水晶が光りました！ {league}に出場する転生者{n}人の記録です！', 'surprise'],
  ['遠くの転生者{n}人と、記録を通じて腕比べです！ {league}のみなさん、どうぞ！', 'smile'],
  ['{league}、開幕の時間です！ 水晶に宿る転生者の記録は{n}人ぶん！', 'shout'],
  ['{league}の客席からも見えますか？ 転生者{n}人の記録が席についていますよ！', 'wink'],
  ['相手はほかの世界にもいます。転生者{n}人の記録を迎え、{league}の戦いへ！', 'serious'],
  ['本日の{league}、本物の転生者{n}人の記録が、8つの席のどこに入るでしょう！', 'point'],
  ['転生者{n}人の早押しが、記録からよみがえります！ 舞台は{league}！', 'cheer'],
  ['ギルドに届いた転生者{n}人の記録とともに、{league}の顔ぶれをご紹介します！', 'smile'],
  ['この{league}で腕を競うのは誰だ！？ ほかの転生者{n}人の記録も登場です！', 'shout'],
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
  // 2026-12-12 に足した
  ['{title}{name}！ その名を響かせての入場だーっ！', 'shout'],
  ['ひときわ大きな拍手が向かう先は……{title}{name}！！', 'point'],
  ['{title}{name}が姿を見せました！ 客席の皆さんにごあいさつを！', 'smile'],
  ['この名前、ちょっと大きな声で呼ばせてください。{title}{name}ーっ！！', 'blush'],
  ['{title}{name}、いざ早押しの舞台へ！！', 'cheer'],
  ['わたしと一緒に呼んでみますか？ せーのっ、{title}{name}！！', 'wink'],
  ['さあ、どんな答えで客席をわかせるか！ {title}{name}！！', 'shout'],
  ['わあっ、拍手でマイクが負けそう！ {title}{name}です！！', 'surprise'],
  ['{title}{name}。勝負の席へと向かいます！', 'serious'],
  ['ギルドのみなさーん、応援のしどころですよ！ {title}{name}！！', 'cheer'],
  ['こちらの席にご注目ください！ {title}{name}が座ります！', 'point'],
  ['{title}{name}！ ……つい、さん付けで呼びそうになりました。', 'blush'],
  ['ようこそ、{title}{name}！ ここからは早押しで腕比べです！', 'smile'],
  ['この闘技場に名をとどろかせるか！？ {title}{name}の登場！', 'shout'],
  ['{title}{name}！ わたしも客席に混じって応援したいなあ！', 'wink'],
  ['大歓声を浴びて、{title}{name}がやってきました！', 'cheer'],
  ['{title}{name}！ 狙うはもちろん、いちばん上の席です！', 'point'],
  ['客席の奥までよく見えますか？ {title}{name}ですよ！', 'smile'],
  ['{title}{name}！ ……今の声、ひときわ弾んでました？', 'blush'],
  ['勝負の前のこの静けさ。破るのは、{title}{name}への歓声です！', 'serious'],
  ['{title}{name}、闘技場に見参です！！', 'shout'],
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
  // 2026-12-12 に足した
  ['{title}{name}！ ……あの英雄をこんなに近くで見られるなんて。', 'blush'],
  ['ギルドのあの知らせ、覚えてますか！？ 最後のルートコーズを倒した、{title}{name}！！', 'shout'],
  ['英雄が向かう先は早押しの席です！ {title}{name}、入場！', 'point'],
  ['世界を救ったその手で、今度は王座をつかめ！ {title}{name}！！', 'cheer'],
  ['{title}{name}！ 英雄を迎える拍手が、闘技場を包みます！', 'smile'],
  ['みなさん、英雄に声援を送るなら今ですよ！ {title}{name}ーっ！', 'wink'],
  ['最後のルートコーズとの戦いを制した転生者が、ここに。{title}{name}！！', 'serious'],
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
  // 2026-12-12 に足した
  ['{title}{name}、総合組の王座を懸けて入場です！！', 'shout'],
  ['7人を迎え撃つ席に、今、王者が座ります！ {title}{name}！！', 'point'],
  ['その手でもう一度、優勝を！ {title}{name}の防衛戦です！', 'cheer'],
  ['総合組の王座を預かるのはこの人。{title}{name}です！', 'serious'],
  ['{title}{name}！ 王者とお呼びするたび、胸が高鳴ります！', 'blush'],
  ['連覇に挑む王者を拍手で迎えましょう！ {title}{name}！！', 'shout'],
  ['防衛なるか、わたしも特等席で見届けます！ {title}{name}！', 'wink'],
  ['なんという歓声！ {title}{name}、これが王者の入場です！', 'surprise'],
  ['総合組に王者が帰ってきました！ その名は{title}{name}！', 'smile'],
  ['{title}{name}が守る王座に、7人が挑みます！！', 'cheer'],
  ['防衛戦に臨むその姿をご覧ください！ {title}{name}！！', 'point'],
  ['勝てば連覇です！ 王者{title}{name}、勝負の席へ！！', 'shout'],
];
/** 自分の入場の紹介の台詞。hero（最後のルートコーズを倒した）なら英雄の台詞も混ぜる */
export const entrancePlayerLines = (hero: boolean, champion = false): Line[] =>
  champion ? ENTRANCE_PLAYER_CHAMPION : hero ? [...ENTRANCE_PLAYER, ...ENTRANCE_PLAYER_HERO] : ENTRANCE_PLAYER;


/** 予選・決勝の始め */
export const PRELIM_START = ['予選、開始です！ 上位4人が決勝へ！', '予選スタート！ 8問で4人に絞られます！', 'さあ予選開始！ 最初の1問から全力でどうぞ！', '予選、はじめ！ 決勝の照明を浴びるのは誰だ！？',
  // 2026-12-12 に足した
  '決勝への早押し勝負、予選の幕が上がります！',
  '8人そろいましたね？ 予選、いざ開幕！',
  '予選の第1問、誰が先に取りますか！？',
  'ここから4人が勝ち上がります！ 予選、開始！',
];
/** 決勝の始まり。どれも「全員0点から」を言う（予選の結果の画面に「決勝の点は0から」と書いていたのを、ここで言うことにした） */
export const FINAL_START = ['決勝戦、開始！ 全員0点から、点はすべて1.5倍！', 'いよいよ決勝！ 予選の点はリセット、全員0点からです！', '決勝戦スタート！ 全員0点から、王座に座るのは誰だ！？', '決勝、はじめ！ 全員0点から、ここからが本当の勝負です！',
  // 2026-12-12 に足した
  '4人が横一線！ 決勝は全員0点からのスタートです！',
  '全員0点から、決勝の第1問を取るのは誰でしょう！？',
  '王座を懸けた6問です！ 全員0点から、決勝開始！！',
  '決勝の舞台に残った4人、全員0点から競いますよ！！',
];

// ===== 答えているあいだの声かけ（相手の○×を答えた瞬間に出す。2026-12-13、ユーザー） =====
// ほかの人を実況すると「本人のことを最優先」の決まりとずれるので、プレイヤーへの声かけにする。問題を読むじゃまにならないよう、1問に1回まで
/** 答えているあいだの場面：自分以外の席の数、ここまでに正解・まちがえた人数、制限時間のうち過ぎた割合、この問題でもう声をかけたか */
export type WaitingCtx = { others: number; correct: number; wrong: number; elapsedRatio: number; said: boolean };
/** 最初の正解を「早い」と言ってよい、制限時間のうち過ぎた割合 */
const WAIT_FIRST_RATIO = 0.4;
/** 正解が無いまま、これだけ×が並んだら難問と言う */
const WAIT_HARD_WRONGS = 3;
/** 声をかける場面：ほかがみんな正解・×ばかり・早くも正解。無ければ null */
export function waitingCheer(c: WaitingCtx): 'all' | 'hard' | 'first' | null {
  if (c.said) return null;
  if (c.others > 0 && c.correct >= c.others) return 'all';
  if (c.correct === 0 && c.wrong >= WAIT_HARD_WRONGS) return 'hard';
  if (c.correct === 1 && c.elapsedRatio < WAIT_FIRST_RATIO) return 'first';
  return null;
}
/** ○×の問題で使う声かけ（場面ごとに1回だけ作る） */
const waitOx: Partial<Record<'all' | 'hard' | 'first', Line[]>> = {};
/**
 * 場面の声かけの台詞。○×の問題では、相手の正解を「○」「まる」と言う台詞を除く
 * （正解が×の問題で「えっ、もう○！？ つられて押さないで！」が「○を押すな」と読めた。56回目のプレイテスト）
 */
export function waitLines(scene: 'all' | 'hard' | 'first', ox: boolean): Line[] {
  const all = { first: WAIT_FIRST, all: WAIT_ALL, hard: WAIT_HARD }[scene];
  if (!ox) return all;
  return (waitOx[scene] ??= all.filter(([t]) => !/○|まる/.test(t)));
}
export const WAIT_FIRST: Line[] = [
  ['もう正解者が出ました！ {who}、焦らずいきましょう！', 'surprise'],
  ['早い！ もう正解が出ています！ {who}、落ち着いて！', 'shout'],
  ['おっと、早くも正解者が！ {who}、自分のペースで！', 'point'],
  ['正解者の第一号です！ {who}、まだ時間はありますよ！', 'smile'],
  ['もう答えが出始めました！ {who}、深呼吸です！', 'point'],
  ['速い人がいます！ でも{who}、慌てなくて大丈夫！', 'wink'],
  ['早くも正解の声が！ {who}、問題をよく読んで！', 'serious'],
  ['一番乗りの正解が出ました！ {who}、追いかけましょう！', 'cheer'],
  ['会場がざわつきます、もう正解者が！ {who}、集中です！', 'surprise'],
  ['もう○がつきました！ {who}、まだ間に合います！', 'point'],
  ['先を越されました！ でも{who}、勝負はここからです！', 'shout'],
  ['早押しの名手がいるようです！ {who}、落ち着いていきましょう！', 'smile'],
  // 2026-12-13 に Codex（gpt-6.3-astra）で足した
  ['えっ、もう○！？ {who}、つられて押さないで！', 'surprise'],
  ['先手は譲っても、正解は譲れませんよ、{who}！', 'shout'],
  ['{who}、時計をご覧ください！ 考える時間はたっぷりです！', 'point'],
  ['早くも歓声が！ {who}、そのまま読み進めて！', 'smile'],
  ['{who}、今なら速さでもいい点が狙えますよ！', 'cheer'],
  ['もうまるが……！ {who}、慌ててるのはわたしだけですよね？', 'blush'],
  ['早押しでも、読むところは読んでいきましょう、{who}！', 'wink'],
  ['さあ、{who}！ すかさず○を並べられますか！？', 'shout'],
  ['もう拍手が聞こえますね！ {who}のぶんはこれからです！', 'smile'],
  ['{who}、手ごたえはどうです？ 決まってたら勝負です！', 'point'],
  ['{who}、今の○で、やる気に火がつきましたか？', 'wink'],
  ['おっと、早くも○です！ {who}、指の力を抜いて！', 'point'],
  ['{who}、周りが沸いても、頭は冷静にいきましょう！', 'serious'],
  ['早くも勝負が動きます！ {who}、食らいつけーっ！', 'cheer'],
  ['{who}、よその○より、ご自分のひらめきを大事に！', 'wink'],
  ['わっ、もう正解！？ {who}、読み直す余裕もありますよ！', 'surprise'],
  ['もう正解が！ {who}、速さの差は小さく抑えたいところ！', 'point'],
  ['早くも客席から応援です！ いけいけ、{who}ーっ！', 'cheer'],
  ['気の早い手拍子ですねえ！ {who}、合わせなくていいですよ！', 'wink'],
  ['今のより大きな歓声、狙いにいきましょう、{who}！', 'shout'],
];
export const WAIT_ALL: Line[] = [
  ['ほかの全員が正解！ {who}、あなたも続けますか！？', 'shout'],
  ['全員そろって○です！ 残るは{who}だけ！', 'point'],
  ['みんな答えました！ あとは{who}です！', 'point'],
  ['全員正解！ {who}、プレッシャーに負けないで！', 'cheer'],
  ['ほかの挑戦者はみな正解です！ {who}、落ち着いて決めましょう！', 'serious'],
  ['会場の視線が{who}に集まります！ ほかは全員正解！', 'surprise'],
  ['○がずらりと並びました！ {who}、あとはあなたです！', 'smile'],
  ['全員クリア！ {who}、ここは外せません！', 'shout'],
  ['残るは{who}ひとり！ 時間はまだあります！', 'wink'],
  ['全員が答えを出しました！ {who}、じっくりでも大丈夫！', 'smile'],
  ['ほかのみんなは正解しています！ {who}、自分を信じて！', 'cheer'],
  // 2026-12-13 に Codex（gpt-6.3-astra）で足した
  ['{who}が決めれば、全員正解だーっ！！', 'shout'],
  ['さあ、{who}！ この問題のトリをお願いします！', 'cheer'],
  ['{who}、ほかの席の○は、今だけ忘れましょう！', 'smile'],
  ['わたし、息を吸って待ってます！ {who}、どうぞっ！', 'blush'],
  ['{who}の席にもまるがついたら、きれいでしょうねえ！', 'wink'],
  ['客席がしーんとしました。{who}、いつもどおりに！', 'serious'],
  ['ほかはみんな○！ {who}、ここでしっかり点を拾いましょう！', 'point'],
  ['{who}、聞こえますか？ 今の声援、全部あなた宛てですよ！', 'cheer'],
  ['さあ、{who}！ あとは時計との勝負です！', 'shout'],
  ['{who}、最後に押しても正解は正解です！', 'smile'],
  ['あっ、客席まで手を合わせてる！ {who}、いけますよ！', 'surprise'],
  ['{who}、わたしに「全員正解」って言わせてください！', 'wink'],
  ['ここまで×なし！ {who}、このままいきましょう！', 'point'],
  ['{who}、注目を浴びたついでに拍手もいただきましょう！', 'wink'],
  ['残ったのは{who}の席！ 胸を張ってどうぞ！', 'cheer'],
  ['まるに囲まれましたね、{who}！ ふうっと息を吐いて！', 'smile'],
  ['今だけ実況から応援に回ります！ がんばれ、{who}ーっ！！', 'cheer'],
  ['わっ、ほかは全部○！？ {who}、肩の力を抜いて！', 'surprise'],
  ['ほかの席は決まりました。{who}、納得のいく答えを！', 'serious'],
  ['さあ、{who}！ 満員の闘技場、今はあなたの舞台です！', 'shout'],
];
export const WAIT_HARD: Line[] = [
  ['×が続いています！ 難問です！ {who}、じっくりと！', 'serious'],
  ['おっと、まちがいが続出！ {who}、ここはチャンスです！', 'surprise'],
  ['難しい問題みたいです！ {who}、落ち着いて読みましょう！', 'serious'],
  ['会場がしんとします、×ばかり！ {who}、ここで決めよう！', 'shout'],
  ['手ごわい一問です！ {who}、焦らなくて大丈夫！', 'smile'],
  ['まちがいが並びました！ {who}、よく考えて！', 'point'],
  ['みんな苦戦しています！ {who}、ここが勝負どころ！', 'shout'],
  ['×、×、×……！ {who}、問題文をもう一度！', 'surprise'],
  ['引っかけかもしれません！ {who}、慎重に！', 'serious'],
  ['難問です！ 正解すれば一気に差がつきますよ、{who}！', 'cheer'],
  ['ここは誰も当てていません！ {who}、見せ場です！', 'wink'],
  // 2026-12-13 に Codex（gpt-6.3-astra）で足した
  ['まるが出ません！ {who}、先手はまだ取れますよ！', 'point'],
  ['{who}、この×の流れ、止めてみせましょう！', 'shout'],
  ['客席も首をかしげてます！ {who}、迷うのも当然です！', 'smile'],
  ['{who}、この難問を取ったら、わたし立っちゃうかも……！', 'blush'],
  ['また×ですか！？ {who}、押す前に深呼吸を！', 'surprise'],
  ['さあ、難問と{who}の真っ向勝負です！！', 'shout'],
  ['×が続く中、よく粘ってますよ、{who}！', 'cheer'],
  ['あの×にひるむことはありませんよ、{who}！', 'smile'],
  ['{who}、この難問が解けたら自慢していいですよ！', 'wink'],
  ['まだ正解なし！ {who}、こんなときこそ丁寧に！', 'serious'],
  ['うわあ、また×！ {who}、速さはひとまず置いときましょう！', 'surprise'],
  ['{who}、この難問、ギルドで鍛えた腕の見せどころです！', 'cheer'],
  ['まだ「正解」って叫べません……{who}、お願いしますっ！', 'wink'],
  ['{who}、ここでまるが出たら、客席が跳ねますよ！', 'cheer'],
  ['手ごわいですねえ！ {who}、最後まで粘りましょう！', 'smile'],
  ['正解者なし……！ {who}、ここで貴重な点を取りましょう！', 'point'],
  ['{who}、難問と聞くと、かえって燃えませんか！？', 'shout'],
  ['どよめきは気にせずに、{who}！ 難問に集中です！', 'serious'],
  ['×を数えるのはわたしの仕事です！ {who}は問題に専念を！', 'wink'],
  ['{who}、このまま問題の勝ちにはさせませんよーっ！', 'shout'],
];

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
  // 2026-12-12 に足した
  ['えっ、もうまるが！？ {who}、{sec}秒です！', 'surprise'],
  ['目を離したら見逃しますよ！ {who}の早押し！', 'shout'],
  ['時計をご覧ください！ {who}がわずか{sec}秒で仕留めました！', 'point'],
  ['わたし、まだ最初の行です……{who}、もう正解！', 'blush'],
  ['{who}の一押しに客席が跳ねた！ {sec}秒！！', 'cheer'],
  ['今、何秒でした！？ {who}の記録は……{sec}秒！', 'surprise'],
  ['真っ先にまるをつけたのは{who}！ 速い速いっ！', 'shout'],
  ['早押しのお手本、いただきました！ {who}が{sec}秒！', 'wink'],
  ['制限時間をたっぷり残して、{who}が一番に正解！', 'point'],
  ['{who}が先陣を切った！ なんと{sec}秒の正解です！', 'cheer'],
  ['まばたきした隙に、{who}の席にまるが出てます！', 'surprise'],
  ['{sec}秒でそこまで分かるんですね、{who}！', 'smile'],
  ['飛び出したのは{who}！ この早押しで正解まで一直線！', 'shout'],
  ['今の、もう一度見たい……！ {who}の{sec}秒！', 'blush'],
  ['この速さで答えもぴったり！ {who}が決めます！', 'point'],
  ['{sec}秒ですって！？ {who}、どうやって見分けたんですか！', 'surprise'],
  ['歓声までひと足早い！ {who}がまっ先に当てました！', 'cheer'],
  ['{who}の正解、時計の針まで追い越しそうです！', 'shout'],
  ['わたしが息を吸う間に、{who}が取っちゃいました！', 'wink'],
  ['{who}、{sec}秒。これが今の問題の最速記録です！', 'serious'],
  ['時計、動いてますよね！？ {who}、もう正解です！', 'surprise'],
  ['一気に押し切った！ {who}に最速のまるがつきます！', 'cheer'],
  ['{sec}秒の早押しに、ひときわ大きな歓声！ {who}です！', 'shout'],
  ['{sec}秒で当てた{who}に、わたしも思わず立っちゃいました！', 'blush'],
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
  // 2026-12-12 に足した
  ['一番にまるがついた席、{who}です！', 'point'],
  ['{who}の答えが先に届きました！', 'cheer'],
  ['この問題の早押し勝負、{who}に軍配！', 'shout'],
  ['先手を取った{who}、答えも合っています！', 'smile'],
  ['いちばん、いただきましたね！ {who}！', 'wink'],
  ['{sec}秒を出した{who}が一番手です！', 'point'],
  ['いちばんに当てた{who}に歓声が！', 'cheer'],
  ['真っ先に当てたのは……{who}だっ！', 'shout'],
  ['やった、{who}が先です！', 'blush'],
  ['正解まで{sec}秒。先を取ったのは{who}！', 'serious'],
  ['{who}の席から正解が出ました！ 一番です！', 'smile'],
  ['今の一押しで{who}が先手を取ります！', 'point'],
  ['いの一番に{who}！ まるがつきます！', 'shout'],
  ['おっ、{who}が先でしたか！', 'surprise'],
  ['一番手に拍手をどうぞ！ {who}です！', 'cheer'],
  ['{who}が先着！ {sec}秒でした！', 'wink'],
  ['正解した中で先に押したのは{who}ですね！', 'smile'],
  ['早押しを制した{who}に歓声が上がります！', 'shout'],
  ['この問題の一番手、{sec}秒の{who}！', 'point'],
  ['{who}、この一問の先手を取りましたね！', 'cheer'],
  ['一番は……よしっ、{who}です！', 'blush'],
  ['{who}の正解が先です。時計は{sec}秒！', 'serious'],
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
  // 2026-12-12 に足した
  ['正解まで{sec}秒、{who}が先です！', 'point'],
  ['正解の先陣は{who}です！', 'smile'],
  ['この早押し勝負は{who}が取りました！', 'shout'],
  ['時計を確認しました。{who}、{sec}秒です！', 'serious'],
  ['おっと、{who}の席に最速の文字が！', 'surprise'],
  ['{who}にこの問題の最速の印がつきます！', 'point'],
  ['{who}にまるです！ ここは先を譲りましたね。', 'smile'],
  ['{sec}秒の{who}が正解をさらいます！', 'shout'],
  ['今の答え、{who}が一番でした。', 'serious'],
  ['最初のまるは、こちらの席の{who}です！', 'point'],
  ['ここで{who}の名が出ました！ 一番手です！', 'surprise'],
  ['早かったのは{sec}秒の{who}ですね。', 'smile'],
  ['この一問をさらったのは{who}！', 'shout'],
  ['一番に届いた正解、{who}の答えです！', 'point'],
  ['ほかの席に先んじた{who}にまるが出ます！', 'cheer'],
  ['記録は{sec}秒、{who}にまるです。', 'serious'],
  ['この問いに真っ先に正解したのは{who}！', 'smile'],
  ['一番の声がかかったのは{who}です！', 'shout'],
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
  // 2026-12-12 に足した
  ['数えてましたか？ {who}、これで{n}問続けてまる！', 'point'],
  ['{who}がつないだ正解、{n}問になりました！', 'cheer'],
  ['もう{n}問も続いてますよ、{who}の正解！', 'surprise'],
  ['{n}問立て続けに取ったーっ！ {who}！', 'shout'],
  ['{who}の席に{n}問続けてまるがつきました。', 'smile'],
  ['次はいくつまで数えましょう、{who}？ {n}問連続です！', 'wink'],
  ['続く続く！ {who}が取って{n}問連続です！', 'shout'],
  ['この正解で、{who}の記録は{n}問連続に！', 'point'],
  ['{n}問連続で取った{who}に、大きな拍手を！', 'cheer'],
  ['わたし、つい声が大きく……{who}、{n}問連続っ！！', 'blush'],
  ['{who}、ここ{n}問をすべて取りました！', 'serious'],
  ['またまるです！ {n}問続きました、{who}！', 'surprise'],
  ['途切れずにつなぎましたね。{who}、{n}問連続！', 'smile'],
  ['{who}の連続正解はどこまで伸びる！？ 今{n}問！', 'shout'],
  ['{n}問連続でまるをつけるの、気持ちいいですね！ {who}！', 'wink'],
  ['決めたっ！ {who}の正解が{n}問並びます！', 'cheer'],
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
  // 2026-12-12 に足した
  ['第1問からここまで、{who}は{n}問すべて取っています。', 'serious'],
  ['{who}がまた当てた！ これで{n}問、全問正解！', 'cheer'],
  ['{n}問目にもまる！ {who}、ここまで全部ですよ！？', 'surprise'],
  ['予選から数えて{n}問、{who}の答えは全部まるです！', 'point'],
  ['予選の頭から{n}問、{who}はずっと正解です！', 'smile'],
  ['全問正解のまま、{who}が{n}問目を突破！！', 'shout'],
  ['{n}問まるが並ぶと、きれいですねえ……{who}！', 'blush'],
  ['{n}問全問正解の{who}、こつを教えてほしいなあ！', 'wink'],
  ['最初からずっとまる！ {n}問取りきった{who}に拍手！', 'cheer'],
  ['{n}問目も無事に取った！ {who}の全問正解は続きます！', 'point'],
  ['どの問題も当ててるんですか！？ {who}、{n}問全部！', 'surprise'],
  ['{n}問目も{who}の答えはぴたり！ ノーミスです！', 'shout'],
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
  // 2026-12-12 に足した
  ['越えたーっ！ {who}、{rank}位で決勝圏へ！', 'shout'],
  ['{who}が{rank}位！ 今の正解で通過圏に届きました！', 'point'],
  ['4人の中に飛びこんできました、{rank}位の{who}！', 'cheer'],
  ['{who}の名前、今度は上にあります！ {rank}位です！', 'smile'],
  ['おっと、{rank}位に{who}！ 決勝争いに割って入りました！', 'surprise'],
  ['ここからは追われる番ですよ、{who}！ {rank}位！', 'wink'],
  ['境目をまたいで{who}が駆け上がる！ {rank}位です！', 'shout'],
  ['入った……！ {who}、{rank}位なら決勝圏内です！', 'blush'],
  ['予選の{rank}位が替わりました。{who}が下から浮上！', 'point'],
  ['{who}が食い込んだ！ {rank}位、決勝の席に手がかかります！', 'cheer'],
  ['今の一答が効きました。{who}、{rank}位に上がります！', 'serious'],
  ['決勝への階段を上る{who}！ {rank}位につけました！', 'shout'],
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
  // 2026-12-12 に足した
  ['決まりました、{who}の一答！', 'cheer'],
  ['{who}、その答えで合ってます！', 'smile'],
  ['まるをつけてください、{who}です！', 'shout'],
  ['{who}の席に点が入ります！', 'point'],
  ['やった、当たった！ {who}です！', 'blush'],
  ['そこです、そこ！ {who}、大正解！', 'wink'],
  ['{who}の答えにまるが出ました。', 'smile'],
  ['この一押しが点になる！ {who}！', 'cheer'],
  ['おおっ、{who}が当てましたよ！', 'surprise'],
  ['{who}の正解、得点に加わります！', 'point'],
  ['取ったぞ{who}！ まるです！', 'shout'],
  ['正しく答えた{who}に拍手を！', 'smile'],
  ['{who}、どこで分かりました？', 'wink'],
  ['{who}にうれしいまるがつきます！', 'cheer'],
  ['よしっ……あ、{who}の正解です！', 'blush'],
  ['{who}の答え、確かに合ってますよ！', 'point'],
  ['{who}、この問いを解きました。', 'serious'],
  ['この一問、{who}が仕留めたぞ！', 'shout'],
  ['{who}、きちんと見分けましたね！', 'smile'],
  ['当てました！ {who}の点にご注目！', 'point'],
  ['{who}が決めて、客席がわっと沸きます！', 'surprise'],
  ['大きなまるをどうぞ、{who}！', 'wink'],
  ['この問題も取ったーっ、{who}！', 'cheer'],
  ['点になりましたね、{who}の答え！', 'smile'],
  ['正解の声、{who}に届けーっ！', 'shout'],
  ['{who}、問われたところを押さえました。', 'serious'],
  ['{who}にまる！ つい拍手しちゃった。', 'blush'],
  ['お客さんも一緒に！ {who}、大正解！', 'cheer'],
  ['答えは{who}が示したとおり！', 'point'],
  ['{who}、その一手にまるを贈ります！', 'wink'],
  ['正解を射止めました、{who}！', 'shout'],
  ['正解した{who}に手を振ってる人がいますよ！', 'smile'],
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
  // 2026-12-12 に足した
  ['先頭の{who}がまるを取ったぞ！', 'shout'],
  ['正解した{who}、順位は1位です！', 'point'],
  ['{who}の席にまる！ 首位です！', 'cheer'],
  ['いちばん上にいますよ、{who}！', 'smile'],
  ['首位にいる{who}の一答、まるです。', 'serious'],
  ['{who}、1位の眺めはどうですか？', 'wink'],
  ['まるをつけて先頭に{who}！', 'shout'],
  ['{who}が当てた！ 1位はこちらです！', 'point'],
  ['おおっ、正解した{who}がトップです！', 'surprise'],
  ['今の答えで{who}は先頭にいます。', 'smile'],
  ['1位に拍手！ {who}が決めました！', 'cheer'],
  ['よし、まる！ {who}が首位です！', 'blush'],
  ['先頭で点を取ります、{who}！', 'point'],
  ['{who}が決めたぞ、先頭での一答！', 'shout'],
  ['{who}の正解を確認。現在首位です！', 'serious'],
  ['この問題も当てた{who}が1位！', 'cheer'],
  ['{who}、先頭で風を切ってますね！', 'wink'],
  ['まるがつきました。1位は{who}！', 'smile'],
  ['{who}に歓声！ 正解でトップです！', 'shout'],
  ['得点を見ましょう。首位に{who}！', 'point'],
  ['{who}がいちばん上……！ 正解です！', 'blush'],
  ['正解の{who}、先頭を駆けます！', 'cheer'],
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
  // 2026-12-12 に足した
  ['{who}の一答で差が縮みます！ {rival}まで{gap}点！', 'point'],
  ['背中に手が届くぞ、{who}！ {rival}と{gap}点差！', 'cheer'],
  ['{who}が当ててぐっと接近！ 前の{rival}と{gap}点差！', 'shout'],
  ['{who}、今のまるで{rival}との差が{gap}点になりました！', 'smile'],
  ['おおっ、{gap}点差まで詰まった！ {who}が{rival}を追います！', 'surprise'],
  ['{who}、すぐ前ですよ！ {rival}にあと{gap}点で並べます！', 'wink'],
  ['追う{who}の正解が効いた！ {rival}とは{gap}点差！', 'shout'],
  ['{who}が詰めました！ {gap}点先を走るのは{rival}！', 'point'],
  ['{gap}点差まで持ってきました！ {who}、{rival}を抜けるか！', 'cheer'],
  ['{who}が点を取り、ひとつ上の{rival}と{gap}点差です。', 'serious'],
  ['近い……！ {who}のまるで{rival}まであと{gap}点！', 'blush'],
  ['{who}が追いすがる！ {rival}との差は今{gap}点！', 'shout'],
  ['今の答えで近づきましたよ、{who}！ {rival}と{gap}点差！', 'smile'],
  ['あと{gap}点で横並び！ {who}の前を行くのは{rival}！', 'point'],
  ['{who}、次は追い越せるか！？ {rival}との点差は{gap}点！', 'cheer'],
  ['正解した{who}が{rival}に肉薄。差は{gap}点です！', 'serious'],
  ['ここまで来ましたか、{who}！ {rival}まで残り{gap}点！', 'surprise'],
  ['{who}の追撃に沸く客席！ {rival}との差が{gap}点に！', 'shout'],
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
  // 2026-12-12 に足した
  ['{who}、あのまま行ってほしかった……！ 惜しくも首位は{lead}へ！', 'sorry'],
  ['首位を追う側に回った{who}！ 惜しい、{lead}と{gap}点差です！', 'surprise'],
  ['{who}にとって惜しい一問です。先頭には{lead}が立ちました。', 'serious'],
  ['{who}、惜しい……！ 首位は{lead}です。わたしもくやしい！', 'sorry'],
  ['惜しくも{who}が追う番に！ トップの{lead}まで{gap}点です！', 'point'],
  ['{who}が先頭から下がった！ 惜しいっ、今は{lead}が1位！', 'surprise'],
  ['なんて惜しい……{who}、首位の{lead}と{gap}点差です！', 'sorry'],
  ['{who}、惜しいぞ！ {lead}からトップを奪い返せるか！？', 'shout'],
  ['この一問で{who}が首位を譲ります。惜しい……新首位は{lead}です。', 'serious'],
  ['{who}の名前が下に……！ 惜しかった、首位は{lead}です！', 'sorry'],
  ['{gap}点かあ、惜しい！ {who}が首位の{lead}を追います！', 'point'],
  ['わっ、{who}が抜かれました！ 惜しい、先頭に出たのは{lead}！', 'surprise'],
  ['惜しいですね、{who}。{lead}に{gap}点差で首位を譲ります。', 'sorry'],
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
  // 2026-12-12 に足した
  ['{who}が当てた！ 先頭の{lead}までわずか{gap}点です！', 'point'],
  ['{who}にまるが出て、首位は{lead}に！？ {gap}点差です！', 'surprise'],
  ['{who}、取って食らいつきます！ {lead}と{gap}点の差！', 'cheer'],
  ['{who}の答えも合っています。新首位の{lead}とは{gap}点差。', 'serious'],
  ['まるをつけた{who}は2位！ {gap}点前に新首位の{lead}！', 'shout'],
  ['{who}はこの一問をものにして、首位{lead}の{gap}点後ろ！', 'smile'],
  ['まるを取った{who}が2位！ 今は{lead}が{gap}点上です！', 'point'],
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
  // 2026-12-12 に足した
  ['{who}が取って先頭を守る！ すぐ後ろの{chase}と{gap}点差！', 'cheer'],
  ['正解した{who}は引き続き1位。{chase}までの差は{gap}点です！', 'point'],
  ['{who}が{gap}点差で首位を死守！ {chase}との競り合いです！', 'shout'],
  ['ひゃあ、{gap}点差！ {who}が決めて{chase}の前に残ります！', 'surprise'],
  ['{who}にまるがついて、先頭はそのまま。{chase}と{gap}点差！', 'smile'],
  ['{who}、今の一答で首位を維持。{gap}点後ろに{chase}です！', 'serious'],
  ['よし、{who}が守った……！ {chase}に{gap}点差をつけて首位！', 'blush'],
];
/** 決勝の最後の問題で決着し、全問正解なのに優勝を逃した。自分の全問正解から言う。{winner} は優勝した人、{rank} は自分の順位 */
export const FINAL_END_PERFECT_LOST: Line[] = [
  ['{who}、全問正解で走りきりました！ 優勝は{winner}、{who}は{rank}位！', 'serious'],
  ['ひとつもまちがえなかった{who}！ 王座は速さで{winner}に、{rank}位です！', 'sorry'],
  ['{who}、14問ノーミス！ 優勝は{winner}、差がついたのは速さだけでした！', 'serious'],
  ['{who}は全問正解！ それでも優勝は{winner}……！ {rank}位、胸を張ってください！', 'sorry'],
  ['{who}、全問正解！ 正しさでは負けていません！ 優勝は{winner}、{who}は{rank}位！', 'cheer'],
  ['{who}、最後まで1問も落としませんでした！ 王座は{winner}に、{rank}位です！', 'smile'],
  // 2026-12-12 に足した
  ['{who}に14問ぶんの拍手を！ 全問正解の{rank}位、優勝は{winner}です！', 'cheer'],
  ['全問正解で{rank}位！？ {who}、速さの勝負でした！ 王座に{winner}！', 'surprise'],
  ['予選の頭から全問正解の{who}が{rank}位です！ 王座を手にしたのは{winner}！', 'smile'],
  ['{who}は14問すべて取って{rank}位！ ああ、惜しい……優勝は{winner}！', 'sorry'],
  ['{who}、全問にまるを並べて決勝{rank}位です！ 優勝したのは{winner}！', 'point'],
  ['最後までノーミスの{who}、{rank}位です！ わたしからも拍手を！ 王座は{winner}！', 'blush'],
];
/** 決勝の最後の問題で、首位から落ちた。{winner} は優勝した人、{rank} は自分の順位（点差は言わない） */
export const FINAL_END_LOST_LEAD: Line[] = [
  ['ああっ、惜しい！ 最後の1問で{winner}が王座へ！ {who}は{rank}位！', 'sorry'],
  ['惜しい……！ ここまで首位だった{who}、最後の最後で{winner}に！', 'sorry'],
  ['本当に惜しい！ {who}、あと1問で優勝でした……！ 王座は{winner}に！', 'sorry'],
  ['惜しかった！ {who}、最後まで首位を走ってきました！ 優勝は{winner}！', 'serious'],
  ['あと少しだったのに……惜しい！ {winner}の逆転優勝、{who}は{rank}位！', 'sorry'],
  ['くやしい、惜しい！ {who}、決勝を引っぱったのはあなたです！ 優勝は{winner}！', 'smile'],
  // 2026-12-12 に足した
  ['{who}、惜しい……！ 首位で迎えた最終問題で{rank}位に。優勝は{winner}！', 'sorry'],
  ['あっ、{who}が首位から{rank}位に！ 惜しかった！ 王者は{winner}です！', 'surprise'],
  ['惜しくも王座を逃した{who}、{rank}位です。最後に前に出たのは{winner}！', 'serious'],
  ['{who}の優勝を呼ぶつもりでいたのに……惜しい！ 王座は{winner}へ！', 'sorry'],
  ['なんて惜しい幕切れ！ {who}が先頭を譲り、優勝は{winner}に決まりました！', 'surprise'],
  ['{who}、あと1問のところで首位を譲った！ 惜しい！ 優勝は{winner}！', 'sorry'],
];
/** 最後の問題でほかの人が逆転した決着で、自分との差が CLOSE_GAP より大きい（点差の数字を言わない。33回目） */
export const FINAL_END_OTHER_REVERSAL_FAR: Line[] = [
  ['逆転ーっ！！ 最後の1問で{winner}がトップを奪いました！ {who}は{rank}位！', 'surprise'],
  ['ラスト1問でひっくり返った！ 優勝は{winner}！ {who}は{rank}位、よく戦いました！', 'surprise'],
  ['土壇場の逆転！ 王座は{winner}に！ {who}、決勝{rank}位です！', 'serious'],
  ['最後の最後で{winner}が逆転優勝！ {who}は{rank}位、次こそ王座を！', 'sorry'],
  ['まさかの逆転劇！ {winner}が首位に立って決着！ {who}は{rank}位！', 'surprise'],
  ['ひっくり返したのは{winner}！ {who}、決勝の舞台を戦い抜きました！', 'smile'],
  // 2026-12-12 に足した
  ['{who}は{rank}位で決勝を終えました。最後に首位を奪った{winner}が優勝です！', 'serious'],
  ['{who}、{rank}位です！ あの最終問題で首位が替わりました！ 優勝は{winner}！', 'surprise'],
  ['決勝を戦った{who}に拍手を！ 最後に逆転を決めたのは{winner}です！！', 'shout'],
  ['{who}の順位が出ました、{rank}位です！ 今大会は{winner}の逆転で決着！', 'point'],
  ['{who}、お疲れさまでした！ 決勝{rank}位、逆転で王座についたのは{winner}！', 'smile'],
  ['{rank}位に{who}！ なんと第6問で首位をさらった{winner}がそのまま優勝！', 'surprise'],
];
/** 予選の最後の問題で、決勝圏（4位まで）から落ちた */
export const PRELIM_END_OUT_FELL: Line[] = [
  ['ああっ、惜しい！ 最後の1問で、{who}が決勝の4枠からこぼれました……！', 'sorry'],
  ['惜しい……！ ずっと決勝圏にいた{who}、最後で{rank}位に……！', 'sorry'],
  ['本当に惜しい！ {who}、あと1問で決勝でした……！', 'sorry'],
  ['惜しかった！ {who}は{rank}位、最後の1問でひっくり返されました……！', 'serious'],
  ['くやしい、惜しい！ {who}、決勝の切符まであと少しでした！', 'sorry'],
  ['惜しい！ 最後まで決勝圏で戦った{who}、次は逃げ切りましょう！', 'smile'],
  // 2026-12-12 に足した
  ['{who}の席、決勝に用意したかった……惜しい{rank}位です！', 'sorry'],
  ['えっ、{who}が{rank}位に！？ 最後で決勝圏の外へ、惜しい！', 'surprise'],
  ['惜しくも{who}は{rank}位。8問目で決勝の4人から外れました。', 'serious'],
  ['{who}、決勝が見えてたのに……！ 惜しかったです！', 'sorry'],
  ['最後で入れ替わった！ {who}、惜しくも{rank}位で予選を終えます！', 'surprise'],
  ['あのまま残ってほしかった……！ {who}、{rank}位は惜しい！', 'sorry'],
];
/** 決勝の最後の問題の前、自分が首位で、まだ逆転がありえる */
export const LAST_FINAL_OPEN_ME: Line[] = [
  ['最後の問題です！ 首位の{who}、このまま王座へ！', 'serious'],
  ['ラスト1問！ {who}、首位で迎えます！ 決めて締めくくれるか！', 'point'],
  ['いよいよ最後の問題！ トップの{who}、ここを取れば優勝はぐっと近づきます！', 'serious'],
  ['決勝、最後の問題！ 首位の{who}、王座まであと1問！', 'shout'],
  ['ラスト1問！ {who}、首位を守りきれるか！', 'serious'],
  ['最後の問題です！ {who}、トップのまま走り抜けましょう！', 'cheer'],
  // 2026-12-12 に足した
  ['守れ、{who}！ トップで挑む決勝の第6問です！', 'shout'],
  ['{who}が先頭です。あと一答、この座を守れるでしょうか！', 'serious'],
  ['王座の手前まで来ましたよ、{who}！ 先頭で最後の勝負へ！', 'cheer'],
  ['あと1問……！ {who}、どうかそのまま首位で！', 'blush'],
  ['先頭を行く{who}に注目です！ 逃げ切りを懸けた最終問題！', 'point'],
  ['{who}の前にあるのは王座とこの1問！ 守り抜けーっ！', 'shout'],
];
/** 予選で落ちたが、正解の数は決勝に残った人と同じ（予選の結果の画面）。{n} は正解の数 */
export const PRELIM_OUT_SAME: Line[] = [
  ['正解は{n}問！ 決勝に残った人と同じ数です！ 届かなかったのは速さだけ！', 'serious'],
  ['{n}問正解は、決勝に進んだ選手と互角！ 惜しかった！', 'sorry'],
  ['正しさでは決勝の選手と同じ{n}問！ 次は速さで追いつきましょう！', 'point'],
  ['{n}問正解！ 決勝の人と並んでいました！ 胸を張って！', 'cheer'],
  ['同じ{n}問正解で、差がついたのは速さだけ……！ くやしい！', 'sorry'],
  ['{n}問正解、決勝に残った人と同じ数です！ 知識は十分！', 'smile'],
  // 2026-12-12 に足した
  ['{n}問当てた人が、決勝に進んだ4人の中にもいますよ！', 'point'],
  ['決勝の席にも同じ{n}問正解の人が……！ 惜しかったですね。', 'sorry'],
  ['{n}問、ここは通過した選手と並びました。速さで差がつきましたね。', 'serious'],
  ['この{n}問のまる、決勝に進んだ選手にも同じ数の人がいますよ！', 'smile'],
  ['通過した人と同じ{n}問正解だったんですね……！ くやしい！', 'surprise'],
  ['正解の数を見てください。{n}問で決勝に進んだ人もいるんです……！', 'sorry'],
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
  // 2026-12-12 に足した
  ['片方は当たりです、{who}！ 惜しいっ！', 'point'],
  ['{who}、もう片方かあ……惜しい！', 'sorry'],
  ['あっ、1つ当たってる！ 惜しいぞ{who}！', 'surprise'],
  ['{who}、1つは正しく選べました。惜しい！', 'smile'],
  ['{who}の答え、片方だけ……！ 惜しかった！', 'sorry'],
  ['惜しいですね。{who}、半分は当たりです！', 'point'],
  ['選んだ1つは当たり！ {who}、惜しいなあ！', 'surprise'],
  ['もう片方まで取りたかった！ {who}、惜しい！', 'sorry'],
  ['{who}、1つは確かに合ってます。惜しいなあ。', 'serious'],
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
  // 2026-12-12 に足した
  ['{who}、これは惜しい……！ 目の前の{rival}とは{gap}点差です！', 'sorry'],
  ['あと{gap}点で並べるところです、{who}！ 惜しい、前には{rival}！', 'point'],
  ['わっ、惜しい！ {who}のひとつ上、{rival}とは{gap}点の差ですよ！', 'surprise'],
  ['{who}には惜しい一問でした。{rival}との差は今、{gap}点です。', 'serious'],
  ['{gap}点かあ……{who}、惜しかった！ すぐそこに{rival}がいます！', 'sorry'],
  ['惜しいぞ{who}！ {gap}点先を走る{rival}をとらえましょう！', 'cheer'],
  ['{who}の前にいる{rival}とは{gap}点差！ 今のは惜しかったですね！', 'point'],
  ['あの一問、欲しかった……！ {who}、{rival}と{gap}点差です。惜しい！', 'sorry'],
  ['なんて惜しい！ {who}が追う{rival}、今は{gap}点先にいます！', 'surprise'],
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
  // 2026-12-12 に足した
  ['{who}がまるを取って{rival}を追い越したーっ！', 'shout'],
  ['{who}に注目です！ {rival}より上に名前が移りました！', 'point'],
  ['今の正解で{who}、{rival}の記録を追い抜きます！', 'cheer'],
  ['おっ、{who}と{rival}の並びがひっくり返りました！', 'surprise'],
  ['{who}、さっきまで上にいた{rival}を越えましたね！', 'smile'],
  ['転生者どうしの腕比べ！ {who}が{rival}をかわした！', 'shout'],
  ['{who}、今度は{rival}に追われる番ですよ！', 'wink'],
  ['{who}の一押しで逆転です！ 後ろには{rival}！', 'point'],
  ['やった……！ {who}の名前が{rival}より上です！', 'blush'],
  ['記録との勝負、{who}が{rival}の前に出ます。', 'serious'],
  ['{who}が決めた！ {rival}を抜くひと押しです！', 'cheer'],
  ['ここで順位が替わります！ {who}、{rival}を追い抜いた！', 'surprise'],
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
  // 2026-12-12 に足した
  ['追いつくぞ、{who}！ ここからです！', 'cheer'],
  ['{who}、ここからの一答に集中です！', 'serious'],
  ['ああ、欲しかったですね、{who}。次を取りにいきましょう！', 'sorry'],
  ['巻き返すならここです、{who}！', 'point'],
  ['ひと息ついて、{who}。わたしもつい力が入りました。', 'smile'],
  ['追い上げの声援を{who}に！', 'shout'],
  ['うう、わたしまでくやしい……！ {who}、次ですよ！', 'sorry'],
  ['{who}、ここからどこまで追えますか！？', 'cheer'],
  ['追う立場の{who}、次の早押しに注目です！', 'serious'],
  ['{who}、点差を詰める機会はありますよ！', 'point'],
  ['肩の力、抜いていきましょうか、{who}。', 'smile'],
  ['次のまる、呼ばせてくださいね、{who}！', 'wink'],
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
  // 2026-12-12 に足した
  ['{who}にまるをあげたかったなあ……。', 'sorry'],
  ['{who}、ひと息ついたら次の問題です。', 'serious'],
  ['{who}の早押し、最後まで楽しみにしてますよ！', 'smile'],
  ['あの答えでしたか……{who}、くやしいですね。', 'sorry'],
  ['{who}、ここからは自分の点を伸ばしにいきましょう！', 'point'],
  ['次の一答に気持ちを向けましょう、{who}。', 'serious'],
  ['わたしまで、ため息が出ちゃいました……{who}。', 'sorry'],
  ['最後のまるを狙っていきますよ、{who}！', 'cheer'],
  ['今のまる、欲しかったですね、{who}……。', 'sorry'],
  ['{who}、残りの問題も一緒に戦わせてください！', 'smile'],
];
/** 半分より多くの人がまちがえた問題で、自分もまちがえた */
export const REACT_MISS_HARD: Line[] = [
  ['今のは難しかった！ 正解できた選手は少数です！', 'surprise'],
  ['これは難問！ 多くの選手が落としました！', 'serious'],
  ['会場もざわついています！ 正解者が半分もいない難問でした！', 'surprise'],
  ['引っかかった選手が続出！', 'surprise'],
  ['今の問題、選手たちも首をかしげています……！', 'serious'],
  ['正解者は少なめ！ ここで差がつきました！', 'point'],
  // 2026-12-12 に足した
  ['えっ、まるがこんなに少ない！？', 'surprise'],
  ['半分を超える選手が苦しんだ一問でした。', 'serious'],
  ['これは手ごわい……ばつが目立ちますね。', 'sorry'],
  ['正解より、まちがいのほうが多く出ました！', 'point'],
  ['難しいところを突いてきましたねえ！', 'surprise'],
  ['この一問、過半数の選手が正解を逃しています。', 'serious'],
];
export const REACT_ALL_MISS: Line[] = [
  ['なんと、全員まちがい！ 難問です！ 解説をよく読んでおきましょう！', 'surprise'],
  ['誰も正解できず！ 今の1問、闘技場の歴史に残る難問かも……！', 'surprise'],
  ['全員まちがい！ 実況席も答えを聞いて驚いています！', 'surprise'],
  ['正解者なし！ シラバスの奥深さを見せつけられました！', 'surprise'],
  ['今の問題、全員そろって撃沈です……！', 'sorry'],
  ['全員が落とした！ 次の1問で、誰が抜け出すか！？', 'point'],
  // 2026-12-12 に足した
  ['端から端まで、ばつが並んでますよ！？', 'surprise'],
  ['正解した選手は……いません。手ごわい出題です！', 'serious'],
  ['みんなお手上げですか……！ わたしもです。', 'sorry'],
  ['全員を止めました！ 今のは問題の勝ちです！', 'shout'],
  ['まるがひとつも出ないなんて！ 客席もどよめいています！', 'surprise'],
  ['どの席もばつです！ 次こそまるを見せてください！', 'point'],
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
  // 2026-12-12 に足した
  ['{who}が全員の前に出たーっ！', 'shout'],
  ['今の一答で、先頭に立つのは{who}です！', 'point'],
  ['やりました、{who}！ 追う側から追われる側へ！', 'cheer'],
  ['あっ、いちばん上の名前が{who}に替わりました！', 'surprise'],
  ['{who}が先頭で次の一問を迎えます！', 'smile'],
  ['奪ったのは{who}！ トップが替わります！', 'shout'],
  ['うれしい……！ {who}の名前を1位で呼べます！', 'blush'],
  ['点を足してみると、{who}が単独首位です！', 'point'],
  ['{who}が当てて首位をさらいました！', 'cheer'],
  ['ここからはみんなが{who}を追いますよ！', 'wink'],
  ['まるひとつで先頭まで来たぞ、{who}！', 'shout'],
  ['追っていた{who}が、今度は先頭に立ちます。', 'serious'],
  ['逆転です！ {who}がトップを取りました！', 'surprise'],
  ['ここで1位の席に座ったのは{who}！', 'smile'],
  ['{who}、追い越して堂々のトップです！', 'shout'],
  ['先頭に躍り出た{who}に拍手をどうぞ！', 'cheer'],
  ['{who}にまる！ これで順位は1位に！', 'point'],
  ['わっ、声が裏返った！ {who}が首位です！！', 'blush'],
  ['この正解で首位が{who}に移りました。', 'serious'],
  ['さあ、{who}を追うのは誰だ！ 首位交代！', 'shout'],
  ['今の答えが決め手です！ {who}がトップへ！', 'cheer'],
  ['{who}が来るぞ……来たっ！ 1位です！', 'surprise'],
];
export const REACT_LEAD_OTHER: Line[] = [
  ['トップが入れ替わった！ 先頭は{who}！', 'shout'],
  ['{who}がトップに躍り出た！ 追いかけろ！', 'point'],
  ['首位交代！ {who}が単独トップです！', 'shout'],
  ['{who}、ここでトップを奪いました！', 'surprise'],
  ['順位が動いた！ いまのトップは{who}！', 'point'],
  ['{who}が単独トップ！ 残りの問題で巻き返せるか！？', 'serious'],
  // 2026-12-12 に足した
  ['追う相手が替わります！ 首位に{who}！', 'point'],
  ['この問題で先頭に出たのは{who}です。', 'serious'],
  ['おっと、{who}が1位に上がりました！', 'surprise'],
  ['先頭を奪った{who}が追われる番です！', 'shout'],
  ['今の一問で首位の座が{who}の手に！', 'point'],
  ['{who}が前に出て、単独の1位になります。', 'serious'],
];
/** 自分が1位のままでまちがえた */
export const REACT_MISS_ME_TOP: Line[] = [
  ['首位の{who}、ここでつまずいた！', 'surprise'],
  ['{who}、まちがえてもまだ首位！ 貯金が効いています！', 'serious'],
  ['{who}、まちがえました！ 後ろが迫ってきますよ！', 'surprise'],
  ['まさかの1問落とし！ {who}、首位は守れるか！？', 'surprise'],
  ['ここで首位が足踏み！ {who}、1位は守りきれるか！？', 'serious'],
  ['会場がざわついています！ トップの{who}が落としました！', 'surprise'],
  // 2026-12-12 に足した
  ['ああ、ひやりとしました！ {who}は首位です！', 'sorry'],
  ['{who}の点はそのまま。1位に残っています！', 'point'],
  ['この一問は無得点。先頭は引き続き{who}です。', 'serious'],
  ['あっ、{who}にばつ！？ トップは保っています！', 'surprise'],
  ['{who}、先頭でひと息。次を取りましょう！', 'smile'],
  ['踏ん張りました、{who}！ 今も1位です！', 'cheer'],
];
/** 予選で決勝に残れる順位（4位まで）にいて、まちがえた */
export const REACT_MISS_ME_IN: Line[] = [
  ['{rank}位の{who}、ここは落とした！ でもまだ決勝圏内です！', 'serious'],
  ['{who}はいま{rank}位、決勝の4枠にはまだ入っています！', 'serious'],
  ['決勝圏内の{who}、ここで足踏み！ 守りきれるか！？', 'surprise'],
  ['{rank}位の{who}、気を抜けません！', 'serious'],
  ['{who}、まちがえましたが、まだ{rank}位です！', 'sorry'],
  ['{who}、1問落としました！ 後ろが追い上げてきますよ！', 'surprise'],
  // 2026-12-12 に足した
  ['{who}の順位を見ましょう。{rank}位で決勝圏内です！', 'point'],
  ['ひやっとしましたね、{who}。今は{rank}位です。', 'sorry'],
  ['加点はお預け。{who}は{rank}位で通過圏にいます！', 'serious'],
  ['{who}、{rank}位なら決勝に進める位置ですよ！', 'smile'],
  ['あっ、ばつがついた！ {who}、順位は{rank}位です！', 'surprise'],
  ['決勝への席を守りましょう、{who}！ 現在{rank}位！', 'cheer'],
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
  // 2026-12-12 に足した
  ['{who}が決勝の席をつかんだ！ 予選{rank}位です！', 'cheer'],
  ['決勝に進む選手をお呼びします！ 予選{rank}位、{who}！', 'point'],
  ['勝ち上がってきたぞ、{who}！ {rank}位で予選を突破！！', 'shout'],
  ['{who}の予選は{rank}位。次はあの決勝の席ですよ！', 'smile'],
  ['よし、残った……！ {who}、{rank}位で決勝です！', 'blush'],
  ['8問を戦った{who}。予選{rank}位で勝ち上がります！', 'serious'],
  ['決勝への切符を手にした{who}に拍手を！ 予選{rank}位！', 'cheer'],
  ['{rank}位に入った{who}を、決勝にお迎えします！！', 'shout'],
  ['この4人です！ {who}が予選{rank}位で名を連ねました！', 'point'],
  ['予選の順位が出ましたね。{who}、{rank}位で通りました！', 'smile'],
  ['まだ実況できますね、{who}！ 予選{rank}位で決勝へ！', 'wink'],
  ['8人から4人へ！ {who}は{rank}位で残りました！', 'cheer'],
  ['{who}の出番は続きます！ {rank}位で決勝行き決定！', 'shout'],
  ['予選{rank}位の{who}、今度は王座を懸けて戦います！', 'smile'],
];
export const PRELIM_END_OUT: Line[] = [
  ['予選終了……！ {who}は{rank}位、決勝には届きませんでした……。', 'sorry'],
  ['予選、全8問が終わりました。{who}は{rank}位……。', 'sorry'],
  ['これで予選終了です。{who}、{rank}位で今回はここまで……。', 'sorry'],
  ['予選終了！ {who}は{rank}位。決勝の4枠には入れませんでした……。', 'sorry'],
  ['全8問、終了。{who}、{rank}位……くやしい結果です。', 'sorry'],
  ['予選が終わりました。{who}は{rank}位、次の大会で決勝を目指しましょう！', 'smile'],
  // 2026-12-12 に足した
  ['{who}、8問を戦い終えて{rank}位。今回は予選でお別れです。', 'serious'],
  ['決勝でもお呼びしたかったです……！ {who}、予選{rank}位です。', 'sorry'],
  ['{who}は予選{rank}位で大会を終えます。客席から拍手です！', 'smile'],
  ['{who}、今回は{rank}位。ああ、もっと実況していたかったなあ……。', 'sorry'],
  ['予選の順位が出ました。{who}の今大会の成績は{rank}位です。', 'serious'],
  ['ここで{who}の予選が終わりました。最終順位は{rank}位です！', 'point'],
];
/** 予選の最後の問題のあと：通ったが、5位との差が CLOSE_GAP まで（{gap} は5位との差） */
export const PRELIM_END_IN_CLOSE: Line[] = [
  ['予選終了！ {who}は{rank}位で決勝へ！ 5位とはわずか{gap}点差！', 'surprise'],
  ['決勝進出！ {who}、{rank}位！ 境目との差は{gap}点、ひやひやしました！', 'surprise'],
  ['予選終了です！ {who}、5位を{gap}点かわして{rank}位通過！', 'shout'],
  ['{gap}点差で決勝の4枠を死守！ {who}は{rank}位です！', 'cheer'],
  ['全8問、終了！ {who}は{rank}位、5位とは{gap}点差の決勝進出！', 'shout'],
  ['{gap}点差のせめぎあいを抜けて、{who}が{rank}位で決勝へ！', 'cheer'],
  // 2026-12-12 に足した
  ['{who}、{rank}位で残った！ 5位との差、{gap}点ですよ！？', 'surprise'],
  ['よかったあ……！ {who}は5位に{gap}点差をつけて{rank}位通過です！', 'blush'],
  ['5位を{gap}点上回った{who}、{rank}位で決勝の席をつかみます！', 'point'],
  ['{who}が競り勝った！ {rank}位で決勝へ、5位とは{gap}点差！！', 'shout'],
  ['{rank}位に{who}！ 5位と{gap}点の接戦をものにしました！', 'cheer'],
  ['{who}、決勝ですよ！ 予選{rank}位、5位の人と{gap}点差でした！', 'smile'],
];
/** 予選の最後の問題のあと：通ったが、5位と同点（決め手で上回った） */
export const PRELIM_END_IN_TIE: Line[] = [
  ['予選終了！ 5位と同点！ 決め手で上回った{who}が、{rank}位で決勝へ！', 'surprise'],
  ['同点の境目を制しました！ {who}、{rank}位で決勝進出！', 'shout'],
  ['なんと同点！ {who}、ぎりぎりで決勝の4枠に滑りこみ！', 'surprise'],
  // 2026-12-12 に足した
  ['{who}は5位と同点……入った！ {rank}位で決勝です！', 'surprise'],
  ['通りましたよ、{who}！ 5位と同点で{rank}位を取った！', 'cheer'],
  ['同点の判定が出ました。{who}が{rank}位で決勝に残ります！', 'serious'],
];
/** 予選の最後の問題のあと：通った。境目は離れているが、上位4人がひしめいている（{gap} は1位と4位の差） */
export const PRELIM_END_IN_PACK: Line[] = [
  ['予選終了！ 上位4人が{gap}点差にひしめく大混戦！ {who}は{rank}位で決勝へ！', 'surprise'],
  ['大混戦の予選！ 1位から4位まで{gap}点差！ {who}、{rank}位通過！', 'shout'],
  ['予選終了！ 上位4人の差は{gap}点！ {who}は{rank}位で決勝へ！', 'surprise'],
  ['団子のまま予選が終わりました！ 4人が{gap}点差！ {who}、{rank}位で決勝へ！', 'cheer'],
  ['予選終了！ 上位は{gap}点差の大接戦！ {who}は{rank}位！', 'shout'],
  ['4人が{gap}点差に並んで決勝へ！ {who}、{rank}位通過です！', 'cheer'],
  // 2026-12-12 に足した
  ['{who}、{rank}位で突破！ なんと予選の先頭から4位まで{gap}点差です！', 'surprise'],
  ['予選{rank}位の{who}が決勝へ！ 1位と4位、点差は{gap}点ですよ！', 'point'],
  ['{who}が{rank}位で通過！ 決勝に残った4人、首位から4位まで{gap}点差です！', 'cheer'],
  ['{rank}位は{who}！ 予選の上位4人が{gap}点差にひしめいて決勝へ！', 'shout'],
  ['{who}、予選{rank}位です！ 首位と4位が{gap}点差。決勝も楽しみですね！', 'smile'],
  ['決勝進出の{who}は{rank}位。予選は1位から4位まで{gap}点差に収まりました！', 'serious'],
];
/** 予選の最後の問題のあと：落ちたが、4位との差が CLOSE_GAP まで（{gap} は4位との差） */
export const PRELIM_END_OUT_CLOSE: Line[] = [
  ['予選終了……！ 惜しい！ {who}は{rank}位、4位まであと{gap}点でした……！', 'sorry'],
  ['惜しい！ 決勝まで、わずか{gap}点……！ {who}、{rank}位です……。', 'sorry'],
  ['予選終了。{who}、{gap}点差で決勝の4枠に届かず……！ 本当に惜しい！', 'sorry'],
  ['あと{gap}点……！ {who}は{rank}位、惜しい！ 本当に紙一重でした！', 'surprise'],
  ['予選、終了です。4位とは{gap}点差、{who}は{rank}位……惜しかった！', 'sorry'],
  ['全8問、終了。{who}、{rank}位。決勝の背中は{gap}点先でした……惜しい！', 'sorry'],
  // 2026-12-12 に足した
  ['{who}、惜しくも{rank}位……！ あと{gap}点で4位と並ぶところでした！', 'sorry'],
  ['えっ、4位と{gap}点差！？ {who}は{rank}位、なんて惜しい予選でしょう！', 'surprise'],
  ['{who}の予選は{rank}位で終了です。4位との差が{gap}点……惜しいですね。', 'serious'],
  ['惜しいなあ、{who}。{rank}位で予選を終えて、4位までは{gap}点です……！', 'sorry'],
  ['{who}は予選{rank}位。4位の人と{gap}点差です。惜しい勝負でした！', 'point'],
  ['わずか{gap}点先に4位の席が……！ {who}、惜しくも予選{rank}位です！', 'sorry'],
];
/** 予選の最後の問題のあと：4位と同点で、決め手で落ちた */
export const PRELIM_END_OUT_TIE: Line[] = [
  ['予選終了……！ 4位と同点！ でも決め手で一歩及ばず、{who}は{rank}位……惜しい！', 'sorry'],
  ['なんと4位と同点！ {who}、惜しい！ 紙一重で決勝に届きませんでした……！', 'surprise'],
  ['同点の境目で涙……！ 惜しかった、{who}は{rank}位です……。', 'sorry'],
  // 2026-12-12 に足した
  ['{who}は4位と同点……！ 決勝に届くか！？ ああ、{rank}位、惜しいっ！', 'surprise'],
  ['{who}の点で決勝に届くと思ったのに……！ 4位と同点の{rank}位、惜しい！', 'sorry'],
  ['惜しくも予選{rank}位の{who}。4位と同点で、判定に泣きました……。', 'serious'],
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
  // 2026-12-12 に足した
  ['{who}が首位でゴール！ 追う2位とは{gap}点差！！', 'shout'],
  ['王座をつかんだ{who}！ 競り合いは{gap}点差で決着！', 'cheer'],
  ['{gap}点差ですか！？ {who}、よく守りました！', 'surprise'],
  ['勝った……！ {who}が{gap}点差で勝ちましたよ！', 'blush'],
  ['{who}が{gap}点上です！ 優勝が決まりました！', 'point'],
  ['競り勝ったーっ！ {gap}点差で{who}が栄冠を手に！', 'shout'],
  ['{who}、{gap}点差の勝ちです！ やっと息がつけますね！', 'smile'],
  ['{gap}点差を制した{who}に、惜しみない拍手を！！', 'cheer'],
  ['6問の勝負を終えて{gap}点差。勝者は{who}です！', 'serious'],
  ['王座に届いたーっ！ {who}が{gap}点差で先着です！', 'shout'],
  ['手に爪のあとが……！ {who}、{gap}点差の優勝！', 'blush'],
  ['おおっ、{who}が残った！ 2位と{gap}点差で優勝です！', 'surprise'],
  ['この接戦、{who}の勝ちですよ！ 2位に{gap}点差！', 'cheer'],
  ['{gap}点差で振り切った{who}！ 王座をつかんだ！！', 'shout'],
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
  // 2026-12-12 に足した
  ['{who}が優勝！ 同点から{by}で決まりました！', 'surprise'],
  ['同点の判定は{by}！ {who}に軍配が上がります！', 'point'],
  ['勝者は{who}！ 同点の勝負を分けたのは{by}！', 'shout'],
  ['同点……{by}で決着です！ {who}が勝ったあ！', 'blush'],
  ['{who}、王座に到着！ 同点で{by}が決め手です！', 'cheer'],
  ['同点です。{by}まで見て、{who}が1位です！', 'serious'],
  ['ここで{by}ですか！ 同点を制したのは{who}！', 'surprise'],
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
  // 2026-12-12 に足した
  ['{who}、残ったーっ！ 2位と{gap}点しか違いません！', 'surprise'],
  ['まさに鼻の差！ {who}が{gap}点差で優勝を決めた！！', 'shout'],
  ['{gap}点差……！ 震えがきました。{who}が勝ちました！', 'blush'],
  ['{who}が上です！ 2位にたった{gap}点の差で優勝！', 'point'],
  ['この{gap}点差を制した{who}に、会場から大歓声です！', 'cheer'],
  ['王座の行方は{gap}点の差で決まりました。勝者は{who}！', 'serious'],
  ['{who}に軍配！ こんなに近いんですか、{gap}点差！', 'surprise'],
  ['勝ったぞ{who}！ 2位を振り切った差はたった{gap}点！', 'shout'],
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
  // 2026-12-12 に足した
  ['{who}が王座についたーっ！ 差は{gap}点！', 'shout'],
  ['優勝した{who}、2位を{gap}点上回っています！', 'point'],
  ['{gap}点差で勝ち抜いた{who}に大きな拍手を！', 'cheer'],
  ['{who}、やりましたね！ {gap}点差で勝ちました！', 'smile'],
  ['6問を制したのは{who}！ 2位に{gap}点の差！', 'shout'],
  ['最終の点差は{gap}点。{who}の優勝が決まりました！', 'serious'],
  ['決勝を終えて{gap}点差！ {who}が王座を手にしました！', 'cheer'],
  ['叫んでいいですか？ {who}、{gap}点差で優勝ーっ！！', 'blush'],
  ['{gap}点の差をつけて、勝ち名乗りは{who}です！', 'shout'],
  ['{who}がいちばん上です！ {gap}点差で優勝決定！', 'point'],
  ['王者は{who}です。2位を{gap}点離しての勝利ですね！', 'smile'],
  ['王座に拍手が降り注ぎます！ {who}、{gap}点差の勝利！', 'cheer'],
  ['{who}が制した決勝戦！ その差は{gap}点です！', 'shout'],
  ['{gap}点差で勝った{who}、今のお気持ちは！？', 'wink'],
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
  // 2026-12-12 に足した
  ['{who}、今大会は{rank}位です！ 決勝を制したのは{winner}でした！', 'smile'],
  ['{who}の決勝の順位は{rank}位！ 王者の座には{winner}がつきます！', 'point'],
  ['6問の勝負を終えた{who}は{rank}位。優勝は{winner}に決まりました。', 'serious'],
  ['決勝{rank}位の{who}に拍手を！ そして優勝したのは{winner}です！', 'cheer'],
  ['{who}、王座を懸けた戦いを{rank}位で終えました！ 勝者は{winner}！', 'shout'],
  ['{who}、決勝までご一緒できましたね！ {rank}位です。優勝は{winner}！', 'smile'],
  ['大会の順位が確定です。{who}は{rank}位、王者は{winner}です！', 'serious'],
  ['{rank}位に入った{who}へ、客席からの歓声です！ 今回の優勝は{winner}！', 'point'],
];
/** ほかの人の優勝、自分は2位で同点（{by} は決め手） */
export const FINAL_END_OTHER_TIE: Line[] = [
  ['同点ーっ！！ でも{by}で{winner}が上！ {who}は2位！', 'surprise'],
  ['なんと同点！ 決め手の{by}で、王座は{winner}に……！ {who}、くやしい2位！', 'sorry'],
  ['同点決着！ {by}の差で{winner}の優勝！ {who}、本当に紙一重でした！', 'surprise'],
  ['点は同点！ {by}で{winner}が王座へ！ {who}は2位です！', 'serious'],
  // 2026-12-12 に足した
  ['{who}、同点で2位……！ {by}で{winner}が上でした。惜しい！', 'sorry'],
  ['同点の判定は……{who}、惜しい！ {by}で{winner}に軍配！', 'surprise'],
  ['{who}は同点の末に2位。惜しくも{by}で優勝は{winner}に！', 'serious'],
  ['惜しいなあ、{who}。同点で{by}まで競って、勝ったのは{winner}です。', 'sorry'],
];
/** ほかの人の優勝、自分は2位で、差が NECK_GAP まで */
export const FINAL_END_OTHER_NECK: Line[] = [
  ['たった{gap}点！！ 優勝は{winner}、{who}は{gap}点及ばず2位！', 'surprise'],
  ['その差、たった{gap}点……！ {winner}の優勝！ {who}、あと少しの速さでした！', 'sorry'],
  ['{gap}点差の決着！ 王座は{winner}に！ {who}、本当に惜しい2位！', 'surprise'],
  ['勝負を分けたのは、たった{gap}点！ {winner}が優勝、{who}は2位！', 'serious'],
  // 2026-12-12 に足した
  ['{who}が2位！？ 惜しい、優勝の{winner}までたった{gap}点でした！', 'surprise'],
  ['{who}、惜しかった……！ 王者の{winner}と{gap}点差で決勝2位です！', 'sorry'],
  ['わずか{gap}点差に泣いた{who}、2位です。優勝は{winner}に決まりました！', 'serious'],
  ['惜しいぞ{who}！ 優勝した{winner}との間に、たった{gap}点の差です！', 'sorry'],
];
/** ほかの人の優勝、自分は2位で、差が CLOSE_GAP まで */
export const FINAL_END_OTHER_CLOSE: Line[] = [
  ['決着！ 優勝は{winner}！ {who}はわずか{gap}点差の2位！', 'serious'],
  ['{gap}点差の大接戦を制したのは{winner}！ {who}、惜しい2位！', 'surprise'],
  ['わずか{gap}点！ 王座は{winner}に！ {who}、あと一歩でした！', 'sorry'],
  ['決勝終了！ {winner}と{who}の差は、わずか{gap}点！', 'serious'],
  ['手に汗にぎる{gap}点差！ 優勝は{winner}、{who}は2位！', 'surprise'],
  ['{who}、{gap}点差まで迫りました！ 優勝は{winner}！', 'serious'],
  // 2026-12-12 に足した
  ['{who}、惜しい！ {gap}点差で王座は{winner}の手に！', 'sorry'],
  ['{who}が2位！ 勝った{winner}とは{gap}点差ですか！', 'surprise'],
  ['{who}は{gap}点差の2位。{winner}が競り勝ちました。', 'serious'],
  ['惜しくも{who}は2位です！ 王者の{winner}まで{gap}点！', 'sorry'],
  ['{who}の{gap}点上に{winner}！ 惜しい決着でしたね！', 'point'],
  ['2位の{who}に拍手を！ {gap}点差で{winner}が優勝！', 'smile'],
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
  // 2026-12-12 に足した
  ['届いたーっ！！ {who}が最終問題で首位をさらいます！', 'shout'],
  ['{who}が上です！ 第6問で逆転、{gap}点差！', 'surprise'],
  ['王座に飛び込んできたのは{who}！ 逆転です！！', 'cheer'],
  ['優勝は……わっ、替わった！ {who}の逆転勝ちです！', 'blush'],
  ['{who}の点にご注目！ 最後で{gap}点上回りました！', 'point'],
  ['逆転のまるがついたーっ！ 勝者は{who}！！', 'shout'],
  ['ここで前に出ますか、{who}！？ 逆転で王座へ！', 'surprise'],
  ['{who}が追い抜いたところで決着！ {gap}点差です！！', 'cheer'],
  ['決勝第6問を取って、{who}が逆転で頂点へ！', 'shout'],
  ['声が出るかな……{who}、逆転優勝ですっ！！', 'blush'],
  ['勝負を決めたのは{who}の最後の一答。逆転です！', 'serious'],
  ['最後に首位の名前が替わりました！ {who}が優勝！！', 'surprise'],
  ['追う{who}が土壇場で上に！ {gap}点差で決めました！', 'cheer'],
  ['間に合った、{who}！ 最終問題で王座を奪い取った！！', 'shout'],
];
/** 決勝の最後の問題で、ほかの人がトップを奪って優勝した。{winner} は優勝した人 */
export const FINAL_END_OTHER_REVERSAL: Line[] = [
  ['逆転ーっ！！ 最後の1問で{winner}がトップを奪いました！ {who}は{gap}点差の{rank}位！', 'surprise'],
  ['ラスト1問でひっくり返った！ 優勝は{winner}！ {who}は{gap}点差の{rank}位！', 'surprise'],
  ['土壇場の逆転！ 王座は{winner}に！ {who}は{gap}点差の{rank}位でした！', 'serious'],
  ['最後の最後で{winner}が逆転優勝！ {who}、{gap}点及ばず{rank}位です！', 'sorry'],
  ['まさかの逆転劇！ {winner}が首位に立って決着！ {who}は{rank}位、その差{gap}点！', 'surprise'],
  ['ひっくり返したのは{winner}！ {who}は{gap}点及ばず{rank}位！', 'sorry'],
  // 2026-12-12 に足した
  ['{who}、惜しい{rank}位です！ 最後に逆転した{winner}まで{gap}点でした！', 'sorry'],
  ['{who}は{gap}点差で{rank}位！ 最終問題で逆転した{winner}が優勝です！', 'surprise'],
  ['{who}の決勝は{rank}位。土壇場で逆転を決めた{winner}と{gap}点の差です！', 'serious'],
  ['{rank}位に{who}！ わずか{gap}点先で{winner}が逆転優勝を決めました！', 'point'],
  ['惜しかった{who}、{gap}点差の{rank}位です！ 優勝争いは{winner}の逆転で決着！', 'sorry'],
  ['{who}、決勝{rank}位で王座まで{gap}点！ 最後に首位をさらったのは{winner}！', 'shout'],
];
/** 決勝の途中、自分のいるトップ争いが DUEL_GAP 点差まで。{lead} は1位、{chase} は2位、{gap} は点差 */
export const REACT_DUEL: Line[] = [
  ['トップ争いは{gap}点差！ {lead}を{chase}が追う！', 'serious'],
  ['決勝はデッドヒート！ {lead}と{chase}、その差わずか{gap}点！', 'surprise'],
  ['{lead}が首位、{chase}が{gap}点差で食らいつく！', 'shout'],
  ['目が離せません！ 首位{lead}と2位{chase}の差は{gap}点！', 'serious'],
  ['{gap}点差の一騎打ち！ {lead}か、{chase}か！', 'shout'],
  ['優勝争いは{lead}と{chase}！ その差、{gap}点！', 'point'],
  // 2026-12-12 に足した
  ['首位の{lead}のすぐ後ろ、{gap}点差に{chase}です！', 'point'],
  ['{gap}点差ですか！ {lead}と{chase}、次はどちらが先に！？', 'surprise'],
  ['首位の{lead}から{gap}点下に、2位の{chase}です。', 'serious'],
  ['{lead}が{gap}点前！ 追う{chase}は届くか！？', 'shout'],
  ['{gap}点差で競う{lead}と{chase}、ふたりにご声援を！', 'cheer'],
  ['息をするのも忘れそう……{lead}と{chase}が{gap}点差！', 'blush'],
];
/** 決勝の途中、自分のいるトップ争いで、DUEL_GAP 点差までで首位が入れ替わった。{lead} は新しい首位 */
export const REACT_DUEL_TAKE: Line[] = [
  ['{lead}がトップを奪った！ {chase}との差は、わずか{gap}点！', 'shout'],
  ['首位交代！ {lead}が{gap}点差で{chase}の前へ！', 'surprise'],
  ['入れ替わった！ 先頭は{lead}、{chase}とは{gap}点差！', 'shout'],
  ['{gap}点差の首位争い！ いま前にいるのは{lead}！', 'serious'],
  ['{lead}が抜き返した！ その差{gap}点、まだ分かりません！', 'surprise'],
  ['首位は{lead}へ！ {chase}は{gap}点差で追いかけます！', 'point'],
  // 2026-12-12 に足した
  ['首位をさらった{lead}！ {chase}を{gap}点上回ります！', 'shout'],
  ['{gap}点上に出たのは{lead}！ {chase}は2位です！', 'surprise'],
  ['先頭の名前が{lead}に替わり、{chase}とは{gap}点差！', 'point'],
  ['{lead}が来ました！ トップ交代、{chase}まで{gap}点！', 'cheer'],
  ['今度は{lead}が先頭です。{gap}点後ろに{chase}！', 'serious'],
  ['おおっ、逆転だ！ {lead}が{chase}を{gap}点リード！', 'surprise'],
];
/** 決勝の途中、自分のいるトップ争いが同点 */
export const REACT_DUEL_TIE: Line[] = [
  ['{lead}と{chase}、同点でトップに並んだ！', 'surprise'],
  ['首位は同点！ {lead}と{chase}、一歩も譲りません！', 'shout'],
  ['同点の首位争い！ {lead}と{chase}、どちらが抜け出す！？', 'serious'],
  ['並んだーっ！ {lead}と{chase}が同点でトップ！', 'shout'],
  // 2026-12-12 に足した
  ['首位の{lead}と2位の{chase}、同点ですよ！？', 'surprise'],
  ['{lead}に{chase}、先頭のふたりは同点です！', 'point'],
  ['同点で迎える次の問題。{lead}と{chase}に注目です！', 'serious'],
  ['先頭で火花を散らす{lead}と{chase}！ 同点です！', 'shout'],
];
/** 予選の終わりごろ、自分が決勝の境目（4位・5位）で競っている。{rank} は自分の順位 */
export const REACT_BORDER: Line[] = [
  ['決勝の境目は大混戦！ {who}はいま{rank}位！', 'serious'],
  ['4位と5位がせめぎあっています！ {who}は{rank}位！ 次の1問が勝負！', 'serious'],
  ['ボーダー争い、目が離せません！ {who}、いま{rank}位です！', 'surprise'],
  ['決勝の4枠目は誰の手に！？ {who}は{rank}位！', 'point'],
  ['ここが分かれ目！ {who}は{rank}位で決勝の境目にいます！', 'serious'],
  ['予選の残りわずか！ {who}、{rank}位で境目の争い！', 'shout'],
  // 2026-12-12 に足した
  ['{who}、現在{rank}位！ 決勝に向けて大事なところです！', 'point'],
  ['決勝の境目で競る{who}、{rank}位で次の問いに臨みます。', 'serious'],
  ['{who}は{rank}位です！ 決勝の4人に入ってほしい！', 'cheer'],
  ['通過を懸けて競る{who}！ 今の順位は{rank}位です！', 'shout'],
  ['{who}が{rank}位……！ 通過の境目、わたしまでそわそわします！', 'blush'],
  ['予選も大詰め、{who}は{rank}位。決勝の席がほしいですね！', 'smile'],
];

/** 最後の問題の前 */
export const LAST_PRELIM: Line[] = [
  ['予選、最後の問題です！ 決勝に進む4人が、これで決まります！', 'serious'],
  ['予選ラスト1問！ 決勝の4枠を勝ち取るのは誰だ！？', 'serious'],
  ['予選の最後の問題！ 最後まで何が起きるかわかりません！', 'serious'],
  ['予選もいよいよ最後の1問！ 決勝への切符をつかめ！', 'shout'],
  ['最後の1問で、決勝の顔ぶれが決まります！', 'serious'],
  ['予選ラスト！ 全員、集中してください！', 'serious'],
  // 2026-12-12 に足した
  ['決勝の席を懸けた予選の第8問に移ります！', 'point'],
  ['8人で戦うのはここまで！ 予選の最終問題！', 'shout'],
  ['次の一答で、決勝に進む4人が出そろいます。', 'serious'],
  ['決勝へ名乗りを上げるのは誰か！ 予選第8問です！', 'cheer'],
  ['予選もあとひとつ。どんな問題が来るでしょう！', 'smile'],
  ['決勝に向けて、予選を締める早押しです！', 'shout'],
];
export const LAST_FINAL_OPEN: Line[] = [
  ['最後の問題です！ 泣いても笑っても、これで決まります！', 'serious'],
  ['ラスト1問！ 逆転は、まだありえます！', 'serious'],
  ['いよいよ最後の問題！ 会場が静まり返りました……！', 'serious'],
  ['決勝、最後の問題！ 優勝の行方は、この1問に！', 'serious'],
  ['ラスト1問！ まだ何が起きてもおかしくありません！', 'surprise'],
  ['最後の問題です！ 最後の1問まで、全力でいきましょう！', 'serious'],
  // 2026-12-12 に足した
  ['ここで王座を奪えるか！？ 決勝の第6問！', 'shout'],
  ['届いてほしい！ 優勝を懸けた最後の一答です！', 'cheer'],
  ['あと一問。首位を狙える位置で迎えます！', 'serious'],
  ['追う側に残された機会は、この1問です！', 'point'],
  ['わたし、祈ってます……！ 決勝最後の問題！', 'blush'],
  ['決勝をひっくり返すなら、ここだーっ！！', 'shout'],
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
  // 2026-12-12 に足した
  ['{who}、優勝を決めて迎える最終問題です！', 'cheer'],
  ['{who}、後ろに大きな差をつけて最終問題へ！', 'point'],
  ['先頭を行く{who}の早押しを、もう一度ご覧ください！', 'shout'],
  ['{who}、あとは何点まで伸ばせるかですね！', 'wink'],
  ['独走の{who}、いよいよ決勝の第6問に臨みます。', 'serious'],
  ['{who}、王座からの眺めを楽しみながら、あと1問！', 'smile'],
  ['首位を固めた{who}に拍手を！ 最終問題です！', 'cheer'],
  ['この差をつけた{who}が、最後はどう答える！？', 'shout'],
  ['{who}の優勝を先にお祝いしたい……！ あと一問です！', 'blush'],
  ['首位安泰の{who}、最後の得点に注目です！', 'point'],
];
/** 最後の問題の前、自分は1位にも、ひとつ上の順位にも届かない */
export const LAST_FINAL_LOCKED_LAST: Line[] = [
  ['最後の問題です！ 最後の1問、しっかり決めて締めくくりましょう！', 'serious'],
  ['ラスト1問！ 決勝の舞台の最後、悔いの残らない1問を！', 'serious'],
  ['最後の問題！ 気持ちよく正解して、決勝を締めくくりましょう！', 'point'],
  ['決勝ラスト！ 最後の1問、味わって解いてください！', 'smile'],
  ['最後の1問です！ ここまでの戦いぶり、見事でした！ 最後まで！', 'smile'],
  ['ラスト1問！ 最後まで全力で！', 'serious'],
  // 2026-12-12 に足した
  ['決勝の締めに、まるを取りにいきましょう！', 'cheer'],
  ['あと一答。落ち着いて、問題に向き合いましょう。', 'serious'],
  ['最後にどんな答えを見せてくれますか？', 'smile'],
  ['第6問！ 決勝の得点、もうひと伸びを狙え！', 'shout'],
  ['決勝の最終問題、早押しで見せ場を作りましょう！', 'point'],
  ['まるを呼ばせてほしいなあ……決勝の最終問題です！', 'blush'],
];
/** 最後の問題の前、自分はもう1位に届かない */
export const LAST_FINAL_LOCKED_OTHER: Line[] = [
  ['最後の問題です！ 1点でも多く、順位を上げにいきましょう！', 'serious'],
  ['ラスト1問！ 優勝争いは{who}が前！ ひとつ上の順位は、まだ動きます！', 'serious'],
  ['最後の問題！ ひとつでも上の順位へ！', 'point'],
  ['決勝ラスト！ トップの{who}を、せめて追い詰めたい！', 'serious'],
  ['最後の1問！ 表彰台の順番は、まだ動きます！', 'point'],
  ['ラスト1問です！ 悔いの残らない1問を！', 'serious'],
  // 2026-12-12 に足した
  ['すぐ前の席を狙いましょう！ 決勝はあと一問！', 'cheer'],
  ['狙うはひとつ上です！ 第6問に注目！', 'point'],
  ['決勝の順位を動かせるか！？ 最終問題です！', 'shout'],
  ['この一答で、すぐ上の人にどこまで迫れるでしょうか！', 'serious'],
  ['追い越す機会が残ってますよ。最後の早押しです！', 'smile'],
  ['ここで前をとらえたい！ 決勝、残すは1問です！', 'shout'],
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
  // 2026-12-12 に足した
  ['{name}さん、次は一緒に予選を抜けた3人と勝負です！', 'point'],
  ['予選、お疲れさまでした！ 決勝の前にお水、いりますか？', 'smile'],
  ['もっと見たいと思ってました、{name}さんの早押し！', 'cheer'],
  ['決勝の実況、わたしに任せてくださいね！', 'wink'],
  ['客席のみなさん、決勝でもこの人にご声援を！', 'shout'],
  ['ああ、よかったあ……決勝でも名前を呼べますね！', 'blush'],
  ['ここから先は、王座を争う4人の出番です。', 'serious'],
  ['{name}さん、決勝の席までご案内します！', 'smile'],
  ['向こうに見えるのが王座です。狙っていきますよね？', 'point'],
  ['今の拍手、予選を勝ち上がったみなさんに届いてますか？', 'cheer'],
  ['わあ、もう決勝を待つ手拍子が始まってますよ！', 'surprise'],
  ['決勝でわたしにどんな実況をさせてくれますか？', 'wink'],
  ['決勝の舞台へ、{name}さんをお通しください！', 'shout'],
  ['8問お疲れさまでした。次の6問も、おそばで実況します！', 'smile'],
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
  // 2026-12-12 に足した
  ['決勝の4つ目の席、取りましたね！', 'cheer'],
  ['予選の上位3人に、決勝でひと泡吹かせましょう！', 'point'],
  ['決勝では4位のあなたが先手を取ってみますか？', 'wink'],
  ['よかったあ、4位に名前がありました！', 'blush'],
  ['4番目の切符を手に、王座へ挑めーっ！', 'shout'],
  ['席、空けてありますよ。4位通過のあなたのぶんです！', 'smile'],
  ['予選は4位。次に呼びたいのは優勝のひと言です！', 'serious'],
  ['4位からてっぺんまで、一気にいきますか！', 'cheer'],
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
  // 2026-12-12 に足した
  ['ううん、決勝まで応援を続けたかったです……。', 'sorry'],
  ['8問、お疲れさまでした。ゆっくり息をついてくださいね。', 'smile'],
  ['退場の前に、客席からもう一度拍手をお願いします！', 'cheer'],
  ['わたし、今の8問の答えを聞くたび、どきどきしてました……。', 'sorry'],
  ['わたし、今の8問でどこがいちばん難しかったか、聞いてみたいです。', 'serious'],
  ['お帰りのときも、客席に手を振ってあげてくださいね！', 'smile'],
  ['予選の壁、厚かったですね……！ お疲れさまでした。', 'sorry'],
  ['次にお会いするときのために、喉を鍛えておきますね！', 'wink'],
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
  // 2026-12-12 に足した
  ['予選の点と順位が出そろいました！', 'point'],
  ['こちらが8問を終えたみなさんの成績です。', 'smile'],
  ['ギルド闘技場より、本日の結果をお伝えします。', 'serious'],
  ['今日の順位と、取った点をご覧ください！', 'point'],
  ['8問ぶんの記録をまとめましたよ！', 'smile'],
  ['今大会の結果が出ました。予選の順位はこちらです。', 'serious'],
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
  // 2026-12-12 に足した
  ['予選5位ですか……！ あとひとつ上でお呼びしたかった！', 'sorry'],
  ['決勝のすぐ手前、予選5位。惜しかったですね。', 'point'],
  ['4人の席に、もうひとつ足したい……！ 惜しい5位です。', 'sorry'],
  ['5位でしたね。今度はあの4人に割って入りましょう！', 'smile'],
  ['惜しくも5位。通過の境目まで来た一戦でした。', 'serious'],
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
  // 2026-12-12 に足した
  ['まるが8つ並びました！ このまま決勝へどうぞ！', 'cheer'],
  ['予選を全問正解した人を決勝にお通ししましょう！', 'point'],
  ['予選はまるばかり……！ 8問全部、見てましたよ！', 'blush'],
  ['予選の8問を取り尽くしたぞ！ 次は王座だっ！', 'shout'],
  ['この8問、全部当てた勢いで決勝に乗り込みましょう！', 'smile'],
  ['全問正解の人が決勝に来ますよ！ どよめいてますねえ！', 'surprise'],
];
/** 予選を全問正解したが、速さで落ちた */
export const PRELIM_OUT_PERFECT: Line[] = [
  ['8問全部正解したのに……！ 今日は速さの勝負でした。正しさは本物です！', 'sorry'],
  ['全問正解での予選敗退……！ こんなにくやしいことはありません！', 'sorry'],
  ['1問もまちがえていません！ 届かなかったのは、ほんの少しの速さだけ！', 'serious'],
  ['全問正解！ ……なのに予選で落ちるなんて、今日の予選はレベルが高すぎます！', 'surprise'],
  ['正しさは満点でした！ 次は、あと少し早く押してみましょう！', 'point'],
  ['8問ノーミス、胸を張ってください！ 速さがついてくれば、決勝はすぐです！', 'smile'],
  // 2026-12-12 に足した
  ['まるを8つ並べて、ここでお別れですか……！ くやしいなあ。', 'sorry'],
  ['予選の8問全部を当てた人に、もう一度大きな拍手をお願いします！', 'cheer'],
  ['予選は全問正解。答えを出すまでの時間が順位を分けましたね。', 'serious'],
  ['全問正解でも速さでこんなに順位が変わるんですね……！ くやしい！', 'surprise'],
  ['予選の8問とも、答えはぴたりでしたよ。あのまる、全部覚えてます！', 'smile'],
  ['予選のまるは8つ。全問取った人を決勝にお呼びしたかったです……！', 'sorry'],
];
/** 予選で落ちたが、正解の数は決勝に残った人より多かった。{n} は自分の正解の数 */
export const PRELIM_OUT_MORE: Line[] = [
  ['正解は{n}問！ 決勝に残った人より多かったんです！ 届かなかったのは速さだけ！', 'serious'],
  ['{n}問正解で予選敗退……。正しさでは決勝の選手に勝っていました！', 'sorry'],
  ['くやしい！ {n}問正解は、決勝進出者より上なんです！ 次は速さで追いつきましょう！', 'point'],
  ['{n}問正解！ 知識は十分、あとは速さだけです！', 'smile'],
  ['正解の数なら{n}問で、決勝の人に負けていません！ 胸を張って！', 'cheer'],
  ['{n}問も正解したのに……！ 今日は速さの差が出ました！', 'sorry'],
  // 2026-12-12 に足した
  ['{n}問の正解、通過した選手の中にもこれより少ない人がいます！', 'point'],
  ['あの4人の中にも、{n}問までは取れなかった人がいるんですよ！', 'surprise'],
  ['正解は{n}問。決勝に進んだ選手を、数で追い越してましたよ！', 'smile'],
  ['{n}問を取って、通過した人に正解の数で勝ってたんです……！', 'sorry'],
  ['予選で{n}問正解。正解の数で上回った相手が、決勝に残りました。', 'serious'],
  ['{n}問も当てたんです！ 早押しで差がついたのがくやしいですね。', 'cheer'],
];
/** 決勝で全問正解したのに、優勝を逃した（結果の画面） */
export const PERFECT_NOT_WIN: Line[] = [
  ['全14問、ひとつも落としませんでした！ 今日の差は速さだけです！', 'serious'],
  ['14問全問正解！ 正しさでは、誰にも負けていません！', 'cheer'],
  ['全問正解で、この順位……！ それだけ強い大会でした！', 'surprise'],
  ['1問もまちがえずに戦い抜きました！ これは自慢していいやつです！', 'wink'],
  ['14問ノーミス！ あとは速さがついてくれば、王座はすぐそこです！', 'point'],
  ['全問正解、お見事！ 実況席は、ちゃんと見てましたよ！', 'blush'],
  // 2026-12-12 に足した
  ['14問全部にまるをつけたあなたに、わたしからも拍手です！', 'cheer'],
  ['全問正解です。最後の答えにまるがついたとき、うれしかったなあ！', 'smile'],
  ['14問も当てたんです……！ その手に王座を届けたかった！', 'sorry'],
  ['予選の8問も決勝の6問も、答えは全部合ってましたよ！', 'point'],
  ['全問正解を貫きました。優勝を分けたのは答えるまでの時間です。', 'serious'],
  ['まるが14個並びましたね……！ この記録、大好きです！', 'blush'],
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
  // 2026-12-12 に足した
  ['王者の答えに14問ぶんのまる！ 会場のみなさん、拍手を！！', 'shout'],
  ['えっ、予選から数えて全問ですか！？ なんて勝ち方！', 'surprise'],
  ['王者の記録をご覧ください！ 14問すべてにまるがついてますよ！', 'point'],
  ['全問正解で優勝……！ わたしの実況ごと残しておきたいです！', 'blush'],
  ['王座までまっすぐ、予選からの14問を取り尽くしました！！', 'cheer'],
  ['決勝の6問も取りきって、大会を通して全問正解です！', 'serious'],
  ['どの問題を振り返ってもまる！ ノーミスの王者ですね！', 'smile'],
  ['今、この闘技場の頂点に全問正解の王者が立っています！！', 'shout'],
  ['予選から14問、全部取りましたね！ どの答えがいちばん自慢ですか？', 'wink'],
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
  // 2026-12-12 に足した
  ['決勝の{n}問正解、あの{winner}も同じだけまるを取ったんですよ！', 'point'],
  ['当てた数で並びましたね！ 決勝は{n}問、{winner}も同じです！', 'smile'],
  ['決勝で{n}問ずつ取ったふたり。{winner}と競ったのは速さでした。', 'serious'],
  ['決勝で{n}問！ 優勝した{winner}と、正解は同じ数なんですね！', 'surprise'],
  ['正解は{n}問で並んでたんですね……決勝は{winner}と速さで勝負でした！', 'sorry'],
  ['決勝で取った{n}問に拍手！ {winner}に正解の数で並びました！', 'cheer'],
  ['あなたが決勝で当てた{n}問、王者の{winner}と同じ数ですよ！', 'point'],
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
  // 2026-12-12 に足した
  ['{league}の王者をお呼びします！ {name}ーっ！！', 'shout'],
  ['{name}さん、優勝ですよ！ 客席に大きく手を振ってください！', 'cheer'],
  ['{name}さんが勝った……！ ごめんなさい、今だけちょっと泣かせてください。', 'blush'],
  ['王座へどうぞ、{name}さん！ {league}の勝者のお席です！', 'point'],
  ['高らかにその名を呼びましょう！ 優勝、{name}！！', 'shout'],
  ['{name}さん、客席のみんなが優勝を祝ってくれてますよ！', 'smile'],
  ['今こそ両手を上げて！ {league}の王者、{name}です！！', 'cheer'],
  ['{name}さん、優勝が決まった瞬間、どんな気持ちでした？', 'wink'],
  ['わあっ、紙吹雪で前が……！ {name}さん、優勝です！！', 'surprise'],
  ['ギルド直属の実況係キララが、{name}さんの優勝をお伝えします！', 'serious'],
  ['8人の頂点まで駆け上がったぞ！ {name}の優勝だーっ！！', 'shout'],
  ['一緒に喜んでもいいですよね？ {name}さん、優勝ですよ！！', 'blush'],
  ['{league}の優勝者、{name}さんに、もっともっと拍手を！！', 'cheer'],
  ['優勝のひと言を、{name}さんにお届けできてうれしいです！', 'smile'],
  ['さあ、王者の笑顔をいただきましょう！ {name}さん、こちらです！', 'wink'],
  ['会場のみなさんもご一緒に！ 優勝おめでとう、{name}！！', 'shout'],
  ['今、{league}の王座を手にしているのはこの人です！ {name}！！', 'point'],
  ['{name}さん、決勝の6問を制しての優勝、おめでとうございます！', 'cheer'],
  ['ああ、喉がもってよかった……！ 優勝、{name}ーっ！！', 'blush'],
  ['闘技場じゅうに響いてますよ、王者{name}さんの名前！', 'smile'],
];
/** 準優勝で、1位と同点（{by} は決め手） */
export const RUNNER_UP_TIE: Line[] = [
  ['同点の準優勝！ {by}の差だけでした……！ 次は勝てます！', 'sorry'],
  ['点は1位と同点！ {by}で分かれた2位です！', 'point'],
  ['同点、{by}で2位！ ここまで競った決勝は、なかなかありません！', 'surprise'],
  // 2026-12-12 に足した
  ['惜しい準優勝です。同点から{by}で勝負がつきました。', 'sorry'],
  ['同点で{by}まで競いましたか！ 準優勝です！', 'surprise'],
  ['同点から{by}で決まった準優勝。惜しかったですね。', 'serious'],
];
/** 準優勝で、1位との差が NECK_GAP まで */
export const RUNNER_UP_NECK: Line[] = [
  ['準優勝！ 優勝まで、たった{gap}点でした……！', 'sorry'],
  ['たった{gap}点差の2位！ 次はその{gap}点を取りにいきましょう！', 'point'],
  ['{gap}点差の準優勝！ 実況席も思わず立ち上がりました！', 'surprise'],
  // 2026-12-12 に足した
  ['準優勝です。{gap}点差の決着に、まだ胸がどきどきしてます！', 'sorry'],
  ['王座と{gap}点差ですか！ なんて惜しい準優勝！', 'surprise'],
  ['{gap}点差の接戦を繰り広げた準優勝者に、拍手をどうぞ！', 'cheer'],
];
/** 準優勝で、1位との差が CLOSE_GAP まで（何点差かを言う。30回目） */
export const RUNNER_UP_CLOSE: Line[] = [
  ['準優勝！ 優勝まで、わずか{gap}点でした！ 堂々の2位です！', 'smile'],
  ['惜しくも2位！ その差わずか{gap}点！', 'sorry'],
  ['準優勝！ わずか{gap}点差、次はあの1位の席に座りましょう！', 'point'],
  // 2026-12-12 に足した
  ['わずか{gap}点……！ 準優勝、くやしいですね。', 'sorry'],
  ['わずか{gap}点差！ 準優勝で場内が沸いています！', 'cheer'],
  ['準優勝、勝負を分けたのはわずか{gap}点ですね。', 'smile'],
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
  // 2026-12-12 に足した
  ['準優勝の{name}さんに、大きな拍手を！', 'cheer'],
  ['{name}さん、決勝の2位まで来ましたね！', 'smile'],
  ['8人の中で上にいるのはひとり。準優勝です！', 'point'],
  ['2位から見上げる王座、取りたくなりますね！', 'wink'],
  ['準優勝を勝ち取ったのはこの人です！！', 'shout'],
  ['準優勝……！ もう一段、上に呼びたいなあ。', 'blush'],
  ['2位のお立ち台から、客席を見渡してみてください！', 'smile'],
  ['準優勝ですよ！ わたしにもお祝いさせてください！', 'cheer'],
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
  // 2026-12-12 に足した
  ['{place}位の席から見た決勝、どの問題がいちばん印象に残りました？', 'smile'],
  ['予選を越えて決勝{place}位。応援する声がここまで届いていましたよ！', 'point'],
  ['決勝まで残った{place}位の選手に、もう一度ご声援を！', 'cheer'],
  ['決勝{place}位！ 14問もご一緒すると、お別れが寂しいです。', 'blush'],
  ['決勝を6問戦って{place}位。この舞台、いかがでしたか？', 'serious'],
  ['全14問、お疲れさまでした！ 結果は決勝{place}位です。', 'smile'],
  ['{place}位です！ 今度はどこまで行けるか、また実況させてくださいね！', 'wink'],
  ['{place}位で大会を終えたあなたに、客席から拍手が届いています！', 'shout'],
  ['{place}位！ 決勝まで勝ち上がった分、長く応援できました！', 'cheer'],
  ['予選を抜けてここまで来た{place}位です。わたしも拍手を送ります！', 'smile'],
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
  // 2026-12-12 に足した
  ['{name}さん、次に座る席は{league}にご用意します！', 'point'],
  ['この優勝でひとつ上がった！ {league}に進みます！！', 'shout'],
  ['{league}のみなさーん！ 今度は{name}さんが相手ですよ！', 'cheer'],
  ['{league}の問題、早く見てみたくなりました？', 'wink'],
  ['{name}さんのお名前を、今度は{league}の入場で呼びますね！', 'smile'],
  ['おおっ、組の紋章が替わりました！ {league}入りです！', 'surprise'],
  ['今大会の優勝者として、{name}さんは{league}に上がります。', 'serious'],
  ['次は{league}の王座も狙いましょう、{name}さん！', 'cheer'],
  ['{league}で実況する楽しみが増えちゃいました。昇格です！', 'blush'],
  ['{league}に名乗りを上げるのは、優勝の{name}だーっ！！', 'shout'],
  ['{name}さん、{league}では誰と当たるでしょうね！', 'smile'],
  ['ギルドから昇格のお知らせです！ {name}さん、{league}へどうぞ！', 'point'],
  ['上の組にも、聞こえたでしょうか？ {name}さんが{league}に上がりますよ！', 'wink'],
  ['{league}の早押しに挑む{name}さんへ、景気よく拍手を！', 'cheer'],
];
/** 総合組へ上がった（いちばん上の組。ルートコーズたちが待つ） */
export const PROMOTE_SYSTEM: Line[] = [
  ['ついに総合組へ昇格！！ そこには、ルートコーズたちが待ち構えています！', 'surprise'],
  ['総合組！ 闘技場のいちばん上の組です！ 最終防衛線の称号を目指しましょう！', 'shout'],
  ['総合組へ昇格！！ 闘技場の頂点まで、あと一歩です！', 'cheer'],
  ['ついに総合組！！ 最強の転生者とルートコーズが待つ舞台です！', 'shout'],
  ['総合組入り、おめでとうございます！！ ここで勝てば、最終防衛線の称号が！', 'cheer'],
  ['総合組の扉が開きました！！ 実況も最高の舞台を用意して待ってます！', 'wink'],
  // 2026-12-12 に足した
  ['いちばん上まで来たぞーっ！ 次に戦うのは総合組です！！', 'shout'],
  ['金の歯車に王冠の紋章、総合組に上がったしるしです！', 'point'],
  ['総合組に上がりましたよ！ あのルートコーズと同じ組です！', 'surprise'],
  ['次に狙う王座は総合組！ この闘技場のてっぺんです！', 'cheer'],
  ['総合組でお名前を呼ぶ日が来ましたね……！ 昇格です！', 'blush'],
  ['総合組にお迎えします。最終防衛線を争う舞台ですよ！', 'serious'],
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
  // 2026-12-12 に足した
  ['次にご案内するのは{league}です。ひとつ下の組から、再び上を狙いましょう。', 'serious'],
  ['ああ、組がひとつ下がります……。次は{league}でお会いしましょう。', 'sorry'],
  ['{league}に戻りますね。わたしも一緒に、もうひとつ上を目指します！', 'smile'],
  ['次の勝負は{league}です。上がってきたときの一戦、覚えていますか？', 'point'],
  ['{league}に戻ったら、まずはあの決勝の席を狙ってみましょう！', 'cheer'],
  ['次の舞台は{league}です……。わたしも一緒に、出直してきます！', 'sorry'],
  ['組はひとつ下がって{league}です。また入場からお供しますよ！', 'smile'],
  ['今度は{league}で戦います。もう一度、昇格の瞬間を見届けたいです！', 'serious'],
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
  // 2026-12-12 に足した
  ['ギルドから称号が届いています！ 【{title}】です！', 'point'],
  ['【{title}】……声に出すと、いい響きですねえ。', 'blush'],
  ['ここで新しい称号を発表します！ 【{title}】！！', 'shout'],
  ['お名前の前に【{title}】って、どんな響きになるでしょうね！', 'smile'],
  ['わたしなら名乗っちゃうなあ、【{title}】！', 'wink'],
  ['【{title}】を手にした方に、拍手をお願いします！', 'cheer'],
  ['おっ、この名前、読んでみたかったんです！ 【{title}】！', 'surprise'],
  ['本日の記録に、称号【{title}】の獲得を加えます！', 'serious'],
  ['手に入れた称号はこちら！ 【{title}】です！', 'point'],
  ['【{title}】とお呼びしてみてもいいですか？', 'smile'],
  ['闘技場に響け、新しい称号！ 【{title}】！！', 'shout'],
  ['ちょっと練習してもいいですか？ 【{title}】っ！', 'blush'],
  ['新しい称号は【{title}】！ 最初に誰に知らせますか？', 'wink'],
  ['【{title}】を勝ち取りましたよ！ 客席にも見せてあげてください！', 'cheer'],
  ['称号の欄に【{title}】。今日の記念になりますね！', 'smile'],
  ['今日から名乗れますよ！ その名も【{title}】！', 'point'],
  ['わっ、【{title}】ですか！ 先に客席が気づきましたね！', 'surprise'],
  ['【{title}】！ 今、心の中で名乗ってみました？', 'wink'],
  ['ギルドより、あなたに【{title}】の称号を贈ります。', 'serious'],
  ['【{title}】、獲得です！ わたしも一緒に声を上げちゃいました！', 'cheer'],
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
  // 2026-12-12 に足した
  ['虹色です！ 奥の席まで見えますか！？ 【{title}】！！', 'surprise'],
  ['ああ、【{title}】……！ 虹の光で字までまぶしいです。', 'blush'],
  ['ギルドの誇る虹の称号、その名は【{title}】！！', 'shout'],
  ['この虹色にご注目ください！ 【{title}】を獲得です！', 'point'],
  ['虹の【{title}】に、この日いちばんの拍手をお願いします！！', 'cheer'],
  ['大切に読ませてください。虹の称号、【{title}】です！', 'serious'],
  ['思わず二度見しちゃいました！ 虹の【{title}】ですよ！？', 'surprise'],
  ['【{title}】！ 虹の称号、わたしにも近くで見せてください！', 'wink'],
  ['客席の奥からも声が上がった！ 【{title}】、虹です！！', 'shout'],
  ['【{title}】って呼べた……！ 虹の称号、ずっと憧れてたんです！', 'blush'],
];
/** オールレッド（予選の全問まちがい）：ふつうの称号の台詞は「お見事！」などと褒めるので、笑って励ます台詞にする（2026-12-13） */
export const NEW_TITLE_RED: Line[] = [
  ['全問まちがいで……【{title}】！？ ある意味、一つも取りこぼさない完璧さです！', 'surprise'],
  ['隠しの称号【{title}】！ 狙って取ったなら、それはそれで才能です！', 'wink'],
  ['【{title}】！ テストが全部赤……でも赤は、直す場所が分かってる色です！', 'point'],
  ['全部レッド、つまり【{title}】！ 次は一つずつ緑にしていきましょう！', 'cheer'],
  ['【{title}】、獲得です……！ わたし、こういう称号もちゃんと読み上げますからね！', 'blush'],
  ['オールグリーンの反対側、【{title}】！ 両方そろえたら本物ですよ！', 'wink'],
  ['会場がざわついています！ 隠しの称号【{title}】です！', 'shout'],
  ['【{title}】……！ 赤いランプが、きれいに並びました！', 'smile'],
  ['ここまで全部外すのは、逆に難しいんです！ 【{title}】！', 'surprise'],
  ['【{title}】の札、真っ赤です！ 名乗ってくれたら、わたし全力で呼びます！', 'cheer'],
  ['失敗したテストは、バグを見つけたテストです！ 【{title}】、胸を張って！', 'point'],
  ['【{title}】！ ……今日のことは、実況席だけの秘密にしておきますね。', 'wink'],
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
  // 2026-12-12 に足した
  ['総合組の頂点は動かず！ 王者が守りました！！', 'shout'],
  ['7人の挑戦を受けて立ち、最終防衛線を守りきりました！', 'cheer'],
  ['最終防衛線は引き続き、あなたのものです！', 'point'],
  ['言えた……！ 防衛成功です、王者！！', 'blush'],
  ['次も王者としてお迎えします。防衛おめでとうございます！', 'smile'],
  ['連覇で応えた王者！ 最終防衛線を死守！！', 'shout'],
  ['王座におかえりなさい！ 防衛成功ですよ！', 'wink'],
  ['最終防衛線を守った王者に、ひときわ大きな拍手を！', 'cheer'],
  ['総合組の防衛戦は王者に軍配が上がりました！', 'serious'],
  ['守り抜いたーっ！ 総合組で連覇を伸ばしました！！', 'shout'],
];
export const LOST_CHAMPION: Line[] = [
  ['あなたの【最終防衛線】は、いったんお預けです……。総合組で優勝すれば、取り返せます！', 'sorry'],
  ['防衛ならず……。【最終防衛線】は外れました。でも、また奪い返せます！', 'sorry'],
  ['王座陥落……！ 【最終防衛線】を取り返す物語は、ここからです！', 'serious'],
  ['今回は防衛できず、【最終防衛線】は外れました……。次の挑戦、待ってます！', 'sorry'],
  ['【最終防衛線】はひとまずお休み！ 総合組で優勝して、また名乗りましょう！', 'wink'],
  ['くやしい防衛戦でした……！ 【最終防衛線】が外れても、実況席は王者の帰還を信じてます！', 'sorry'],
  // 2026-12-12 に足した
  ['【最終防衛線】があなたの手を離れます……。ああ、くやしい防衛戦です。', 'sorry'],
  ['王座を譲る今大会で、あなたの称号から【最終防衛線】が外れます。', 'serious'],
  ['【最終防衛線】は外れます。次は王座を追う側で、お迎えしますね。', 'smile'],
  ['あなたの称号【最終防衛線】が外れます。わたしも名残惜しいです……。', 'sorry'],
  ['今、【最終防衛線】が外れました。今度は総合組の王座を奪いにいきましょう！', 'point'],
  ['王座とともに手放す【最終防衛線】、またその手につかんでください！', 'cheer'],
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
  // 2026-12-12 に足した
  ['決勝の最高点をご覧ください！ {points}点に伸びました！', 'point'],
  ['{points}点！？ ご自分の決勝記録を超えましたよ！', 'surprise'],
  ['決勝で自分の最高点を超えました！ 今度は{points}点です！', 'cheer'],
  ['決勝で出した{points}点、ご自身の最高点になりましたね！', 'smile'],
  ['{points}点を記録！ 決勝の自己ベストが出ました！！', 'shout'],
  ['自分の記録を抜くっていいなあ……！ 決勝{points}点です！', 'blush'],
  ['今日の決勝{points}点が、新たな自己最高点として残ります！', 'serious'],
  ['決勝の自己ベスト、覚え直しておきますね。{points}点！', 'wink'],
  ['以前の自分に勝ちましたね！ 決勝で自己最高の{points}点！', 'cheer'],
  ['今までのどの決勝より高い点です！ {points}点、出ました！', 'point'],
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
