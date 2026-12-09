// 戦闘の画面。runBattle で始め、決着がつくと結果を返す
import {
  createBattle,
  forecast,
  healPlayer,
  answerQuestion,
  timeoutQuestion,
  proceed,
  calcRewards,
  isOxQuestion,
  isCorrect,
  cutChoices,
  chooseTactic,
  hidesPreview,
  BOSS_RULES,
  VOWS,
  INTENTS,
  TACTICS,
  TACTIC_IDS,
  LAST_STAND_DEAL,
  RAMP_HEAL,
  LOG_EXTRA_SECONDS,
  canLastStand,
  useLastStand,
  partialResponse,
  multiHits,
  snapshotBattle,
  restoreBattle,
  type Tactic,
  type Figure,
  type BattleConfig,
  type BattleState,
  type BossRule,
  type PresentedQuestion,
  type Response,
} from './battle';
import type { GenreId, QuizQuestion } from './questions';
import { ITEMS, FIRST_AID_HP, usableInBattle, type ItemId } from './items';
import { RELICS, type RelicId } from './dungeon';
import { enemyArt, type Pose } from './enemyArt';
import { UI_ART } from './uiArt';
import { syllabusPdf } from './syllabusPdf';
import { reportButton, wireReport } from './reportView';
import { difficulty } from './difficulty';
import { abbrNotes, askedOf, withoutAnswerOnly } from './abbr';
import type { CoachId, CoachScene } from './coach';
import { showCoach } from './coachView';
import { termsFor } from './glossary';
import { withTerms, hideTermTip } from './termTip';
import { isRevenge } from './pool';
import { formOf, questionPreview, type Form } from './forms';
import { breakUnits, breaksMidWord, canSegment } from './wordBreak';
import { stillHas, askedFor, type BattleSave, type Once } from './journey';
import { playMusic, playSe, type MusicId } from './audio';
import { ParticleLayer, impact, popText, reducedMotion, screenFlash, setText, shake, shockwave, slamText, slash, speedLines, typewriter, useTextArt, wait } from './effects';
import { artPieces, digitColorFor } from './wordArt';

// ===== 素材 =====
export const asset = (name: string) => `${import.meta.env.BASE_URL}assets/${name}`;

const ATTACK_NAMES = ['鋭い指摘', 'バグ報告', '再現手順の提示', 'エビデンス提出', '境界値の一撃', '根本原因の分析'];
/** ○×問題のボタンに出す画像（choices の添字順） */
const OX_MARKS = ['ui_maru.png', 'ui_batsu.png'];
/**
 * 初めての答え方の案内（その形の問題に初めて答えるとき）。札・問題文・ボタンで分かること（2つ選ぶ・「決める」・並ぶ場所）は言わず、
 * 押し方と、見て分からない決まりだけを書く（2つ選ぶは、札・問題文・帯・ボタンで同じことを4回読ませていた。28回目）
 */
const FORM_HINTS: Partial<Record<Form, string>> = {
  match: '左と右を1つずつ押して、線で結ぶ<br><small>結んだ項目を押すと外れる</small>',
  order: '正しい順に、1つずつ押していく<br><small>まちがえたら「1つ戻す」</small>',
  multi: '1つだけ合っていても不正解<br><small>押し直すと外れる</small>',
};
/** 「2つ選べ」で選ぶ数 */
const MULTI_PICKS = 2;

/** 戦闘の種類：クエスト・地域のボス・最後のボス・手配書の討伐（1問勝負）・昇格試験・適性検査（チュートリアルの1問）・闘技場の大会（予選・決勝の1回ぶん） */
export type BattleKind = 'quest' | 'boss' | 'final' | 'wanted' | 'exam' | 'check' | 'arena';

/**
 * 闘技場の大会（src/arenaView.ts）が、戦闘の画面に差しこむもの。問題の出し方と答え方は昇格試験と同じで、
 * 戦場には敵の代わりに8人の席を出し（席は闘技場の側で描く）、答えるたびに全員の○×と点を見せる
 */
export type ArenaHooks = {
  /** 始めるときに言う一言（「予選、開始！」など） */
  intro: string;
  /** 戦場の札（何問目か・いまの順位）。answered は答えた問題の数、asking は問題を出しているところか（解説を出しているあいだは false） */
  sheet: (answered: number, asking: boolean) => string;
  /** 問題文が出て時計が動いた。i は何問目（0から）、limit は制限時間（秒） */
  onAsk: (i: number, limit: number) => void;
  /** 自分が答えた（時間切れも）。全員の○×と点を見せ終えたら解決する */
  /** near：まちがえたが、2つ選ぶで1つは合っていた（実況で「惜しい！」と言う） */
  onAnswer: (r: { i: number; correct: boolean; elapsed: number; limit: number; timedOut: boolean; near?: boolean }) => Promise<void>;
  /** 最後の問題の解説で出す、次へ進むボタンの字（「予選の結果へ ▶」など） */
  endLabel: string;
};

export type BattleOptions = {
  kind: BattleKind;
  questions: QuizQuestion[];
  config: BattleConfig;
  /** 敵の呼び名（「〇〇の 開き直り！」などに使う） */
  enemy: string;
  taunts: string[];
  /** 敵の絵（enemyArt の敵のID）。省略すると「仕様です」 */
  art?: string;
  /** 第2形態の絵（最後のルートコーズ。config.phase2 で起き上がったあとに替える）と、第2形態で使うルールの元のボスの名前 */
  phase2?: { art: string; from: Partial<Record<BossRule, string>>; /** 本当の姿になってから流す曲 */ music?: MusicId };
  /** 敵の色を変える CSS の filter */
  tint?: string;
  /** 背景の色を変える CSS の filter（地域ごと・ボス戦で雰囲気を変える） */
  bgFilter?: string;
  /** 背景の絵（public/assets の名前）。省略すると草原 */
  bg?: string;
  /** 昇格試験の見出し（例：Eランク昇格試験） */
  examTitle?: string;
  /** はじめての戦闘で出す、短い案内 */
  hints?: boolean;
  /**
   * その場の案内：場面ごとに、まだ案内していないものを返す（due）・案内したら記録する（learn）。
   * 講座の窓の代わりに、仕組みが初めて出た場面でその物を指して1行ずつ教える（src/coach.ts・docs/teach_in_place.md）
   */
  coach?: { due: (scene: CoachScene) => CoachId[]; learn: (ids: CoachId[]) => void };
  /** 最初の一巡は渡した順に出す（まだ答えていない問題を先に並べて渡すとき） */
  inOrder?: boolean;
  /** 流す曲。省略すると戦闘の種類で決める（地下迷宮の階など、種類だけで決まらないときに渡す） */
  music?: MusicId;
  /** 派手な演出を出すか（プレイテストで ?fx=off にしたときは短くする）。省略すると出す */
  fx?: boolean;
  /** 始めるときのHP（前のクエストで減ったまま持ち越す）。省略すると満タン */
  startHp?: number;
  /** 前の戦いから持ちこす連続正解の数（続くと難しい問題が出る） */
  streak?: number;
  /** 同じ連戦ですでに出した問題（連続正解で難問を前へ出すとき、これは選ばない） */
  asked?: readonly string[];
  /** 前に正解したことのある問題か（連続正解の難問は、まだ解けていない問題を先に選ぶ） */
  solved?: (id: string) => boolean;
  /** 最後に答えたときまちがえた問題か。また出たら「リベンジ」の印を付ける */
  missed?: (id: string) => boolean;
  /** 1問目は渡した順の先頭をそのまま出し、難問に差し替えない（草原の1周目で、新しい答え方を1問目に出すとき） */
  fixedFirst?: boolean;
  /** まだ1問も答えていない答え方。その形の問題が初めて出たときに案内を出す */
  formHints?: Form[];
  /** 持ち枠の道具のカード（手札）。戦闘中に使えるもの（切り分け・デバッガ・リトライ）を画面に出す */
  hand?: ItemId[];
  /**
   * 地下迷宮の部屋の1問勝負（宝箱・回帰の部屋・休憩所の解き直し）。kind は 'wanted' のまま、言葉と演出だけ替える：
   * 見つけたときの一言、正解したら「やられ」の絵（宝箱なら開いた絵）と won、まちがえたら「攻撃」の絵（宝箱なら罠）と miss。倒す演出はしない
   */
  roomQuiz?: { found: string; won: string; miss: string };
  /** 地下迷宮の遺物「フィーチャートグル」：この戦いで1回、問題文を見たあとに作戦を切り替えられる */
  toggle?: boolean;
  /** 地下迷宮で持っている遺物（戦闘の札に並べ、効いたときに光らせる） */
  relics?: RelicId[];
  /** 地下迷宮のイベント「ペアテストの仲間」：4択の問題で、まちがいの選択肢を1つ消してくれる */
  ally?: boolean;
  /** いまどこで戦っているか（例：地下5階 / 10）。戦闘の左上の札に出す */
  place?: string;
  /** 地下迷宮のイベント「レビューの誘い」：この戦いで最初にまちがえたとき、1回だけダメージなしで答え直せる（リトライのカードと同じ。カードは使わない） */
  review?: boolean;
  /** 道具のカードを1枚使ったとき（記録から減らすため） */
  onUseItem?: (id: ItemId) => void;
  /** 読み込み直す前に保存した戦いの途中。渡すと、その続き（出ていた問題・HP・答えた問題）から始める */
  resume?: BattleSave;
  /** 戦いの状態が変わるたび（始め・答えた・次の問題が出た）に呼ぶ。連戦の途中として保存し、読み込み直しても続きから戦えるようにする */
  onCheckpoint?: (b: BattleSave) => void;
  /** 闘技場の大会（kind が 'arena' のとき） */
  arena?: ArenaHooks;
};

export type BattleOutcome = {
  won: boolean;
  state: BattleState;
  points: number;
  /** 答えた問題とそのジャンル・正誤（昇格試験に出すジャンルと、同じ問題を続けて出さないため・習得率に使う） */
  answers: { id: string; genre: GenreId; correct: boolean }[];
  /** 連続正解で前へ出した難問の数（はじめて出たときに女神が説明するため） */
  ramped: number;
};

// ===== 画面の部品 =====
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const game = $('game');
const field = $('field');
const bgImg = $<HTMLImageElement>('fieldBg');
const enemyWrap = $('enemyWrap');
const figureEl = $('figure');
const enemyImg = $<HTMLImageElement>('enemy');
const speech = $('speech');
const enemyPlate = $('enemyPlate');
const comboEl = $('combo');
const pops = $('pops');
const sheet = $('examSheet');
const hintEl = $('hint');
const messageEl = $('messageBody');
const answersEl = $('answers');
const handEl = $('hand');
const intentEl = $('intent');
const ruleTag = $('ruleTag');
const vowTag = $('vowTag');
const placeTag = $('placeTag');
const relicPanel = $('relicPanel');
const cardPanel = $('cardPanel');
const particles = new ParticleLayer($<HTMLCanvasElement>('fx'));
const ENEMY_COLORS = ['#f0743a', '#ffb36b', '#f6e2b3', '#e04fd0', '#3fe0e0'];
const GOLD_COLORS = ['#fff3a8', '#ffd24d', '#ffffff', '#7cf09a'];
/** ルートコーズのバグった画素のかけらの色（倒したときに飛び散らせる） */
const GLITCH_COLORS = ['#ff4fd8', '#ff8ae6', '#ffd24d', '#ffffff', '#9b5de5'];

/**
 * 戦闘で大きく出す文字（正解！・CRITICAL!!・ダメージの数字など）は、Codex CLI で描いた書き文字の絵にする（wordArt.ts）。
 * 数字の色は出す場所で決める（食らったダメージは赤・回復は緑・コンボや連続正解やクリティカルは金・ほかは白）
 */
useTextArt((text, className) => {
  const pieces = artPieces(text, digitColorFor(className));
  if (!pieces.some(p => 'src' in p)) return null;
  return pieces.map(p => ('src' in p ? `<img class="${p.digit ? 'num' : 'word'}" src="${asset(p.src)}" alt="" draggable="false">` : `<span>${esc(p.text)}</span>`)).join('');
});

const pick = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)];
export const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** 問題の図（字下げしたコード・表）の HTML。戦場と見直しの窓で使う */
export function figureHtml(f: Figure): string {
  if (f.kind === 'code') return `<pre class="q-figure code">${f.lines.map(esc).join('\n')}</pre>`;
  return `<div class="q-figure table"><table><thead><tr>${f.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${
    f.rows.map(r => `<tr>${r.map((c, i) => (i === 0 ? `<th>${esc(c)}</th>` : `<td>${esc(c)}</td>`)).join('')}</tr>`).join('')}</tbody></table>${
    f.note ? `<p>${esc(f.note)}</p>` : ''}</div>`;
}

/** 戦場に図を出す（無ければ消す）。図があるあいだは、敵の絵を薄くして図を前に出す */
function showFigure(f?: Figure) {
  figureEl.hidden = !f;
  figureEl.innerHTML = f ? figureHtml(f) : '';
  field.classList.toggle('has-figure', !!f);
  placeFigure();
}

/** 図のまわりにあけておく間 */
const FIGURE_GAP = 6;
/**
 * 図を、時計・敵のHPの棒・COMBO・左上の札（技・予告など）にかからない所に置く。ふだんはまん中。
 * かかるなら札の右に寄せ、そこに入らなければ札の下に置く。札の下でも図が切れるとき（縦持ちの狭い戦場）は、
 * 札をいったん引っこめて、時計の下に図を全部出す（図は答えるのに要る。札は作戦を選ぶときに読んであり、そのあいだ図は出ていない）。
 * それでも入らないぶんは図の中を流す。縦持ちでは、まん中の図が第2形態の技の札や予告を隠していた（35回目のプレイテスト）
 */
