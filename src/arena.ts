// 闘技場：交換所で招待状を買うと開く、8人の大会（docs/decisions.md の「闘技場」）。
// 予選8問で上位4人が残り、決勝6問で優勝が決まる。全員が全問に答え、点は正解で50〜100（速いほど高い）。
// 相手はNPC（ギルド名簿の転生者と、更生して出場してきたルートコーズ）。記録の置き場があれば、本物の転生者のゴーストも座る。答えは大会の乱数の種で決まり、読み込み直しても変わらない
import type { GenreId, QuizQuestion } from './questions';
import { ALL_QUESTIONS, freshOrder, questionOf as findQuestion, type Seen } from './pool';
import { difficulty, type Difficulty } from './difficulty';
import { formOf, type Form } from './forms';
import { DEFAULT_CONFIG, GRACE_RATIO, readSeconds, thinkSeconds } from './battle';
import type { Rank } from './progress';
import { newTitles, TITLES, type TitleId } from './arenaTitles';
import type { GhostData, Known } from './shared/record';
import { seededRng, shuffle } from './shared/rng';
import { ABBREVIATIONS } from './abbr';
import { ARENA_ONLY_QUESTIONS, type ArenaOnlyQuestion } from './variants';

// ===== 組 =====
export type LeagueId = 'unit' | 'integration' | 'system';
export const LEAGUE_IDS: LeagueId[] = ['unit', 'integration', 'system'];

/** 席の数・予選と決勝の問題数・決勝に進む人数・決勝の点の倍率 */
export const SEATS = 8;
export const PRELIM_QUESTIONS = 8;
export const FINAL_QUESTIONS = 6;
export const FINALISTS = 4;
export const FINAL_MULTIPLIER = 1.5;
/** 決勝の点の上限（全問を0秒で正解したとき）。組ごとの最高点を確かめるのに使う */
export const FINAL_MAX = FINAL_QUESTIONS * Math.floor(100 * FINAL_MULTIPLIER);
/** 2回続けて予選で落ちたら、1つ下の組へ */
export const DEMOTE_OUTS = 2;
/** 上がったばかりの組で、予選落ちを数えない大会の数（31回目のプレイテストのあと） */
export const DEMOTE_GRACE = 2;
/**
 * 入口に出す降格の知らせ：上がったばかりの組の猶予の残りと、次に予選で落ちると下がること。言うことが無ければ null
 * （猶予が画面に出ず、あと何回で下がるかも分からなかった。32回目のプレイテスト）
 */
export function demoteNote(r: ArenaRecord): string | null {
  const lower = step(r.league, -1);
  if (lower === r.league) return null;
  if (r.leagueEntries < DEMOTE_GRACE) {
    const left = DEMOTE_GRACE - r.leagueEntries;
    return left === DEMOTE_GRACE ? `この組の最初の${left}回は、予選で落ちても組は下がりません` : `あと${left}回は、予選で落ちても組は下がりません`;
  }
  if (r.outs >= DEMOTE_OUTS - 1) return `次も予選で落ちると${LEAGUES[lower].name}へ下がります。決勝に進めば大丈夫！`;
  return null;
}
/** 自分の席の ID */
export const PLAYER = 'you';

type League = {
  name: string;
  /**
   * 挑戦料（G）。連戦1周（ボスまで約17問で200〜260G）で、総合組に1〜2回挑める額にする。
   * はじめは 100・200・300 で、総合組1回ぶんを稼ぐのに連戦17〜29問かかり「稼ぎに行かされる」と言われた（25回目のプレイテスト）
   */
  fee: number;
  /** 組の紋章の絵 */
  emblem: string;
  /** 出す答え方。単体組は4択と○×だけ（QMA も下の組は形式を絞る） */
  forms: Form[];
  /** 14問のうち、難しい・ふつうの問題の数（残りは易しい） */
  mix: { hard: number; normal: number };
  /** 座る相手の候補。ここから7人 */
  seats: string[];
};

// ===== 相手 =====
export type Contestant = {
  id: string;
  name: string;
  /** npc：ギルド名簿の転生者 ／ root：更生して出場してきたルートコーズ ／ ghost：本物の転生者のゴースト */
  kind: 'npc' | 'root' | 'ghost';
  /** ギルドのランク（ルートコーズは無し） */
  rank?: Rank;
  /** 席に出す顔の絵 */
  face: string;
  /** ふつうの問題を正解する見込み */
  accuracy: number;
  /** 正解するときに答えるまでの時間（制限時間に対する割合の平均） */
  speed: number;
  /** 答える時間のぶれ（0 なら毎回同じ。機械のように答える相手） */
  jitter: number;
  /** 得意な分野（正解しやすい） */
  fav: GenreId[];
  /** 苦手な分野（まちがえやすい） */
  weak?: GenreId[];
  /** 入場のときに実況が言う、ひとことの紹介 */
  intro: string;
  /** ゴーストが名乗っている称号 */
  wearing?: string | null;
};

/** 席に出す短い呼び名（スマホの縦持ちでは席が狭く、長い名前は「品質…」のように切れて誰か分からないため） */
export const SHORT_NAMES: Record<string, string> = {
  npc_rin: 'りん', npc_decision: '姫', npc_ota: '大田', npc_usako: 'ウサコ', npc_regre: 'リグレ', npc_kyun: 'きゅん', npc_boundary: '境界値',
  npc_explorer: '旅人', npc_nanashi: '名無し', npc_pairwise: 'ペア', npc_sa_ojisan: '静的', npc_ponzu: 'ぽんず', npc_mikan: 'みかん',
  npc_hajimete: 'はじめ', npc_yakin: '夜勤', npc_checklist: 'チェック', npc_logyomi: 'ログ', npc_minarai: '見習い', npc_tenseitate: '転生',
  npc_hiyoko: 'ひよこ', root_basic: 'つもり', root_mgmt: '頭の中', root_design: 'ベース', root_tech: '性能', root_auto: '自動化',
  root_agile: '上げろ', root_ai: 'AI', root_domain: '実機', root_terms: '言葉', final: 'あとで',
};

/** 難しさごとの、正解の見込みの上げ下げ */
const DIFF_ADJ: Record<Difficulty, number> = { easy: 0.12, normal: 0, hard: -0.18 };
/** 並べ替え・組み合わせは手間がかかるので、少し正解しにくく、遅い */
const HEAVY_FORMS: Form[] = ['order', 'match'];
const FAV_BONUS = 0.14;
const WEAK_MINUS = 0.2;

const npc = (id: string, name: string, rank: Rank, accuracy: number, speed: number, fav: GenreId[], intro: string, extra: Partial<Contestant> = {}): Contestant =>
  ({ id, name, kind: 'npc', rank, face: `arena/${id}.webp`, accuracy, speed, jitter: 0.6, fav, intro, ...extra });
const root = (id: string, name: string, accuracy: number, speed: number, fav: GenreId[], intro: string, extra: Partial<Contestant> = {}): Contestant =>
  ({ id, name, kind: 'root', face: `arena/${id}.webp`, accuracy, speed, jitter: 0.5, fav, intro, ...extra });

/**
 * 相手の一覧。強さは名簿のランクと並びに合わせる（A がいちばん強い）。総合組の相手は、更生して出場してきたルートコーズ10体と名簿の上位。
 * ルートコーズの性格は答え方に出す（例：「性能はリリース後に」は答えるのが速いがまちがいが多い）
 */
