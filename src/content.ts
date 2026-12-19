// 地域（＝ジャンル）・クエスト・ボスのデータ。名前や強さは仮
import type { GenreId } from './questions';
import { DEFAULT_CONFIG, type BattleConfig, type BossRule } from './battle';
import type { GoddessLine, Mood } from './goddess';

export type Quest = {
  id: string;
  /** 一覧に出す名前（「◯◯する「口ぐせ」」の形） */
  name: string;
  /** 戦闘のメッセージに出す敵の呼び名 */
  enemy: string;
  stars: 1 | 2 | 3 | 4;
  note: string;
  /** 不正解のときに敵が言うセリフ */
  taunts: string[];
  /** 名前に合った問題のID。戦闘ではこれを先に出す */
  focus: string[];
  /** 出す問題をしぼるときの、問題IDの頭（どのシラバスか）。無ければ地域の問題の全部から出す */
  sources?: string[];
};

export type Region = {
  genre: GenreId;
  label: string;
  place: string;
  /** 出題のもとにしたシラバス */
  src: string;
  /** 難しさの目安：入門＝Foundation、中級＝Foundation の専門分野、上級＝Advanced Level、用語＝言の葉の書庫（全シラバスの用語） */
  level: '入門' | '中級' | '上級' | '用語';
  /** 世界地図の上の位置（%） */
  x: number;
  y: number;
  /** 戦闘の背景の絵（地域ごとに1枚） */
  bg: string;
  quests: Quest[];
  /** line・mood：戦う前に女神が話すことと、そのときの表情 */
  boss: Quest & { line: string; mood: Mood; rule: BossRule };
};

/** 風車の村（アジャイル）の★1〜2の敵に出す問題：CTFL-AT（agile- と at- の問題） */
const AGILE_INTRO = ['agile-', 'at-'];

const q = (genre: GenreId, n: number, name: string, enemy: string, stars: Quest['stars'], note: string, taunts: string[], focus: string[]): Quest => ({
  id: `${genre}-${n}`, name, enemy, stars, note, taunts, focus,
});
/** rule：名前に合わせた、そのボスだけのルール（戦う前に女神が教える）。[line, mood]：戦う前に女神が打ち明ける、自分のやらかし（台詞と表情） */
const boss = (genre: GenreId, name: string, rule: BossRule, note: string, [line, mood]: GoddessLine, taunts: string[], focus: string[]) => ({
  id: `${genre}-boss`, name: `ルートコーズの「${name}」`, enemy: `ルートコーズの「${name}」`, stars: 4 as const, rule, note, line, mood, taunts, focus,
});

/** 地下迷宮と世界の中心（最後のルートコーズ）の戦闘の背景 */
export const DUNGEON_BG = 'bg_dungeon.webp';
/**
 * 地下迷宮の場所ごとの背景（部屋の画面と、その部屋の1問勝負・迷宮の主の戦い）。
 * どこも通路の絵のままだと、休憩所に入っても休憩所に見えなかった（プレイして見た感想）
 */
export const DUNGEON_PLACE_BG = {
  gate: 'bg_dungeon_gate.webp',
  rest: 'bg_dungeon_rest.webp',
  shop: 'bg_dungeon_shop.webp',
  chest: 'bg_dungeon_chest.webp',
  event: 'bg_dungeon_event.webp',
  genre: 'bg_dungeon_genre.webp',
  lord: 'bg_dungeon_lord.webp',
} as const;
/** 奈落の大迷宮（10階の迷宮を踏破すると開く、50階の別の場所）の通路と、場所ごとの背景。どれも新しく描いた（場所を分けた意味が薄れないように） */
export const ABYSS_BG = 'bg_abyss.webp';
export const ABYSS_PLACE_BG: Record<keyof typeof DUNGEON_PLACE_BG, string> = {
  gate: 'bg_abyss_gate.webp',
  rest: 'bg_abyss_rest.webp',
  shop: 'bg_abyss_shop.webp',
  chest: 'bg_abyss_chest.webp',
  event: 'bg_abyss_event.webp',
  genre: 'bg_abyss_genre.webp',
  lord: 'bg_abyss_lord.webp',
};
/** 潜る場所：名前・通路の背景・場所ごとの背景・扉の絵のフォルダ（10階の迷宮か、奈落の大迷宮か） */
export type DelvePlace = { name: string; bg: string; at: Record<keyof typeof DUNGEON_PLACE_BG, string>; doors: string };
export const DUNGEON_PLACE: DelvePlace = { name: '忘れられた地下迷宮', bg: DUNGEON_BG, at: DUNGEON_PLACE_BG, doors: 'dungeon' };
export const ABYSS_PLACE: DelvePlace = { name: '奈落の大迷宮', bg: ABYSS_BG, at: ABYSS_PLACE_BG, doors: 'abyss' };
export const delvePlace = (d: { abyss?: boolean }): DelvePlace => (d.abyss ? ABYSS_PLACE : DUNGEON_PLACE);
export const FINAL_BG = 'bg_world_center.webp';