function placeFigure() {
  fitTags();
  Object.assign(figureEl.style, { left: '', top: '', maxWidth: '' });
  field.classList.remove('figure-first');
  const inner = figureEl.firstElementChild;
  // 闘技場の大会は、席の段の下（縦持ちは問題の札の右）に図の場所を arena.css で決めてある
  if (figureEl.hidden || !inner || field.querySelector(':scope > .a-seats')) return;
  const f = field.getBoundingClientRect();
  const rects = (els: Element[]) => els.filter(el => !(el as HTMLElement).hidden && el.getClientRects().length > 0).map(el => el.getBoundingClientRect());
  // 札：左上の技・予告などと、昇格試験・適性検査の「第N問」の紙（どちらも図を出しているあいだは引っこめてよい）
  const tags = rects([...document.querySelectorAll('.battle-tags > *'), sheet]);
  const others = rects([enemyPlate, timerBox, comboEl]);
  const hits = (blocks: DOMRect[]) => {
    const r = inner.getBoundingClientRect();
    return blocks.some(b => r.left < b.right + FIGURE_GAP && b.left < r.right + FIGURE_GAP && r.top < b.bottom + FIGURE_GAP && b.top < r.bottom + FIGURE_GAP);
  };
  const cut = () => inner.scrollHeight > inner.clientHeight;
  // 図と横に重なるものの下に置く（PC の右の COMBO のように、図の横にあるものは見ない）
  const below = (blocks: DOMRect[]) => {
    const r = inner.getBoundingClientRect();
    const over = blocks.filter(b => r.left < b.right + FIGURE_GAP && b.left < r.right + FIGURE_GAP);
    figureEl.style.top = over.length ? `${Math.max(...over.map(b => b.bottom)) - f.top + FIGURE_GAP}px` : '';
  };
  if (!hits([...tags, ...others])) return;
  if (tags.length) {
    // 札の右に入るか
    const tagsRight = Math.max(...tags.map(b => b.right)) - f.left + FIGURE_GAP * 2;
    const room = f.width - tagsRight - FIGURE_GAP * 2;
    if (inner.scrollWidth <= room) {
      Object.assign(figureEl.style, { left: `${tagsRight + room / 2}px`, maxWidth: `${room}px` });
      if (!hits([...tags, ...others]) && !cut()) return;
      Object.assign(figureEl.style, { left: '', maxWidth: '' });
    }
    // 札の下に、切れずに入るか
    below([...tags, ...others]);
    if (!cut()) return;
    field.classList.add('figure-first');
  }
  below(others);
}
/**
 * 左上の札（技・予告など）のうち、縮んだ戦場の下にはみ出すものを引っこめる（半分だけ見えると崩れて見える）。
 * 札は作戦を選ぶとき（戦場が広い）に読める。答えの欄が広い問題（2つ選べ・組み合わせ・長い問題文）で戦場が縮んだときに引っこむ
 */
function fitTags() {
  const tags = [...document.querySelectorAll<HTMLElement>('.battle-tags > *')];
  for (const el of tags) el.classList.remove('cut');
  const bottom = field.getBoundingClientRect().bottom;
  for (const el of tags) if (!el.hidden && el.getBoundingClientRect().bottom > bottom - 2) el.classList.add('cut');
}
// 解説が出て戦場が縮んだときや、画面の大きさが変わったときも置き直す
new ResizeObserver(() => placeFigure()).observe(field);

// ===== 状態 =====
let opts: BattleOptions | null = null;
let state: BattleState | null = null;
let finish: ((o: BattleOutcome) => void) | null = null;
let answers: BattleOutcome['answers'] = [];
/** いまの問題が、前にまちがえた問題か（札・問題文に「リベンジ」、正解したら「リベンジ成功！」） */
let revenge = false;
/** いまの問題がリベンジか。answered：いまの問題の答えがもう answers に入っている（解説の場面から再開するとき） */
function revengeNow(answered: boolean): boolean {
  if (!state || !opts) return false;
  const id = state.current.question.id;
  return isRevenge(id, !!opts.missed?.(id), answered ? answers.slice(0, -1) : answers);
}
let rampedCount = 0;
let busy = false;
/** この戦闘で敵がもう倒れたか（とどめの演出を二度流さないため） */
let enemyDown = false;
let orderPicked: string[] = [];
/** 「2つ選べ」で選んでいる選択肢（元の choices の添字） */
let multiPicked: number[] = [];
/** 切り分けで消した選択肢（「2つ選べ」で選び直したときに、また出さないため） */
let cutGone: number[] = [];
/** この戦闘で、まだ案内を出していない初めての答え方 */
let formsToTeach: Form[] = [];
/** 初めての答え方の案内を出しているか（最初に選択肢を押したら消す） */
let formHintUp = false;
/** 直前の答え（解説で「あなたの答え」を見せるため。時間切れなら途中まで入れた答え、何も入れていなければ null） */
let lastResponse: Response | null = null;
// 組み合わせ問題：結んだ組（左→右）と、いま選んでいる項目
const matchLinks = new Map<string, string>();
let matchSelected: { side: 'left' | 'right'; value: string } | null = null;
const MATCH_KEYS = ['A', 'B', 'C', 'D', 'E', 'F'];
let timerStart = 0;
let timerFrame = 0;
// 道具のカード：手札、リトライの準備ができているか、デバッガで時間を止めたか、切り分けを使ったか（いまの問題）
let hand: ItemId[] = [];
let retryArmed = false;
/** いまの問題の問題文が出て時計が動き出した時刻（Date.now()）。途中の保存に残し、読み込み直しても時間を最初からにしない */
let askingSince: number | null = null;
/** 読み込み直したとき、問題文がもう出ていたなら、出てから何秒たっていたか（作戦を選ばせずに、残り時間から続ける） */
let resumeAsked: number | null = null;
/** いまの問題の作戦を選び終えたか（問題文を打ち出している途中で読み込み直しても、作戦を選び直せないように残す） */
let tacticChosen = false;
/** レビューの答え直しを、この戦いでまだ使っていないか */
let reviewArmed = false;
/** フィーチャートグルを、この戦いでまだ使っていないか */
let toggleLeft = false;
/** この戦いで、モニタリングの灯の一言をもう出した */
let lampTold = false;
let frozen = false;
let cutUsed = false;
/** 作戦を選んでいる途中なら、選んだときに呼ぶ関数（null は、選ぶあいだに時間が切れたとき） */
let tacticPick: ((t: Tactic | null) => void) | null = null;

/** 敵のいない戦い（昇格試験・適性検査・闘技場の大会）。HPは減らず、決まった数の問題に答える */
const isTest = () => opts?.kind === 'exam' || opts?.kind === 'check' || opts?.kind === 'arena';
/** 作戦を選ぶ戦闘か。敵が予告どおりに動く戦闘でだけ選ぶ（試験・適性検査・手配書の1問勝負・最初の依頼では選ばない） */
const usesTactics = () => !isTest() && opts?.kind !== 'wanted' && !!state?.config.intents;

// ===== 表示の更新 =====
function setBar(fillId: string, lagId: string | null, ratio: number, instant = false) {
  const width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
  const els = [$(fillId), ...(lagId ? [$(lagId)] : [])];
  for (const el of els) {
    if (instant) el.style.transition = 'none';
    el.style.width = width;
    if (instant) {
      void el.offsetWidth; // すぐに反映させてから、アニメーションを戻す
      el.style.transition = '';
    }
  }
}

function updateBars(instant = false) {
  if (!state) return;
  const c = state.config;
  setBar('enemyFill', 'enemyLag', state.enemyHp / c.enemyMaxHp, instant);
  setBar('hpFill', 'hpLag', state.playerHp / c.playerMaxHp, instant);
  $('hpText').textContent = `${state.playerHp} / ${c.playerMaxHp}`;
}

/**
 * 最後のルートコーズの第1形態を倒して、本当の姿の場面をまだ見せていない（とどめの問題の解説を読んでいるあいだ）。
 * そのあいだは第1形態の絵のままにする（記録の上では、答えた時点でもう第2形態になっている）
 */
let awakenPending = false;

function setSprite(pose: Pose) {
  const awake = state?.awakenAt !== undefined && opts?.phase2 && !awakenPending;
  enemyImg.src = asset(enemyArt(awake ? opts!.phase2!.art : opts?.art ?? 'basic-1', pose));
}

/** ボスのルールの札：第2形態では、その問題で使う技（元のボスの名前とルール） */
function showRuleTag() {
  if (!state || !opts) return;
  const rule = state.current.rule;
  if (!rule) return;
  ruleTag.hidden = false;
  ruleTag.classList.remove('spent');
  const from = opts.phase2?.from[rule];
  ruleTag.textContent = `${from ? `${quoted(from)}の技：` : ''}${BOSS_RULES[rule].tag}`;
}

/** その敵の3枚の絵を読みこんでおく（攻撃・やられに切り替えたときに、絵が消えないように） */
const loadArt = (id: string) =>
  Promise.all((['idle', 'attack', 'hurt'] as const).map(p => new Promise<void>(done => {
    const img = new Image();
    img.onload = img.onerror = () => done();
    img.src = asset(enemyArt(id, p));
  })));

function setMessage(html: string) {
  hideTermTip();
  messageEl.innerHTML = html;
}

// 用語の1行の意味は termTip.ts（点線の用語を押すと、問題文の窓のすぐ上に吹き出しで出す。時計は止めない）

/** 敵の名前をかぎ括弧で囲む。ボスの名前は「ルートコーズの「…」」と括弧を含むので、そのまま出す */
const quoted = (name: string) => (name.includes('「') ? name : `「${name}」`);

/** この文字数を超える文は、字を小さくして枠に収める（長い問題文でスクロールが出て最後の行が隠れないように） */
const LONG_TEXT = 70;
const XLONG_TEXT = 95;

async function say(text: string, msPerChar = 28, tag = '', note = '') {
  const size = text.length > XLONG_TEXT ? ' class="xlong"' : text.length > LONG_TEXT ? ' class="long"' : '';
  setMessage(`${tag ? `<span class="q-tag">${tag}</span>` : ''}<p id="messageText"${size}></p>${note}`);
  // 打ち終わったときの長さで場所を取っておく（打っている途中で戦場が縮むと、画面が揺れる）
  $('messageText').textContent = text;
  makeRoomForText();
  await typewriter($('messageText'), text, msPerChar);
}

/** 問題で画面に出る文（問題文・選択肢・並べ替えの項目・組み合わせの両側） */
function shownText(q: QuizQuestion): string {
  const parts = q.type === 'order' ? q.items : q.type === 'match' ? q.pairs.flat() : q.choices;
  return [q.text, ...parts].join(' / ');
}

/**
 * 説明の無い略語の一覧（「TAS＝テスト自動化ソリューション」）。無ければ空。extra は解説など、ほかに画面に出る文。
 * answered：答えたあと（解説の画面）。言の葉の書庫では、答えたあとにだけ出す
 */
function abbrLine(q: QuizQuestion, extra = '', answered = false): string {
  // 書庫の問題は、答える前は選択肢と問う用語に入っている略語だけ伏せる（答えを教えないように）。問題文のほかの略語は説明する
  const all = abbrNotes(`${shownText(q)} / ${extra}`, q.genre, answered, askedOf(q));
  // 答える前は、正解の選択肢にしか出てこない略語は説明しない（答えのヒントになるため）
  const notes = !answered && q.type === 'choice' ? withoutAnswerOnly(all, q) : all;
  // 長い注は折り返してよい印を付ける（短い注は途中で折らず、1かたまりで並べる）
  return notes.length ? `<p class="abbr-note">${notes.map(([a, f]) => `<span${a.length + f.length > 16 ? ' class="long"' : ''}>${esc(a)}＝${esc(f)}</span>`).join('')}</p>` : '';
}

/**
 * 問題文や解説が窓に入りきらないときは、足りない高さだけ戦場を縮めて窓に回す（モンスターの絵より文を読むほうが大事）。
 * 折り返しは画面の大きさで変わるので、文字数では決めず、出してから測る。縮める限度は style.css の --battle-min
 */
function makeRoomForText() {
  game.style.setProperty('--room', '0px');
  const lack = Math.max(0, messageEl.scrollHeight - messageEl.clientHeight) + answersLack();
  if (lack > 1) game.style.setProperty('--room', `${lack + 2}px`);
}

/** 答えのボタンの文（.choice の最後の子）と、それを入れるのに要るボタンの中の高さ */
const choiceButtons = () => [...answersEl.querySelectorAll<HTMLElement>('.choice:not(.ox):not(.decide)')].filter(b => b.lastElementChild);
const textFits = (btn: HTMLElement) => {
  const cs = getComputedStyle(btn);
  // 枠の飾り（::after）がはみ出しているので、ボタンの scrollHeight ではなく、文の高さを中身の高さと比べる
  return (btn.lastElementChild as HTMLElement).offsetHeight <= btn.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) + 1;
};

/**
 * 答えのボタンの文が入りきらない高さ。ボタンは同じ高さの行に並ぶので、いちばん足りないボタンの不足 × ボタンの数。
 * 長い選択肢がボタンからはみ出して隣と重なり、読めなかったため（21回目のプレイテスト）。
 * 組み合わせは2列に同じ高さの行で並ぶので、いちばん足りない項目の不足 × 行の数
 */
function answersLack(): number {
  if (answersEl.classList.contains('tactics')) return tacticsLack();
  if (answersEl.classList.contains('feedback')) return 0;
  const match = answersEl.classList.contains('match');
  const btns = match ? [...answersEl.querySelectorAll<HTMLElement>('.match-item')] : choiceButtons();
  const rows = match ? Math.max(0, ...[...answersEl.querySelectorAll('.match-col')].map(c => c.querySelectorAll('.match-item').length)) : btns.length;
  let worst = 0;
  for (const btn of btns) {
    const cs = getComputedStyle(btn);
    const need = (btn.lastElementChild as HTMLElement).offsetHeight + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
    worst = Math.max(worst, need - btn.clientHeight);
  }
  return worst > 1 ? Math.ceil(worst * rows) : 0;
}
/**
 * 作戦の欄が入りきらない高さ（見出し・敵の予告の説明・3つのボタンの、縮める前の高さの合計と比べる）。
 * 予告の説明を作戦の欄に移したので、狭い画面で「攻める」が欄の外へ押し出されないよう、足りない分は戦場を縮めて回す
 */
function tacticsLack(): number {
  const cs = getComputedStyle(answersEl);
  const kids = [...answersEl.children] as HTMLElement[];
  const gap = parseFloat(cs.rowGap) || 0;
  // 作戦のボタンは、押しやすい高さ（2.6行ぶん）を下回らないように数える
  const minButton = parseFloat(cs.fontSize) * 2.6;
  const need = kids.reduce((n, k) => n + (k.classList.contains('tactic') ? Math.max(k.scrollHeight, minButton) : k.scrollHeight), 0)
    + gap * Math.max(0, kids.length - 1) + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  return Math.max(0, Math.ceil(need - answersEl.clientHeight));
}
addEventListener('resize', () => {
  if (opts) makeRoomForText();
  placeHint();
});

/** ゲーム画面の中での、要素の中心の座標 */
function centerOf(el: HTMLElement) {
  const g = game.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return { x: r.left - g.left + r.width / 2, y: r.top - g.top + r.height / 2, width: r.width, height: r.height, left: r.left - g.left, top: r.top - g.top };
}

function showHint(html: string | null, force = false) {
  formHintUp = false;
  hintEl.hidden = !html || !(force || opts?.hints);
  if (html) hintEl.innerHTML = html;
  placeHint();
}

/**
 * 吹き出しを、いまの戦場の下端（問題文と答えの窓のすぐ上）に置く。
 * 戦場の高さは問題の長さや答え方（組み合わせ・並べ替えは答えの欄を広げる）で変わるので、決まった割合では置かず、出すたびに測る。
 * 決まった割合のときは、初めての組み合わせ・並べ替えで問題文の1行目を隠していた（17・19・20回目のプレイテスト）
 */
function placeHint() {
  if (hintEl.hidden) return;
  const g = game.getBoundingClientRect();
  const f = field.getBoundingClientRect();
  let bottom = g.bottom - f.bottom + 10;
  hintEl.style.bottom = `${Math.round(bottom)}px`;
  // 狭い画面で敵の予告の帯（2行になることがある）にかかるなら、問題文の窓の上（HP の段）まで下げられる分だけ下げる
  const h = hintEl.getBoundingClientRect();
  const intent = intentEl.hidden ? null : intentEl.getBoundingClientRect();
  const message = messageEl.closest('.window')?.getBoundingClientRect();
  if (intent && message && h.top < intent.bottom + 4) {
    const room = message.top - 4 - h.bottom;
    bottom -= Math.max(0, Math.min(intent.bottom + 4 - h.top, room));
    hintEl.style.bottom = `${Math.round(bottom)}px`;
  }
}