export const CONTESTANTS: Contestant[] = [
  npc('npc_rin', 'りん', 'A', 0.85, 0.31, ['mgmt', 'basic'], 'ギルド随一の実力者！ 静かに全部当ててくるぞ！'),
  npc('npc_decision', 'デシジョン姫', 'A', 0.83, 0.32, ['design'], '判定表の女王！ 条件の組み合わせなら任せなさい！'),
  npc('npc_ota', '大田', 'B', 0.74, 0.38, ['auto', 'tech'], '「自動化」Tシャツがトレードマーク！ 3回やった作業は、もうスクリプトに！'),
  npc('npc_usako', 'ウサコ', 'B', 0.72, 0.35, ['agile'], 'スマホ片手に身軽な挑戦者！ アジャイルの速さで駆け抜ける！'),
  npc('npc_regre', 'リグレ職人', 'B', 0.73, 0.4, ['auto'], '回帰テストの職人！ 同じ手は二度と食わない！'),
  npc('npc_kyun', 'きゅん', 'C', 0.68, 0.4, ['ai'], '手帳を抱えたスーツ姿の新人さん！ 元気いっぱい、AIの問題が大好き！'),
  npc('npc_boundary', '境界値マニア', 'D', 0.66, 0.42, ['design'], '境界の手前と向こうを、ものさしで測る男！'),
  npc('npc_explorer', '探索の旅人', 'D', 0.64, 0.4, ['basic', 'agile'], '台本なしで道を切り開く、探索的テストの旅人！'),
  npc('npc_nanashi', '名無しの転生者', 'D', 0.65, 0.38, ['terms'], '名を明かさぬ謎の転生者！ 正体は……？'),
  npc('npc_pairwise', 'ペアワイズ', 'D', 0.63, 0.4, ['design'], '組み合わせを半分にする、二色の魔術師！'),
  npc('npc_sa_ojisan', '静的解析おじさん', 'D', 0.62, 0.46, ['tech'], '動かす前に読み切る！ 虫眼鏡のおじさん！'),
  npc('npc_ponzu', 'ぽんず', 'E', 0.56, 0.5, ['agile'], 'のんびり屋さん！ でも気づいたら答えてる！'),
  npc('npc_mikan', 'みかん', 'E', 0.55, 0.44, ['basic'], '元気が取り柄！ 勢いで押し切れるか！？'),
  npc('npc_hajimete', 'はじめてのQA', 'E', 0.54, 0.52, ['basic'], 'チェックリストを抱えて、初めての大舞台！'),
  npc('npc_yakin', '夜勤のQA', 'E', 0.56, 0.5, ['tech'], '徹夜明けでもテストは止めない！ コーヒー片手に参戦！'),
  npc('npc_checklist', 'チェックリスト係', 'E', 0.55, 0.48, ['mgmt'], '抜け漏れゼロ！ 一つずつ確実に消していく！'),
  npc('npc_logyomi', 'ログ読み', 'F', 0.5, 0.52, ['tech', 'auto'], 'ログの行間まで読む男！ 答えはログに書いてある！'),
  npc('npc_minarai', '見習いテスター', 'F', 0.47, 0.5, ['basic'], '木の盾ひとつで挑む、期待の見習い！'),
  npc('npc_tenseitate', '転生したて', 'F', 0.46, 0.55, ['basic'], 'ネクタイのまま来ちゃった！ 異世界一年生！'),
  npc('npc_hiyoko', 'ひよこ', 'F', 0.44, 0.53, ['terms'], 'ちいさな体に大きな夢！ ぴよぴよ参戦！'),
  root('root_basic', '確認したつもり', 0.78, 0.29, ['basic'], '「確認しました！」……本当に？ 自信だけは満点のルートコーズ！', { jitter: 0.3 }),
  root('root_mgmt', '計画は頭の中', 0.82, 0.4, ['mgmt'], '計画は全部頭の中！ 答えも頭の中から出てくるか！？'),
  root('root_design', 'テストベースはどこ', 0.79, 0.35, ['design'], 'テストベースを探して三千里！ 分析・設計で勝負だ！', { weak: ['basic'] }),
  root('root_tech', '性能はリリース後に', 0.68, 0.2, ['tech'], '速さだけなら世界一！ ……正確さはリリース後に！', { jitter: 0.3 }),
  root('root_auto', '自動化すれば全部解決', 0.8, 0.34, ['auto'], '毎回きっかり同じ速さ！ 機械仕掛けのルートコーズ！', { jitter: 0 }),
  root('root_agile', 'ベロシティを上げろ', 0.78, 0.35, ['agile'], 'もっと速く！ 自分の答えより、相手をせかすのが得意！', { weak: ['mgmt'] }),
  root('root_ai', 'AIが言うなら正しい', 0.74, 0.23, ['ai'], 'AIの答えを即コピペ！ その答え、確かめた！？'),
  root('root_domain', '実機は使っていません', 0.79, 0.36, ['domain'], 'エミュレーターで鍛えた反射神経！ 実機の問題は苦手！？'),
  root('root_terms', '言葉がそろっていない', 0.8, 0.34, ['terms'], '同じものを別の名前で呼ぶ男！ 用語の問題なら負けない！'),
  root('final', 'テストはあとでいっか', 0.9, 0.26, ['basic', 'mgmt', 'design', 'tech', 'auto', 'agile', 'ai', 'domain', 'terms'], 'すべてのバグの大元！ 最強のルートコーズが、闘技場に降臨！'),
];
export const ROOT_IDS = CONTESTANTS.filter(c => c.kind === 'root').map(c => c.id);
const BY_ID = new Map(CONTESTANTS.map(c => [c.id, c] as const));
/** 座ったゴーストの席（ID に大会の種を入れるので、大会どうしでまざらない） */
const GHOST_BY_ID = new Map<string, Contestant>();
export const contestant = (id: string): Contestant => BY_ID.get(id) ?? GHOST_BY_ID.get(id)!;
/**
 * 席に出す短い呼び名。ゴーストは4文字までならそのまま、長ければ頭の3文字に「…」
 * （4文字で切ると「テストの」「境界の番」のように、切れたことが分からなかった）
 */
export function shortName(id: string): string {
  if (SHORT_NAMES[id]) return SHORT_NAMES[id];
  return clip(contestant(id).name, 3);
}

const clip = (name: string, n: number) => {
  const chars = [...name];
  return chars.length <= n + 1 ? chars.join('') : `${chars.slice(0, n).join('')}…`;
};

/**
 * 同じ大会の席の短い呼び名。呼び名が同じか、ゴーストの「…」の前がほかの人の呼び名と同じなら、そのゴーストの名前を1字ずつ長くする
 * （「リグレ」（リグレ職人）と「リグレ…」（ゴーストのリグレッション屋）が見分けられなかった。32回目のプレイテスト）
 */
export function seatShortNames(ids: string[]): Record<string, string> {
  // 自分の席は「あなた」
  const out: Record<string, string> = Object.fromEntries(ids.map(id => [id, id === PLAYER ? 'あなた' : shortName(id)]));
  const stem = (s: string) => s.replace(/…$/, '');
  for (const id of ids) {
    if (id === PLAYER || contestant(id).kind !== 'ghost') continue;
    const name = contestant(id).name;
    for (let n = 4; n <= [...name].length; n++) {
      const mine = stem(out[id]);
      if (!ids.some(o => o !== id && stem(out[o]) === mine)) break;
      out[id] = clip(name, n);
    }
  }
  return out;
}

