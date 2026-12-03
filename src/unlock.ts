// 地域の開き方・特別依頼（特殊クエスト）・古い地図
// ランクで開く地域は「その難しさに挑んでいいか」、アイテムで開く場所は「寄り道を見つけたごほうび」
import type { GenreId, QuizQuestion } from './questions';
import { RANKS, START_REGIONS, type KeyId, type Rank, type Save } from './progress';
import { REGIONS } from './content';
import { questionsFor } from './pool';
import { SYLLABUS_LOS } from './syllabus-los';

/** ランクで開く地域と、開くランク */
const RANK_OPEN: Partial<Record<GenreId, Rank>> = { design: 'D', mgmt: 'D', tech: 'C', auto: 'C' };
/** アイテムで開く地域 */
const KEY_OPEN: Partial<Record<GenreId, KeyId>> = { domain: 'ticket', ai: 'crystal' };

/** 前の記録で、その地域を遊んでいたか（決まりができる前の記録では、開いたままにする） */
const played = (s: Save, genre: GenreId) => s.bosses.includes(genre) || s.clearedQuests.some(id => id.startsWith(`${genre}-`));

export function regionOpen(s: Save, genre: GenreId): boolean {
  if (START_REGIONS.includes(genre) || played(s, genre)) return true;
  const rank = RANK_OPEN[genre];
  if (rank) return RANKS.indexOf(s.rank) >= RANKS.indexOf(rank);
  const key = KEY_OPEN[genre];
  return !!key && s.keys.includes(key);
}

/** 閉じた地域に出す、開き方の手がかり */
export function regionHint(genre: GenreId): string {
  const rank = RANK_OPEN[genre];
  if (rank) return `${rank}ランクになると開く`;
  if (genre === 'domain') return '港町へは船でしか行けないらしい。船長が人を探しているとか……';
  if (genre === 'ai') return '水晶の森の門には鍵がかかっている。森番が腕の立つ人を待っているらしい';
  return 'はじめから開いている';
}

// ===== 特別依頼 =====
export type Special = {
  key: Exclude<KeyId, 'map'>;
  /** 行き先の地域（問題はこの地域のジャンルから出す） */
  genre: GenreId;
  /** もらえるアイテムの名前 */
  item: string;
  /** 依頼主と依頼の名前 */
  giver: string;
  title: string;
  enemy: string;
  note: string;
  taunts: string[];
  /** 受付嬢が知らせるときのひと言 */
  line: string;
  /** 依頼が出るきっかけ（どれか1つを満たせば出る） */
  trigger: string;
  ready: (s: Save) => boolean;
};

const allQuests = (s: Save, genre: GenreId) => REGIONS.find(r => r.genre === genre)!.quests.every(q => s.clearedQuests.includes(q.id));

export const SPECIALS: Special[] = [
  {
    key: 'ticket', genre: 'domain', item: '船の切符', giver: '港町の船長', title: '船長の依頼',
    enemy: '積み荷にまぎれた「着いてから確かめます」',
    note: '港町へ向かう船の積み荷に、バグがまぎれこんだ。退治してくれたら、船に乗せてやろう。',
    taunts: ['着いてから確かめます！', '積み荷は数えません！'],
    line: '港町の船長さんから、特別な依頼が届いています。片づけたら、港町へ渡る船に乗せてくれるそうですよ。',
    trigger: '草原か風車の村のクエストを4つとも達成する',
    ready: s => allQuests(s, 'basic') || allQuests(s, 'agile'),
  },
  {
    key: 'crystal', genre: 'ai', item: '水晶の鍵', giver: '水晶の森の森番', title: '森番の依頼',
    enemy: '水晶をくもらせる「なんとなく学習させました」',
    note: '森の入口の水晶が、バグのせいでくもってしまった。晴らしてくれたら、門の鍵を渡そう。',
    taunts: ['なんとなく学習させました！', 'データは見ていません！'],
    line: '水晶の森の森番さんから、特別な依頼です。腕の立つ人にだけ、森の門の鍵を預けたいそうですよ。',
    trigger: 'どこかのボスを1体倒すか、指名手配バグを3体討伐する',
    ready: s => s.bosses.length > 0 || s.tally.hunts >= 3,
  },
];

/** いま掲示板に貼られている特別依頼（きっかけを満たし、まだアイテムを持っていないもの） */
export const specialsOpen = (s: Save): Special[] => SPECIALS.filter(x => !s.keys.includes(x.key) && x.ready(s));

const EASY = new Set(SYLLABUS_LOS.flatMap(x => x.los).filter(lo => lo.k === 'K1' || lo.k === 'K2').flatMap(lo => lo.questions));
/** 特別依頼の問題：行き先の地域の、K1・K2の学習目標の問題（次の地域の下見を兼ねる） */
export const specialQuestions = (genre: GenreId): QuizQuestion[] => questionsFor(genre).filter(q => EASY.has(q.id));

/** 特別依頼に勝った：アイテムをもらう（行き先の地域が開く）。開いたことは勝った画面で伝えるので、知らせずみにする */
export function winSpecial(s: Save, key: KeyId): Save {
  if (s.keys.includes(key)) return s;
  const genre = SPECIALS.find(x => x.key === key)?.genre;
  const notified = genre && !s.notified.includes(genre) ? [...s.notified, genre] : s.notified;
  return { ...s, keys: [...s.keys, key], notified };
}

// ===== 古い地図（地下迷宮） =====
export const MAP_PRICE = 300;
export const dungeonOpen = (s: Save) => s.keys.includes('map');
/** 交換所で古い地図を買う。賞金が足りないか、もう持っていれば null */
export function buyMap(s: Save): Save | null {
  if (dungeonOpen(s) || s.money < MAP_PRICE) return null;
  return { ...s, money: s.money - MAP_PRICE, keys: [...s.keys, 'map'] };
}

// ===== 開いたことの知らせ =====
export type News = { id: string; text: string };

/** まだ知らせていない「開いた」こと（地域・特別依頼・地下迷宮）を取り出し、知らせずみにする */
export function takeNews(s: Save): { save: Save; news: News[] } {
  const all: News[] = [
    ...REGIONS.filter(r => regionOpen(s, r.genre)).map(r => ({ id: r.genre, text: `${r.place}への道が開いた！` })),
    ...specialsOpen(s).map(x => ({ id: `special:${x.key}`, text: `特別依頼「${x.title}」が掲示板に貼られた！` })),
    ...(dungeonOpen(s) ? [{ id: 'dungeon', text: '忘れられた地下迷宮への道が開いた！' }] : []),
  ];
  const news = all.filter(n => !s.notified.includes(n.id));
  return news.length ? { save: { ...s, notified: [...s.notified, ...news.map(n => n.id)] }, news } : { save: s, news };
}