/** 昇格試験の札：何問目か、何問正解したか、合格まであと何問か */
function updateSheet() {
  if (!state || !opts) return;
  if (opts.kind === 'check') {
    sheet.className = 'm-crystal';
    sheet.innerHTML = `<img class="m-crystal-gem" src="${asset(UI_ART.crystal)}" alt=""><span>適性検査</span>`;
    return;
  }
  if (opts.arena) {
    sheet.className = 'm-arena-sheet';
    sheet.innerHTML = opts.arena.sheet(state.answeredCount, state.phase === 'question');
    return;
  }
  const exam = state.config.exam!;
  const n = Math.min(state.answeredCount + (state.phase === 'question' ? 1 : 0), exam.questions);
  const need = Math.max(0, exam.pass - state.correctCount);
  const left = exam.questions - state.answeredCount;
  const status =
    need === 0 ? '合格ライン到達！' : need > left ? `合格ラインに届かない……` : `合格まで あと${need}問`;
  sheet.className = 'm-exam-sheet';
  // 「第4問 / 10」と「合格まで あと5問」は途中で折らない。狭い画面では「―」の所でだけ2行に分ける
  sheet.innerHTML = `<small>${esc(opts.examTitle ?? '昇格試験')}</small><b>第${n}問 <span>/ ${exam.questions}</span></b><span class="m-exam-status"><span>正解 ${state.correctCount}問 ―</span> <span>${status}</span></span>`;
}

// ===== 制限時間（左上の円が減っていく） =====
const timerBox = $('timerBox');
function drawTimer(left: number, limit: number) {
  $('timeRing').style.strokeDashoffset = String(100 * (1 - left / limit));
  $('timeText').textContent = String(Math.ceil(left));
  timerBox.classList.toggle('danger', left <= 5);
}

function startTimer(limit: number, already = 0) {
  timerBox.hidden = false;
  timerStart = performance.now() - already * 1000;
  let lastTick = 0;
  const loop = () => {
    const elapsed = (performance.now() - timerStart) / 1000;
    const left = Math.max(0, limit - elapsed);
    drawTimer(left, limit);
    // 残り5秒からは、1秒ごとに秒読みの音
    const sec = Math.ceil(left);
    if (sec <= 5 && sec > 0 && sec !== lastTick) {
      lastTick = sec;
      playSe('tick');
    }
    if (left <= 0) {
      onTimeout();
      return;
    }
    timerFrame = requestAnimationFrame(loop);
  };
  loop();
}

function stopTimer() {
  cancelAnimationFrame(timerFrame);
  timerBox.classList.remove('danger');
  return frozen && state ? state.current.timeLimit : (performance.now() - timerStart) / 1000;
}

// ===== 出題 =====
async function showQuestion() {
  if (!state) return;
  const p = state.current;
  revenge = revengeNow(false);
  orderPicked = [];
  multiPicked = [];
  cutGone = [];
  matchLinks.clear();
  matchSelected = null;
  answersEl.innerHTML = '';
  answersEl.className = 'window answers';
  showFigure();
  askingSince = null;
  tacticChosen = false;
  frozen = false;
  cutUsed = false;
  timerBox.classList.remove('frozen');
  drawTimer(p.timeLimit, p.timeLimit);
  // 時計は動き出すときに出す（作戦を選ぶあいだに、残り秒数から問題の長さが透けないように）
  timerBox.hidden = true;
  if (isTest()) updateSheet();
  showRuleTag();
  showIntent();
  if (p.ramped) {
    // 連続正解が続いたので、難しい問題が来た
    rampedCount++;
    // 敵のHPの棒にかからないよう、戦場のまん中より少し上に出す（棒の下に潜って字が切れていた。22回目のプレイテスト）
    const c = centerOf(field);
    playSe('hard');
    popText(pops, `${state!.streak}問連続正解！ 難問！`, c.x, c.top + c.height * 0.42, 'rule-pop streak');
  }
  // 読み込み直す前に問題文がもう出ていたら、作戦は選び直させず（保存した作戦のまま）、残り時間から続ける
  const already = resumeAsked;
  resumeAsked = null;
  if (already !== null) await askQuestion(p, already);
  else if (usesTactics()) {
    // 作戦は問題文の前に選ぶ。問題文の窓には次の問題の札（難しさ・答え方）だけを出し、答えの欄に作戦を並べる。
    // 問題文を読んでから選べると、分かる問題なら「攻める」が常に正しくなり、作戦を選び分けなくなるため（19回目のプレイテスト）。
    // 時計は問題文が出てから動かす（作戦を選ぶあいだは問題が見えないので、考える時間にはならない）
    setMessage(previewCard(p));
    const tactic = await askTactic();
    if (!tactic) {
      await timeUp();
      return;
    }
    state = chooseTactic(state, tactic);
    tacticChosen = true;
    checkpoint();
    renderHand();
    if (tactic !== 'normal') {
      const c = centerOf(field);
      // 敵の絵に重ならないよう、左寄りに出す
      popText(pops, `${TACTICS[tactic].name}！`, c.left + c.width * 0.22, c.top + c.height * 0.55, `tactic-pop t-${tactic}`);
    }
    await askQuestion(p);
  } else {
    await askQuestion(p);
  }
  renderHand();
}

/** 問題文を打ち出し、打ち終えたら用語に点線を引いてから、答えのボタンを出して時計を動かす */
async function askQuestion(p: PresentedQuestion, already = 0) {
  const q = p.question as QuizQuestion;
  // 前にまちがえた問題は、問題文の上にも「リベンジ」の札を付ける（作戦を選ばない戦いでも分かるように）
  showFigure(q.figure);
  await say(q.text, 18, revenge ? 'リベンジ' : '', abbrLine(q));
  $('messageText').innerHTML = withTerms(q.text, termsFor(q, false));
  renderAnswers();
  allyCut();
  // いちばん最初の問題では、時計を動かす前に残り時間の円と選択肢を指す（円は、時計を動かす前から満タンで見せておく）
  if (!already && opts?.coach?.due('ask').length) {
    timerBox.hidden = false;
    drawTimer(p.timeLimit, p.timeLimit);
    await coachAt(['ask']);
  }
  teachForm();
  startTimer(p.timeLimit, already);
  // 問題文が出た時刻を残す（読み込み直しで、問題を見てから作戦を選び直したり、時間を最初からにしたりできないように）
  askingSince = Date.now() - already * 1000;
  checkpoint();
  opts?.arena?.onAsk(state?.answeredCount ?? 0, p.timeLimit);
  if (p.extended) fireRelic('log', `制限時間+${LOG_EXTRA_SECONDS}秒`);
}

/** ペアテストの仲間：4択（3択以上）の問題で、まちがいの選択肢を1つ消してくれる */
function allyCut() {
  if (!state || !opts?.ally || state.current.question.type !== 'choice' || isOxQuestion(state.current.question)) return;
  const one = cutChoices(state.current).slice(0, 1);
  if (!one.length) return;
  cutGone = one;
  answersEl.querySelectorAll<HTMLButtonElement>('[data-index]').forEach(b => {
    if (one.includes(Number(b.dataset.index))) {
      b.disabled = true;
      b.classList.add('cut');
    }
  });
  const c = centerOf(field);
  // 文字の絵がある「切り分け！」を出す（手札の「仲間」の札で、仲間がしたと分かる）
  popText(pops, '切り分け！', c.x, c.top + c.height * 0.3, 'item-pop');
}

/** 作戦を選ぶあいだ、問題文の窓に出す次の問題の札。ボスのルール・誓約「札が見えない」では伏せる */
function previewCard(p: PresentedQuestion): string {
  if (!state || hidesPreview(state.config, state.current.rule)) {
    const why = (state?.current.rule ?? state?.config.rule) === 'blind' ? '何を元にテストするのか分からない……！' : '誓約により、札が見えない！';
    return `<span class="q-tag">次の問題</span><div class="q-preview blind"><b>？？？</b></div><p class="q-preview-note">${why}</p>`;
  }
  const { form, level } = questionPreview(p.question, !!p.ramped);
  const lv = level === '易しい' ? 'easy' : level === 'ふつう' ? 'normal' : 'hard';
  const again = revenge ? '<b class="q-revenge">リベンジ</b>' : '';
  // 連続正解で来た難問は、札の下に知らせる（正解で回復することも、作戦を選ぶ判断に使えるよう先に）
  const ramp = p.ramped && state ? `<p class="q-preview-note ramp">${state.streak}問連続正解の難問。正解するとHP+${RAMP_HEAL}</p>` : '';
  // 「作戦を選ぶと、問題が出る」は、初めて作戦を選ぶときに、その場の案内で言う（毎ターン出していた。2026-12-08）
  const note = revenge ? '前にまちがえた問題' : '';
  return `<span class="q-tag">次の問題</span><div class="q-preview"><b class="q-level lv-${lv}">${level}</b><b class="q-form">${form}</b>${again}</div>${ramp}${note ? `<p class="q-preview-note">${note}</p>` : ''}`;
}

/** いまの問題が初めての答え方なら、答え方の案内を出す（この戦闘で1回だけ） */
function teachForm() {
  if (!state) return;
  const form = formOf(state.current.question);
  const hint = FORM_HINTS[form];
  if (!hint || !formsToTeach.includes(form)) return;
  formsToTeach = formsToTeach.filter(f => f !== form);
  showHint(hint, true);
  formHintUp = true;
}

/**
 * 初めての答え方の案内は、選択肢を1つ押したら消す（操作が分かったあとも、問題文の札や HP の上に残っていたため。17回目のプレイテスト）
 */
function dropFormHint() {
  if (!formHintUp) return;
  formHintUp = false;
  showHint(null);
}

/**
 * 作戦のボタンを答えの欄に出し、選ばれるのを待つ（数字のキーでも選べる）。
 * 問題文はまだ出ていないので、選択肢と取りちがえることはない。戦場（敵の絵と予告）は隠さない
 */
function askTactic(): Promise<Tactic | null> {
  answersEl.className = 'window answers tactics';
  answersEl.innerHTML = `<p class="tactic-head">作戦を選ぶ</p>${intentDetail()}` + TACTIC_IDS.map((id, i) =>
    `<button class="tactic t-${id}" data-tactic="${id}"><span class="key">${i + 1}</span><span><b>${TACTICS[id].name}</b><small>${tacticNote(id)}</small></span></button>`).join('');
  return new Promise(resolve => {
    tacticPick = t => {
      tacticPick = null;
      if (t) playSe('tactic');
      answersEl.innerHTML = '';
      answersEl.className = 'window answers';
      // 作戦を選ぶあいだに開いた遺物の一覧は、問題が出る前に閉じる（開いたまま問題文・HP・手札を隠していた。24回目のプレイテスト）
      relicPanel.hidden = true;
      // 背水は作戦を選ぶあいだだけ使えるので、選んだら手札を押せない形に戻す
      renderHand();
      resolve(t);
    };
    answersEl.querySelectorAll<HTMLButtonElement>('[data-tactic]').forEach(b => b.addEventListener('click', () => tacticPick?.(b.dataset.tactic as Tactic)));
    // 「ふつう」に先にフォーカスを当てない。キーボードでは数字のキーで選ぶ（敵が「あらわれた！」の文を Enter で送るつもりの押下で、
    // 予告が大振りでも作戦が「ふつう」に決まっていた。34回目のプレイテスト）
    (document.activeElement as HTMLElement | null)?.blur();
    // 作戦を選ぶあいだは、背水だけが使える（HPが3割以下のとき）
    renderHand();
    // 予告してくる敵との初めての戦い・初めての難問なら、作戦のボタンを出したところで、その場の案内（案内のあいだはボタンを押せない）
    void coachAt(state?.current.ramped ? ['tactic', 'ramp'] : ['tactic']);
  });
}

/** 試験・適性検査・闘技場（敵のHPや作戦が無い）で出してよい案内 */
const TEST_COACH: readonly CoachId[] = ['timer', 'choices', 'explain'];

/** その場の案内：場面に合わせて、まだ案内していないものを指して1行ずつ出し、出したものを記録する */
async function coachAt(scenes: CoachScene[]) {
  const c = opts?.coach;
  if (!c) return;
  const ids = [...new Set(scenes.flatMap(s => c.due(s)))].filter(id => !isTest() || TEST_COACH.includes(id));
  if (!ids.length) return;
  c.learn(await showCoach(ids));
}

/** 作戦のボタンの説明。背水を使ったら、守る・攻めるはその1問だけの効き目に書き換える */
function tacticNote(id: Tactic): string {
  // 予告が見えていれば、受けるダメージを数字で出す（38回目のプレイテストで、「反撃4倍」の言葉だけでは、攻めて正解して80受けることが読めなかった）
  const f = state && !state.lastStand ? forecast(state, id) : null;
  if (f) {
    const deal = id === 'guard' ? '攻撃3/4・' : id === 'attack' ? `攻撃${TACTICS.attack.deal}倍・` : '';
    return `${deal}反撃${f.counter ? ` −${f.counter}` : 'なし'}・ミス −${f.miss}`;
  }
  // 最後のルートコーズの第2形態では、攻めると正解しても反撃が重い
  const heavier = state?.config.phase2?.attackCounter;
  if (id === 'attack' && heavier && state?.awakenAt !== undefined && !state.lastStand) return `与えるダメージ${TACTICS.attack.deal}倍・反撃${TACTICS.attack.counter * heavier}倍・ミス${TACTICS.attack.take}倍`;
  if (!state?.lastStand || id === 'normal') return TACTICS[id].note;
  return id === 'guard' ? '背水：倒れずにHP1で踏みとどまる' : `背水：与えるダメージ${LAST_STAND_DEAL}倍・ミスは2倍`;
}

/** 敵の予告を出す（予告を使わない戦闘では隠す） */
function showIntent() {
  if (!state) return;
  intentEl.hidden = !state.config.intents;
  if (intentEl.hidden) return;
  const id = state.current.shownIntent;
  intentEl.className = `intent i-${id}`;
  // 戦場の札は名前だけにする。説明は作戦を選ぶ欄に、連続正解の難問は次の問題の札に出す。
  // 説明と難問の行まで戦場に出していたころは、スマホの縦持ちで札が敵の絵の大半を隠していた（22回目のプレイテスト）
  intentEl.innerHTML = `<b>敵の予告</b><span>${id === 'unknown' ? '？？？' : INTENTS[id].name}</span>`;
  void intentEl.offsetWidth;
  intentEl.classList.add('pop');
  // 灯は伏せられた戦いでは毎問効くので、一言はその戦いの最初だけにし、あとは光らせるだけにする
  if (state.current.revealed) {
    fireRelic('lamp', lampTold ? undefined : '伏せられた予告が見える');
    lampTold = true;
  }
}