export const LEAGUES: Record<LeagueId, League> = {
  unit: {
    name: '単体組', fee: 50, emblem: 'league_unit.webp', forms: ['ox', 'choice'], mix: { hard: 0, normal: 6 },
    seats: ['npc_pairwise', 'npc_sa_ojisan', 'npc_ponzu', 'npc_mikan', 'npc_hajimete', 'npc_yakin', 'npc_checklist', 'npc_logyomi', 'npc_minarai', 'npc_tenseitate', 'npc_hiyoko'],
  },
  integration: {
    name: '結合組', fee: 100, emblem: 'league_integration.webp', forms: ['ox', 'choice', 'calc', 'multi'], mix: { hard: 3, normal: 8 },
    seats: ['npc_ota', 'npc_usako', 'npc_regre', 'npc_kyun', 'npc_boundary', 'npc_explorer', 'npc_nanashi', 'npc_pairwise', 'npc_sa_ojisan'],
  },
  system: {
    name: '総合組', fee: 150, emblem: 'league_system.webp', forms: ['ox', 'choice', 'calc', 'multi', 'order', 'match'], mix: { hard: 7, normal: 6 },
    seats: [...ROOT_IDS, 'npc_rin', 'npc_decision', 'npc_ota', 'npc_usako', 'npc_regre'],
  },
};

/** 分野の名前（入場の紹介・賢者の称号） */
export const GENRE_LABEL: Record<GenreId, string> = {
  basic: 'テストの基礎', mgmt: 'マネジメント', design: '分析・設計', tech: '技術・非機能', auto: '自動化',
  agile: 'アジャイル', ai: 'AI', domain: '分野別', terms: '用語',
};

// ===== 乱数（大会の種から決める） =====
/** 文字列から32ビットの数を作る（FNV-1a） */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// ===== 問題と点 =====
/** 大会に出した問題を ID から引く（大会の問題は ALL_QUESTIONS と闘技場だけの問題から選び、どちらも引けるので、必ずある） */
export const questionOf = (id: string): QuizQuestion => findQuestion(id)!;

/** 制限時間（秒）。戦闘と同じ決め方（読む時間＋考える時間の1.5倍） */
export const limitOf = (q: QuizQuestion): number => Math.ceil(Math.ceil(readSeconds(q) + thinkSeconds(q, DEFAULT_CONFIG)) * GRACE_RATIO);

/** 1問の答え。elapsed は答えるまでの秒数（時間切れなら制限時間） */
export type Mark = { correct: boolean; elapsed: number; timedOut?: boolean };

/** 1問の点：正解で 100×(1−答えるまでの時間÷制限時間÷2) を切り捨て（50〜100）。まちがい・時間切れは0。決勝は1.5倍 */
export function scoreOf(m: Mark, limit: number, final: boolean): number {
  if (!m.correct) return 0;
  const base = 100 * (1 - Math.min(1, Math.max(0, m.elapsed / limit)) / 2);
  return Math.floor(final ? base * FINAL_MULTIPLIER : base);
}

/** 相手が1問に答える：分野・難しさ・答え方で正解の見込みを上げ下げし、答える時間を決める */
export function npcAnswer(c: Contestant, q: QuizQuestion, limit: number, rng: () => number): Mark {
  const form = formOf(q);
  const heavy = HEAVY_FORMS.includes(form);
  let p = c.accuracy + DIFF_ADJ[difficulty(q.id)] - (heavy ? 0.05 : 0);
  if (c.fav.includes(q.genre)) p += FAV_BONUS;
  if (c.weak?.includes(q.genre)) p -= WEAK_MINUS;
  p = Math.min(0.98, Math.max(0.05, p));
  const correct = rng() < p;
  // 答える時間：平均のまわりでぶらす。難しい・手間のかかる問題は遅く、まちがえるときは迷って遅い
  let f = c.speed * (1 + c.jitter * (rng() - 0.5)) + (difficulty(q.id) === 'hard' ? 0.06 : 0) + (heavy ? 0.08 : 0);
  if (!correct) {
    f += 0.12;
    // まちがえるときの3割は、決めきれずに時間切れ
    if (rng() < 0.3) return { correct: false, elapsed: limit, timedOut: true };
  }
  const elapsed = Math.round(Math.min(0.97, Math.max(0.06, f)) * limit * 10) / 10;
  return { correct, elapsed };
}

// ===== 大会 =====
export type Tournament = {
  /** 乱数の種。席・問題・相手の答えはここから決まる */
  seed: number;
  league: LeagueId;
  /** 8つの席（自分は PLAYER） */
  seats: string[];
  /** 予選8問と決勝6問の問題の ID */
  questions: string[];
  /** 自分の答え（答えた順） */
  player: Mark[];
  /** いま出している問題（何問目か）。答えたら外す。読み込み直したときに、出ていた問題を時間切れにするため */
  asking?: number;
  /** 座った本物の転生者のゴースト（席の ID → 記録）。答えはここから決めるので、読み込み直しても置き場に取り直さない */
  ghosts?: Record<string, GhostData>;
};

/**
 * 読み込み直したあと：問題が出ているあいだに読み込み直していたら、その問題は時間切れ（0点）にする。
 * 速さが点になる闘技場で、問題を見てから読み込み直し、考えてから時計ゼロで答え直せないように（25回目のプレイテスト）
 */
export function afterReload(t: Tournament): Tournament {
  const { asking, ...rest } = t;
  if (asking === undefined) return t;
  if (asking !== t.player.length) return rest;
  const limit = limitOf(questionOf(t.questions[asking]));
  return { ...rest, player: [...t.player, { correct: false, elapsed: limit, timedOut: true }] };
}

// ===== 同じ大会に入れない、近すぎる問題 =====
/** 出典のシラバスと節の番号（「CTAL-ATT」と「3.1.1」）。節の番号が無ければ null */
const sectionOf = (source: string): { book: string; num: string } | null => {
  const m = /^(.*?)\s(\d+(?:\.\d+)+)\s/.exec(source);
  return m ? { book: m[1], num: m[2] } : null;
};
/** 同じシラバスで、同じ節か、片方がもう片方の中の節（8.3 と 8.3.2）か */
const sameSection = (a: { book: string; num: string } | null, b: { book: string; num: string } | null) =>
  !!a && !!b && a.book === b.book && (a.num === b.num || a.num.startsWith(`${b.num}.`) || b.num.startsWith(`${a.num}.`) || siblings(a.num, b.num));
/**
 * 3段以上の節で、親が同じ（CT-MBT 3.1.1 と 3.1.3）。同じ話題を別の向きから問うことが多い
 * （予選の 3.1.3 の解説が、決勝の 3.1.1 の選択肢を説明していた。33回目のプレイテスト）
 */
const siblings = (a: string, b: string) => {
  const x = a.split('.'), y = b.split('.');
  return x.length >= 3 && y.length >= 3 && x.slice(0, -1).join('.') === y.slice(0, -1).join('.');
};
/** 略語 ↔ 正式名（「BDD」と「振る舞い駆動開発」を同じ言葉として比べる） */
const ABBR_OF = new Map(Object.entries(ABBREVIATIONS).map(([abbr, full]) => [full, abbr] as const));
/**
 * 正解の言葉（括弧の補足を除き、3字以上のもの）と、その別の呼び方（括弧の中の略語・略語の一覧の略語と正式名）。
 * ○×・並べ替え・組み合わせは比べない
 */
