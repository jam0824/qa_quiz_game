// 闘技場の実況のおねーさん「キララ」の台詞。ギルド直属の実況係で、闘技場の司会兼実況。
// 元にしたのは『幽☆遊☆白書』の暗黒武術会の審判兼実況（小兎）の役どころと性格の向きだけ：公平でプロ意識が強く、場を盛り上げ、たまに私情が漏れる。
// 見た目・名前・台詞・口ぐせはまねしない（docs/decisions.md の「闘技場」）。
// 台詞は「言葉と表情の組」。場面ごとに、くり返し遊んでもかぶらないよう数を用意し、src/lines.ts の pickLine で選ぶ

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

/** はじめて闘技場に入ったときの説明（押すたびに1つずつ）。{name} はプレイヤーの名前、{fee} は挑戦料 */
export const TUTORIAL: Line[] = [
  ['はーい、いらっしゃいませー！ ようこそ、ギルド闘技場へ！！', 'shout'],
  ['わたしは実況担当のキララ！ ギルド直属で、この闘技場の司会と実況をやってます！', 'wink'],
  ['あなたが最後のルートコーズを倒した{name}さんですね！？ うわぁ……本物だ……！', 'blush'],
  ['……コホン。失礼しました。ここは、腕に覚えのある転生者が、テストの知識を競う場所です！', 'serious'],
  ['1回の大会は8人で戦います！ まず予選8問、上位4人だけが決勝6問に進めます！', 'point'],
  ['全員が全問に答えるので、1問まちがえても終わりじゃありません！ 最後まで、あきらめないでくださいね！', 'smile'],
  ['点は、正解すれば半分は必ず入ります！ 残りの半分は速さ！ 速く正解するほど、高い点です！', 'point'],
  ['決勝の点は1.5倍！ 予選の点は持ち越さないので、決勝は一発勝負ですよ！', 'shout'],
  ['大会には「組」があって、最初は単体組から。優勝すると結合組、総合組へと上がっていきます！', 'point'],
  ['ただし、2回続けて予選で落ちると、組が1つ下がっちゃいます。気をつけて！', 'sorry'],
  ['挑戦料は賞金で払います。勝っても負けても返しませんし、賞金も出ません！', 'serious'],
  ['そのかわり！ 勝ち上がると「称号」がもらえます！ 名乗れば、大会の席や結果に出ますよ！', 'cheer'],
  ['結果はSNSで自慢もできます！ ぜひ、わたしの実況ごと広めてくださいね！', 'wink'],
  ['今日は特別に、1回目は挑戦料なしのお試しです！ さっそく単体組で腕試し、いってみましょう！！', 'shout'],
];

/** 入口に来たとき（ふつう） */
export const LOBBY: Line[] = [
  ['今日も闘技場は満員御礼！ 挑戦、お待ちしてました！', 'shout'],
  ['お、{name}さん！ 今日も挑戦していきますか？', 'smile'],
  ['挑戦料をはらえば、すぐに大会が始まりますよ！', 'point'],
  ['観客席の熱気、すごいでしょ！ みんな、強い転生者を見に来てるんです！', 'wink'],
  ['実況席から見てると、みんなの成長がよく分かるんですよ。……あ、{name}さんのことも、ちゃんと見てます！', 'blush'],
  ['称号の一覧は「記録」から見られます！ まだ取ってない称号も、条件が書いてありますよ！', 'point'],
  ['公平がモットーの闘技場です！ 実況も判定も、えこひいきはしません！ ……たぶん！', 'wink'],
  ['決勝の照明、もう準備できてますよ！ あとは主役が上がってくるだけです！', 'shout'],
  ['予選は8問、決勝は6問！ 集中力の勝負ですよ！', 'serious'],
  ['今日の観客席には、ルートコーズのファンも来てるらしいです。……どういう人たちなんでしょう？', 'surprise'],
  ['ここだけの話、{name}さんの試合のとき、実況にちょっと力が入っちゃうんです。……ナイショですよ？', 'blush'],
  ['速く答えるのも大事ですけど、まずは正解！ 正解すれば半分は必ず入りますからね！', 'point'],
];
/** 入口に来たとき：最終防衛線を名乗っているとき */
export const LOBBY_CHAMPION: Line[] = [
  ['現役の最終防衛線、{name}さんのご来場です！！ 観客席から歓声が！', 'shout'],
  ['最終防衛線の防衛戦、いつでもどうぞ！ 挑戦者たちが手ぐすね引いて待ってますよ！', 'serious'],
  ['王者の風格ですね……！ わたし、今日も実況が楽しみです！', 'blush'],
];
/** 賞金が足りないとき */
export const LOBBY_POOR: Line[] = [
  ['あれれ、挑戦料が足りないみたいです……。クエストで賞金を集めてから、また来てくださいね！', 'sorry'],
  ['挑戦料が足りません！ 地域の連戦や手配書で、賞金を稼いできましょう！ 待ってますから！', 'smile'],
];