// ===== 道具のカード（手札） =====

/** いまその道具を使えるか */
function canUse(id: ItemId): boolean {
  if (!state) return false;
  // 応急手当（最後のルートコーズだけ）は、作戦を選ぶあいだも問題が出ているあいだも使える。HPが満タンなら使わない
  if (id === 'firstaid') return state.phase === 'question' && state.playerHp < state.config.playerMaxHp;
  // 背水だけは、作戦を選ぶあいだ（問題文の前）に使う。HPが3割以下のとき
  if (id === 'laststand') return !!tacticPick && canLastStand(state);
  // ほかは問題が出ているあいだだけ使える（次の問題を出している途中は busy だが、選択肢が並んだら使ってよい）
  if (state.phase !== 'question' || tacticPick) return false;
  if (id === 'cut') return !cutUsed && cutChoices(state.current).length > 0;
  if (id === 'debugger') return !frozen;
  return !retryArmed;
}

/** 戦闘で使える道具のカードを、HPの横に並べる。押すと使う */
function renderHand() {
  const cards = hand.map((id, i) => ({ id, i })).filter(c => usableInBattle(c.id, opts?.kind ?? ''));
  const lastStand = !!state?.lastStand;
  const tactic = tacticChip();
  const relics = relicButton();
  handEl.hidden = isTest() || (!cards.length && !retryArmed && !reviewArmed && !lastStand && !tactic && !relics);
  handEl.innerHTML =
    cards
      // 背水は使えるときだけ光らせる（使える場面が「HPが少なく、作戦を選ぶあいだ」に限られ、見落としやすいので）
      .map(({ id, i }) => `<button class="hand-card${id === 'laststand' && canUse(id) ? ' ready' : ''}${canUse(id) ? '' : ' off'}" data-hand="${i}" aria-haspopup="dialog" aria-label="${esc(ITEMS[id].name)}" title="${esc(ITEMS[id].effect)}">
        <img src="${asset(ITEMS[id].image)}" alt=""><span>${esc(ITEMS[id].name)}</span></button>`)
      .join('') +
    (retryArmed ? '<span class="hand-armed">リトライ準備OK</span>' : '') +
    (reviewArmed ? '<span class="hand-armed">レビュー</span>' : '') +
    (lastStand ? '<span class="hand-armed laststand">背水の陣</span>' : '') +
    (opts?.ally ? '<span class="hand-armed ally">仲間</span>' : '') +
    tactic +
    toggleChips() +
    relics;
  handEl.querySelectorAll<HTMLButtonElement>('[data-hand]').forEach(b => b.addEventListener('click', () => openCardPanel(Number(b.dataset.hand))));
  handEl.querySelectorAll<HTMLButtonElement>('[data-toggle]').forEach(b => b.addEventListener('click', () => flipTactic(b.dataset.toggle as Tactic)));
  handEl.querySelector<HTMLButtonElement>('[data-relics]')?.addEventListener('click', () => toggleRelicPanel());
  // 答えたあと・戦いの終わりには、開いている一覧と説明を閉じる（開いたまま解説や結果の画面を隠していた。23回目のプレイテスト）。
  // 問題が出ているあいだは、遺物の一覧の中身（いまの様子）を描き直し、カードの説明は閉じる（使ったあとは並びが変わるため）
  cardPanel.hidden = true;
  if (!state || state.phase !== 'question') relicPanel.hidden = true;
  else if (!relicPanel.hidden) toggleRelicPanel(true);
  // 手札が折り返して高くなると答えの欄が狭くなるので、戦場の縮め方を測り直す
  if (opts) makeRoomForText();
}

/** フィーチャートグル：問題文が出ているあいだ、いまの作戦以外の2つへ切り替えるボタン（この戦いで1回） */
function toggleChips(): string {
  if (!state || !toggleLeft || state.phase !== 'question' || tacticPick || !usesTactics()) return '';
  const others = TACTIC_IDS.filter(t => t !== state!.tactic);
  return `<span class="hand-toggle"><small>トグル</small>${others.map(t => `<button class="t-${t}" data-toggle="${t}">${TACTICS[t].name}</button>`).join('')}</span>`;
}

function flipTactic(t: Tactic) {
  if (!state || !toggleLeft || state.phase !== 'question' || busy) return;
  toggleLeft = false;
  state = chooseTactic(state, t);
  checkpoint();
  playSe('tactic');
  const c = centerOf(field);
  popText(pops, `${TACTICS[t].name}！`, c.left + c.width * 0.22, c.top + c.height * 0.55, `tactic-pop t-${t}`);
  fireRelic('toggle');
  renderHand();
}

/**
 * いまの作戦の札（手札の並び、トグルの前に出す。問題文が出ているあいだだけ）。
 * 作戦は問題文の前に選ぶので、問題を読むうちに何を選んだか分からなくなり、トグルで切り替えたあとも見えなかったため（21回目のプレイテスト）。
 * 戦場の札に置くと、答えが多くて戦場が縮んだときに隠れるので、いつも見える手札の並びに置く
 */
function tacticChip(): string {
  if (!state || state.phase !== 'question' || tacticPick || !usesTactics() || isTest()) return '';
  const t = state.tactic;
  const held = state.lastStand && t !== 'normal' ? '<small>背水</small>' : '';
  return `<span class="hand-tactic t-${t}"><small>作戦</small>${TACTICS[t].name}${held}</span>`;
}

/** 作戦を選ぶ欄に出す、敵の予告の説明（遺物で変わることも書く） */
function intentDetail(): string {
  if (!state || !state.config.intents) return '';
  const p = state.current;
  const id = p.shownIntent;
  // 予告の名前は戦場の敵の上の札に出ているので、ここでは効き目だけを言う（同じ画面で二度言っていた。2026-12-08）
  const head = id === 'unknown' ? '<b>予告</b>次の行動が読めない' : `<b>予告</b>${INTENTS[id].note}`;
  const notes = [
    ...(p.revealed ? ['モニタリングの灯で見えた'] : []),
    // テストハーネスは、その階の最初の1問で、正解したあとの反撃を止める（帯が「正解しても敵が反撃」のままで、効いたのが分からなかった）
    ...(state.config.relics?.harness && state.answeredCount === 0 && (id === 'unknown' || INTENTS[id].counter > 0) ? ['テストハーネス：この問題は、正解すれば反撃を受けない'] : []),
  ];
  return `<p class="tactic-intent i-${id}">${head}${notes.map(n => `<small>${n}</small>`).join('')}</p>`;
}

/** アサーションで、いま与えるダメージがいくつ増えているか（持っていなければ null） */
function assertionNow(): number | null {
  const a = state?.config.relics?.assertion;
  return a === undefined || !state ? null : a + state.correctCount;
}

/**
 * 手札の並びに置く遺物のボタン。押すと持っている遺物の名前・効き目・いまの様子を一覧で出す（押しても使われない）。
 * 戦場に小さな絵だけ並べていたころは、名前も効き目も分からず、答えの欄が大きいと絵が隠れていた（22回目のプレイテスト、5人とも）
 */
function relicButton(): string {
  const relics = opts?.relics ?? [];
  if (!relics.length || isTest()) return '';
  const plus = assertionNow();
  return `<button class="hand-relics" data-relics aria-haspopup="dialog" title="持っている遺物">${relics.map(r => `<img src="${asset(RELICS[r].image)}" alt="" data-relic="${r}">`).join('')}<span>遺物${plus ? `<b>+${plus}</b>` : ''}</span></button>`;
}

/** 遺物の一覧の、いまの様子 */
function relicNow(r: RelicId): string {
  if (!state) return '';
  if (r === 'assertion') return `いま、与えるダメージ +${assertionNow() ?? 0}`;
  if (r === 'harness') return state.answeredCount === 0 ? 'この戦いの最初の1問で効く' : 'この戦いではもう効いた';
  if (r === 'toggle') return toggleLeft ? 'この戦いでまだ使える' : 'この戦いではもう使った';
  if (r === 'lamp') {
    if (state.config.vows?.includes('dark')) return '誓約「予告が見えない」には効かない';
    return state.config.trap || state.config.rule === 'hidden' ? 'この戦いで効いている' : 'この戦いでは予告が見えるので、出番なし';
  }
  if (r === 'log') return state.lastResult && !state.lastResult.correct ? 'この問題は時間がのびている' : 'まちがえた次の問題で効く';
  return '階を突破するたびに効く';
}

function toggleRelicPanel(open = relicPanel.hidden) {
  relicPanel.hidden = !open || !(opts?.relics?.length);
  if (relicPanel.hidden) return;
  relicPanel.innerHTML = `<p class="relic-panel-head">持っている遺物<small>この潜りのあいだだけ効く</small></p>` + (opts?.relics ?? []).map(r =>
    `<div class="relic-panel-row"><img src="${asset(RELICS[r].image)}" alt=""><span><b>${RELICS[r].name}</b><small>${RELICS[r].effect}</small><em>${relicNow(r)}</em></span></div>`).join('');
  const b = handEl.querySelector<HTMLElement>('[data-relics]')?.getBoundingClientRect();
  const g = game.getBoundingClientRect();
  if (b) {
    // ボタンの上に開く。上の空きに入りきらなければ、一覧の中を流す（画面の上へはみ出していた）
    relicPanel.style.right = `${Math.max(4, g.right - b.right)}px`;
    relicPanel.style.bottom = `${g.bottom - b.top + 6}px`;
    relicPanel.style.maxHeight = `${Math.max(120, b.top - g.top - 10)}px`;
  }
}
// 一覧とカードの説明は、ほかの場所を押すか、Esc で閉じる
document.addEventListener('pointerdown', e => {
  const t = e.target as HTMLElement;
  if (!relicPanel.hidden && !relicPanel.contains(t) && !t.closest('[data-relics]')) relicPanel.hidden = true;
  if (!cardPanel.hidden && !cardPanel.contains(t) && !t.closest('[data-hand]')) cardPanel.hidden = true;
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    relicPanel.hidden = true;
    cardPanel.hidden = true;
  }
});

/** いまそのカードを使えない理由（説明に出す） */
function cardWhy(id: ItemId): string {
  if (id === 'laststand') return 'HPが3割以下のとき、作戦を選ぶあいだに使える';
  if (id === 'firstaid') return state && state.playerHp >= state.config.playerMaxHp ? 'HPが満タン' : '問題が出ているあいだに使える';
  if (!state || state.phase !== 'question' || tacticPick) return '問題が出ているあいだに使える';
  if (id === 'cut') return cutUsed ? 'この問題ではもう使った' : 'この問題の答え方には使えない';
  if (id === 'debugger') return 'この問題ではもう時間を止めている';
  if (id === 'retry') return 'もう準備してある';
  return '';
}

/**
 * 手札のカードを押したら、名前と効き目を出し、「使う」で使う（押しただけでは使わない）。
 * 押すとその場で使っていたころは、何のカードか確かめたくて押すと使ってしまっていた（スマホでは名前も出ない。23回目のプレイテスト）
 */
function openCardPanel(index: number) {
  const id = hand[index];
  if (!id) return;
  const ok = canUse(id);
  const why = cardWhy(id);
  cardPanel.innerHTML = `<p class="relic-panel-head">${esc(ITEMS[id].name)}</p><p class="card-panel-effect">${esc(ITEMS[id].effect)}</p>${ok ? '' : `<p class="card-panel-why">いまは使えない：${why}</p>`}
    <div class="card-panel-buttons"><button class="sub" data-card="cancel">やめる</button><button data-card="use"${ok ? '' : ' disabled'}>使う</button></div>`;
  cardPanel.hidden = false;
  const b = handEl.querySelector<HTMLElement>(`[data-hand="${index}"]`)?.getBoundingClientRect();
  const g = game.getBoundingClientRect();
  if (b) {
    // 押したカードの右上に出す。画面の左からはみ出さないよう、窓の幅の分だけ右へ寄せる（縦持ちで手札を左から並べたら、左端のカードの説明が切れた。37回目のプレイテスト）
    cardPanel.style.right = `${Math.min(Math.max(4, g.right - b.right - 40), g.width - cardPanel.offsetWidth - 4)}px`;
    cardPanel.style.bottom = `${g.bottom - b.top + 6}px`;
    cardPanel.style.maxHeight = `${Math.max(120, b.top - g.top - 10)}px`;
  }
  cardPanel.querySelector<HTMLButtonElement>('[data-card="cancel"]')?.addEventListener('click', () => (cardPanel.hidden = true));
  cardPanel.querySelector<HTMLButtonElement>('[data-card="use"]')?.addEventListener('click', () => {
    cardPanel.hidden = true;
    playItem(index);
  });
  (cardPanel.querySelector<HTMLButtonElement>('[data-card="use"]:not(:disabled)') ?? cardPanel.querySelector<HTMLButtonElement>('[data-card="cancel"]'))?.focus({ preventScroll: true });
}

/**
 * 遺物が効いた瞬間に、手札の並びの遺物のボタンを光らせ、戦場の右下に名前と効き目を少し長く出す（what が無ければ光らせるだけ）。
 * 戦場のまん中に1秒ほど出していたころは、5人とも気づかなかった（22回目のプレイテスト）
 */
function fireRelic(id: RelicId, what?: string) {
  const button = handEl.querySelector<HTMLElement>('[data-relics]');
  if (!button || handEl.hidden) return;
  const icon = button.querySelector<HTMLElement>(`[data-relic="${id}"]`);
  button.classList.remove('fired');
  icon?.classList.remove('fired');
  void button.offsetWidth;
  button.classList.add('fired');
  icon?.classList.add('fired');
  if (!what) return;
  playSe('relic');
  // 戦場の右下（遺物のボタンのすぐ上）に出す。戦場の中に置くので、解説が出て戦場が縮んでも、解説の文にはかからない。続けて効いたら上へ積む
  const toast = document.createElement('div');
  toast.className = 'relic-toast';
  toast.innerHTML = `<img src="${asset(RELICS[id].image)}" alt=""><span><b>${RELICS[id].name}</b>${what}</span>`;
  toast.style.bottom = `calc(.4em + ${field.querySelectorAll('.relic-toast').length * 2.9}em)`;
  field.appendChild(toast);
  toast.addEventListener('animationend', () => toast.remove(), { once: true });
}