export const REGIONS: Region[] = [
  {
    genre: 'basic', level: '入門', label: 'テストの基礎', place: 'はじまりの草原', src: 'CTFL', x: 25, y: 19, bg: 'bg_field.png',
    quests: [
      q('basic', 1, '言い張る「仕様です」', '仕様です', 1, '何を報告しても「仕様です」と言い張るバグ。', ['仕様です！', 'それ、仕様です！'], ['fl-3']),
      q('basic', 2, '消える「再現しません」', '再現しません', 1, '報告すると姿を消し、だれも再現できないバグ。', ['再現しません！', 'こちらでは起きません！'], ['fl-5', 'fl-4']),
      q('basic', 3, '増える「ついでに直しました」', 'ついでに直しました', 2, '頼まれていない修正で、新しいバグを産むバグ。', ['ついでに直しました！', '確認テスト？ いりません！'], ['fl-8', 'fl-9']),
      q('basic', 4, '隠れる「手元では動きます」', '手元では動きます', 2, '開発者の端末でだけ、おとなしくしているバグ。', ['手元では動きます！', 'ローカルでは動きます！'], ['fl-7']),
    ],
    boss: boss('basic', '確認したつもり', 'revive', '「見たはず」「動いたはず」から生まれたルートコーズ。', ['あっ、それ……ワタシが最初に書いたコードから生まれた子かも……！', 'dodge'], ['確認しました！ たぶん！', '動いたはずです！'], ['fl-8', 'fl-13', 'fl-15']),
  },
  {
    genre: 'mgmt', level: '上級', label: 'マネジメント', place: '王都の城塞', src: 'CTAL-TM ほか', x: 50, y: 10, bg: 'bg_mgmt.webp',
    quests: [
      q('mgmt', 1, 'ズレる「見積りは気合いです」', '見積りは気合いです', 1, '根拠のない見積りで、計画をずらしていくバグ。', ['気合いで間に合います！'], ['tm-7']),
      q('mgmt', 2, '燃える「たぶん大丈夫です」', 'たぶん大丈夫です', 2, 'リスクを見ないまま、プロジェクトに火をつけるバグ。', ['たぶん大丈夫です！'], ['mgmt-1', 'tm-1', 'mgmt-3']),
      q('mgmt', 3, '黙る「順調です」', '順調です', 2, '進み具合を数字で見せず、「順調」とだけ言うバグ。', ['順調です！ 数字はありません！'], ['mgmt-2']),
      q('mgmt', 4, '終わらない「あと少しです」', 'あと少しです', 3, '「進捗90%」が3週間続いているバグ。', ['あと少しです！', '90%です！ ずっと！'], ['mgmt-4']),
    ],
    boss: boss('mgmt', '計画は頭の中', 'hidden', 'テスト計画を書かず、全部を頭の中に置いたルートコーズ。', ['計画書？ ……ワタシの頭の中にはあったんだけどなぁ。', 'teehee'], ['計画は頭の中です！'], ['mgmt-2', 'mgmt-4']),
  },
  {
    genre: 'design', level: '上級', label: '分析・設計', place: '賢者の塔', src: 'CTAL-TA ほか', x: 73, y: 13, bg: 'bg_design.webp',
    quests: [
      q('design', 1, 'すり抜ける「境界はだいたいで」', '境界はだいたいで', 1, '境界の値をだいたいで決めて、すき間をすり抜けるバグ。', ['だいたいで大丈夫！'], ['design-1', 'design-3']),
      q('design', 2, '抜け落ちる「その組み合わせは想定外」', 'その組み合わせは想定外', 2, '試していない条件の組み合わせに住みつくバグ。', ['想定外です！'], ['design-2', 'ta-5']),
      q('design', 3, '迷わせる「状態は気分次第」', '状態は気分次第', 2, 'ありえない状態遷移で、画面を迷子にするバグ。', ['今日はこっちの状態です！'], ['design-4']),
      q('design', 4, 'あふれる「全部テストします」', '全部テストします', 3, '全部試そうとして、時間切れを起こすバグ。', ['全部テストします！ 時間はありません！'], ['ta-2', 'ta-3']),
    ],
    boss: boss('design', 'テストベースはどこ', 'blind', '何を元にテストするかを決めずに生まれたルートコーズ。', ['仕様書？ えーっと、たしかこの辺に……。', 'dodge'], ['テストベース？ 知りません！'], ['ta-1', 'ta-7']),
  },
  {
    genre: 'tech', level: '上級', label: '技術・非機能', place: '火の山の鍛冶場', src: 'CTAL-TTA ほか', x: 82, y: 38, bg: 'bg_tech.webp',
    quests: [
      q('tech', 1, '重くなる「本番だけ遅いです」', '本番だけ遅いです', 1, '試験環境ではおとなしく、本番で重くなるバグ。', ['本番だけ遅いです！'], ['tech-1', 'tech-3', 'pt-3']),
      q('tech', 2, '漏れる「メモリは無限です」', 'メモリは無限です', 2, '少しずつメモリを食べ続けるバグ。', ['メモリは無限です！'], ['tech-2', 'tta-5']),
      q('tech', 3, 'くずれる「同時アクセスは想定外」', '同時アクセスは想定外', 2, '人が集まると一気にくずれるバグ。', ['ひとりずつ来てください！'], ['pt-1', 'pt-4']),
      q('tech', 4, 'しのびこむ「入力チェックはフロントで」', '入力チェックはフロントで', 3, 'すき間からしのびこむ、セキュリティのバグ。', ['フロントで止めてます！'], ['tta-3']),
    ],
    boss: boss('tech', '性能はリリース後に', 'hurry', '非機能のテストを後回しにして生まれたルートコーズ。', ['重い世界でごめんね〜。性能テスト、やってなかったの。', 'teehee'], ['性能はリリース後に見ます！'], ['pt-2', 'pt-1']),
  },
  {
    genre: 'auto', level: '上級', label: '自動化', place: '歯車の町', src: 'CTAL-TAE ほか', x: 76, y: 64, bg: 'bg_auto.webp',
    quests: [
      q('auto', 1, 'こわれる「画面が変わったので全滅です」', '画面が変わったので全滅です', 1, '画面が少し変わるだけで、テストを全部こわすバグ。', ['全滅です！'], ['tae-3', 'tae-4']),
      q('auto', 2, 'ゆらぐ「たまに落ちます」', 'たまに落ちます', 2, '同じテストなのに、たまに落ちるバグ。', ['たまに落ちます！'], ['tae-6']),
      q('auto', 3, 'さびつく「だれも保守していません」', 'だれも保守していません', 2, '作ったきり放っておかれ、さびついたテストのバグ。', ['保守？ だれがやるんです？'], ['tae-5', 'tae-2']),
      q('auto', 4, 'ひとりじめ「手順はあの人しか知りません」', '手順はあの人しか知りません', 3, '手順を一人だけが知っている、属人化のバグ。', ['あの人に聞いてください！'], ['auto-4', 'auto-3']),
    ],
    boss: boss('auto', '自動化すれば全部解決', 'regen', '目的を決めずに自動化を始めて生まれたルートコーズ。', ['自動化って魔法じゃないんだね……ワタシ知らなかった。', 'teehee'], ['自動化すれば全部解決です！'], ['auto-2', 'tae-1', 'tas-4']),
  },
  {
    genre: 'agile', level: '中級', label: 'アジャイル', place: '風車の村', src: 'CTFL-AT ほか', x: 50, y: 70, bg: 'bg_agile.webp',
    quests: [
      // ★1〜2の3体は、初級の CTFL-AT の問題だけ。上級の CTAL-ATT と、大規模アジャイルのリーダー向けの CT-ATLaS は★3の敵とボスから
      { ...q('agile', 1, 'ふくらむ「ついでにこれも」', 'ついでにこれも', 1, 'スプリントの途中で、やることを増やしていくバグ。', ['ついでにこれも！'], ['agile-4', 'at-2']), sources: AGILE_INTRO },
      { ...q('agile', 2, 'まぼろし「完了の定義？」', '完了の定義？', 2, '何をもって完了かが決まっていないバグ。', ['完了です！ たぶん！'], ['at-4', 'agile-4']), sources: AGILE_INTRO },
      { ...q('agile', 3, '後回し「テストは次のスプリントで」', 'テストは次のスプリントで', 2, 'テストを次へ次へと送り続けるバグ。', ['次のスプリントで！'], ['agile-3', 'agile-1']), sources: AGILE_INTRO },
      q('agile', 4, 'すれちがう「それは開発の仕事です」', 'それは開発の仕事です', 3, 'チームの中で品質を押しつけ合うバグ。', ['それはQAの仕事です！'], ['at-5', 'at-1']),
    ],
    boss: boss('agile', 'ベロシティを上げろ', 'velocity', 'ベロシティを目標にして、チームを急かし続けて生まれたルートコーズ。', ['ワタシも「もっと速く！」って、みんなを急かしちゃったこと……あるかも。', 'teehee'], ['ベロシティを上げろ！', 'もっと速く！'], ['at-18', 'at-22']),
  },
  {
    genre: 'ai', level: '中級', label: 'AI', place: '水晶の森', src: 'CT-AI ほか', x: 20, y: 64, bg: 'bg_ai.webp',
    quests: [
      q('ai', 1, '言い切る「自信満々のでたらめ」', '自信満々のでたらめ', 1, 'もっともらしい作り話を、自信満々に言うバグ。', ['まちがいありません！（ちがう）'], ['ai-1']),
      q('ai', 2, 'かたよる「学習データのクセ」', '学習データのクセ', 2, 'かたよったデータで、かたよった判断をするバグ。', ['データがそう言ってます！'], ['ai-4', 'cai-2']),
      q('ai', 3, 'ゆれる「毎回ちがう答え」', '毎回ちがう答え', 2, '同じ質問に毎回ちがう答えを返すバグ。', ['さっきとはちがいます！'], ['ai-2', 'ai-3']),
      q('ai', 4, 'のっとる「前の指示は忘れて」', '前の指示は忘れて', 3, '入力の中にひそんだ指示で、AIをのっとるバグ。', ['前の指示は忘れてください！'], ['genai-3', 'genai-2']),
    ],
    boss: boss('ai', 'AIが言うなら正しい', 'liar', 'AIの出力を確かめずに使って生まれたルートコーズ。', ['AIに書かせたコード、そのまま入れちゃった……かも。', 'dodge'], ['AIが言うなら正しいです！'], ['cai-5', 'ai-1']),
  },
  {
    genre: 'domain', level: '中級', label: '分野別', place: '港町', src: 'モバイル ほか', x: 15, y: 33, bg: 'bg_domain.webp',
    quests: [
      q('domain', 1, 'とぎれる「圏外になると固まります」', '圏外になると固まります', 1, '電波がとぎれると、そのまま固まるバグ。', ['圏外です！ 固まります！'], ['mat-3']),
      q('domain', 2, 'ちらばる「その端末は持っていません」', 'その端末は持っていません', 2, '試していない端末でだけ暴れるバグ。', ['その端末は知りません！'], ['domain-4', 'mat-2']),
      q('domain', 3, 'ぶつかる「着信が来ると消えます」', '着信が来ると消えます', 2, '割り込みが来ると、入力を消してしまうバグ。', ['電話です！ 消えます！'], ['domain-1']),
      q('domain', 4, 'しずむ「安全規格はあとで読みます」', '安全規格はあとで読みます', 3, '安全の決まりを読まずに作られたバグ。', ['規格はあとで読みます！'], ['domain-2', 'aut-2']),
    ],
    boss: boss('domain', '実機は使っていません', 'armor', 'エミュレーターだけで済ませて生まれたルートコーズ。', ['実機……ワタシの世界にも端末はいっぱいあるのにね。', 'teehee'], ['実機は使っていません！'], ['mat-2', 'mat-3']),
  },
  {
    // 全シラバスの章の頭のキーワードを集めた書庫。棚（分野）は、同じ分野の地域が開くと増える
    genre: 'terms', level: '用語', label: '用語', place: '言の葉の書庫', src: '全シラバスの章のキーワード', x: 63, y: 54, bg: 'bg_library.png',
    quests: [
      q('terms', 1, 'まぜる「エラーもバグも同じです」', 'エラーもバグも同じです', 1, '誤り・欠陥・故障を、ぜんぶ同じ言葉で呼ぶバグ。', ['エラーもバグも同じです！', '故障？ バグのことです！'], ['term-basic-4', 'term-basic-30', 'term-basic-3']),
      q('terms', 2, 'ごまかす「略語は雰囲気で読みます」', '略語は雰囲気で読みます', 2, '略語の元の言葉を知らないまま、雰囲気で使うバグ。', ['雰囲気で読みます！', '略語は略語です！'], ['term-agile-15', 'term-agile-17', 'term-agile-16']),
      q('terms', 3, 'すれちがう「うちでは別の意味です」', 'うちでは別の意味です', 2, '同じ言葉をチームごとに別の意味で使い、話をすれちがわせるバグ。', ['うちでは別の意味です！'], ['term-basic-2', 'term-agile-23', 'term-basic-18']),
      q('terms', 4, '積もる「用語集はあとで作ります」', '用語集はあとで作ります', 3, '用語集を後回しにして、あいまいな言葉を積もらせるバグ。', ['用語集はあとで作ります！'], ['term-basic-14', 'term-basic-9']),
    ],
    boss: boss('terms', '言葉がそろっていない', 'echo', '同じものを人ごとにちがう名前で呼び続けて生まれたルートコーズ。', ['ワタシ、同じものを日によってちがう名前で呼んでた……。', 'teehee'], ['言葉がそろっていません！', 'それ、何て呼びます？'], ['term-basic-12', 'term-basic-55', 'term-agile-8']),
  },
];

