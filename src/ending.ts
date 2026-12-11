// エンディングの台本。2段階にする
// - エンディング「再発防止策」（最後のルートコーズを倒す）：世界のバグを全部直した＝修正の段階。
//   ただし「欠陥ゼロ」の落とし穴（バグを直しきっても、使う人の役に立つとは限らない）に女神が気づき、
//   再発防止策も「起きたあと」の対策でしかないと分かる。イベント絵は1枚
// - 真のエンディング「次の世界の設計書」（カードを全部そろえる）：カードの知恵で、バグが生まれる前に防げる＝予防の段階。
//   イベント絵4枚と、スタッフロール
// 主人公はしゃべらない（気持ちは地の文で書く）。台詞の {name} はプレイヤーの名前に置きかえる
import { FINAL_BOSS, REGIONS } from './content';
import { MUSIC, SOUNDS } from './audio';
import { MAIN_REGIONS } from './progress';
import type { GenreId } from './questions';
import type { GoddessLine, Mood } from './goddess';

/** 話し手：地の文・女神・受付（ミーナ）・町の人 */
export type Speaker = 'narration' | 'goddess' | 'clerk' | 'town';
/** 後ろに出す絵：イベント絵（横長と縦長の2枚がある。image は _wide/_tall を除いた名前）か、ふつうの背景 */
export type Picture = { kind: 'cg' | 'bg'; image: string };
export type EndingStep =
  /** 台詞1つ。mood は女神のときだけ。stand：女神を全身の立ち絵で出す（イベント絵ではない場面。イベント絵には女神が描いてある）。doc：再発防止策の紙を後ろに出したまま */
  | { kind: 'say'; who: Speaker; text: string; mood?: Mood; pic: Picture; stand?: boolean; doc?: boolean }
  /** 再発防止策の紙だけを出す（読むための1枚） */
  | { kind: 'doc'; pic: Picture; lines: Prevention[] }
  /** 選択肢。どれを選んでも先へ進み、女神の返し（reply）だけが変わる */
  | { kind: 'choice'; pic: Picture; options: { label: string; reply: GoddessLine }[] }
  /** スタッフロール（右上の「スキップ」で飛ばせる） */
  | { kind: 'credits' }
  /** 「おわり」 */
  | { kind: 'fin' };

const cg = (image: string): Picture => ({ kind: 'cg', image });
const bg = (image: string): Picture => ({ kind: 'bg', image });

/** 同じ絵の場面の台詞をまとめて書く。[話し手, 台詞, 表情] の並び（女神のときだけ表情を書く） */
type Line = readonly [Speaker, string, Mood?];
const scene = (pic: Picture, lines: Line[], extra: { stand?: boolean; doc?: boolean } = {}): EndingStep[] =>
  lines.map(([who, text, mood]) => ({
    kind: 'say', who, text, pic, ...(mood ? { mood } : {}), ...(extra.doc ? { doc: true } : {}),
    // 全身の立ち絵は女神だけ
    ...(extra.stand && who === 'goddess' ? { stand: true } : {}),
  }));
const withName = (steps: EndingStep[], name: string): EndingStep[] =>
  steps.map(s => (s.kind === 'say' ? { ...s, text: s.text.replaceAll('{name}', name) } : s));

// ===== 再発防止策 =====
/** 各地域のルートコーズに対する、再発を防ぐための1行（地域の順） */
const PREVENTION: Record<GenreId, string> = {
  basic: '「見たはず」で済ませず、確かめたことを残す',
  mgmt: '計画は、頭の中ではなく紙に書く',
  design: '何を元にテストするかを、先に決める',
  tech: '性能も、リリースの前に測る',
  auto: '自動化は、目的を決めてから始める',
  agile: '品質は、チームみんなで持つ',
  ai: 'AIの答えも、確かめてから使う',
  domain: 'エミュレーターだけでなく、実機でも確かめる',
  terms: '同じものは、同じ言葉で呼ぶ',
};
/** 「ルートコーズの「確認したつもり」」から「確認したつもり」を取り出す */
const causeOf = (bossName: string) => bossName.replace(/^ルートコーズの「(.*)」$/, '$1');

/** 再発防止策の1行。cause：どのルートコーズへの策か。struck：線で消した書きかけ（「悪いのはバグ」） */
export type Prevention = { text: string; cause?: string; struck?: string };

