// 闘技場の称号（47個。docs/decisions.md の「闘技場」）。名前は QA の言葉で、字面がかっこいいものにする。
// 期限は付けず、一度取れば無くならない。最終防衛線（総合組の現役の王者）だけ、総合組で優勝を逃すと外れる
import type { ArenaRecord, LeagueId, Outcome } from './arena';
import { ROOT_IDS } from './arena';
import type { GenreId } from './questions';
import { asset, esc } from './html';

/** 札の格：上ほど珍しい（称号の札の絵を替える） */
export type Tier = 'bronze' | 'silver' | 'gold' | 'rainbow';

export type Title = {
  name: string;
  /** 取る条件（一覧に出す。隠しの称号は取るまで「？？？」） */
  how: string;
  tier: Tier;
  /** 取るまで名前も条件も伏せる */
  hidden?: boolean;
  /** 種類（一覧の見出し） */
  group: 'league' | 'guardian' | 'feat' | 'sage' | 'delve' | 'hidden';
  /** 記録（大会のあと）と大会の結果で、取れるか。大会の外で確かめるときは outcome が null。迷宮の称号は迷宮で渡す（arena.ts の grantTitles）ので、ここでは取れない */
  check: (r: ArenaRecord, o: Outcome | null) => boolean;
  /** 数を積み上げる称号の、いまの数と要る数（一覧に「あと N」を出す。隠しの称号には付けない） */
  progress?: (r: ArenaRecord) => [now: number, need: number];
};

/** 数を積み上げる称号：count が need に届いたら取れる */
const counted = (need: number, count: (r: ArenaRecord) => number) => ({
  check: (r: ArenaRecord) => count(r) >= need,
  progress: (r: ArenaRecord): [number, number] => [Math.min(need, count(r)), need],
});

const LEAGUE_NAME: Record<LeagueId, string> = { unit: '単体組', integration: '結合組', system: '総合組' };
const LEAGUE_TIER: Record<LeagueId, Tier> = { unit: 'bronze', integration: 'silver', system: 'gold' };
/** 賢者の称号に付ける分野の名前（8分野と用語） */
const SAGE_NAME: Record<GenreId, string> = {
  basic: '基礎', mgmt: 'マネジメント', design: '分析設計', tech: '非機能', auto: '自動化', agile: 'アジャイル', ai: 'AI', domain: 'ドメイン', terms: '言の葉',
};
const SAGE_HOW: Record<GenreId, string> = {
  basic: 'テストの基礎', mgmt: 'マネジメント', design: '分析・設計', tech: '技術・非機能', auto: '自動化', agile: 'アジャイル', ai: 'AI', domain: '分野別', terms: '用語',
};
/** 賢者の称号に要る、大会でその分野に正解した数（プレイテストで合わせる） */
export const SAGE_NEED = 20;

const placeIn = (league: LeagueId, ok: (o: Outcome) => boolean) => (_: ArenaRecord, o: Outcome | null) => !!o && o.league === league && ok(o);

const leagueTitles = Object.fromEntries((['unit', 'integration', 'system'] as LeagueId[]).flatMap(l => [
  [`${l}-final`, { name: `${LEAGUE_NAME[l]}の精鋭`, how: `${LEAGUE_NAME[l]}で決勝に進む`, tier: LEAGUE_TIER[l], group: 'league', check: placeIn(l, o => o.finalist) }],
  // 双璧は2位以内（優勝で組が上がると、その組の準優勝はもう取れなくなるため。25回目のプレイテスト）。
  // はじめ「次席」（2番目）だったが、優勝でも取れる条件と名前が合わないので「双璧」（並び立つ2人）にした（26回目のプレイテスト）
  [`${l}-second`, { name: `${LEAGUE_NAME[l]}の双璧`, how: `${LEAGUE_NAME[l]}で2位以内に入る`, tier: LEAGUE_TIER[l], group: 'league', check: placeIn(l, o => o.place <= 2) }],
  [`${l}-win`, { name: `${LEAGUE_NAME[l]}の覇者`, how: `${LEAGUE_NAME[l]}で優勝する`, tier: LEAGUE_TIER[l], group: 'league', check: placeIn(l, o => o.place === 1) }],
])) as unknown as Record<`${LeagueId}-${'final' | 'second' | 'win'}`, Title>;