function playItem(index: number) {
  const id = hand[index];
  if (!state || !id || !canUse(id)) return;
  hand.splice(index, 1);
  // リトライは、まちがえて効いたときに使ったことにする（効かないまま戦闘が終われば、カードは持ち枠に残る）
  if (id !== 'retry') opts?.onUseItem?.(id);
  playSe('item');
  const c = centerOf(field);
  popText(pops, ITEMS[id].name + '！', c.x, c.top + c.height * 0.3, 'item-pop');
  if (id === 'cut') {
    cutUsed = true;
    // 仲間がもう1つ消していれば、それも数えて、消すのは合わせて2つまで
    const most = cutChoices(state.current).length;
    const gone = [...cutGone, ...cutChoices(state.current).filter(i => !cutGone.includes(i))].slice(0, most);
    cutGone = gone;
    // 「2つ選べ」は、消した選択肢を選んでいたら外して、出し直す
    if (state.current.question.type === 'multi') {
      multiPicked = multiPicked.filter(i => !gone.includes(i));
      renderAnswers();
    } else answersEl.querySelectorAll<HTMLButtonElement>('[data-index]').forEach(b => {
      if (gone.includes(Number(b.dataset.index))) {
        b.disabled = true;
        b.classList.add('cut');
      }
    });
  } else if (id === 'debugger') {
    // 時間を止める。止めた問題はクリティカルにならない（答えたときの経過時間を制限時間として扱う）
    frozen = true;
    cancelAnimationFrame(timerFrame);
    timerBox.classList.remove('danger');
    timerBox.classList.add('frozen');
    $('timeText').textContent = '∞';
  } else if (id === 'retry') retryArmed = true;
  else if (id === 'firstaid') {
    const before = state.playerHp;
    state = healPlayer(state, FIRST_AID_HP);
    checkpoint();
    const hp = centerOf($('hpFill').parentElement!);
    playSe('heal');
    // 満タンを超えた分は出さない（実際に増えた分）
    popText(pops, `+${state.playerHp - before}`, hp.left + hp.width * 0.3, hp.y - hp.height * 1.5, 'heal-pop');
    updateBars();
  } else if (id === 'laststand') {
    state = useLastStand(state);
    checkpoint();
    // 作戦のボタンの説明を、背水の効き目に書き換える
    answersEl.querySelectorAll<HTMLElement>('[data-tactic]').forEach(b => {
      b.querySelector('small')!.textContent = tacticNote(b.dataset.tactic as Tactic);
    });
  }
  renderHand();
}

function renderAnswers() {
  drawAnswers();
  // 組み合わせ問題などは答えの欄が広く、問題文の窓が細くなって行が増えるので、出したあとで測り直す
  makeRoomForText();
}

function drawAnswers() {
  if (!state) return;
  const p = state.current;
  const q = p.question;
  const ox = isOxQuestion(q);
  answersEl.classList.remove('feedback');
  answersEl.classList.toggle('order', q.type === 'order');
  answersEl.classList.toggle('ox', ox);
  answersEl.classList.toggle('match', q.type === 'match');
  answersEl.classList.toggle('multi', q.type === 'multi');
  if (q.type === 'match') {
    renderMatch();
    return;
  }
  if (q.type === 'multi') {
    renderMulti();
    return;
  }
  if (q.type === 'choice') {
    const label = (idx: number) =>
      ox ? `<img class="ox-mark" src="${asset(OX_MARKS[idx])}" alt="${esc(q.choices[idx])}">` : `<span>${esc(q.choices[idx])}</span>`;
    answersEl.innerHTML = p.choiceOrder
      .map((idx, i) => `<button class="choice${ox ? ' ox' : ''}" data-index="${idx}"><span class="key">${i + 1}</span>${label(idx)}</button>`)
      .join('');
    answersEl.querySelectorAll<HTMLButtonElement>('[data-index]').forEach(btn =>
      btn.addEventListener('click', () => submit({ type: 'choice', index: Number(btn.dataset.index) }, btn)),
    );
    shrinkToFit(answersEl);
    return;
  }
  const picked = orderPicked.length
    ? orderPicked.map(item => `<span class="chip">${esc(item)}</span>`).join('<span>→</span>') +
      '<button class="undo" data-undo>↶ 1つ戻す</button>'
    : '<span class="hint">選んだ順にここへ並ぶよ</span>';
  answersEl.innerHTML = `<div class="order-picked">${picked}</div>${p.orderItems
    .map((item, i) => `<button class="choice" data-item="${esc(item)}" ${orderPicked.includes(item) ? 'disabled' : ''}><span class="key">${i + 1}</span><span>${esc(item)}</span></button>`)
    .join('')}`;
  answersEl.querySelectorAll<HTMLButtonElement>('[data-item]').forEach(btn => btn.addEventListener('click', () => pickOrder(btn.dataset.item!)));
  answersEl.querySelector('[data-undo]')?.addEventListener('click', undoOrder);
  shrinkToFit(answersEl);
}

/**
 * 「2つ選べ」：選択肢を押すと選び、もう一度押すと外す。2つ選ぶと「決める」が押せる。
 * 問題文の上に「2つ選ぶ」の札を付ける（作戦を選ぶあいだは「次の問題」の札なので、選択肢を出すときに付ける）
 */
function renderMulti() {
  if (!state || state.current.question.type !== 'multi') return;
  const q = state.current.question;
  const left = MULTI_PICKS - multiPicked.length;
  answersEl.innerHTML =
    state.current.choiceOrder
      .map((idx, i) => {
        const on = multiPicked.includes(idx);
        const gone = cutGone.includes(idx);
        return `<button class="choice${on ? ' picked' : ''}${gone ? ' cut' : ''}" data-index="${idx}" aria-pressed="${on}" ${gone ? 'disabled' : ''}><span class="key">${on ? '✓' : i + 1}</span><span>${esc(q.choices[idx])}</span></button>`;
      })
      .join('') +
    `<button class="choice decide" data-decide ${left ? 'disabled' : ''}>${left ? `あと${left}つ選ぶ` : '決める'}</button>`;
  answersEl.querySelectorAll<HTMLButtonElement>('[data-index]').forEach(btn => btn.addEventListener('click', () => pickMulti(Number(btn.dataset.index))));
  answersEl.querySelector('[data-decide]')?.addEventListener('click', decideMulti);
  if (!messageEl.querySelector('.q-tag.multi')) messageEl.insertAdjacentHTML('afterbegin', '<span class="q-tag multi">2つ選ぶ</span>');
  shrinkToFit(answersEl);
}

/** 「2つ選べ」の選択肢を押したとき：選んでいれば外し、まだ2つ選んでいなければ選ぶ（2つ選んだあとは、外すまで選べない） */
function pickMulti(idx: number) {
  if (!state || busy || state.phase !== 'question' || state.current.question.type !== 'multi') return;
  dropFormHint();
  if (multiPicked.includes(idx)) multiPicked = multiPicked.filter(i => i !== idx);
  else if (multiPicked.length < MULTI_PICKS) multiPicked = [...multiPicked, idx];
  else return;
  renderMulti();
  if (multiPicked.length === MULTI_PICKS) answersEl.querySelector<HTMLButtonElement>('[data-decide]')?.focus({ preventScroll: true });
}

function decideMulti() {
  if (multiPicked.length !== MULTI_PICKS) return;
  submit({ type: 'multi', indices: multiPicked.slice() }, null);
}

/**
 * 選択肢の文が長くて枠からはみ出すときは、収まるまで字を小さくする。
 * 折り返しは画面の大きさで変わるので、文字数では決めず、出してから測る
 */
function shrinkToFit(root: HTMLElement) {
  // 出した直後はまだ答えの欄の大きさが決まりきっていないので、次の描画の前に測る
  requestAnimationFrame(() => refit(root));
}
/**
 * 字を元の大きさに戻して、入りきらない高さだけ戦場を縮め直し、それでも入らなければ字を縮める。
 * 答えの欄が出たあとで大きさが変わったとき、字を縮めるだけで戦場を縮め直さず、317幅で「2つ選べ」が 11px になっていた（39回目のプレイテストのあと）
 */
function refit(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('.choice').forEach(b => {
    b.style.fontSize = '';
    b.style.lineHeight = '';
  });
  // 組み合わせの列の幅も測り直す（答えの欄が隠れているあいだに出すと、幅が測れず決まらないままだった）
  if (root.querySelector('.match')) fitMatchText();
  if (opts) makeRoomForText();
  fitChoices(root);
}
/** 選択肢の字のいちばん小さい大きさ（docs/game_uiux.md の、スマホの補助の字の下限） */
const MIN_CHOICE_PX = 11;
function fitChoices(root: HTMLElement) {
  const btns = [...root.querySelectorAll<HTMLElement>('.choice:not(.ox)')].filter(b => b.lastElementChild);
  // 測り直すときは、前に縮めた大きさを外してから測る
  btns.forEach(b => {
    b.style.fontSize = '';
    b.style.lineHeight = '';
  });
  // 組み合わせの項目は元から字が小さい（.86em・.74em）ので、em ではなく今の大きさから縮める
  const bases = btns.map(b => parseFloat(getComputedStyle(b).fontSize));
  // 入りきらないボタンがあれば、全部のボタンを同じ割合で縮める（1つずつ縮めると、同じ問題で選択肢ごとに字の大きさが変わるため）。
  // 11px より小さくはしない（スマホの組み合わせの字が約10px になり読みにくかった。30回目のプレイテスト）
  let shrunk = false;
  for (let step = 1; step <= 5 && !btns.every(textFits); step++) {
    shrunk = true;
    btns.forEach((b, i) => {
      b.style.fontSize = `${Math.max(MIN_CHOICE_PX, bases[i] * (1 - step * 0.06))}px`;
      // 組み合わせの項目は CSS で行を詰めてあるので、そのままにする（広げると、かえって入らなくなる）
      if (!b.classList.contains('match-item')) b.style.lineHeight = '1.12';
    });
  }
  // 字を縮めると折れる位置が変わり、「活用できていな／い人材」のように語の途中で折れることがあるので、折り直す（39回目のプレイテストのあと）
  if (shrunk) rebreakMatchText();
}
// 答えの欄の大きさが、出したあとで変わったら（戦場が縮む・隠れていた欄が出る など）、選択肢の字の大きさを測り直す。
// 出した直後の1回だけ測っていたころは、地下迷宮の部屋の1問で「2つ選ぶ」の選択肢が縮まず、上下の行と重なった（24回目のプレイテスト）
let refitFrame = 0;
new ResizeObserver(() => {
  if (!answersEl.querySelector('.choice:not(.ox)')) return;
  cancelAnimationFrame(refitFrame);
  refitFrame = requestAnimationFrame(() => refit(answersEl));
}).observe(answersEl);
// 字のフォントを読み込み終えると文の長さが変わるので、測り直す（答えの欄の大きさは変わらないので、上の見張りでは気づけない）
document.fonts?.addEventListener('loadingdone', () => {
  if (!answersEl.querySelector('.choice:not(.ox)')) return;
  cancelAnimationFrame(refitFrame);
  refitFrame = requestAnimationFrame(() => refit(answersEl));
});

/** 組み合わせ問題で、最後に結んだ1組をほどく（選びかけの項目があれば、その選択だけ消す） */
function undoMatch() {
  if (!state || busy || state.phase !== 'question') return;
  if (matchSelected) matchSelected = null;
  else {
    const last = [...matchLinks.keys()].pop();
    if (last !== undefined) matchLinks.delete(last);
  }
  renderAnswers();
}

/** 並べ替え問題で、最後に選んだ1つを戻す */
function undoOrder() {
  if (!state || busy || state.phase !== 'question') return;
  orderPicked.pop();
  renderAnswers();
}

function pickOrder(item: string) {
  if (!state || busy || state.phase !== 'question' || state.current.question.type !== 'order') return;
  if (orderPicked.includes(item)) return;
  dropFormHint();
  orderPicked.push(item);
  if (orderPicked.length === state.current.question.items.length) {
    submit({ type: 'order', sequence: orderPicked.slice() }, null);
  } else {
    renderAnswers();
  }
}

// ===== 組み合わせ問題（左右の項目を線で結ぶ） =====
const linkedLeftOf = (right: string) => [...matchLinks].find(([, r]) => r === right)?.[0];

function renderMatch() {
  if (!state) return;
  const p = state.current;
  const item = (side: 'left' | 'right', value: string, key: string, link: string | undefined) => {
    const linkIndex = link === undefined ? -1 : p.matchLeft.indexOf(link);
    const selected = matchSelected?.side === side && matchSelected.value === value;
    // 長い文は2行に折り返すので、字を小さくして枠に収める
    return `<button class="choice match-item${selected ? ' selected' : ''}${value.length > 15 ? ' long' : ''}" data-side="${side}" data-value="${esc(value)}"${
      linkIndex >= 0 ? ` data-link="${linkIndex}"` : ''
    }><span class="key">${key}</span><span>${esc(value)}</span></button>`;
  };
  answersEl.innerHTML = `<div class="match">
    <svg class="match-lines" aria-hidden="true"></svg>
    <div class="match-col">${p.matchLeft.map((l, i) => item('left', l, String(i + 1), matchLinks.has(l) ? l : undefined)).join('')}</div>
    <div class="match-col">${p.matchRight.map((r, i) => item('right', r, MATCH_KEYS[i], linkedLeftOf(r))).join('')}</div>
  </div>`;
  answersEl.querySelectorAll<HTMLButtonElement>('.match-item').forEach(btn =>
    btn.addEventListener('click', () => pickMatch(btn.dataset.side as 'left' | 'right', btn.dataset.value!)),
  );
  fitMatchText();
  shrinkToFit(answersEl);
  drawMatchLines();
}

/**
 * 組み合わせの項目の文を、列の幅に合わせて折る。列の幅は画面で変わるので、文字数では決めず、出してから測る。
 * 1. 列の幅は、その列でいちばん長い「折れない単位」（複合語の中の1語・文節の頭の語）が入るだけは取る。
 *    左右の合計が欄に入らないときは、比で縮める（そのときは、入りきらない1語を字の途中で折るしかない）
 * 2. ブラウザは、文節（word-break: auto-phrase）が行に入りきらないと「テストモニタリ／ングと」のように
 *    字の途中で折る。そう折れた項目だけ、単位の切れ目に <wbr> を入れ、そこでだけ折る（.words）。
 *    折れなかった項目は文節のまま（切れ目を足すと「テスト／技法」のように複合語の中で折れやすくなるため）
 */
function fitMatchText() {
  const box = answersEl.querySelector<HTMLElement>('.match');
  // 隠れているあいだ（幅が0）は測れないので、次に出すときに任せる
  if (!box?.offsetWidth || !canSegment) return;
  const items = (col: Element) => [...col.querySelectorAll<HTMLElement>('.match-item')];
  // 字の幅は小数まで測る（scrollWidth などは整数に丸められ、1px 足りないだけの語を見逃す）
  const width = (el: Element) => el.getBoundingClientRect().width;
  // 列ごとに、いちばん長い単位の幅（need）と、いちばん長い項目を1行に並べたときの幅（line）
  const cols = [...box.querySelectorAll('.match-col')].map(col => {
    const sizes = items(col).map(btn => {
      const label = btn.lastElementChild as HTMLElement;
      label.innerHTML = breakUnits(btn.dataset.value!).map(u => `<span class="keep">${esc(u)}</span>`).join('');
      // 文の外に要る幅：番号・すき間・左の余白と枠（文の左端まで）と、右の余白と枠
      const cs = getComputedStyle(btn);
      const around = label.getBoundingClientRect().left - btn.getBoundingClientRect().left + parseFloat(cs.paddingRight) + parseFloat(cs.borderRightWidth);
      const units = [...label.children].map(width);
      return { need: Math.max(...units) + around, line: units.reduce((a, b) => a + b, 0) + around };
    });
    return { need: Math.max(0, ...sizes.map(s => s.need)), line: Math.max(1, ...sizes.map(s => s.line)) };
  });
  const room = width(box) - parseFloat(getComputedStyle(box).columnGap);
  const scale = Math.min(1, room / (cols[0].need + cols[1].need));
  cols.forEach(({ need, line }, i) => {
    box.style.setProperty(`--col-min-${i}`, `${scale < 1 ? Math.floor(need * scale) : Math.ceil(need)}px`);
    // 残りの幅は、文の長さの比で分ける（左が短い語ばかりの問題で、右の長い文に幅を回す。決まった比だと6組の問題が縦にはみ出す）
    box.style.setProperty(`--col-fr-${i}`, `${line.toFixed(1)}fr`);
  });
  rebreakMatchText();
}