function answerWords(q: QuizQuestion): string[] {
  const picked = q.type === 'choice' ? [q.choices[q.answer]] : q.type === 'multi' ? q.answers.map(i => q.choices[i]) : [];
  const out = new Set<string>();
  for (const raw of picked) {
    const w = (raw ?? '').replace(/[（(][^）)]*[）)]/g, '').trim();
    const inner = [...(raw ?? '').matchAll(/[（(]([^）)]*)[）)]/g)].map(m => m[1].trim());
    for (const x of [w, ...inner, ABBR_OF.get(w), ABBREVIATIONS[w]]) if (x && [...x].length >= 3) out.add(x);
  }
  return [...out];
}
/** 問題文の話題になる言葉：漢字3字以上・カタカナ4字以上・英字2字以上のひと続き */
const TOPIC_RE = /[一-龠々]{3,}|[ァ-ヴー]{4,}|[A-Za-z][A-Za-z0-9]+/g;
const topicTerms = (q: QuizQuestion) => new Set(q.text.match(TOPIC_RE) ?? []);
/** 珍しい言葉とみなす、問題文に出てくる問題の数の上限 */
const RARE_TOPIC = 5;
let topicCount: Map<string, number> | null = null;
/** 言葉ごとに、問題文に出てくる問題の数（全部の問題で数える。はじめて使うときに1回だけ） */
const topicDf = () => {
  if (!topicCount) {
    topicCount = new Map();
    for (const q of ALL_QUESTIONS) for (const w of topicTerms(q)) topicCount.set(w, (topicCount.get(w) ?? 0) + 1);
  }
  return topicCount;
};
const RELATED_CACHE = new WeakMap<QuizQuestion, { section: ReturnType<typeof sectionOf>; words: string[]; hay: string; topics: string[] }>();
const relatedInfo = (q: QuizQuestion) => {
  let v = RELATED_CACHE.get(q);
  if (!v) {
    const df = topicDf();
    const topics = [...topicTerms(q)].filter(w => (df.get(w) ?? 0) <= RARE_TOPIC);
    RELATED_CACHE.set(q, (v = { section: sectionOf(q.source), words: answerWords(q), hay: `${q.text} ${q.explain}`, topics }));
  }
  return v;
};
/** 用語集を出典にした問題の出典の頭（「ISTQB用語集 v4.8.2 スタブ（stub）」） */
const GLOSSARY_BOOK = 'ISTQB用語集';
/** 出典のシラバス（「ゲームテスト（CT-GaMe）v1.0.1」）。節の番号の前まで。用語集の問題は、まとめて1冊の「ISTQB用語集」 */
export const bookOf = (source: string) => (source.startsWith(GLOSSARY_BOOK) ? GLOSSARY_BOOK : /^(.*?)\s\d/.exec(source)?.[1] ?? source);
/** 1つの大会に入れる、同じシラバスの問題の数の上限（総合組で CT-AI が4問まとまった。32回目のプレイテスト） */
const PER_BOOK = 2;
/**
 * 同じ大会に入れない、近すぎる問題か：片方の正解の言葉が、もう片方の問題文か解説に出てくる・同じ出典の節から出ている。
 * 前の問題の解説が後の問題の答えになり、大会の公平さと緊張が下がっていた（30回目のプレイテスト：解説の「実機と同じランタイム環境」と
 * 答えのエミュレーター、解説で説明した契約テストが答えの問題、同じ CTAL-ATT 3.1.1 の2問）
 */
export function related(a: QuizQuestion, b: QuizQuestion): boolean {
  const x = relatedInfo(a), y = relatedInfo(b);
  // 同じ節か、親と子の節（CTEL-TM 8.3 と 8.3.2 が同じ大会に入った。31回目）
  if (sameSection(x.section, y.section)) return true;
  // 正解が同じ（「振る舞い駆動開発」の2問。前の解説は略語の BDD で書いてあり、言葉が合わずにすり抜けた。31回目）
  if (x.words.some(w => y.words.includes(w))) return true;
  if (x.words.some(w => y.hay.includes(w)) || y.words.some(w => x.hay.includes(w))) return true;
  // シラバスがちがっても、問題文が同じ珍しい言葉を話題にしている（「国際化」の2問で、予選の解説から決勝の誤答が外せた。32回目）
  return x.topics.some(w => y.topics.includes(w));
}
/** 誤答の言葉（括弧の補足を除いたものと、括弧の中の略語。3字以上）。○×・並べ替え・組み合わせは比べない */
function wrongWords(q: QuizQuestion): string[][] {
  const wrong = q.type === 'choice' && q.choices[0] !== '○' ? q.choices.filter((_, i) => i !== q.answer)
    : q.type === 'multi' ? q.choices.filter((_, i) => !q.answers.includes(i)) : [];
  return wrong.map(raw => {
    const inner = [...raw.matchAll(/[（(]([^）)]*)[）)]/g)].map(m => m[1].trim());
    return [raw.replace(/[（(][^）)]*[）)]/g, '').trim(), ...inner].filter(w => [...w].length >= 3);
  });
}
/** a の問題文か解説が、b の誤答を2つ以上言っている（先に a が出ると、b が二択以下になる） */
const tellsWrongs = (a: QuizQuestion, b: QuizQuestion) => {
  const hay = relatedInfo(a).hay;
  return wrongWords(b).filter(ws => ws.some(w => hay.includes(w))).length >= 2;
};
/**
 * 闘技場の大会で、同じ大会に入れない組：近すぎる問題（related）に加えて、
 * 闘技場だけの問題の、もとの問題・同じもとから作った問題・同じ group（言い分けの問題どうし）・apart に書いた相手と、
 * 片方の問題文か解説がもう片方の誤答を2つ以上言っている組（用語集の問題のレビューで多かった。2026-12-12）
 */
export function tooClose(a: QuizQuestion, b: QuizQuestion): boolean {
  if (related(a, b)) return true;
  const x = a as ArenaOnlyQuestion, y = b as ArenaOnlyQuestion;
  if (x.base === b.id || y.base === a.id || (!!x.base && x.base === y.base)) return true;
  if (x.group && x.group === y.group) return true;
  if (x.apart?.includes(b.id) || y.apart?.includes(a.id)) return true;
  return tellsWrongs(a, b) || tellsWrongs(b, a);
}
/** list から、選んだものと近すぎない問題を n 問まで足す */
function pickApart(list: QuizQuestion[], n: number, chosen: QuizQuestion[]): QuizQuestion[] {
  const out: QuizQuestion[] = [];
  for (const q of list) {
    if (out.length >= n) break;
    if (chosen.includes(q) || out.includes(q)) continue;
    const picked = [...chosen, ...out];
    if (picked.some(c => tooClose(c, q))) continue;
    if (picked.filter(c => bookOf(c.source) === bookOf(q.source)).length >= PER_BOOK) continue;
    out.push(q);
  }
  return out;
}

/**
 * 大会を組む：組の候補から相手を7人選び、問題を14問選ぶ。問題は言の葉の書庫の用語も入れた全部のジャンルから、
 * 組の答え方と難しさで選び、まだ答えていない問題を先にする。allow は出してよい問題（まだ開いていない答え方を除く）
 */
export function startTournament(league: LeagueId, seed: number, seen: Seen, allow: (q: QuizQuestion) => boolean = () => true): Tournament {
  const rng = seededRng(seed);
  const L = LEAGUES[league];
  const others = shuffle(L.seats, rng).slice(0, SEATS - 1);
  // 自分の席は、並びのどこかに入れる（毎回左端だと、席の並びが同じに見える）
  const at = Math.floor(rng() * SEATS);
  const seats = [...others.slice(0, at), PLAYER, ...others.slice(at)];
  const total = PRELIM_QUESTIONS + FINAL_QUESTIONS;
  // 闘技場だけの問題（src/variants）も候補に入れる。まだ答えていない問題を先に出すので、本編を答え尽くした人にも新しい問題が出る
  const pool = [...ALL_QUESTIONS, ...ARENA_ONLY_QUESTIONS].filter(q => L.forms.includes(formOf(q)) && allow(q) && (L.mix.hard > 0 || difficulty(q.id) !== 'hard'));
  const order = freshOrder(pool, seen, rng);
  const of = (d: Difficulty) => order.filter(q => difficulty(q.id) === d);
  // 近すぎる問題（片方の解説や問題文がもう片方の答えになる・同じ出典の節）は同じ大会に入れない
  const hard = pickApart(of('hard'), L.mix.hard, []);
  const normal = pickApart(of('normal'), L.mix.normal, hard);
  let chosen = [...hard, ...normal];
  chosen = [...chosen, ...pickApart(order, total - chosen.length, chosen)];
  // 近すぎない問題で埋まらなければ（まずないが）、近い問題でも出す順に足す
  if (chosen.length < total) chosen = [...chosen, ...order.filter(q => !chosen.includes(q)).slice(0, total - chosen.length)];
  // 難しい問題が決勝に寄るよう、予選は易しい順、決勝は残りを混ぜる
  const rank = (q: QuizQuestion) => ({ easy: 0, normal: 1, hard: 2 })[difficulty(q.id)];
  const sorted = [...chosen].sort((a, b) => rank(a) - rank(b));
  const prelim = shuffle(sorted.slice(0, PRELIM_QUESTIONS), rng);
  const final = shuffle(sorted.slice(PRELIM_QUESTIONS), rng);
  return { seed, league, seats, questions: [...prelim, ...final].map(q => q.id), player: [] };
}