/** 再発防止策：倒したルートコーズ1体に1行（地域の順）。最後に、最後のルートコーズ・どこにも渡れない橋・女神自身の3行 */
export function preventionLines(bosses: readonly GenreId[]): Prevention[] {
  return [
    ...REGIONS.filter(r => bosses.includes(r.genre)).map(r => ({ text: PREVENTION[r.genre], cause: causeOf(r.boss.name) })),
    { text: '「テストはあとで」にしない', cause: causeOf(FINAL_BOSS.name) },
    { text: '作る前に、住む人に何が欲しいかを聞く', cause: 'どこにも渡れない橋' },
    { text: '悪いのはワタシ', struck: '悪いのはバグ' },
  ];
}

/** 確かめるために見るときの、倒したルートコーズ：最後のルートコーズに挑むのに要る6地域と、ほかに倒していた地域 */
export const debugBosses = (bosses: readonly GenreId[]): GenreId[] => [...MAIN_REGIONS, ...bosses.filter(g => !MAIN_REGIONS.includes(g))];

// ===== エンディング「再発防止策」 =====
const WORLD_CENTER = bg('bg_world_center.webp');
/** ルートコーズが崩れたあとの世界の中心：同じ場所で、空のバグの模様が消えて晴れている */
const WORLD_CENTER_HEALED = bg('bg_world_center_healed.webp');
const HILL = cg('ev_end_hill');
const GUILD = bg('bg_guild.png');

/** エンディング：最後のルートコーズを倒したあと。bosses は再発防止策に書く、倒したルートコーズ */
export function normalEnding(name: string, bosses: readonly GenreId[]): EndingStep[] {
  return withName([
    ...scene(WORLD_CENTER, [
      ['narration', 'ルートコーズ「テストはあとでいっか」が、画素のかけらになって崩れていく。'],
      ['narration', 'かけらは光に変わって、空へ昇っていった。'],
    ]),
    ...scene(WORLD_CENTER_HEALED, [
      ['goddess', 'やったーーー！ 倒した！ ほんとに倒しちゃった！', 'joy'],
      ['goddess', '見て見て、世界中のバグの反応がゼロ！ ワタシの世界、ついにバグゼロ！ 完璧！', 'smug'],
      ['goddess', '……まあ、直したのはほとんどキミなんだけど。', 'dodge'],
    ], { stand: true }),
    // イベント絵：晴れた世界を二人で見渡す。手前の川に、両岸とも道のつながっていない立派な橋がある
    ...scene(HILL, [
      ['narration', '丘の下から、町の人たちの声が聞こえてくる。'],
      ['town', '「橋、ゆれなくなったなあ。……で、これ、どこに渡るんだ？」'],
      ['town', '「川に沿ってかかってるんだよなあ。立派な橋なんだけどなあ」'],
      ['goddess', 'えっ……えっ！？ あの橋、バグはゼロだよ！？ 仕様どおり、ちゃんと川にかかってるよ！？', 'panic'],
      ['goddess', '……仕様どおりなのに、だれの役にも立ってない……。', 'worry'],
      ['goddess', 'これ、キミのカードに書いてあった。「欠陥ゼロ」の落とし穴……バグを全部直しても、使う人の役に立つとは限らないって。', 'worry'],
      ['goddess', 'ワタシ、この世界に住む人たちが何を欲しいのか、一回も聞いてなかったんだ。', 'sincere'],
      ['goddess', '……最初に会ったとき、ワタシ「悪いのはバグ」って言ったよね。', 'sincere'],
      ['goddess', 'あれ、ちがった。バグを生んだのは、ワタシの「あとでいっか」だったんだ。', 'sincere'],
      ['goddess', '気づかせてくれて、ありがとう、{name}。キミが来てくれて、ほんとによかった。', 'sincere'],
      ['goddess', '次の世界は……最初から、キミと一緒に作りたいな。', 'sincere'],
    ]),
    { kind: 'doc', pic: WORLD_CENTER_HEALED, lines: preventionLines(bosses) },
    ...scene(WORLD_CENTER_HEALED, [
      ['goddess', 'どう？ ちゃんと書けたでしょ。これでもう同じバグは出ない！', 'smug'],
      ['goddess', '……でも、これって全部「起きちゃったあと」の対策なんだよね。', 'worry'],
      ['goddess', '次の世界で、まだ見たことのないバグが出たら……ワタシ、また同じことしちゃうかも。', 'worry'],
    ], { doc: true, stand: true }),
    ...scene(WORLD_CENTER_HEALED, [
      ['goddess', 'あ、そうだ！ そろそろ元の世界に帰りたいよね？ 帰してあげる！', 'smile'],
      ['goddess', '……えっと。帰す機能は、あるの。あるんだけど。', 'dodge'],
      ['goddess', 'まだ、テストしてないの。', 'teehee'],
      ['goddess', 'だ、だって！ 使う人がいなかったんだもん！ 半分だけ帰っちゃったらどうしよう！？', 'panic'],
      ['goddess', 'だから、ちゃんと確かめるまで、もうちょっとだけこの世界にいて！', 'point'],
      ['goddess', 'その間に……カードを全部そろえてくれたら、次は「起きる前に」防げる気がするんだ。お願い！', 'explain'],
    ], { stand: true }),
    // ギルドに戻る。クリアしたあとも依頼が出るわけ（デグレ）を、受付が話す
    ...scene(GUILD, [
      ['clerk', 'おかえりなさい！ 世界中から、バグの報告がぴたりと止まりました！'],
      ['clerk', '……と思ったんですけど、直したはずのところに、またときどき湧くんです。'],
      ['goddess', 'デグレ……！', 'panic'],
      ['clerk', 'ふふ。というわけで、依頼はこれからも出しますね。'],
    ], { stand: true }),
  ], name);
}