/** 最後のルートコーズ（言の葉の書庫の用語を除く、全部のジャンルから出題） */
export const FINAL_BOSS = {
  id: 'final-boss', name: 'ルートコーズの「テストはあとでいっか」', enemy: 'ルートコーズの「テストはあとでいっか」', stars: 4 as const,
  rule: 'enrage' as BossRule,
  note: '世界を作った初日、女神がつぶやいたひとことから生まれた、すべてのバグの大元。',
  line: 'こ、これ……世界を作った初日の、ワタシの「テストはあとでいっか」……！',
  mood: 'panic' as Mood,
  taunts: ['テストはあとでいっか！', 'リリースしちゃえ！'],
};

/**
 * 最後のルートコーズの第2形態（2026-12-09）：第1形態を倒すと本当の姿で起き上がり、1問ごとに地域のルートコーズの技（ルール）を順に使う。
 * はじまりの草原の「一度だけ起き上がる」は、起き上がること自体がそれなので使わない。起き上がるときに、プレイヤーは少し回復する。
 * 34回目のプレイテストで「ラスボスが軽い」（全問正解に近い人は5問で倒し、HPは半分残った）。試算（正答率75%の遊び手）では、
 * 1戦だけ HP140 で勝率29%、第1形態80・第2形態120・回復50・攻撃40で23%。正答率が高い人は5.6問から7.5問になる
 */