/** 組み合わせの項目のうち、字の途中で折れたものだけ、単位の切れ目（<wbr>）でだけ折るようにする */
function rebreakMatchText() {
  if (!canSegment) return;
  answersEl.querySelectorAll<HTMLElement>('.match-item').forEach(btn => {
    const label = btn.lastElementChild as HTMLElement;
    const text = btn.dataset.value!;
    label.textContent = text;
    label.classList.remove('words');
    if (!breaksMidWord(text, lineStarts(label))) return;
    label.innerHTML = breakUnits(text).map(esc).join('<wbr>');
    label.classList.add('words');
  });
}

/** 文が折り返された位置（2行目以降の頭が何字目か）。1字ずつの位置を測り、上へずれた所を行の頭とみなす */
function lineStarts(el: HTMLElement): number[] {
  const node = el.firstChild;
  if (!(node instanceof Text)) return [];
  const range = document.createRange();
  const starts: number[] = [];
  let top: number | undefined;
  for (let i = 0; i < node.length; i++) {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const rect = range.getClientRects()[0];
    if (!rect) continue;
    if (top !== undefined && rect.top > top + rect.height / 2) starts.push(i);
    top = rect.top;
  }
  return starts;
}

/** 結んだ組を線で描く。答え合わせの後は、正しい組み合わせを緑、まちがえて結んだ組を赤の点線で描く */
function drawMatchLines() {
  const box = answersEl.querySelector<HTMLElement>('.match');
  const svg = box?.querySelector('svg');
  const q = state?.current.question;
  if (!state || !box || !svg || q?.type !== 'match') return;
  const b = box.getBoundingClientRect();
  svg.setAttribute('viewBox', `0 0 ${b.width} ${b.height}`);
  const find = (side: string, value: string) =>
    [...box.querySelectorAll<HTMLElement>(`[data-side="${side}"]`)].find(el => el.dataset.value === value)!.getBoundingClientRect();
  const isAnswer = (l: string, r: string) => q.pairs.some(([x, y]) => x === l && y === r);
  const lines: [string, string, string][] =
    state.phase === 'question'
      ? [...matchLinks].map(([l, r]) => [l, r, `c${state!.current.matchLeft.indexOf(l)}`])
      : [...[...matchLinks].filter(([l, r]) => !isAnswer(l, r)).map(([l, r]): [string, string, string] => [l, r, 'ng']), ...q.pairs.map(([l, r]): [string, string, string] => [l, r, 'ok'])];
  svg.innerHTML = lines
    .map(([l, r, cls]) => {
      const a = find('left', l);
      const c = find('right', r);
      const x1 = a.right - b.left, y1 = a.top + a.height / 2 - b.top;
      const x2 = c.left - b.left, y2 = c.top + c.height / 2 - b.top;
      return `<g class="${cls}"><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/><circle cx="${x1}" cy="${y1}" r="4"/><circle cx="${x2}" cy="${y2}" r="4"/></g>`;
    })
    .join('');
}
window.addEventListener('resize', () => {
  fitMatchText();
  drawMatchLines();
});

/** 項目を押したとき：反対側の項目を選んでいれば結ぶ。結んである項目を押すと外す */
function pickMatch(side: 'left' | 'right', value: string) {
  if (!state || busy || state.phase !== 'question') return;
  const q = state.current.question;
  if (q.type !== 'match') return;
  dropFormHint();
  const unlink = (s: 'left' | 'right', v: string) => {
    const left = s === 'left' ? v : linkedLeftOf(v);
    if (left !== undefined) matchLinks.delete(left);
  };
  if (matchSelected && matchSelected.side !== side) {
    const left = side === 'left' ? value : matchSelected.value;
    const right = side === 'right' ? value : matchSelected.value;
    unlink('left', left);
    unlink('right', right);
    matchLinks.set(left, right);
    matchSelected = null;
  } else {
    unlink(side, value);
    const same = matchSelected?.side === side && matchSelected.value === value;
    matchSelected = same ? null : { side, value };
  }
  renderMatch();
  if (matchLinks.size === q.pairs.length) submit({ type: 'match', pairs: [...matchLinks] }, null);
}

// ===== 解答と演出 =====
/** いまの戦いの途中を保存してもらう（問題を引き直せないよう、問題が出たときと答えたときに呼ぶ） */
function checkpoint() {
  if (!state || !opts?.onCheckpoint) return;
  // 1回だけのもので、使えるはずなのにもう無いものは、使った
  const used: Once[] = [...(opts.review && !reviewArmed ? ['review' as const] : []), ...(opts.toggle && !toggleLeft ? ['toggle' as const] : [])];
  const asking = state.phase !== 'question' ? {} : askingSince !== null ? { asking: askingSince } : tacticChosen ? { chose: true } : {};
  opts.onCheckpoint({ state: snapshotBattle(state), answers: [...answers], ramped: rampedCount, lastResponse, ...(used.length ? { used } : {}), ...asking });
}

function record() {
  if (!state?.lastResult) return;
  const q = state.current.question as QuizQuestion;
  answers.push({ id: q.id, genre: q.genre, correct: state.lastResult.correct });
}

async function submit(response: Response, chosen: HTMLButtonElement | null) {
  if (!state || busy || state.phase !== 'question') return;
  // リトライの準備ができていれば（レビューの誘いを受けた階も）、まちがえても1回だけダメージを受けずに答え直す（時間は止めない）。
  // レビューを先に使う（カードを残すため）
  if ((reviewArmed || retryArmed) && !isCorrect(state.current.question, response)) {
    const by = reviewArmed ? 'レビュー' : 'リトライ';
    if (reviewArmed) reviewArmed = false;
    else {
      retryArmed = false;
      opts?.onUseItem?.('retry');
    }
    const c = centerOf(field);
    playSe('guard');
    popText(pops, `${by}！ ダメージなし`, c.left + c.width * 0.2, c.top + c.height * 0.45, 'item-pop');
    if (chosen) {
      chosen.disabled = true;
      chosen.classList.add('wrong');
    } else {
      orderPicked = [];
      multiPicked = [];
      matchLinks.clear();
      matchSelected = null;
      renderAnswers();
    }
    renderHand();
    // レビューを使ったことを残す（読み込み直して使い直せないように）
    checkpoint();
    return;
  }
  busy = true;
  const elapsed = stopTimer();
  lastResponse = response;
  state = answerQuestion(state, response, elapsed);
  renderHand();
  record();
  checkpoint();
  if (state.current.question.type === 'order') renderAnswers();
  markAnswers(chosen);
  await playOutcome();
  await arenaReveal(elapsed, false);
  showFeedback();
  busy = false;
}

/** 闘技場：自分が答えたら、全員の○×と点を見せる（闘技場の側で演出する） */
async function arenaReveal(elapsed: number, timedOut: boolean) {
  if (!opts?.arena || !state?.lastResult) return;
  const q = state.current.question;
  const near = !timedOut && !state.lastResult.correct && q.type === 'multi' && lastResponse?.type === 'multi' && lastResponse.indices.some(i => q.answers.includes(i));
  await opts.arena.onAnswer({ i: state.answeredCount - 1, correct: state.lastResult.correct, elapsed, limit: state.current.timeLimit, timedOut, near });
  updateSheet();
}

async function onTimeout() {
  // 作戦を選んでいるあいだに時間が切れた：作戦の枠を閉じる。時間切れの続きは、出題の途中（showQuestion）でやる
  if (tacticPick) {
    tacticPick(null);
    return;
  }
  if (!state || busy || state.phase !== 'question') return;
  busy = true;
  await timeUp();
  busy = false;
}

/** 時間切れにして、結果と解説を出す */
async function timeUp() {
  if (!state || state.phase !== 'question') return;
  stopTimer();
  lastResponse = partialResponse(state.current.question, orderPicked, [...matchLinks], multiPicked);
  state = timeoutQuestion(state);
  renderHand();
  record();
  checkpoint();
  markAnswers(null);
  await playOutcome();
  await arenaReveal(state.current.timeLimit, true);
  showFeedback();
}

function markAnswers(chosen: HTMLButtonElement | null) {
  if (!state) return;
  const q = state.current.question;
  answersEl.querySelectorAll<HTMLButtonElement>('button').forEach(btn => {
    btn.disabled = true;
    if (q.type === 'choice') {
      const isAnswer = Number(btn.dataset.index) === q.answer;
      if (isAnswer) btn.classList.add('correct');
      else if (btn === chosen) btn.classList.add('wrong');
      else btn.classList.add('dim');
    }
    if (q.type === 'multi' && btn.dataset.index !== undefined) {
      const idx = Number(btn.dataset.index);
      if (q.answers.includes(idx)) btn.classList.add('correct');
      else if (multiPicked.includes(idx)) btn.classList.add('wrong');
      else btn.classList.add('dim');
    }
  });
  if (q.type === 'order') {
    const box = answersEl.querySelector('.order-picked');
    box?.classList.add(state.lastResult?.correct ? 'correct' : 'wrong');
  }
  if (q.type === 'match') {
    answersEl.querySelectorAll<HTMLElement>('[data-side="left"]').forEach(el => {
      const ok = q.pairs.some(([l, r]) => l === el.dataset.value && matchLinks.get(l) === r);
      el.classList.add(ok ? 'correct' : 'wrong');
    });
    drawMatchLines();
  }
}

/** 「正解！」を画面の真ん中に叩きつける。着地に合わせて揺れ・フラッシュ・衝撃波・集中線を出す */
async function slamCorrect(big: boolean) {
  playSe('correct');
  const c = centerOf(field);
  const x = c.x, y = c.top + c.height * 0.4;
  const verdict = slamText(pops, '正解！', x, y, 'slam-good', big ? 380 : 150);
  await verdict.landed;
  shake(game, big ? 14 : 6, 320);
  if (big) {
    screenFlash(game, 'rgba(255, 255, 235, .75)', 240);
    shockwave(pops, x, y, c.width * 0.75);
    speedLines(pops, x, y, Math.max(c.width, c.height) * 1.5);
    particles.burst(x, y, GOLD_COLORS, 34, 9);
  }
  return verdict.done;
}

/** 敵をのけぞらせる（中央寄せの translateX(-50%) を保ったまま動かす） */
function knockback(strength: number) {
  if (reducedMotion()) return;
  const k = strength;
  enemyWrap.animate(
    [
      { transform: 'translateX(-50%)' },
      { transform: `translateX(calc(-50% + ${k * 0.6}%)) translateY(${-k * 0.4}%) rotate(${k * 0.5}deg) scale(${1 - k * 0.012})`, offset: 0.25 },
      { transform: `translateX(calc(-50% - ${k * 0.2}%)) rotate(${-k * 0.15}deg)`, offset: 0.6 },
      { transform: 'translateX(-50%)' },
    ],
    { duration: 320, easing: 'ease-out' },
  );
}