// ===== 真のエンディング「次の世界の設計書」 =====
const VOID = bg('bg_void.png');

/** 真のエンディング：カードを全部そろえて、次にギルドへ戻ったとき */
export function trueEnding(name: string): EndingStep[] {
  return withName([
    ...scene(GUILD, [['clerk', 'あら？ {name}さん、その本……光っていませんか？']]),
    ...scene(cg('ev_true_book'), [
      ['narration', '最後の1枚がはまった瞬間、本の中のカードがいっせいに光りだした。'],
      ['narration', '光はギルドの天井を抜けて――気づくと、まわりは真っ白だった。'],
    ]),
    // オープニングの白い空間。こんどは飛び込んでこないで、静かに出てくる
    ...scene(VOID, [
      ['goddess', '……来てくれたね。ここ、覚えてる？ 最初にキミと会った場所。', 'smile'],
      ['goddess', 'あのときのワタシ、「ごめーーーん！」って飛びこんできたよね。……忘れて。', 'sly'],
      ['goddess', 'ねえ、{name}。ワタシ、なんでずっとテストを後回しにしてたか、わかる？', 'sincere'],
      ['goddess', 'めんどくさかったのも、ほんと。でもね……こわかったの。', 'sincere'],
      ['goddess', 'テストって、自分の作ったもののダメなところを探すでしょ。探したら、ほんとに見つかっちゃう気がして。', 'sincere'],
      ['goddess', 'だから「あとでいっか」って、見ないふりしてた。', 'sincere'],
      ['goddess', 'でも、キミが集めてくれたカードを見てたら、わかったんだ。', 'sincere'],
      ['goddess', 'テストって、ダメなところ探しだけじゃない。みんながどこでつまずくかを、先に教えてくれる地図なんだね。', 'sincere'],
    ], { stand: true }),
    ...scene(cg('ev_true_design'), [
      ['goddess', '見て！ カードの教えが、ぜんぶ次の世界の設計書に写っていく！', 'joy'],
      ['goddess', '1ページめは、世界の地図じゃないよ。テストの計画！', 'explain'],
      ['goddess', '2ページめは、住む人たちに聞いた「何が欲しい？」のメモ。もう、どこにも渡れない橋は作らないよ。', 'smile'],
      ['goddess', '……だからね、{name}。前に言ったこと、本気だよ。', 'sincere'],
      ['goddess', '次の世界、最初の日からワタシと一緒に作って！ テストの担当として！', 'point'],
    ]),
    {
      kind: 'choice', pic: cg('ev_true_design'), options: [
        { label: 'もちろん', reply: ['ほんと！？ やったーーー！ ……あ、泣いてないよ？ これは光のせい！', 'joy'] },
        { label: 'テストの計画から作るならね', reply: ['まかせて！ ……いや、まかせるのはワタシじゃないか。教えて、テストのプロさん！', 'smug'] },
      ],
    },
    { kind: 'credits' },
    ...scene(cg('ev_true_dayone'), [
      ['goddess', 'ねえ、この計画、ちょっとだけ……テストは、あと……', 'dodge'],
      ['goddess', '……いまやります！ いまやりますってば！', 'panic'],
      ['goddess', '……ふふ。こういうの、ずっとやってみたかったんだ。', 'sincere'],
    ]),
    // 元の世界の朝。女神は声だけ（会話の窓に顔）
    ...scene(cg('ev_true_morning'), [
      ['goddess', '帰す機能、今度はちゃんとテストしたからね！ 全部まるっと帰れたでしょ？', 'smug'],
      ['goddess', '次の世界ができるまで、まだ時間がかかるから。いつでも遊びに来てね！', 'smile'],
      ['narration', '午前6時。テスト結果は、真っ赤なままだ。'],
      ['narration', '……でも、もう「あとでいっか」とは思わない。'],
      ['narration', 'まずは、テストの計画から。'],
    ]),
    { kind: 'fin' },
  ], name);
}