export const FINAL_PHASE2 = {
  art: 'final-boss2',
  hp: 120, heal: 50, attack: 40,
  // 攻めると、正解しても反撃がさらに2倍（ふつうの4倍）。36回目のプレイテストで、全問正解で攻め続けると第2形態が3問で終わり「消化試合」と言われた。
  // はじめは1問で減らせるHPを30までにしたが、攻めても速くならず痛いだけになった（37回目）ので外した。
  // 試算では、全問正解で攻め続ける人は 7.5問・いちばん減ったHP 53、予告を見て身構えるのときだけ攻める人は 8.8問・64。ふつうの人の勝率は 21→14%
  attackCounter: 2,
  // 地域の順に使うが、「まちがえると回復」を先頭にする。地域の順のままだと1問目がいつも「予告が見えない」で、
  // 本当の姿の説明で「予告を見て」と言った直後なのに予告もダメージの数字も出なかった（39回目のプレイテスト）
  rules: ((rules: BossRule[]) => ['regen' as BossRule, ...rules.filter(rule => rule !== 'regen')])(REGIONS.map(r => r.boss.rule).filter(rule => rule !== 'revive')),
  /** ルール → その技を持つ地域のルートコーズの名前（「計画は頭の中」）。戦闘の札に出す */
  from: Object.fromEntries(REGIONS.filter(r => r.boss.rule !== 'revive').map(r => [r.boss.rule, r.boss.name.replace(/^ルートコーズの「(.+)」$/, '$1')])) as Partial<Record<BossRule, string>>,
};