async function playOutcome() {
  if (!state?.lastResult || !opts) return;
  const r = state.lastResult;
  const big = opts.fx !== false;
  // 第1形態を倒した：本当の姿の場面は解説のあと（goNext）。それまでは第1形態の絵のまま
  awakenPending = !!r.awakened;
  // 迷宮の部屋の1問勝負：倒す演出はせず、正解なら「やられ」の絵（宝箱は開いた絵）、まちがいなら「攻撃」の絵（宝箱は罠）にして一言
  if (opts.roomQuiz) {
    if (r.correct) {
      await slamCorrect(big);
      setSprite('hurt');
      await say(opts.roomQuiz.won, 22);
    } else {
      playSe(r.timedOut ? 'timeout' : 'wrong');
      const c = centerOf(field);
      popText(pops, r.timedOut ? '時間切れ！' : 'ざんねん！', c.left + c.width * 0.2, c.top + c.height * 0.45, 'verdict-bad');
      setSprite('attack');
      await say(opts.roomQuiz.miss, 22);
    }
    await wait(400);
    return;
  }
  // 前にまちがえた問題に正解したら、「正解！」に少し遅れて「リベンジ成功！」を戦場の下のほうに出す（待たずに次の演出へ進む）
  if (r.correct && revenge) {
    void wait(big ? 450 : 150).then(() => {
      const c = centerOf(field);
      popText(pops, 'リベンジ成功！', c.x, c.top + c.height * 0.8, 'rule-pop');
    });
  }
  // 試験と適性検査は、敵がいないので〇×の判定だけ見せる
  if (isTest()) {
    if (r.correct) await slamCorrect(big);
    else {
      playSe(r.timedOut ? 'timeout' : 'wrong');
      const c = centerOf(field);
      popText(pops, r.timedOut ? '時間切れ！' : 'ざんねん！', c.left + c.width * 0.2, c.top + c.height * 0.45, 'verdict-bad');
      await wait(700);
    }
    updateSheet();
    return;
  }
  if (r.lied) revealLie();
  if (r.correct) {
    // 1. 「正解！」をダン！と出す
    const verdictDone = slamCorrect(big);
    await wait(big ? 520 : 200);
    // 2. 斬撃を何発か入れる。当たるたびに光らせ、のけぞらせ、粒を散らす
    const attackLine = say(`あなたの ${pick(ATTACK_NAMES)}！`, 22);
    const e = centerOf(enemyImg);
    const hits = !big ? 1 : r.critical ? 4 : 2;
    const GAP = 110;
    slash(pops, e.x, e.y, e.width * 0.9, r.critical, hits, GAP);
    playSe('slash');
    setSprite('hurt');
    for (let i = 0; i < hits; i++) {
      await wait(i === 0 ? 140 : GAP);
      const jx = e.x + (Math.random() - 0.5) * e.width * 0.25;
      const jy = e.y + (Math.random() - 0.5) * e.height * 0.2;
      impact(pops, jx, jy, e.width * (r.critical ? 0.75 : 0.55), r.critical);
      playSe('hit');
      enemyImg.classList.add('hit');
      setTimeout(() => enemyImg.classList.remove('hit'), 70);
      knockback(r.critical ? 9 : 6);
      particles.burst(jx, jy, ENEMY_COLORS, r.critical ? 30 : 18, r.critical ? 10 : 7);
      shake(game, r.critical ? 12 : 7, 220);
    }
    // 3. ダメージを大きく出す。クリティカルは画面ごと寄せて揺らす
    if (r.critical) {
      playSe('critical');
      screenFlash(game, 'rgba(255, 214, 77, .6)', 320);
      if (big && !reducedMotion()) field.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)', offset: 0.3 }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' });
      shake(game, 20, 480);
      // CRITICAL!! は、正解！と同じように叩きつけて、火花を散らす
      const label = slamText(pops, 'CRITICAL!!', e.x, e.y - e.height * 0.34, 'slam-critical', big ? 300 : 160);
      void label.landed.then(() => big && particles.burst(e.x, e.y - e.height * 0.34, ['#ffb347', '#ff6b3d', '#fff3a8', '#ffffff'], 26, 9));
    }
    popText(pops, String(r.damageToEnemy), e.x + e.width * 0.14, e.y - e.height * 0.1, `damage big${r.critical ? ' critical' : ''}`);
    if (r.assertion) fireRelic('assertion', `ダメージ+${r.assertion}`);
    if (r.blocked) {
      playSe('guard');
      popText(pops, '効いてない！ 2問続けて正解しよう', e.x, e.y + e.height * 0.12, 'rule-pop');
    }
    // 一度だけ起き上がるボス・第2形態になるボスは、いったんHPを0まで減らして見せてから起き上がらせる
    if (r.revived || r.awakened) setBar('enemyFill', 'enemyLag', 0);
    else updateBars();
    // 難問に正解して回復した：反撃を受ける前のHPまで棒を戻して見せ、緑の数字を出す（反撃は enemyStrike で減らす）
    if (r.healed) {
      const before = state!.playerHp + r.damageToPlayer - (r.awakeHeal ?? 0);
      setBar('hpFill', 'hpLag', before / state!.config.playerMaxHp);
      $('hpText').textContent = `${before} / ${state!.config.playerMaxHp}`;
      const hp = centerOf($('hpFill').parentElement!);
      playSe('heal');
      popText(pops, `+${r.healed}`, hp.left + hp.width * 0.3, hp.y - hp.height * 1.5, 'heal-pop');
    }
    showCombo(r.streak);
    if (r.revived) {
      await Promise.all([attackLine, verdictDone, wait(big ? 500 : 250)]);
      await reviveBoss();
      return;
    }
    // 第1形態を倒したら、HPの棒を0のまま、まずとどめの問題の解説を読ませる。本当の姿の場面は「次の問題へ」を押してから（goNext）。
    // 答えた直後に始めていたころは、正誤も解説も見ないまま会話が続いた（37回目のプレイテスト）
    if (r.awakened) {
      await Promise.all([attackLine, verdictDone, wait(big ? 500 : 250)]);
      return;
    }
    // とどめの一撃なら、解説を待たずにその場で倒れる
    if (state.enemyHp <= 0) {
      await Promise.all([attackLine, wait(big ? 420 : 200)]);
      await knockOut();
      return;
    }
    await Promise.all([attackLine, verdictDone, wait(big ? 560 : 300)]);
    // 倒しきれなければ、敵は予告どおりに反撃してくる
    if (r.damageToPlayer > 0) await enemyStrike(r.damageToPlayer, `${quoted(opts.enemy)}の 反撃！`);
    if (r.harnessed) fireRelic('harness', '反撃を受けない');
    // 正解したターンの反撃でHPが尽きたら、力尽きる（まちがえて倒れたのとは違い、拾ったものは持ち帰れる）
    if (r.exhausted) {
      const pc = centerOf(field);
      popText(pops, '力尽きた…', pc.x, pc.top + pc.height * 0.55, 'rule-pop');
      await say('反撃でHPが尽きた……。正解したので、拾ったものは持ち帰れる！', 22);
    }
    setSprite('idle');
    return;
  }

  comboEl.hidden = true;
  playSe(r.timedOut ? 'timeout' : 'wrong');
  const fc = centerOf(field);
  popText(pops, r.timedOut ? '時間切れ！' : 'ざんねん！', fc.left + fc.width * 0.2, fc.top + fc.height * 0.45, 'verdict-bad');
  if (opts.kind === 'wanted') {
    // 手配書の討伐は1問勝負。まちがえるとバグに逃げられる（ダメージは無い）
    await say(`${quoted(opts.enemy)}に 逃げられた……`, 22);
    await wait(400);
    return;
  }
  speech.textContent = pick(opts.taunts);
  speech.hidden = false;
  await enemyStrike(r.damageToPlayer, `${quoted(opts.enemy)}の 開き直り！`, r.regen);
  speech.hidden = true;
  // 聞き返すボス：まちがえた問題が、少しあとにもう一度出る
  if (r.echo) {
    const plate = centerOf(enemyPlate);
    popText(pops, 'この問題、あとでまた聞かれる！', plate.x, plate.y + plate.height * 1.6, 'rule-pop');
    await wait(500);
  }
}

/** 敵が飛びかかってきて、HPが減る（まちがえたときの攻撃と、正解したあとの反撃） */
async function enemyStrike(damage: number, line: string, regen = 0) {
  setSprite('attack');
  const lunge = reducedMotion()
    ? Promise.resolve()
    : enemyWrap.animate(
        [
          { transform: 'translateX(-50%) scale(1)' },
          { transform: 'translateX(-50%) translateY(6%) scale(1.22)', offset: 0.35 },
          { transform: 'translateX(-50%) scale(1)' },
        ],
        { duration: 520, easing: 'ease-in-out' },
      ).finished;
  const said = say(line, 22);
  await wait(200);
  playSe('damage');
  screenFlash(game, 'rgba(255, 50, 50, .55)');
  shake(game, 14, 420);
  const hp = centerOf($('hpFill').parentElement!);
  popText(pops, `-${damage}`, hp.left + hp.width * 0.3, hp.y - hp.height * 1.5, 'player-damage');
  // 背水で守っていて、HPが尽きるところを踏みとどまった
  if (state?.lastResult?.heldOn) {
    const c = centerOf(field);
    playSe('guard');
    popText(pops, '踏みとどまった！', c.x, c.top + c.height * 0.55, 'rule-pop held-pop');
  }
  if (regen) {
    const plate = centerOf(enemyPlate);
    playSe('heal');
    popText(pops, `+${regen} 自動で修復`, plate.x, plate.y + plate.height * 0.8, 'heal-pop');
  }
  updateBars();
  await Promise.all([lunge, said, wait(700)]);
  setSprite('idle');
}

/** 予告がウソだったと明かす（予告の札を本当の行動に書き換える） */
function revealLie() {
  if (!state) return;
  const real = state.current.intent;
  intentEl.className = `intent i-${real}`;
  intentEl.innerHTML = `<b>本当は</b><span>${INTENTS[real].name}</span>`;
  void intentEl.offsetWidth;
  intentEl.classList.add('pop');
  const plate = centerOf(enemyPlate);
  popText(pops, '予告はウソ！', plate.x, plate.y + plate.height, 'rule-pop');
}

/**
 * 文を出し、プレイヤーが押す（戦闘の画面のどこか・Enter・スペース）まで待つ。見せ場の説明を読み切れるように
 * （第2形態になる説明が1秒ほどで解説に替わり、5人とも読めなかった。35回目のプレイテスト）
 */
async function sayAndWait(text: string) {
  await say(text, 22);
  const mark = document.createElement('span');
  mark.className = 'say-next';
  mark.textContent = '▼';
  messageEl.append(mark);
  await new Promise<void>(done => {
    const finish = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      removeEventListener('keydown', onKey, true);
      game.removeEventListener('click', finish, true);
      mark.remove();
      done();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') finish(e); };
    addEventListener('keydown', onKey, true);
    game.addEventListener('click', finish, true);
  });
}

/** 最後のルートコーズが、本当の姿（第2形態）で起き上がる。絵を替え、HPの棒を第2形態の最大HPで満たす。heal はプレイヤーが回復したHP */
async function awakenBoss(heal: number) {
  if (!opts) return;
  // ボスの台詞が COMBO の絵に隠れないよう、説明のあいだは消しておく。とどめの問題の図も、本当の姿の絵を隠さないよう片づける（解説はもう読んだ）
  comboEl.hidden = true;
  showFigure();
  playSe('revive');
  enemyImg.classList.add('glitch');
  screenFlash(game, 'rgba(224, 79, 208, .7)', 480);
  shake(game, 18, 700);
  await wait(350);
  awakenPending = false;
  if (opts.phase2?.music) playMusic(opts.phase2.music);
  setSprite('attack');
  speech.textContent = 'あとで、あとで、ずーっとあとで！';
  speech.hidden = false;
  // 敵のHPの棒だけ満たす。自分のHPは、女神の祈りの文と一緒に増やす（先に増えていた。37回目のプレイテスト）
  if (state) setBar('enemyFill', 'enemyLag', state.enemyHp / state.config.enemyMaxHp);
  ruleTag.hidden = false;
  ruleTag.classList.remove('spent');
  ruleTag.textContent = '本当の姿：1問ごとに技が替わる';
  const plate = centerOf(enemyPlate);
  popText(pops, '本当の姿！', plate.x, plate.y + plate.height * 1.6, 'rule-pop');
  enemyImg.classList.remove('glitch');
  await sayAndWait(`${quoted(opts.enemy)}が 本当の姿を あらわした！`);
  updateBars();
  if (heal > 0) {
    const hp = centerOf($('hpFill').parentElement!);
    playSe('heal');
    popText(pops, `+${heal}`, hp.left + hp.width * 0.3, hp.y - hp.height * 1.5, 'heal-pop');
    await sayAndWait(`女神の 祈りで、HPが ${heal} 回復した！`);
  }
  await sayAndWait('ここからは、地域のルートコーズたちの技を1問ごとに使ってくる！ 左上の札を見て、作戦を選ぼう！');
  const p2 = state?.config.phase2;
  if (p2?.attackCounter) await sayAndWait('本当の姿は、攻めると正解しても反撃がとても重いよ！ 予告を見て、攻めどきを選んでね！');
  speech.hidden = true;
  setSprite('idle');
  if (state) showCombo(state.streak);
}

/** 倒したはずのボスが「直りました！」と起き上がる */
async function reviveBoss() {
  if (!opts) return;
  playSe('revive');
  setSprite('attack');
  speech.textContent = '直りました！';
  speech.hidden = false;
  enemyImg.classList.add('glitch');
  screenFlash(game, 'rgba(224, 79, 208, .5)', 320);
  shake(game, 10, 360);
  updateBars();
  ruleTag.textContent = '起き上がった！ 次はもう起きない';
  ruleTag.classList.add('spent');
  const plate = centerOf(enemyPlate);
  popText(pops, '起き上がった！', plate.x, plate.y + plate.height * 1.6, 'rule-pop');
  await say(`${quoted(opts.enemy)}が 起き上がった！ まだ直っていない！`, 22);
  enemyImg.classList.remove('glitch');
  await wait(500);
  speech.hidden = true;
  setSprite('idle');
}

/** 連続正解の数を出す（前の戦いから持ちこした分も含む。難問の札の「N問連続正解」と同じ数） */
function showCombo(streak: number) {
  if (streak < 2) {
    comboEl.hidden = true;
    return;
  }
  comboEl.hidden = false;
  setText(comboEl, `${streak} COMBO!`, 'combo');
  comboEl.animate([{ transform: 'scale(1.6) rotate(-8deg)' }, { transform: 'scale(1) rotate(-4deg)' }], { duration: 300, easing: 'ease-out', fill: 'forwards' });
}

/** 解説の窓に出す「正解」と「あなたの答え」 */
function answerLines(): string {
  if (!state?.lastResult) return '';
  const q = state.current.question;
  const r = lastResponse;
  const wrong = !state.lastResult.correct && r !== null;
  const timedOut = !!state.lastResult.timedOut;
  if (q.type === 'choice') {
    const show = (idx: number) =>
      isOxQuestion(q) ? `<img class="inline-mark" src="${asset(OX_MARKS[idx])}" alt="${esc(q.choices[idx])}">` : esc(q.choices[idx]);
    const yours = wrong && r.type === 'choice' ? `<span class="yours">あなたの答え：${show(r.index)}</span>` : '';
    return `<span>正解：${show(q.answer)}</span>${yours}`;
  }
  if (q.type === 'multi') {
    const names = (ids: number[]) => ids.map(i => esc(q.choices[i])).join(' ／ ');
    const mine = r?.type === 'multi' ? r.indices : [];
    const hits = multiHits(q, mine);
    // 1つだけ合っていても不正解なので、どこまで合っていたかを添える
    const note = hits === MULTI_PICKS ? '（2つとも合ってた。決める前に時間切れ）' : hits === 1 ? '（1つは合ってた）' : '';
    const yours = wrong && r.type === 'multi' ? `<span class="yours">あなたの答え${timedOut ? '（時間切れまで）' : ''}：${names(mine)}${note ? ` <small>${note}</small>` : ''}</span>` : '';
    return `<span>正解：${names(q.answers)}</span>${yours}`;
  }
  if (q.type === 'order') {
    const yours = wrong && r.type === 'order' ? `<span class="yours">あなたの答え${timedOut ? '（時間切れまで）' : ''}：${esc(r.sequence.join(' → '))}</span>` : '';
    return `<span>正解：${esc(q.items.join(' → '))}</span>${yours}`;
  }
  // 組み合わせ：正しい組を並べ、まちがえた組にはあなたの結び先を添える
  const given = new Map(r?.type === 'match' ? r.pairs : []);
  const items = q.pairs.map(([left, right]) => {
    const mine = given.get(left);
    const ng = mine !== right;
    const note = !ng ? '' : mine !== undefined ? ` <small>（あなた：${esc(mine)}）</small>` : timedOut && given.size ? ' <small>（入れる前に時間切れ）</small>' : '';
    return `<li${ng ? ' class="ng"' : ''}>${esc(left)} ― ${esc(right)}${note}</li>`;
  });
  return `<span>正解：</span><ul class="pairs">${items.join('')}</ul>`;
}

/** 解説のあとに次へ進むと、決着がつくか */
function willEnd() {
  if (!state) return false;
  const next = proceed(state).phase;
  return next === 'won' || next === 'lost';
}

/** 出典：シラバスのPDFが分かれば、別のタブで開くリンクにする */
function sourceLink(source: string) {
  const url = syllabusPdf(source);
  return url ? `<a href="${url}" target="_blank" rel="noopener noreferrer" title="シラバスのPDFを別のタブで開く">${esc(source)}</a>` : esc(source);
}