/** 大会が始まる（入場の呼び込みの最初） */
export const ENTRANCE: Line[] = [
  ['さあ、まもなく{league}の大会が始まります！ 選手入場です！！', 'shout'],
  ['お待たせしました！ {league}の大会、8人の挑戦者の入場です！', 'shout'],
  ['観客のみなさん、拍手でお迎えください！ {league}、選手入場！！', 'cheer'],
];
/** 入場：自分の紹介。{title} は名乗っている称号（無ければ空） */
export const ENTRANCE_PLAYER: Line[] = [
  ['そして！ 最後のルートコーズを倒した英雄！ {title}{name}！！', 'shout'],
  ['お待ちかね！ 世界を救った転生者！ {title}{name}の登場だーっ！！', 'cheer'],
  ['……わたしのイチオシ！ あ、いや、公平に紹介します！ {title}{name}！！', 'blush'],
];

/** 予選・決勝の始め */
export const PRELIM_START = ['予選、開始です！ 上位4人が決勝へ！', '予選スタート！ 8問で4人に絞られます！', 'さあ予選開始！ 最初の1問から全力でどうぞ！'];
export const FINAL_START = ['決勝戦、開始！ 点はすべて1.5倍！', 'いよいよ決勝！ 予選の点はリセットです！', '決勝戦スタート！ 王座に座るのは誰だ！？'];

/** 1問ごとの実況（自分が答えたあと）。{who} は名前、{sec} は秒 */
export const REACT_FASTEST_ME: Line[] = [
  ['速いっ！！ 最速正解は{who}！ {sec}秒！！', 'surprise'],
  ['{who}、目にも止まらぬ早押し！ {sec}秒です！', 'shout'],
  ['出ました最速！ {who}、{sec}秒！ 会場がどよめいています！', 'cheer'],
  ['{sec}秒！？ {who}、読み終わる前に分かってたんですか！？', 'surprise'],
  ['最速正解、{who}！ ……かっこいい……！ あっ、実況中でした！', 'blush'],
];
export const REACT_FASTEST_OTHER: Line[] = [
  ['最速正解は{who}！ {sec}秒！', 'point'],
  ['{who}が速い！ {sec}秒で正解！', 'shout'],
  ['{sec}秒で{who}が正解！ さすがの速さです！', 'smile'],
  ['今の1問、{who}がいちばん速かった！ {sec}秒！', 'point'],
];
export const REACT_MISS_ME: Line[] = [
  ['おっと、{who}は今の1問を落とした！ まだまだ挽回できます！', 'sorry'],
  ['{who}、痛い1問！ でも全員が全問に答える闘技場、勝負はこれから！', 'serious'],
  ['今のは難しかった！ {who}、次で取り返しましょう！', 'smile'],
];
export const REACT_ALL_MISS: Line[] = [
  ['なんと、全員まちがい！ 難問です！ 解説をよく読んでおきましょう！', 'surprise'],
  ['誰も正解できず！ 今の1問、闘技場の歴史に残る難問かも……！', 'surprise'],
];
export const REACT_LEAD_ME: Line[] = [
  ['ここで{who}がトップに立ったーっ！！', 'shout'],
  ['順位が動いた！ トップは{who}！', 'cheer'],
];
export const REACT_LEAD_OTHER: Line[] = [
  ['トップが入れ替わった！ 先頭は{who}！', 'shout'],
  ['{who}がトップに躍り出た！ 追いかけろ！', 'point'],
];
export const LAST_QUESTION: Line[] = [
  ['最後の問題です！ 泣いても笑っても、これで決まります！', 'serious'],
  ['ラスト1問！ 逆転は、まだ十分ありえます！', 'serious'],
  ['いよいよ最後の問題！ 会場が静まり返りました……！', 'serious'],
];