const SAGE_GENRES = Object.keys(SAGE_NAME) as GenreId[];
const sageTitles = Object.fromEntries(SAGE_GENRES.map(g => [
  `sage-${g}`, { name: `${SAGE_NAME[g]}の賢者`, how: `大会で「${SAGE_HOW[g]}」の問題に合わせて${SAGE_NEED}問正解する`, tier: 'silver', group: 'sage', ...counted(SAGE_NEED, r => r.genre[g] ?? 0) },
])) as unknown as Record<`sage-${GenreId}`, Title>;

const won = (o: Outcome | null) => !!o && o.place === 1;
/** 闘技場に出るルートコーズの数（arena.ts の ROOT_IDS。読み込みの順で、ここではまだ ROOT_IDS を数えられないので数で持つ。テストで数を確かめる） */
export const ROOT_COUNT = 10;

const RAW = {
  ...leagueTitles,
  guardian: { name: '最終防衛線', how: '総合組で優勝する（総合組で優勝を逃すと外れる）', tier: 'rainbow', group: 'guardian', check: r => r.champion },
  'first-win': { name: 'ファーストリリース', how: '初めて優勝する', tier: 'bronze', group: 'feat', check: r => r.wins >= 1 },
  // 連覇は「止まらずに動き続ける」系の言葉（3 安定稼働・5 高可用性・10 ゼロダウンタイム）。
  // 5連覇は、はじめ「ファイブナイン」（稼働率99.999%）だったが、5の語呂合わせで意味が合わないので替えた（25回目のプレイテスト）
  streak3: { name: '安定稼働', how: '同じ組で3回続けて優勝する', tier: 'silver', group: 'feat', ...counted(3, r => r.streak) },
  streak5: { name: '高可用性', how: '同じ組で5回続けて優勝する', tier: 'gold', group: 'feat', ...counted(5, r => r.streak) },
  streak10: { name: 'ゼロダウンタイム', how: '同じ組で10回続けて優勝する', tier: 'rainbow', group: 'feat', ...counted(10, r => r.streak) },
  perfect: { name: 'オールグリーン', how: '全問正解で優勝する', tier: 'gold', group: 'feat', check: (_, o) => won(o) && o!.perfect },
  // 予選の4位は、決勝に残れる境目ちょうど。はじめ「ホットフィックス」（緊急の修正）だったが、意味が合わないので替えた
  boundary: { name: '境界値突破', how: '予選を4位（決勝に残れる境目）で通って優勝する', tier: 'silver', group: 'feat', check: (_, o) => won(o) && o!.prelimPlace === 4 },
  'root-all': { name: '根本原因を断つ者', how: 'ルートコーズ10体の一人一人に、同じ大会で順位で上回る（何回かに分けてよい）', tier: 'gold', group: 'feat', ...counted(ROOT_COUNT, r => ROOT_IDS.filter(id => r.beaten.includes(id)).length) },
  entries10: { name: '定期実行', how: '大会に10回出る', tier: 'bronze', group: 'feat', ...counted(10, r => r.entries) },
  entries50: { name: 'デーモン', how: '大会に50回出る', tier: 'silver', group: 'feat', ...counted(50, r => r.entries) },
  entries100: { name: '不滅のデーモン', how: '大会に100回出る', tier: 'gold', group: 'feat', ...counted(100, r => r.entries) },
  'shift-left': { name: 'シフトレフト', how: '正解した人の中でいちばん速かった問題が、合わせて30問になる', tier: 'gold', group: 'feat', ...counted(30, r => r.fastest) },
  // 2026-12-13 に足した（ユーザー）。優勝の数はファーストリリースの続きで、リリースの言葉にそろえる
  e2e: { name: 'エンドツーエンド', how: '予選を1位で通って、決勝も優勝する', tier: 'gold', group: 'feat', check: (_, o) => won(o) && o!.prelimPlace === 1 },
  wins10: { name: 'メジャーリリース', how: '優勝を合わせて10回', tier: 'silver', group: 'feat', ...counted(10, r => r.wins) },
  wins30: { name: 'ロングタームサポート', how: '優勝を合わせて30回', tier: 'gold', group: 'feat', ...counted(30, r => r.wins) },
  'field-test': { name: 'フィールドテスト', how: '本物の転生者に、合わせて10人、順位で上回る', tier: 'silver', group: 'feat', ...counted(10, r => r.ghostWins) },
  'roll-forward': { name: 'ロールフォワード', how: '組が下がったあと、優勝して上の組へ戻る', tier: 'silver', group: 'feat', check: (_, o) => won(o) && o!.comeback },
  'last-commit': { name: 'ラストコミット', how: '決勝の最後の問題でトップを奪って優勝する', tier: 'gold', group: 'feat', check: (_, o) => won(o) && o!.lastCommit },
  ...sageTitles,
  // 賢者の称号ではなく正解した数で数える（9つめの賢者と同じ大会で取れるように）
  'full-coverage': { name: 'フルカバレッジ', how: `9つの分野の賢者を全部そろえる（どの分野も大会で${SAGE_NEED}問正解する）`, tier: 'rainbow', group: 'sage', ...counted(SAGE_GENRES.length, r => SAGE_GENRES.filter(g => (r.genre[g] ?? 0) >= SAGE_NEED).length) },
  // 迷宮の称号（2026-12-11）：10階の迷宮は誓約で難しさを、奈落の大迷宮は深さを競うので、対の名前にする。虹は五十階の覇者に取っておく
  'vow-master': { name: '誓約の覇者', how: '忘れられた地下迷宮を、誓約を5つ立てて踏破する', tier: 'gold', group: 'delve', check: () => false },
  explorer: { name: '探索的テスト', how: '忘れられた地下迷宮を踏破する', tier: 'bronze', group: 'delve', check: () => false },
  // 奈落の大迷宮は10階の迷宮を踏破しないと開かないので、何を目指すかを先に見せず、隠しにする（2026-12-13、ユーザー）
  'abyss-king': { name: '五十階の覇者', how: '奈落の大迷宮を、地下50階まで踏破する', tier: 'rainbow', group: 'hidden', hidden: true, check: () => false },
  'stress-test': { name: 'ストレステスト', how: '奈落の大迷宮で、地下25階まで突破する', tier: 'gold', group: 'hidden', hidden: true, check: () => false },
  mukan: { name: '無冠の帝王', how: '準優勝を5回', tier: 'rainbow', group: 'hidden', hidden: true, check: r => r.runnerUps >= 5 },
  dr: { name: 'ディザスタリカバリ', how: '予選の最初の3問をまちがえてから優勝する', tier: 'rainbow', group: 'hidden', hidden: true, check: (_, o) => won(o) && o!.earlyMiss },
  shinsoku: { name: '神速', how: '全問正解で、しかも全問でいちばん速く正解して優勝する', tier: 'rainbow', group: 'hidden', hidden: true, check: (_, o) => won(o) && o!.perfect && o!.allFastest },
  'bug-hunter': { name: 'バグハンター', how: 'ほかの全員がまちがえた問題に、ただ一人正解する', tier: 'silver', group: 'hidden', hidden: true, check: (_, o) => !!o && o.soleCorrect },
  // オールグリーンと対の、笑える称号
  'all-red': { name: 'オールレッド', how: '予選の問題を全部まちがえる', tier: 'bronze', group: 'hidden', hidden: true, check: (_, o) => !!o && o.allMiss },
  // 隠しランク SS の試験に受かると渡す（examView。大会では取れない）。名前を見て SS と分かるように「SS級」を付ける（2026-12-12、ユーザー）
  'ss-oracle': { name: 'SS級テストオラクル', how: 'SSランクの昇格試験に合格する', tier: 'rainbow', group: 'hidden', hidden: true, check: () => false },
} satisfies Record<string, Title>;