export const regionOf = (genre: GenreId) => REGIONS.find(r => r.genre === genre)!;

// ===== 戦闘の強さ（仮の値） =====
/** まちがえたときに受けるダメージ。入門はやさしく、上級ほど痛い（慣れた人にも「帰るか進むか」を迷わせる） */
const ATTACK: Record<Region['level'], { quest: number; boss: number }> = {
  入門: { quest: 10, boss: 15 },
  // 言の葉の書庫ははじめから挑めるので、入門と同じ強さ
  用語: { quest: 10, boss: 15 },
  中級: { quest: 14, boss: 20 },
  上級: { quest: 18, boss: 25 },
};

/**
 * 敵の★（画面に「難しさ」として出し、出す問題の難しさを決める）。地域の級と何体目か（stage は0から、stages はボスを含む数）で決める。
 * 上の級の地域ほど★が多い（2026-12-13、ideas.md の B6。前はどの地域も ★1・2・2・3、ボス★4 で、級によらなかった）。
 * 敵のHP・勝ったときのボーナス・賞金は、クエストの stars（強さ）のまま
 */
const DIFFICULTY_STARS: Record<Region['level'], readonly number[]> = {
  入門: [1, 1, 2, 2, 3],
  中級: [2, 2, 3, 3, 4],
  上級: [3, 3, 4, 4, 4],
  用語: [2, 2, 3, 3, 4],
};
export function difficultyStars(level: Region['level'], stage: number, stages: number): number {
  const row = DIFFICULTY_STARS[level];
  return stage >= stages - 1 ? row[row.length - 1] : row[Math.min(stage, row.length - 2)];
}

