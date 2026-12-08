// 闘技場の称号（33個。docs/decisions.md の「闘技場」）。名前は QA の言葉で、字面がかっこいいものにする。
// 期限は付けず、一度取れば無くならない。最終防衛線（総合組の現役の王者）だけ、総合組で優勝を逃すと外れる
import type { ArenaRecord, LeagueId, Outcome } from './arena';
import { ROOT_IDS } from './arena';
import type { GenreId } from './questions';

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
  group: 'league' | 'guardian' | 'feat' | 'sage' | 'hidden';
  /** 記録（大会のあと）と大会の結果で、取れるか。大会の外で確かめるときは outcome が null */
  check: (r: ArenaRecord, o: Outcome | null) => boolean;
};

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
  [`${l}-second`, { name: `${LEAGUE_NAME[l]}の次席`, how: `${LEAGUE_NAME[l]}で準優勝する`, tier: LEAGUE_TIER[l], group: 'league', check: placeIn(l, o => o.place === 2) }],
  [`${l}-win`, { name: `${LEAGUE_NAME[l]}の覇者`, how: `${LEAGUE_NAME[l]}で優勝する`, tier: LEAGUE_TIER[l], group: 'league', check: placeIn(l, o => o.place === 1) }],
])) as unknown as Record<`${LeagueId}-${'final' | 'second' | 'win'}`, Title>;

const sageTitles = Object.fromEntries((Object.keys(SAGE_NAME) as GenreId[]).map(g => [
  `sage-${g}`, { name: `${SAGE_NAME[g]}の賢者`, how: `大会で「${SAGE_HOW[g]}」の問題に合わせて${SAGE_NEED}問正解する`, tier: 'silver', group: 'sage', check: (r: ArenaRecord) => (r.genre[g] ?? 0) >= SAGE_NEED },
])) as unknown as Record<`sage-${GenreId}`, Title>;

const won = (o: Outcome | null) => !!o && o.place === 1;

const RAW = {
  ...leagueTitles,
  guardian: { name: '最終防衛線', how: '総合組で優勝する（総合組で優勝を逃すと外れる）', tier: 'rainbow', group: 'guardian', check: r => r.champion },
  'first-win': { name: 'ファーストリリース', how: '初めて優勝する', tier: 'bronze', group: 'feat', check: r => r.wins >= 1 },
  streak3: { name: '安定稼働', how: '3回続けて優勝する（組は問わない）', tier: 'silver', group: 'feat', check: r => r.streak >= 3 },
  streak5: { name: 'ファイブナイン', how: '5回続けて優勝する（組は問わない）', tier: 'gold', group: 'feat', check: r => r.streak >= 5 },
  streak10: { name: 'ゼロダウンタイム', how: '10回続けて優勝する（組は問わない）', tier: 'rainbow', group: 'feat', check: r => r.streak >= 10 },
  perfect: { name: 'オールグリーン', how: '全問正解で優勝する', tier: 'gold', group: 'feat', check: (_, o) => won(o) && o!.perfect },
  hotfix: { name: 'ホットフィックス', how: '予選を4位で通って優勝する', tier: 'silver', group: 'feat', check: (_, o) => won(o) && o!.prelimPlace === 4 },
  'root-all': { name: '根本原因を断つ者', how: 'ルートコーズ10体の一人一人に、同じ大会で順位で上回る（何回かに分けてよい）', tier: 'gold', group: 'feat', check: r => ROOT_IDS.every(id => r.beaten.includes(id)) },
  entries10: { name: '定期実行', how: '大会に10回出る', tier: 'bronze', group: 'feat', check: r => r.entries >= 10 },
  entries50: { name: 'デーモン', how: '大会に50回出る', tier: 'silver', group: 'feat', check: r => r.entries >= 50 },
  entries100: { name: '不滅のデーモン', how: '大会に100回出る', tier: 'gold', group: 'feat', check: r => r.entries >= 100 },
  'shift-left': { name: 'シフトレフト', how: '正解した人の中でいちばん速かった問題が、合わせて30問になる', tier: 'gold', group: 'feat', check: r => r.fastest >= 30 },
  ...sageTitles,
  mukan: { name: '無冠の帝王', how: '準優勝を5回', tier: 'rainbow', group: 'hidden', hidden: true, check: r => r.runnerUps >= 5 },
  dr: { name: 'ディザスタリカバリ', how: '予選の最初の3問をまちがえてから優勝する', tier: 'rainbow', group: 'hidden', hidden: true, check: (_, o) => won(o) && o!.earlyMiss },
  shinsoku: { name: '神速', how: '全問正解で、しかも全問でいちばん速く正解して優勝する', tier: 'rainbow', group: 'hidden', hidden: true, check: (_, o) => won(o) && o!.perfect && o!.allFastest },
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
  { group: 'hidden', label: '隠し' },
];

/** 大会のあとの記録と結果で、まだ持っていない称号のうち取れたもの */
export function newTitles(r: ArenaRecord, o: Outcome | null): TitleId[] {
  return TITLE_IDS.filter(id => !r.titles.includes(id) && TITLES[id].check(r, o));
}

/** その称号を名乗れるか（持っている称号だけ） */
export const wearable = (r: ArenaRecord, id: TitleId): boolean => r.titles.includes(id);