function showFeedback() {
  if (!state?.lastResult || !opts) return;
  renderHand();
  const r = state.lastResult;
  const q = state.current.question;
  const verdict = r.correct
    ? `<span class="verdict good">正解！${revenge ? ' リベンジ成功！' : ''}${r.healed ? ` 難問クリアでHP+${r.healed}` : ''}${r.critical && !isTest() ? ' クリティカル！' : ''}${r.streak >= 2 && !isTest() ? ` ${r.streak}問連続正解！` : ''}</span>`
    : `<span class="verdict bad">${r.timedOut ? '時間切れ…' : '不正解…'}</span>`;
  // 背水で守って、HPが尽きるところを踏みとどまった（演出の文字はすぐ消えるので、解説の行にも残す）
  const held = r.heldOn ? '<span class="verdict held">背水で踏みとどまった！</span>' : '';
  setMessage(`<div class="answer-line">${verdict}${held}${answerLines()}</div>
    <div class="explain">${withTerms(q.explain, termsFor(q as QuizQuestion, true))}</div>${abbrLine(q as QuizQuestion, q.explain, true)}
    <div class="source">出典：${sourceLink(q.source)}${reportButton(q.id)}</div>`);
  wireReport(messageEl, () => q as QuizQuestion);
  // 正解のときは解説が目の前に出ているので、吹き出しで言い直さない
  showHint(opts.kind === 'check' && !r.correct ? 'まちがえても大丈夫。解説で覚えよう' : null);
  const next = document.createElement('button');
  next.className = 'choice next';
  next.id = 'nextBtn';
  next.innerHTML = opts.kind === 'check' ? '次へ ▶' : willEnd() ? opts.arena?.endLabel ?? '結果へ ▶' : '次の問題へ ▶';
  next.addEventListener('click', goNext);
  // 答えのボタンは片づけて、解説の窓を答えの欄まで広げる（正解とあなたの答えは窓の中に書く）
  answersEl.innerHTML = '';
  answersEl.classList.add('feedback');
  answersEl.appendChild(next);
  makeRoomForText();
  // 解説の窓が広がって戦場が縮んだので、吹き出しを置き直す
  placeHint();
  next.focus({ preventScroll: true });
  // 初めての正解・まちがい・正解のあとの反撃・力尽きて帰還・難問のまちがいを、その場で指して教える
  const scenes: CoachScene[] = [r.correct ? 'correct' : 'wrong'];
  if (r.critical) scenes.push('critical');
  if (r.correct && r.damageToPlayer > 0 && !r.exhausted) scenes.push('counter');
  if (r.exhausted) scenes.push('exhausted');
  if (!r.correct && state.current.ramped) scenes.push('rampMiss');
  void coachAt(scenes);
}

async function goNext() {
  if (!state || busy || state.phase !== 'feedback') return;
  busy = true;
  showHint(null);
  if (awakenPending && state.lastResult?.awakened) {
    answersEl.innerHTML = '';
    await awakenBoss(state.lastResult.awakeHeal ?? 0);
  }
  state = proceed(state);
  checkpoint();
  if (state.phase === 'won') await victory();
  else if (state.phase === 'lost') await defeat();
  else await showQuestion();
  busy = false;
}

// ===== 勝敗 =====
function end(won: boolean) {
  if (!state || !finish) return;
  const done = finish;
  finish = null;
  timerBox.hidden = true;
  handEl.hidden = true;
  handEl.innerHTML = '';
  relicPanel.hidden = true;
  cardPanel.hidden = true;
  showFigure();
  // 戦闘の画面は次の画面の下に残るので、押せるボタンを片づけておく（キーボードで触れないように）
  answersEl.innerHTML = '';
  done({ won, state, points: calcRewards(state).points, answers, ramped: rampedCount });
}

/** 敵を倒す演出（とどめの一撃の直後に流す）。解説を読んだあとは、そのまま結果へ進む */
async function knockOut() {
  if (!state || !opts || enemyDown) return;
  enemyDown = true;
  // ルートコーズを倒したときは、倒した音（聖魔法。4秒あって重なる）の代わりに、撃破のファンファーレを鳴らす
  const boss = opts.kind === 'boss' || opts.kind === 'final';
  playSe(boss ? 'bossDown' : 'defeat');
  timerBox.hidden = true;
  enemyPlate.hidden = true;
  intentEl.hidden = true;
  ruleTag.hidden = true;
  vowTag.hidden = true;
  placeTag.hidden = true;
  relicPanel.hidden = true;
  comboEl.hidden = true;
  const e = centerOf(enemyImg);
  const box = enemyImg.getBoundingClientRect();
  const size = Math.min(box.width, box.height); // object-fit: contain で表示される正方形の大きさ
  particles.dissolve(enemyImg, { x: e.x - size / 2, y: e.y - size / 2, width: size, height: size });
  enemyImg.classList.add('hidden-enemy');
  const sayLine = say(`${quoted(opts.enemy)}を たおした！`);
  // 討伐成功！・ルートコーズ撃破！：後光の前に書き文字を打ち出し、着地で光をはじけさせる（ルートコーズはバグった画素も飛び散る）
  const banner = document.createElement('div');
  banner.className = `banner${boss ? ' boss' : ''}`;
  setText(banner, boss ? 'ルートコーズ撃破！' : '討伐成功！', 'banner');
  banner.insertAdjacentHTML('afterbegin', '<i class="banner-rays" aria-hidden="true"></i>');
  game.appendChild(banner);
  banner.animate(
    [
      { transform: 'scale(2.6) rotate(-6deg)', opacity: 0 },
      { transform: 'scale(.94) rotate(0)', opacity: 1, offset: 0.22 },
      { transform: 'scale(1.05)', opacity: 1, offset: 0.3 },
      { transform: 'scale(1)', opacity: 1, offset: 0.36 },
      { transform: 'scale(1)', opacity: 1, offset: 0.85 },
      { transform: 'scale(1.1)', opacity: 0 },
    ],
    { duration: 1900, easing: 'ease-out' },
  );
  void wait(420).then(() => {
    if (!banner.isConnected || opts?.fx === false) return;
    const b = banner.getBoundingClientRect();
    const cx = b.x + b.width / 2;
    const cy = b.y + b.height / 2;
    screenFlash(game, boss ? 'rgba(255, 190, 245, .6)' : 'rgba(255, 245, 200, .6)', 280);
    shake(game, boss ? 12 : 7, 300);
    particles.burst(cx, cy, boss ? GLITCH_COLORS : GOLD_COLORS, boss ? 70 : 50, 11);
  });
  await Promise.all([sayLine, wait(1900)]);
  banner.remove();
}

async function victory() {
  if (!state || !opts) return;
  timerBox.hidden = true;
  if (!isTest() && !opts.roomQuiz) await knockOut(); // ふつうはとどめの時点で倒れているので、ここでは何もしない
  end(true);
}

async function defeat() {
  timerBox.hidden = true;
  handEl.hidden = true;
  if (isTest() || opts?.kind === 'wanted') {
    end(false);
    return;
  }
  game.classList.add('defeated');
  comboEl.hidden = true;
  await say('あなたは 力尽きた……');
  await wait(900);
  end(false);
}

// ===== 開始 =====
/** 戦闘を始める。決着がつくと結果を返す（画面は戦闘のまま残る） */
export async function runBattle(o: BattleOptions): Promise<BattleOutcome> {
  opts = o;
  game.style.setProperty('--room', '0px');
  answers = [];
  rampedCount = 0;
  formsToTeach = o.formHints ?? [];
  lastResponse = null;
  busy = true;
  enemyDown = false;
  hand = isTest() ? [] : [...(o.hand ?? [])];
  retryArmed = false;
  // 1回だけのものは、読み込み直す前に使っていたら戻さない
  reviewArmed = stillHas(!!o.review && !isTest(), 'review', o.resume);
  toggleLeft = stillHas(!!o.toggle, 'toggle', o.resume);
  lampTold = false;
  tacticPick = null;
  handEl.hidden = true;
  intentEl.hidden = true;
  relicPanel.hidden = true;
  // ボスのルールと、立てた誓約を札に出す（誓約は短い名前でまとめて1枚に）
  // 地下迷宮では、いま何階かを札に出す（階のあいだの画面にしか出ず、戦っているあいだ何階か分からなかった。21〜23回目のプレイテスト）
  placeTag.hidden = !o.place;
  placeTag.textContent = o.place ?? '';
  ruleTag.hidden = !o.config.rule;
  ruleTag.classList.remove('spent');
  ruleTag.textContent = o.config.rule ? BOSS_RULES[o.config.rule].tag : '';
  const vows = o.config.vows ?? [];
  vowTag.hidden = !vows.length;
  vowTag.textContent = vows.length ? `誓約 ${vows.map(v => VOWS[v].short).join('・')}` : '';
  awakenPending = false;
  // 敵と戦う戦い（試験・手配書を除く）では、連続正解が続くと難しい問題を先に出す。はじめての戦い（案内つき）では出さない
  const ramp = (o.kind === 'quest' || o.kind === 'boss' || o.kind === 'final') && !o.hints;
  // 続きから：保存した戦いを戻す。出ていた問題が無くなっていたら（問題を直したあと）、そのときのHPと連続正解で戦いを始め直す
  const byId = new Map(o.questions.map(q => [q.id, q] as const));
  const back = o.resume ? restoreBattle(o.resume.state, id => byId.get(id), { difficultyOf: ramp ? difficulty : undefined, solved: o.solved, asking: !!(o.resume.asking || o.resume.chose) }) : null;
  resumeAsked = back && back.phase === 'question' ? askedFor(o.resume) : null;
  if (back && o.resume) {
    state = back;
    // 本当の姿になったあとの戦いを続きから始めたときは、第2形態の曲にする
    if (back.awakenAt !== undefined && o.phase2?.music) playMusic(o.phase2.music);
    answers = [...o.resume.answers];
    rampedCount = o.resume.ramped;
    lastResponse = o.resume.lastResponse;
  } else {
    if (o.resume) answers = [...o.resume.answers];
    state = createBattle(o.questions, o.config, Math.random, {
      keepOrder: o.inOrder, playerHp: o.resume?.state.playerHp ?? o.startHp, streak: o.resume?.state.streak ?? o.streak,
      difficultyOf: ramp ? difficulty : undefined, solved: o.solved, asked: o.asked, fixedFirst: o.fixedFirst,
    });
  }
  checkpoint();
  const result = new Promise<BattleOutcome>(resolve => (finish = resolve));

  game.classList.remove('defeated');
  game.dataset.battle = o.kind;
  if (!isTest()) await Promise.all([loadArt(o.art ?? 'basic-1'), ...(o.phase2 ? [loadArt(o.phase2.art)] : [])]);
  bgImg.src = asset(isTest() && !o.arena ? 'bg_guild.png' : o.bg ?? 'bg_field.png');
  bgImg.style.filter = !isTest() && o.bgFilter && o.bgFilter !== 'none' ? o.bgFilter : '';
  comboEl.hidden = true;
  speech.hidden = true;
  answersEl.innerHTML = '';
  answersEl.className = 'window answers';
  setMessage('');
  showHint(null);
  setSprite('idle');
  enemyWrap.style.filter = o.tint && o.tint !== 'none' ? o.tint : '';
  enemyWrap.hidden = isTest();
  sheet.hidden = !isTest();
  enemyPlate.hidden = true;
  timerBox.hidden = true;
  $('hpBox').style.visibility = isTest() || o.kind === 'wanted' ? 'hidden' : '';
  // 縦持ちでは、HP を出さない戦いは HP の段ごと詰める（見えない棒の場所が、手札の上の隙間になっていた）
  $('hpBox').parentElement!.classList.toggle('no-hp', isTest() || o.kind === 'wanted');
  // 宝箱などの部屋の1問勝負では、敵のHPの棒を出さない（倒す相手ではないので）
  ($('enemyFill').parentElement as HTMLElement).style.visibility = o.roomQuiz ? 'hidden' : '';
  updateBars(true);
  particles.resize();

  if (isTest()) {
    updateSheet();
    await say(o.kind === 'check' ? '水晶に手をかざすと、問題が浮かんできた……！' : o.arena ? o.arena.intro : `${o.examTitle ?? '昇格試験'}、はじめ！`);
    await wait(400);
  } else {
    enemyImg.classList.add('hidden-enemy');
    await wait(250);
    enemyImg.classList.remove('hidden-enemy');
    enemyImg.classList.add('glitch');
    // 宝箱などの部屋の1問勝負は、敵が出てくるわけではないので鳴らさない
    if (!back && !o.roomQuiz) playSe('appear');
    await wait(450);
    enemyImg.classList.remove('glitch');
    enemyPlate.hidden = false;
    await say(back
      ? `${quoted(o.enemy)}との 戦いの つづきから！`
      : o.roomQuiz ? o.roomQuiz.found
      : o.kind === 'quest' ? `バグ「${o.enemy}」が あらわれた！` : o.kind === 'wanted' ? `${o.enemy}を 見つけた！ 1問勝負だ！` : `${o.enemy}が 立ちはだかる！`);
    await wait(450);
  }
  busy = false;
  if (back) {
    await resumeBattle();
    return result;
  }
  await showQuestion();
  return result;
}

/** 保存した戦いの続き：出ていた問題・解説・決着のどこで止まっていたかに合わせて、その場面から出す */
async function resumeBattle() {
  if (!state || !opts) return;
  if (!isTest()) showCombo(state.streak);
  if (state.revived) {
    ruleTag.textContent = '起き上がった！ 次はもう起きない';
    ruleTag.classList.add('spent');
  }
  // 第2形態の途中から：絵を第2形態にし、いまの問題の技を札に出す
  if (state.awakenAt !== undefined) {
    setSprite('idle');
    showRuleTag();
  }
  if (state.phase === 'won') await victory();
  else if (state.phase === 'lost') await defeat();
  else if (state.phase === 'feedback') {
    revenge = revengeNow(true);
    showFeedback();
  }
  else await showQuestion();
}

// ===== キーボード操作 =====
window.addEventListener('keydown', e => {
  if (!state || !finish || !game.classList.contains('in-battle')) return;
  // カードの説明を開いて、そのボタンにいるあいだは、キーをそのボタンに任せる（Enter で答えまで決めないように）
  if (!cardPanel.hidden && cardPanel.contains(document.activeElement)) return;
  // 作戦を選んでいる途中は、数字のキーで作戦を選ぶ
  if (tacticPick) {
    const t = TACTIC_IDS[Number(e.key) - 1];
    if (t) tacticPick(t);
    return;
  }
  if (state.phase === 'feedback' && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    goNext();
    return;
  }
  if (state.phase !== 'question' || busy) return;
  // 「2つ選べ」は、数字のキーで選び、Enter で決める
  if (state.current.question.type === 'multi' && e.key === 'Enter') {
    e.preventDefault();
    decideMulti();
    return;
  }
  if (e.key === 'Backspace') {
    if (state.current.question.type === 'order') undoOrder();
    else undoMatch();
    return;
  }
  // 組み合わせ問題は、左を数字・右をアルファベットで選ぶ
  if (state.current.question.type === 'match') {
    const { matchLeft, matchRight } = state.current;
    const left = matchLeft[Number(e.key) - 1];
    const right = matchRight[MATCH_KEYS.indexOf(e.key.toUpperCase())];
    if (left !== undefined) pickMatch('left', left);
    else if (right !== undefined) pickMatch('right', right);
    return;
  }
  const n = Number(e.key);
  if (!Number.isInteger(n) || n < 1) return;
  const buttons = answersEl.querySelectorAll<HTMLButtonElement>('button.choice');
  const btn = buttons[n - 1];
  if (btn && !btn.disabled) btn.click();
});

/** 戦闘で使う画像の名前（先に読み込んでおくため） */
export const BATTLE_IMAGES = [...OX_MARKS, 'bg_field.png', 'bg_guild.png', 'bg_library.png'];

// 開発中だけ：通しの確認で正解を押せるよう、いまの戦闘の状態を見られるようにする（本番のビルドには入らない）
if (import.meta.env.DEV) (window as unknown as { __battle: () => BattleState | null }).__battle = () => state;