/** 席の、i 問目の答え（自分はまだ答えていなければ undefined） */
export function markOf(t: Tournament, seat: string, i: number): Mark | undefined {
  if (seat === PLAYER) return t.player[i];
  const q = questionOf(t.questions[i]);
  const rng = seededRng(hash(`${t.seed}:${seat}:${i}`));
  const g = t.ghosts?.[seat];
  if (g) return ghostAnswer(g, q, g.known[i] ?? null, limitOf(q), rng);
  return npcAnswer(contestant(seat), q, limitOf(q), rng);
}

// ===== 本物の転生者のゴースト（docs/backend.md） =====
/** ゴーストに渡す席の数。残りの席は NPC（全部をゴーストにすると、総合組でルートコーズが席に出ず「根本原因を断つ者」が取れなくなるため） */
export const GHOST_SEATS = 4;
/**
 * ゴーストの席の顔：自分の紋章を青白い記録の写しにした絵。盾の中の図柄と色味を変えた8種類
 * （1種類だけだったころは、ゴースト同士を名前の頭の3文字でしか見分けられなかった。29回目のプレイテスト）
 */
export const GHOST_FACES = Array.from({ length: 8 }, (_, i) => `arena/ghost_${i + 1}.webp`);

/**
 * 名前から決まる顔の番号（同じ人は、どの大会でも同じ顔）。FNV-1a に murmur3 の最後のかき混ぜを足して、8種類にばらけさせる
 * （31 倍して足すだけの計算は、8で割った余りが字の交互の和でしか決まらず、12人のうち6人が同じ番号になった。30回目）
 */
function faceIndex(name: string): number {
  let h = 0x811c9dc5;
  for (const ch of name) h = Math.imul(h ^ ch.codePointAt(0)!, 0x01000193);
  // murmur3 の最後のかき混ぜ。8種類は上の3ビットで選ぶ（掛け算でかき混ぜた数は、上の桁ほどよく混ざる）
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return Math.floor(((h >>> 0) / 2 ** 32) * GHOST_FACES.length);
}

/**
 * 大会のゴーストの顔。名前で決まる顔が重なったら、空いている次の顔にする。
 * 重なりは名前の順で解く（席の順で解いていたので、同じ4人でも座る順で顔が入れ替わった。30回目）
 */
export function ghostFaces(names: string[]): string[] {
  const used = new Set<number>();
  const faces: string[] = [];
  const order = names.map((_, i) => i).sort((a, b) => (names[a] < names[b] ? -1 : names[a] > names[b] ? 1 : a - b));
  for (const i of order) {
    let f = faceIndex(names[i]);
    while (used.has(f) && used.size < GHOST_FACES.length) f = (f + 1) % GHOST_FACES.length;
    used.add(f);
    faces[i] = GHOST_FACES[f];
  }
  return faces;
}
/** 闘技場に出たことの無いゴーストの速さ（NPC の「ふつう」と同じ） */
const GHOST_DEFAULT_PACE = 0.45;
/** ジャンルの正答率を使うのに要る、そのジャンルの答えた数（少なければ全部のジャンルを合わせる） */
const GHOST_GENRE_MIN = 10;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** ゴーストの、そのジャンルの正答率（使うときは 0.05〜0.95 に抑える） */
function ghostRate(g: GhostData, genre: GenreId): number {
  const [a, c] = g.stats[genre] ?? [0, 0];
  if (a >= GHOST_GENRE_MIN) return c / a;
  const all = Object.values(g.stats).reduce(([sa, sc], [x, y]) => [sa + x, sc + y], [0, 0]);
  return all[0] > 0 ? all[1] / all[0] : 0.5;
}
/** ゴーストの、全部の答え方を合わせた速さの割合 */
function ghostPace(g: GhostData): number {
  const [n, sum] = Object.values(g.pace).reduce(([a, b], p) => [a + (p?.[0] ?? 0), b + (p?.[1] ?? 0)], [0, 0]);
  return n > 0 ? sum / n : GHOST_DEFAULT_PACE;
}

/**
 * ゴーストが1問に答える。正誤は、その問題に答えたことがあれば最後の正誤（known）のまま、無ければジャンルの正答率で決める。
 * 速さは、その答え方の割合の平均（無ければ全部の平均）。まちがえるときの遅れと時間切れは NPC と同じ。
 * 置き場ではじく境目をすり抜けた記録でもありえない強さにならないよう、正答率は 0.05〜0.95、速さは 0.10 より速くしない
 */
export function ghostAnswer(g: GhostData, q: QuizQuestion, known: Known, limit: number, rng: () => number): Mark {
  const form = formOf(q);
  const correct = known !== null ? known === 1 : rng() < clamp(ghostRate(g, q.genre), 0.05, 0.95);
  const own = g.pace[form];
  let f = own && own[0] > 0 ? own[1] / own[0] : ghostPace(g) + (HEAVY_FORMS.includes(form) ? 0.08 : 0);
  f *= 1 + 0.6 * (rng() - 0.5);
  if (!correct) {
    f += 0.12;
    if (rng() < 0.3) return { correct: false, elapsed: limit, timedOut: true };
  }
  return { correct, elapsed: Math.round(clamp(f, 0.1, 0.97) * limit * 10) / 10 };
}

/** ゴーストの席に出すもの。得意な分野は、10問以上答えたジャンルでいちばん正答率の高いもの */
function ghostContestant(id: string, g: GhostData, face: string): Contestant {
  const best = (Object.keys(GENRE_LABEL) as GenreId[])
    .filter(x => (g.stats[x]?.[0] ?? 0) >= GHOST_GENRE_MIN)
    .sort((a, b) => ghostRate(g, b) - ghostRate(g, a))[0];
  return {
    id, name: g.name, kind: 'ghost', rank: g.rank, face, wearing: g.wearing,
    accuracy: ghostRate(g, 'basic'), speed: ghostPace(g), jitter: 0.6, fav: best ? [best] : [], intro: '',
  };
}

/** 大会のゴーストの席を、名前などを引けるようにする（読み込み直した大会にも使う）。顔は席の順（ghost-種-0 から）に決める */
export function useGhosts(t: Tournament): void {
  const entries = Object.entries(t.ghosts ?? {}).sort(([a], [b]) => Number(a.split('-').pop()) - Number(b.split('-').pop()));
  const faces = ghostFaces(entries.map(([, g]) => g.name));
  entries.forEach(([id, g], i) => GHOST_BY_ID.set(id, ghostContestant(id, g, faces[i])));
}

/**
 * 同じ組のゴーストを、GHOST_SEATS 席まで NPC の席と入れかえる。入れかえるのは名簿の転生者から（後ろの席から）、
 * 足りなければルートコーズ。ルートコーズを残すのは「根本原因を断つ者」とルートコーズの性格を大会に残すため
 */