export type TitleId = keyof typeof RAW;
export const TITLES: Record<TitleId, Title> = RAW;
export const TITLE_IDS = Object.keys(TITLES) as TitleId[];
export const titleOf = (id: TitleId): Title => TITLES[id];

/** 一覧の見出しと並び */
export const TITLE_GROUPS: { group: Title['group']; label: string }[] = [
  { group: 'league', label: '組と順位' },
  { group: 'guardian', label: '現役の王者' },
  { group: 'feat', label: 'やりとげたこと' },
  { group: 'sage', label: '分野' },
  { group: 'delve', label: '迷宮' },
  { group: 'hidden', label: '隠し' },
];

/** 大会のあとの記録と結果で、まだ持っていない称号のうち取れたもの */
export function newTitles(r: ArenaRecord, o: Outcome | null): TitleId[] {
  return TITLE_IDS.filter(id => !r.titles.includes(id) && TITLES[id].check(r, o));
}

/**
 * 同じ大会で取った称号のうち、知らせるもの：同じ組の「精鋭・双璧・覇者」がいくつも取れたら、いちばん上の1つだけ。
 * 下の称号も持ち物には入るが、結果の画面・実況・共有の絵では並べない（初優勝で4〜6個まとめて出て、ありがたみが薄かった。26回目のプレイテスト）
 */