/** 予選の結果 */
export const PRELIM_PASS: Line[] = [
  ['予選通過、おめでとうございます！ 決勝でも暴れてください！', 'cheer'],
  ['決勝進出です！ 決勝の照明が{name}さんを待ってますよ！', 'shout'],
  ['予選、堂々の通過！ このまま優勝まで駆け上がりましょう！', 'wink'],
];
export const PRELIM_PASS_EDGE: Line[] = [
  ['4位、ぎりぎりで予選通過！ 心臓が止まるかと思いました……！', 'surprise'],
  ['滑りこみセーフ！ 4位通過です！ ……わたし、いま声が裏返ってました？', 'blush'],
];
export const PRELIM_OUT: Line[] = [
  ['予選敗退……。でも、今日の解説は全部あなたの力になります！ またの挑戦を待ってます！', 'sorry'],
  ['今回はここまで……。くやしいときほど、次は強くなれますよ！', 'sorry'],
  ['惜しい！ 決勝まであと少しでした！ 次こそ決勝の照明の下へ！', 'smile'],
  ['予選敗退です……。でも観客席から、拍手が聞こえます！ いい勝負でした！', 'sorry'],
];

/** 決勝の結果 */
export const CHAMPION: Line[] = [
  ['優勝はーーっ！！ {name}！！ おめでとうございまーす！！', 'cheer'],
  ['決まったーっ！！ {league}の頂点に立ったのは、{name}！！', 'cheer'],
  ['優勝！ {name}！！ 会場、総立ちです！！', 'shout'],
  ['やったぁ！ ……あっ、失礼しました！ 優勝は{name}！！ 実況、つい喜んじゃいました！', 'blush'],
];
export const RUNNER_UP: Line[] = [
  ['準優勝！ 優勝まで、あとほんの少しでした！ 堂々の2位です！', 'smile'],
  ['惜しくも2位！ でも決勝での戦いぶり、会場の誰もが見てました！', 'sorry'],
  ['準優勝です！ 次は、あの1位の席に座りましょう！', 'point'],
];
export const FINAL_REST: Line[] = [
  ['決勝の舞台に立っただけでも、すごいことです！ 次は表彰台の上へ！', 'smile'],
  ['今回は{place}位！ 決勝の経験は、次の大会で生きますよ！', 'point'],
];

/** 組が上がった・下がった */
export const PROMOTE: Line[] = [
  ['そして！ {name}さんは{league}へ昇格です！！ 次の相手は、もっと手ごわいですよ！', 'shout'],
  ['昇格！ {league}への挑戦権を手に入れました！ 新しい組で待ってます！', 'cheer'],
];
export const DEMOTE: Line[] = [
  ['2回続けて予選敗退なので、{league}へ……。でも、すぐに戻ってこられます！', 'sorry'],
  ['{league}で、もう一度鍛え直しです！ わたし、ちゃんと実況してますから！', 'smile'],
];
/** 称号を手に入れた */
export const NEW_TITLE: Line[] = [
  ['称号【{title}】を手に入れました！ さっそく名乗ってみませんか！？', 'cheer'],
  ['出ました、新しい称号！ 【{title}】！ 似合ってますよ！', 'wink'],
  ['【{title}】の称号、獲得です！ これは自慢していいやつです！', 'shout'],
];
/** 最終防衛線：守った・外れた */
export const DEFENDED: Line[] = [
  ['最終防衛線、防衛成功！！ 王者の座は揺るがない！！', 'cheer'],
  ['防衛成功です！ この人の前では、どんなバグも通れません！', 'shout'],
];
export const LOST_CHAMPION: Line[] = [
  ['最終防衛線の称号は、いったんお預けです……。取り返しに来てくださいね！', 'sorry'],
];

/** 文の中の {name} などを差しこむ */
export function fill(text: string, vars: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));
}