export function seatGhosts(t: Tournament, ghosts: GhostData[], playerName = ''): Tournament {
  // 自分と同じ名前のゴーストは座らせない（実況の「テスト太郎がトップ！」が自分のことか分からず、順位と食い違って聞こえた。31回目）
  const take = ghosts.filter(g => !playerName || g.name !== playerName).slice(0, GHOST_SEATS);
  if (!take.length) return t;
  const others = t.seats.filter(s => s !== PLAYER);
  const order = [...others.filter(s => contestant(s).kind === 'npc').reverse(), ...others.filter(s => contestant(s).kind !== 'npc').reverse()];
  const seats = [...t.seats];
  const map: Record<string, GhostData> = {};
  take.forEach((g, i) => {
    const id = `ghost-${t.seed}-${i}`;
    seats[seats.indexOf(order[i])] = id;
    map[id] = g;
  });
  const next = { ...t, seats, ghosts: map };
  useGhosts(next);
  return next;
}

export type Row = { id: string; points: number; correct: number; time: number; marks: (Mark | undefined)[] };

const byStanding = (a: Row, b: Row) => b.points - a.points || b.correct - a.correct || a.time - b.time;
/**
 * 順位の並べ方。点・正解の数・時間が全部同じなら、自分を先にする（いちばんに正解した人を決めるときと同じ。
 * 自分を後ろにしていたころは、同点で「最速」の札と実況は自分なのに「いま 2位」と出た。33回目のプレイテスト）
 */
export const rowOrder = (a: Row, b: Row) => byStanding(a, b) || Number(b.id === PLAYER) - Number(a.id === PLAYER);

/**
 * 予選・決勝の順位の表。upTo まで（省略すると、その回の全問）の答えで数える。
 * 点 → 正解の数 → 答えた時間の合計の順。それも同じなら、自分を先に出す（rowOrder）
 */
export function roundRows(t: Tournament, round: 'prelim' | 'final', upTo?: number): Row[] {
  const start = round === 'prelim' ? 0 : PRELIM_QUESTIONS;
  const count = round === 'prelim' ? PRELIM_QUESTIONS : FINAL_QUESTIONS;
  const n = Math.min(count, upTo ?? count);
  const seats = round === 'prelim' ? t.seats : finalists(t);
  const rows = seats.map(id => {
    const marks = Array.from({ length: n }, (_, k) => markOf(t, id, start + k));
    let points = 0, correct = 0, time = 0;
    marks.forEach((m, k) => {
      if (!m) return;
      const q = questionOf(t.questions[start + k]);
      points += scoreOf(m, limitOf(q), round === 'final');
      if (m.correct) correct++;
      time += m.elapsed;
    });
    return { id, points, correct, time: Math.round(time * 10) / 10, marks };
  });
  return rows.sort(rowOrder);
}

/** 同じ点の人がいるか（いるときだけ、同点の決め方を順位の表の下に出す） */
export const hasTie = (rows: { points: number }[]): boolean => new Set(rows.map(r => r.points)).size < rows.length;

/** 予選の上位4人（決勝に進む席） */
export function finalists(t: Tournament): string[] {
  return roundRows(t, 'prelim').slice(0, FINALISTS).map(r => r.id);
}

/** 自分の順位：決勝に進んでいれば決勝の順位（1〜4）、予選で落ちていれば予選の順位（5〜8） */
export function placing(t: Tournament): { place: number; finalist: boolean; prelimPlace: number; order: string[] } {
  const prelim = roundRows(t, 'prelim').map(r => r.id);
  const prelimPlace = prelim.indexOf(PLAYER) + 1;
  const top = prelim.slice(0, FINALISTS);
  const finalOrder = top.includes(PLAYER) && t.player.length > PRELIM_QUESTIONS ? roundRows(t, 'final').map(r => r.id) : top;
  const order = [...finalOrder, ...prelim.slice(FINALISTS)];
  return { place: order.indexOf(PLAYER) + 1, finalist: prelimPlace <= FINALISTS, prelimPlace, order };
}

/** 席にいたゴーストの数と、そのうち自分より下の順位になった数 */
export function ghostsBeaten(t: Tournament): { seated: number; beaten: number } {
  const { order, place } = placing(t);
  const ghost = (id: string) => id in (t.ghosts ?? {});
  return { seated: t.seats.filter(ghost).length, beaten: order.slice(place).filter(ghost).length };
}

/**
 * 共有で言う手柄「本物の転生者 N人に勝利」（自分より下のゴーストがいなければ null）。
 * 本物の人と競えることが自慢の種なのに、共有の文にも絵にも出ていなかった（29回目のプレイテスト）
 */
export function ghostFeat(t: Tournament): string | null {
  const { beaten } = ghostsBeaten(t);
  return beaten ? `本物の転生者${beaten}人に勝利` : null;
}

/** 結果の画面と共有の正解の数。予選と決勝を合わせた数なので、全部の問題の数から書く（「予選 N点 ・ 14/14」が予選だけの数に読めた。29回目） */
export const correctSummary = (t: Tournament): string => `全${t.player.length}問中${t.player.filter(m => m.correct).length}問正解`;

/**
 * 挑戦料を払ってゴーストを待ったあと、入場を出すか：待つあいだに画面を移っていなければ出す。
 * 入口の画面のときだけ出していたので、結果の画面から挑むと払ったのに入場へ進まなかった（29回目のプレイテスト）
 */
export const entranceAfterWait = (from: string | undefined, now: string | undefined): boolean => from !== undefined && from === now;

/** i 問目に答えた席（決勝は決勝に残った人） */
const seatsAt = (t: Tournament, i: number): string[] => (i >= PRELIM_QUESTIONS ? finalists(t) : t.seats);

/** 1問ごとに、正解した席の中でいちばん速かったか（自分の数） */
function fastestCount(t: Tournament): number {
  let n = 0;
  t.player.forEach((m, i) => {
    if (!m.correct) return;
    const beat = seatsAt(t, i).every(s => s === PLAYER || !(markOf(t, s, i)?.correct && markOf(t, s, i)!.elapsed < m.elapsed));
    if (beat) n++;
  });
  return n;
}

/** ほかの全員がまちがえた問題に、ただ一人正解したか（バグハンター） */
const soleCorrect = (t: Tournament): boolean =>
  t.player.some((m, i) => m.correct && seatsAt(t, i).every(s => s === PLAYER || !markOf(t, s, i)?.correct));

/** 決勝の最後の問題で、単独のトップを奪ったか（ラストコミット。実況の「大逆転」と同じく、同点のトップは入れ替わりにしない） */
function lastCommit(t: Tournament): boolean {
  if (t.player.length < PRELIM_QUESTIONS + FINAL_QUESTIONS) return false;
  const before = roundRows(t, 'final', FINAL_QUESTIONS - 1);
  const after = roundRows(t, 'final');
  return before[0].id !== PLAYER && after[0].id === PLAYER && after[0].points > after[1].points;
}