export function notable(earned: TitleId[]): TitleId[] {
  const rank = { final: 0, second: 1, win: 2 } as const;
  return earned.filter(id => {
    const m = /^(unit|integration|system)-(final|second|win)$/.exec(id);
    if (!m) return true;
    const [, league, step] = m;
    return !earned.some(o => {
      const n = /^(unit|integration|system)-(final|second|win)$/.exec(o);
      return n && n[1] === league && rank[n[2] as keyof typeof rank] > rank[step as keyof typeof rank];
    });
  });
}

const TIER_RANK: Record<Tier, number> = { rainbow: 0, gold: 1, silver: 2, bronze: 3 };
/** 共有の絵に載せる順：珍しい札（虹 → 金 → 銀 → 銅）から。同じ格なら取った順（共有の絵で虹の称号が「ほか N個」に隠れていた。26回目） */
export const showcase = (ids: TitleId[]): TitleId[] => [...ids].sort((a, b) => TIER_RANK[TITLES[a].tier] - TIER_RANK[TITLES[b].tier]);

/** 称号の札の絵（格ごと） */
export const PLATES: Record<Tier, string> = { bronze: 'arena/plate_bronze.webp', silver: 'arena/plate_silver.webp', gold: 'arena/plate_gold.webp', rainbow: 'arena/plate_rainbow.webp' };
/** 称号の札（絵の上に名前の字を重ねる。闘技場の画面と、迷宮で称号を取ったときの知らせで使う） */
export const plate = (id: TitleId, cls = '') => {
  const t = TITLES[id];
  // 字の数（--len）で字の大きさを決め、長い名前（「ディザスタリカバリ」など）も札の中に収める
  // 札の絵は CSS の変数で渡すので、絶対の URL にする（相対のままだと、ビルドした版では CSS ファイルの場所から数えられて、絵が出ない）
  return `<span class="a-plate t-${t.tier} ${cls}" style="--plate: url('${new URL(asset(PLATES[t.tier]), document.baseURI).href}'); --len: ${[...t.name].length}"><span>${esc(t.name)}</span></span>`;
};

/** その称号を名乗れるか（持っている称号だけ） */
export const wearable = (r: ArenaRecord, id: TitleId): boolean => r.titles.includes(id);