// ===== 奈落の大迷宮の底（50階の奈落の王を倒したあと） =====
/**
 * 奈落の大迷宮を踏破したときのイベント（2026-12-11）。真のエンディングとぶつからないよう「エンディング」とは呼ばない。
 * 奈落は、女神が「あとで直す」と下へ押しこみ続けて積もった深さ（女神も作った覚えがない）
 */
export function abyssEvent(name: string): EndingStep[] {
  const bottom = cg('ev_abyss_bottom');
  return withName([
    ...scene(bottom, [
      ['narration', '奈落の王が崩れ、紫の欠片が光の粒になって消えていく。'],
      ['narration', 'はるか上、縦穴の口から、一すじの光が差しこんでいた。'],
      ['goddess', '{name}ーーー！ ほんとに、ほんとに底まで来ちゃった！', 'joy'],
      ['goddess', 'ていうか、ここどこ!? ワタシ、こんなに深く作った覚え、ぜんぜん無いんだけど！', 'panic'],
      ['goddess', '……たぶん「あとで直す」って下へ押しこんでたら、積もり積もって50階になっちゃったんだね……。', 'dodge'],
      ['goddess', 'でも、キミが1階ずつ確かめてくれたから、こんな底まで光が届いたよ。', 'sincere'],
      ['goddess', '見えないところほど、だれかが確かめなきゃいけないんだね。……ありがとう、{name}。', 'sincere'],
      ['goddess', 'よーし、帰ったら奈落の設計書を書くぞ！ ……ちゃんと、テストの計画から！', 'smug'],
      ['goddess', '……で、帰りの階段、50階ぶんあるんだけど。おんぶしてくれる？', 'teehee'],
    ]),
  ], name);
}

// ===== スタッフロール =====
/** スタッフロールの1欄。big：少し止めて大きく出す（最後の「テスト」の欄） */
export type CreditSection = { head?: string; lines: string[]; big?: boolean };

/** 作った人の名前 */
const MAKER = 'まつ';
const ORIGINAL_AUTHOR = 'このゲームのオリジナル';

/** スタッフロール：出演（人・バグ・ルートコーズ）→ 制作 → 素材 → 問題の元 → テスト（プレイヤーの名前） */
export function staffRoll(name: string): CreditSection[] {
  const sounds = [...Object.values(MUSIC), ...Object.values(SOUNDS)];
  const authors = [...new Set(sounds.map(a => a.author))].filter(a => a !== ORIGINAL_AUTHOR);
  return [
    { head: '出演', lines: ['女神（世界の開発者・反省中）', '受付　ミーナ', '情報屋　クロウ', '船長', '森番'] },
    { head: 'バグの魔物', lines: REGIONS.flatMap(r => r.quests.map(q => q.name)) },
    { head: 'ルートコーズ', lines: [...REGIONS.map(r => r.boss.name), FINAL_BOSS.name] },
    { head: '制作', lines: [`企画・問題・プログラム　${MAKER}`] },
    { head: '絵', lines: ['Codex CLI（OpenAI）', 'Gemini（Google）'] },
    { head: '音楽・効果音', lines: [...authors, ...(sounds.some(a => a.author === ORIGINAL_AUTHOR) ? ['ファンファーレ　このゲームのオリジナル（音色 FluidR3_GM）'] : [])] },
    { head: '問題の元にしたもの', lines: ['JSTQB／ISTQB のシラバス'] },
    { head: 'テスト', lines: [name], big: true },
    { lines: ['Thank you for playing!'] },
  ];
}