// ===== 記録 =====
export type ArenaRecord = {
  /** いまの組と、いちばん上まで行った組 */
  league: LeagueId;
  best: LeagueId;
  /** 大会に出た回数・優勝・準優勝の回数 */
  entries: number;
  wins: number;
  runnerUps: number;
  /** 続けて優勝している回数と、いちばん長い連覇 */
  streak: number;
  bestStreak: number;
  /**
   * いまの連覇がどの組のものか（連覇していなければ null）。連覇は同じ組で続けて優勝したときだけ数える
   * （結合組で優勝し、次に総合組で初めて優勝しただけで「2連覇！」と出ていた。30回目のプレイテスト）
   */
  streakLeague: LeagueId | null;
  /** 続けて予選で落ちた回数（2回で組が下がる） */
  outs: number;
  /**
   * いまの組で出た大会の数（上がる・下がると0から）。上がったばかりの組では、最初の DEMOTE_GRACE 回の予選落ちは数えない
   * （単体組で優勝して結合組に上がり、2回続けて予選落ちしてすぐ下がった。31回目のプレイテスト）
   */
  leagueEntries: number;
  /**
   * 決勝の点のいちばん高い記録（決勝に出ていなければ0）。順位は決勝の点で決まるので、記録もそれで数える
   * （予選＋決勝の合計を記録していたころは、結果の画面と共有の「決勝の点」と食い違った。27回目のプレイテスト）
   */
  bestFinal: number;
  /**
   * 組ごとの決勝の点のいちばん高い記録と、それを出した時刻（ミリ秒）。闘技場のランキングに出す（同じ点なら先に出した人が上）。
   * bestFinal より後に足したので、前の記録には無い（どの組で出した点か分からないため、bestFinal からは写さない）
   */
  bestBy: Partial<Record<LeagueId, { points: number; at: number }>>;
  /** 正解した人の中でいちばん速かった問題の数（合わせて） */
  fastest: number;
  /** 同じ大会で順位で上回った、本物の転生者のゴーストの数（合わせて。フィールドテストの称号） */
  ghostWins: number;
  /** 分野ごとに大会で正解した数 */
  genre: Partial<Record<GenreId, number>>;
  /** 同じ大会で順位で上回ったルートコーズ */
  beaten: string[];
  /** 持っている称号と、名乗っている称号 */
  titles: TitleId[];
  wearing: TitleId | null;
  /** 総合組の現役の王者（最終防衛線） */
  champion: boolean;
  /** お試し（挑戦料なしの最初の1回）を使った */
  trialUsed: boolean;
  /** 実況のおねーさんのチュートリアルを聞いた */
  toldIntro: boolean;
  /**
   * 答え方ごとの、答えた数と速さ（答えた秒数÷制限時間）の合計。本物の転生者のゴーストの答える速さに使う。
   * 秒数でなく割合にするのは、制限時間が問題の長さで変わるため（短い問題の秒数を長い問題にあてると速すぎる。docs/backend.md）
   */
  pace: Partial<Record<Form, { n: number; sum: number }>>;
};

export function newArena(): ArenaRecord {
  return {
    league: 'unit', best: 'unit', entries: 0, wins: 0, runnerUps: 0, streak: 0, bestStreak: 0, streakLeague: null, outs: 0, leagueEntries: 0, bestFinal: 0, bestBy: {}, fastest: 0,
    ghostWins: 0, genre: {}, beaten: [], titles: [], wearing: null, champion: false, trialUsed: false, toldIntro: false, pace: {},
  };
}

/** 記録（Save の arena）を読む。無い・おかしい値は、はじめの値に直す */
export function arenaOf(s: { arena?: unknown }): ArenaRecord {
  const d = (s.arena && typeof s.arena === 'object' ? s.arena : {}) as Record<string, unknown>;
  const base = newArena();
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  const league = (v: unknown): LeagueId => (LEAGUE_IDS.includes(v as LeagueId) ? (v as LeagueId) : 'unit');
  const titles = Array.isArray(d.titles) ? (d.titles.filter(x => typeof x === 'string' && x in TITLES) as TitleId[]) : [];
  const genre: ArenaRecord['genre'] = {};
  if (d.genre && typeof d.genre === 'object') for (const [g, v] of Object.entries(d.genre)) if (g in GENRE_LABEL && typeof v === 'number' && v >= 0) genre[g as GenreId] = Math.floor(v);
  // 前の形の秒数（times）は読まない。割合は1問で1を超えないので、合計が数を超える値は捨てる
  const pace: ArenaRecord['pace'] = {};
  if (d.pace && typeof d.pace === 'object') {
    for (const [f, v] of Object.entries(d.pace as Record<string, { n?: unknown; sum?: unknown }>)) {
      if (v && Number.isInteger(v.n) && (v.n as number) >= 0 && typeof v.sum === 'number' && v.sum >= 0 && v.sum <= (v.n as number)) pace[f as Form] = { n: v.n as number, sum: v.sum };
    }
  }
  const wearing = typeof d.wearing === 'string' && titles.includes(d.wearing as TitleId) ? (d.wearing as TitleId) : null;
  const bestBy: ArenaRecord['bestBy'] = {};
  if (d.bestBy && typeof d.bestBy === 'object') {
    for (const [l, v] of Object.entries(d.bestBy as Record<string, { points?: unknown; at?: unknown }>)) {
      const ok = LEAGUE_IDS.includes(l as LeagueId) && v && Number.isInteger(v.points) && (v.points as number) >= 0 && (v.points as number) <= FINAL_MAX && Number.isInteger(v.at) && (v.at as number) >= 0;
      if (ok) bestBy[l as LeagueId] = { points: v.points as number, at: v.at as number };
    }
  }
  return {
    ...base,
    league: league(d.league), best: league(d.best),
    entries: num(d.entries), wins: num(d.wins), runnerUps: num(d.runnerUps), streak: num(d.streak), bestStreak: num(d.bestStreak),
    streakLeague: num(d.streak) > 0 && LEAGUE_IDS.includes(d.streakLeague as LeagueId) ? (d.streakLeague as LeagueId) : null,
    outs: num(d.outs), leagueEntries: num(d.leagueEntries), bestFinal: num(d.bestFinal), bestBy, fastest: num(d.fastest), ghostWins: num(d.ghostWins),
    genre, pace, titles, wearing,
    beaten: Array.isArray(d.beaten) ? d.beaten.filter((x): x is string => typeof x === 'string' && ROOT_IDS.includes(x)) : [],
    champion: d.champion === true && titles.includes('guardian'),
    trialUsed: d.trialUsed === true,
    toldIntro: d.toldIntro === true,
  };
}

/**
 * 迷宮で取った称号を記録に入れる。闘技場をまだ開いていなくても入れ、開いたら名乗れる。
 * got は、まだ持っていなかったもの（知らせを出す）
 */
export function grantTitles<S extends { arena?: unknown }>(s: S, ids: readonly TitleId[]): { save: S & { arena: ArenaRecord }; got: TitleId[] } {
  const rec = arenaOf(s);
  const got = ids.filter(id => !rec.titles.includes(id));
  return { save: { ...s, arena: got.length ? { ...rec, titles: [...rec.titles, ...got] } : rec }, got };
}

/** 挑戦料。最初の1回はお試しで無料 */
export const entryFee = (rec: ArenaRecord, league: LeagueId): number => (rec.trialUsed ? LEAGUES[league].fee : 0);
/** 持っている賞金で、いまの組に挑めるか */
export const canEnter = (rec: ArenaRecord, money: number): boolean => money >= entryFee(rec, rec.league);

/** 答えた速さ（答えた秒数÷制限時間）を、答え方ごとに足す */
export function recordPace(pace: ArenaRecord['pace'], t: Tournament): ArenaRecord['pace'] {
  const next = { ...pace };
  t.player.forEach((m, i) => {
    const q = questionOf(t.questions[i]);
    const f = formOf(q);
    const cur = next[f] ?? { n: 0, sum: 0 };
    const ratio = Math.min(1, Math.max(0, m.elapsed / limitOf(q)));
    next[f] = { n: cur.n + 1, sum: Math.round((cur.sum + ratio) * 1000) / 1000 };
  });
  return next;
}