/** クエストは★が多いほど敵のHPが多い。ボスはさらに硬く、攻撃も痛い。勝ったときのボーナスも上がる */
export function battleConfigFor(kind: 'quest' | 'boss' | 'final', stars: number = 1, level: Region['level'] = '入門'): BattleConfig {
  // どの敵も次の行動を予告する。ボスのルールは、戦うときにボスのデータから足す
  if (kind === 'final') {
    const { hp, heal, attack, rules, attackCounter } = FINAL_PHASE2;
    // 言い負かす一問をまちがえても戻らない（負けると最初からなので、勝つ直前に2割取り上げない。63回目のプレイテスト）
    return { ...DEFAULT_CONFIG, intents: true, enemyMaxHp: 80, enemyAttack: 30, clearBonus: 300, phase2: { hp, heal, attack, rules, attackCounter }, finisherRegain: 0 };
  }
  // 地域のクエストとボスは連戦でHPが回復しない（最後のルートコーズは満タンから1戦だけ）
  if (kind === 'boss') return { ...DEFAULT_CONFIG, intents: true, enemyMaxHp: 90, enemyAttack: ATTACK[level].boss, clearBonus: 100 };
  return { ...DEFAULT_CONFIG, intents: true, enemyMaxHp: 30 + stars * 10, enemyAttack: ATTACK[level].quest, clearBonus: 20 + stars * 10 };
}