/** 大会の結果（称号の条件に使う） */
export type Outcome = {
  league: LeagueId;
  place: number;
  finalist: boolean;
  prelimPlace: number;
  /** 答えた問題を全部正解した */
  perfect: boolean;
  /** 予選の最初の3問をまちがえた */
  earlyMiss: boolean;
  /** 答えた問題の全部で、いちばん速く正解した */
  allFastest: boolean;
  /** 決勝の最後の問題の前はトップでなく、最後の問題で単独のトップになった */
  lastCommit: boolean;
  /** ほかの全員（決勝は決勝に残った人）がまちがえた問題に、ただ一人正解した */
  soleCorrect: boolean;
  /** いちばん上まで行った組より下の組で出た（組が下がったあと） */
  comeback: boolean;
  /** 予選の問題を全部まちがえた */
  allMiss: boolean;
};

const TIER_ORDER = ['rainbow', 'gold', 'silver', 'bronze'] as const;
/** 名乗っていた称号が外れたときに、代わりに名乗る称号 */
function fallbackTitle(titles: TitleId[]): TitleId | null {
  if (titles.includes('system-win')) return 'system-win';
  for (const tier of TIER_ORDER) {
    const id = titles.find(x => TITLES[x].tier === tier);
    if (id) return id;
  }
  return null;
}

const step = (l: LeagueId, d: number): LeagueId => LEAGUE_IDS[Math.min(LEAGUE_IDS.length - 1, Math.max(0, LEAGUE_IDS.indexOf(l) + d))];

/**
 * 大会を終えて、記録を書きかえる：戦績・組の上がり下がり・称号。
 * 返す earned は、この大会で新しく手に入れた称号（現役の王者を取り直したときも入る）。now は組ごとの最高点を出した時刻
 */
export function settle(rec: ArenaRecord, t: Tournament, now = Date.now()): {
  record: ArenaRecord; earned: TitleId[]; place: number; finalist: boolean;
  promoted?: LeagueId; demoted?: LeagueId; lostChampion?: boolean;
  /** 最終防衛線を持ったまま総合組で優勝した（取り返したときは入らない） */
  defended?: boolean;
  /** 決勝の点が、これまでの最高（自己ベスト）を超えた */
  newBest?: boolean;
  /** 名乗っていた最終防衛線が外れて、名乗り直した称号（黙って替わっていた。32回目のプレイテスト） */
  rewore?: TitleId;
} {
  const p = placing(t);
  const won = p.place === 1;
  const finalPoints = p.finalist && t.player.length > PRELIM_QUESTIONS ? roundRows(t, 'final').find(r => r.id === PLAYER)!.points : 0;
  const fast = fastestCount(t);
  const genre = { ...rec.genre };
  t.player.forEach((m, i) => {
    if (!m.correct) return;
    const q = questionOf(t.questions[i]);
    genre[q.genre] = (genre[q.genre] ?? 0) + 1;
    // 書庫の用語の問題は、その棚の分野の賢者にも数える（問題の画面に分野は出ず、CT-AI の用語は AI の問題に見える。
    // 「AIの賢者」が 0/20 のままだった。50回目のプレイテスト）
    if (q.genre === 'terms' && q.shelf) genre[q.shelf] = (genre[q.shelf] ?? 0) + 1;
  });
  const beaten = new Set(rec.beaten);
  for (const id of p.order.slice(p.place)) if (ROOT_IDS.includes(id)) beaten.add(id);
  // 上がったばかりの組の最初の DEMOTE_GRACE 回は、予選落ちを数えない
  const outs = p.finalist || rec.leagueEntries < DEMOTE_GRACE ? 0 : rec.outs + 1;
  let league = rec.league;
  let promoted: LeagueId | undefined;
  let demoted: LeagueId | undefined;
  let nextOuts = outs;
  if (won && step(t.league, 1) !== t.league) {
    league = promoted = step(t.league, 1);
  } else if (outs >= DEMOTE_OUTS) {
    nextOuts = 0;
    if (step(t.league, -1) !== t.league) league = demoted = step(t.league, -1);
  } else league = t.league;
  // 総合組の現役の王者：総合組で優勝すると名乗れ、総合組で優勝を逃すと外れる
  const wasChampion = rec.champion;
  const champion = t.league === 'system' ? won : rec.champion;
  const lostChampion = wasChampion && !champion;
  const defended = wasChampion && champion && t.league === 'system';
  // 連覇は同じ組で続けて優勝したときだけ数える。優勝すると上の組へ上がるので、続けて数えられるのは総合組だけ
  const streak = won ? (rec.streak > 0 && rec.streakLeague === t.league ? rec.streak + 1 : 1) : 0;
  let titles = rec.titles.filter(id => id !== 'guardian' || champion);
  const record: ArenaRecord = {
    ...rec,
    league,
    best: LEAGUE_IDS.indexOf(league) > LEAGUE_IDS.indexOf(rec.best) ? league : rec.best,
    entries: rec.entries + 1,
    wins: rec.wins + (won ? 1 : 0),
    runnerUps: rec.runnerUps + (p.place === 2 ? 1 : 0),
    streak,
    bestStreak: Math.max(rec.bestStreak, streak),
    streakLeague: streak > 0 ? t.league : null,
    outs: nextOuts,
    leagueEntries: league === t.league ? rec.leagueEntries + 1 : 0,
    bestFinal: Math.max(rec.bestFinal, finalPoints),
    // 組の最高点は超えたときだけ書きかえる（同じ点で時刻を新しくすると、同点の並びで後ろへ下がる）
    bestBy: p.finalist && t.player.length > PRELIM_QUESTIONS && finalPoints > (rec.bestBy[t.league]?.points ?? -1) ? { ...rec.bestBy, [t.league]: { points: finalPoints, at: now } } : rec.bestBy,
    fastest: rec.fastest + fast,
    ghostWins: rec.ghostWins + ghostsBeaten(t).beaten,
    genre,
    beaten: ROOT_IDS.filter(id => beaten.has(id)),
    champion,
    trialUsed: true,
    pace: recordPace(rec.pace, t),
    titles,
    wearing: rec.wearing && (rec.wearing !== 'guardian' || champion) ? rec.wearing : null,
  };
  const outcome: Outcome = {
    league: t.league, place: p.place, finalist: p.finalist, prelimPlace: p.prelimPlace,
    perfect: t.player.length > 0 && t.player.every(m => m.correct),
    earlyMiss: t.player.slice(0, 3).length === 3 && t.player.slice(0, 3).every(m => !m.correct),
    allFastest: t.player.length > 0 && fast === t.player.length,
    lastCommit: won && lastCommit(t),
    soleCorrect: soleCorrect(t),
    comeback: LEAGUE_IDS.indexOf(t.league) < LEAGUE_IDS.indexOf(rec.best),
    allMiss: t.player.length >= PRELIM_QUESTIONS && t.player.slice(0, PRELIM_QUESTIONS).every(m => !m.correct),
  };
  const earned = newTitles(record, outcome);
  titles = [...titles, ...earned];
  // 最終防衛線を名乗っていて外れたら、「なし」には戻さず、総合組の覇者（無ければ持っているいちばん珍しい称号）に名乗り直す
  // （「なし」に戻すと、自分で名乗り直すまで席に何も出なかった。25回目のプレイテスト）
  const wearing = rec.wearing === 'guardian' && !champion ? fallbackTitle(titles) : record.wearing;
  return {
    record: { ...record, titles, wearing }, earned, place: p.place, finalist: p.finalist,
    ...(promoted ? { promoted } : {}), ...(demoted ? { demoted } : {}), ...(lostChampion ? { lostChampion } : {}), ...(defended ? { defended } : {}),
    // 決勝の点が、これまでの最高を超えた（初めての大会は言わない）
    ...(rec.entries > 0 && finalPoints > rec.bestFinal ? { newBest: true as const } : {}),
    ...(rec.wearing === 'guardian' && !champion && wearing ? { rewore: wearing } : {}),
  };
}
