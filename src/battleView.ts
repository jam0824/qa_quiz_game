// 戦闘の画面。runBattle で始め、決着がつくと結果を返す
import { readMs, correctStreakNote, assertionBonus, hasSet, CI_EVERY, PYRAMID_HP, finisherLabel, createBattle, forecast, dangerOf, healPlayer, answerQuestion, timeoutQuestion, proceed, calcRewards, isOxQuestion, isCorrect, cutChoices, chooseTactic, hidesPreview, BOSS_RULES, VOWS, INTENTS, TACTICS, TACTIC_IDS, LAST_STAND_DEAL, RAMP_HEAL, LOG_EXTRA_SECONDS, canLastStand, useLastStand, partialResponse, multiHits, snapshotBattle, restoreBattle, type Tactic, type Figure, type BattleConfig, type BattleState, type BossRule, type PresentedQuestion, type Response } from './battle';
import type { GenreId, QuizQuestion } from './questions';
import { ITEMS, FIRST_AID_HP, battleHand, type ItemId } from './items';
import { RELICS, type RelicId } from './dungeon';
import { RELIC_SETS, type RelicSetId } from './relicSets';
import { enemyArt, type Pose } from './enemyArt';
import { UI_ART, CLERK_STANDS, type ClerkLine } from './uiArt';
import type { ExamAnswered } from './examCheer';
import { sourceUrlOf } from './syllabusPdf';
import { reportButton, wireReport } from './reportView';
import { difficulty } from './difficulty';
import { abbrNotes, askedOf, withoutAnswerOnly } from './abbr';
import type { CoachId, CoachScene } from './coach';
import { showCoach } from './coachView';
import { termsFor } from './glossary';
import { withTerms, hideTermTip } from './termTip';
import { isRevenge } from './pool';
import { formOf, questionPreview, type Form } from './forms';
import { stillHas, askedFor, questionItems, type BattleSave, type Once, type QuestionItems } from './journey';
import { playMusic, playSe, type MusicId } from './audio';
import { ParticleLayer, impact, popText, reducedMotion, screenFlash, setText, shake, shockwave, slamText, slash, speedLines, typewriter, useTextArt, wait } from './effects';
import { artPieces, digitColorFor } from './wordArt';
import { asset, esc } from './html';
import { pick } from './lines';
import { curseNote, setRows } from './parts';
import { $, figureEl, field, enemyImg, ruleTag, messageEl, hintEl, sheet, timerBox, answersEl, pops, relicPanel, intentEl, handEl, cardPanel, game, enemyWrap, comboEl, speech, enemyPlate, vowTag, placeTag, bgImg, examinerEl, examinerImg, examinerSay } from './battleDom';
import { placeFigure, makeRoomForText, placeHint, centerOf, fitMatchText, fitChoices } from './battleLayout';
import { justLinked, type MatchLink } from './tapGuard';
import { answerEntry, battleEntry, logNow } from './playlog';

// ===== 素材 =====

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
  /** 勝っても倒しきらず、逃げていく（自分の手配書の1回目の正解。討伐は別の日にもう1回正解したとき） */
  fleeOnWin?: boolean;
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
  /** 難問を前へ出すとき、並べた山の先頭の何問から探すか（迷宮：近すぎる問題の間を空けて並べた先頭から） */
  rampWindow?: number;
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
  /** 昇格試験の試験官（ミーナ）：始めの一言と、答えたあとの一言（examCheer.ts）。戦場の右に立たせ、吹き出しで言う */
  examiner?: { start: () => ClerkLine; react: (c: ExamAnswered) => ClerkLine };
  /** 言い負かす問題（config.finisher）のある敵の台詞：言い張る・まちがえたときに勝ち誇る・言い負かされて倒れる */
  retort?: { insist: string; gloat: string; beaten: string };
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
/** 最後に結んだ1組（結んだ直後の二度押しで外さないため） */
let lastLink: MatchLink | null = null;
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
/** 答え直しの吹き出し（「もう一度答えられる」）を出しているか */
let againHint = false;
/** フィーチャートグルを、この戦いでまだ使っていないか */
let toggleLeft = false;
/** この戦いで、モニタリングの灯の一言をもう出した */
let lampTold = false;
let frozen = false;
let cutUsed = false;
/** いまの問題で、リトライ・レビューで答え直したときに外した選択肢（読み込み直しても押せないままにする） */
let wrongGone: number[] = [];
/** 読み込み直す前に、いまの問題で効いていた道具（問題文を出し直したときに、もう一度効かせる） */
let resumeItems: QuestionItems | null = null;
/**
 * 読み込み直す前の、いまの問題の保存（問題を出した時刻・作戦を選んだ印・道具の効き目）。問題文を出し直して戻し終えるまで、保存はこれをそのまま書く
 * （戻し終える前に保存すると、何も無い形で上書きされ、そのあいだにもう一度閉じると、作戦を選び直せて、道具の効き目だけ消えた。41回目のプレイテスト）
 */
let resumeSave: BattleSave | null = null;

/**
 * 問題ごとの状態のうち、保存（checkpoint）が読むものを戻す。次の問題へ進むときは、保存より先に戻す
 * （保存のあとに戻していたので、同じ戦いの2問目からは、作戦を選んでいるあいだの保存に前の問題の時刻が入り、
 * 読み込み直すと作戦を選べずに問題が出て、すぐ時間切れになった。40回目のプレイテスト）
 */
function resetQuestionState() {
  askingSince = null;
  tacticChosen = false;
  cutGone = [];
  cutUsed = false;
  frozen = false;
  wrongGone = [];
}
/** 作戦を選んでいる途中なら、選んだときに呼ぶ関数（null は、選ぶあいだに時間が切れたとき） */
let tacticPick: ((t: Tactic | null) => void) | null = null;

/** 敵のいない戦い（昇格試験・適性検査・闘技場の大会）。HPは減らず、決まった数の問題に答える */
const isTest = () => opts?.kind === 'exam' || opts?.kind === 'check' || opts?.kind === 'arena';
/** 作戦を選ぶ戦闘か。敵が予告どおりに動く戦闘でだけ選ぶ（試験・適性検査・手配書の1問勝負・最初の依頼では選ばない） */
// 言い負かす問題では作戦を選ばない（正解すれば倒れて反撃が来ないので、選べると「守る」が損のない一択になる）
const usesTactics = () => !isTest() && opts?.kind !== 'wanted' && !!state?.config.intents && !state.current.finisher;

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
  // 決着の一問には技が効かないので、技の札は下げる（第2形態の前の問題の技が残って見えた。53回目）。ふつうの問題に戻ったら出し直す
  if (state.current.finisher) {
    ruleTag.hidden = true;
    return;
  }
  const rule = state.current.rule;
  if (!rule) {
    if (state.config.rule && state.phase !== 'won') ruleTag.hidden = false;
    return;
  }
  ruleTag.hidden = false;
  ruleTag.classList.remove('spent');
  const from = opts.phase2?.from[rule];
  // 「…」の技：と決まりを別の塊にして、狭い画面では塊の境目で折り返す（1行のままだと 317 幅で8つのうち5つが右へはみ出し、
  // 「まちがえると敵が回復」の「回復」が切れた。58回目のプレイテスト）
  const part = (t: string) => Object.assign(document.createElement('span'), { textContent: t });
  ruleTag.replaceChildren(...(from ? [part(`${quoted(from)}の技：`)] : []), part(BOSS_RULES[rule].tag));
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

async function say(text: string, msPerChar = 28, tags: string[] = [], note = '') {
  const size = text.length > XLONG_TEXT ? ' class="xlong"' : text.length > LONG_TEXT ? ' class="long"' : '';
  setMessage(`${tags.map(t => `<span class="q-tag">${t}</span>`).join(' ')}<p id="messageText"${size}></p>${note}`);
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
  const all = abbrNotes(`${shownText(q)} / ${extra}`, q.genre, answered, askedOf(q), q.text, q.type === 'choice' ? q.choices[q.answer] : undefined);
  // 答える前は、正解の選択肢にしか出てこない略語は説明しない（答えのヒントになるため）
  const notes = !answered && q.type === 'choice' ? withoutAnswerOnly(all, q) : all;
  // 長い注は折り返してよい印を付ける（短い注は途中で折らず、1かたまりで並べる）
  return notes.length ? `<p class="abbr-note">${notes.map(([a, f]) => `<span${a.length + f.length > 16 ? ' class="long"' : ''}>${esc(a)}＝${esc(f)}</span>`).join('')}</p>` : '';
}
addEventListener('resize', () => {
  if (opts) makeRoomForText();
  placeHint();
});

function showHint(html: string | null, force = false) {
  formHintUp = false;
  hintEl.hidden = !html || !(force || opts?.hints);
  if (html) hintEl.innerHTML = html;
  placeHint();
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
/** 試験官（ミーナ）の表情と吹き出し。line が null なら吹き出しを消し、試験官の顔に戻す */
function examinerSays(line: ClerkLine | null) {
  if (!opts?.examiner) return;
  examinerImg.src = asset(CLERK_STANDS[line?.[1] ?? 'exam']);
  examinerSay.hidden = !line;
  examinerSay.textContent = line?.[0] ?? '';
}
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
  matchLinks.clear();
  matchSelected = null;
  lastLink = null;
  answersEl.innerHTML = '';
  answersEl.className = 'window answers';
  showFigure();
  resetQuestionState();
  // 試験官の一言は、次の問題が出たら消す（1問目は、始めの一言を答えるまで残す）
  if (state.answeredCount > 0) examinerSays(null);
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
  // 言い負かす問題：作戦は選ばず、すぐ問題文を出す
  if (p.finisher) await slamChance();
  // 読み込み直す前に問題文がもう出ていたら、作戦は選び直させず（保存した作戦のまま）、残り時間から続ける
  const already = resumeAsked;
  resumeAsked = null;
  // 問題文がまだ出ていなかった（作戦を選ぶところだった）なら、戻すものは無い
  if (already === null) resumeSave = null;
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

/** 決着の一問の札の文（リトライ・レビューのお礼の準備があれば「まちがえても答え直せる」。battle.ts の finisherLabel） */
function finisherTag(): string {
  return state ? finisherLabel(state, { answerAgain: retryArmed || reviewArmed }) : '';
}

/** 出ている作戦のボタンの説明と倒れる印を、いまの状態（背水・HP・リトライの準備）に合わせて書き直す */
function refreshTactics() {
  answersEl.querySelectorAll<HTMLElement>('[data-tactic]').forEach(b => {
    b.querySelector('small')!.textContent = tacticNote(b.dataset.tactic as Tactic);
    b.querySelector('.tactic-danger')?.remove();
    b.querySelector('small')!.insertAdjacentHTML('afterend', tacticDanger(b.dataset.tactic as Tactic));
  });
}

/** 出ている決着の一問の札を、いまの準備に合わせて書き直す（準備したときと、使い切ったとき） */
function refreshFinisherTag() {
  const tag = messageEl.querySelector('.q-tag');
  if (tag && state?.current.finisher) tag.textContent = finisherTag();
}

/** 問題文を打ち出し、打ち終えたら用語に点線を引いてから、答えのボタンを出して時計を動かす */
async function askQuestion(p: PresentedQuestion, already = 0) {
  const q = p.question as QuizQuestion;
  // 前にまちがえた問題は、問題文の上にも「リベンジ」の札を付ける（作戦を選ばない戦いでも分かるように）
  showFigure(q.figure);
  // 言い負かす問題は、作戦を選ばないことを札で出したままにする（作戦のつもりで押した数字のキーが答えになった。51回目のプレイテスト）
  // 決着の一問でリベンジなら、札を2枚に分ける（1枚に並べると 317 幅で2行に折れて切れた。57回目のプレイテスト）。
  // 狭ければ「リベンジ」の札だけが次の行へ回る
  const tags = [...(p.finisher ? [finisherTag()] : []), ...(revenge ? ['リベンジ'] : [])];
  await say(q.text, 18, tags, abbrLine(q));
  $('messageText').innerHTML = withTerms(q.text, termsFor(q, false));
  renderAnswers();
  const items = resumeItems;
  resumeItems = null;
  if (items) restoreItems(items);
  // ペアテストの仲間は、読み込み直す前に消していなければ、ここで1つ消す（問題文を打ち出している途中で読み込み直したときなど）
  if (!items?.cut.length) allyCut();
  // いちばん最初の問題では、時計を動かす前に残り時間の円と選択肢を指す（円は、時計を動かす前から満タンで見せておく）
  if (!already && opts?.coach?.due('ask').length) {
    timerBox.hidden = false;
    drawTimer(p.timeLimit, p.timeLimit);
    await coachAt(['ask']);
  }
  teachForm();
  // デバッガで止めていた問題は、止めたまま続ける（動かすと、読み込み直すあいだの時間で時間切れになる）
  if (frozen) {
    timerBox.hidden = false;
    freezeTimer();
  } else startTimer(p.timeLimit, already);
  // 問題文が出た時刻を残す（読み込み直しで、問題を見てから作戦を選び直したり、時間を最初からにしたりできないように）
  askingSince = Date.now() - already * 1000;
  // 読み込み直す前の問題を戻し終えた。ここからの保存は、いまの状態から作る
  resumeSave = null;
  checkpoint();
  opts?.arena?.onAsk(state?.answeredCount ?? 0, p.timeLimit);
  if (p.extended) fireRelic('log', `制限時間+${LOG_EXTRA_SECONDS}秒`);
}

/** 読み込み直す前に効いていた道具を戻す：消した選択肢・外した答え・止めた時計（時計は askQuestion が止める） */
function restoreItems(items: QuestionItems) {
  // 問題文を打ち出しているあいだに使った道具の効き目も残す（読み込み直す前の分と合わせる）
  cutGone = [...new Set([...items.cut, ...cutGone])];
  cutUsed = items.cutUsed || cutUsed;
  wrongGone = [...new Set([...items.wrong, ...wrongGone])];
  frozen = items.frozen || frozen;
  // 「2つ選べ」は、消した選択肢を出し直す（押せない形で描く）
  if (state?.current.question.type === 'multi') renderAnswers();
  answersEl.querySelectorAll<HTMLButtonElement>('[data-index]').forEach(b => {
    const i = Number(b.dataset.index);
    if (cutGone.includes(i)) {
      b.disabled = true;
      b.classList.add('cut');
    }
    if (wrongGone.includes(i)) {
      b.disabled = true;
      b.classList.add('wrong');
    }
  });
}

/** 時計を止める（デバッガ）。止めた問題はクリティカルにならない（答えたときの経過時間を制限時間として扱う） */
function freezeTimer() {
  frozen = true;
  cancelAnimationFrame(timerFrame);
  timerBox.classList.remove('danger');
  timerBox.classList.add('frozen');
  $('timeText').textContent = '∞';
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
    `<button class="tactic t-${id}" data-tactic="${id}"><span class="key">${i + 1}</span><span><b>${TACTICS[id].name}</b><small>${tacticNote(id)}</small>${tacticDanger(id)}</span></button>`).join('');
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
/** そのまま倒れる作戦の印（正解しても力尽きる・まちがえると倒れる。正解した反撃で尽きたときは「力尽きて帰還」で、預かりの賞金は持ち帰れるので言い分ける）。リトライ・レビューのお礼があれば、まちがいでは倒れない */
function tacticDanger(id: Tactic): string {
  const d = state ? dangerOf(state, id, retryArmed || reviewArmed) : null;
  return d ? `<em class="tactic-danger">${d === 'counter' ? '正解しても力尽きる' : d === 'timeout' ? '時間切れは倒れる' : 'まちがえると倒れる'}</em>` : '';
}

function tacticNote(id: Tactic): string {
  // 予告が見えていれば、受けるダメージを数字で出す（38回目のプレイテストで、「反撃4倍」の言葉だけでは、攻めて正解して80受けることが読めなかった）。
  // 背水のときも、守る（踏みとどまる）のほかは数字を出す（背水を使うと数字が消え、ふつうのミスで倒れるのが分からなかった。49回目）
  const f = state && !(state.lastStand && id === 'guard') ? forecast(state, id) : null;
  if (f) {
    const deal = id === 'guard' ? '攻撃3/4・' : id === 'attack' ? `攻撃${state?.lastStand ? LAST_STAND_DEAL : TACTICS.attack.deal}倍・` : '';
    return `${state?.lastStand && id === 'attack' ? '背水：' : ''}${deal}反撃${f.counter ? ` −${f.counter}` : 'なし'}・ミス −${f.miss}`;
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
  // 応急手当は、作戦を選ぶあいだも問題が出ているあいだも使える。HPが満タンなら使わない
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
  const cards = battleHand(hand, opts?.kind ?? '');
  const lastStand = !!state?.lastStand;
  const tactic = tacticChip();
  const relics = relicButton();
  handEl.hidden = isTest() || (!cards.length && !retryArmed && !reviewArmed && !lastStand && !tactic && !relics);
  handEl.innerHTML =
    cards
      // 背水は使えるときだけ光らせる（使える場面が「HPが少なく、作戦を選ぶあいだ」に限られ、見落としやすいので）
      // 同じカードは1つにまとめ、2枚以上なら枚数を右上に出す（押すと最初の1枚を使う）
      .map(({ id, i, n }) => `<button class="hand-card${id === 'laststand' && canUse(id) ? ' ready' : ''}${canUse(id) ? '' : ' off'}" data-hand="${i}" aria-haspopup="dialog" aria-label="${esc(ITEMS[id].name)}${n > 1 ? `（${n}枚）` : ''}" title="${esc(ITEMS[id].effect)}">
        <img src="${asset(ITEMS[id].image)}" alt=""><span>${esc(ITEMS[id].name)}</span>${n > 1 ? `<b class="hand-count">×${n}</b>` : ''}</button>`)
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
  // 切り替えた先で倒れるなら印を出す（作戦の画面には印があるのに、トグルで攻めるにすると警告なしで倒れる圏に入れた。49回目）
  const mark = (t: Tactic) => {
    const d = dangerOf(state!, t, retryArmed || reviewArmed);
    return d ? `<em class="toggle-danger">${d === 'counter' ? '正解でも力尽きる' : d === 'timeout' ? '時間切れで倒れる' : 'ミスで倒れる'}</em>` : '';
  };
  return `<span class="hand-toggle"><small>トグル</small>${others.map(t => `<button class="t-${t}" data-toggle="${t}">${TACTICS[t].name}${mark(t)}</button>`).join('')}</span>`;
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
    // テストハーネスは、その階の最初の1問（組「テスト自動化」なら2問）で、正解したあとの反撃を止める（帯が「正解しても敵が反撃」のままで、効いたのが分からなかった）
    ...(state.config.relics?.harness && state.answeredCount < (hasSet(state.config, 'automation') ? 2 : 1) && (id === 'unknown' || INTENTS[id].counter > 0) ? ['テストハーネス：この問題は、正解すれば反撃を受けない'] : []),
  ];
  return `<p class="tactic-intent i-${id}">${head}${notes.map(n => `<small>${n}</small>`).join('')}</p>`;
}

/** アサーションで、いま与えるダメージがいくつ増えているか（持っていなければ null） */
function assertionNow(): number | null {
  return state ? assertionBonus(state.config.relics?.assertion, state.correctCount) : null;
}

/**
 * 手札の並びに置く遺物のボタン。押すと持っている遺物の名前・効き目・いまの様子を一覧で出す（押しても使われない）。
 * 戦場に小さな絵だけ並べていたころは、名前も効き目も分からず、答えの欄が大きいと絵が隠れていた（22回目のプレイテスト、5人とも）
 */
function relicButton(): string {
  const relics = opts?.relics ?? [];
  if (!relics.length || isTest()) return '';
  const plus = assertionNow();
  return `<button class="hand-relics" data-relics aria-haspopup="dialog" title="持っている遺物">${relics.map(r => `<img src="${asset(RELICS[r].image)}" alt="" data-relic="${r}">`).join('')}<span>遺物${plus ? `<b>ダメージ+${plus}</b>` : ''}</span></button>`;
}

/** 遺物の一覧の、いまの様子 */
function relicNow(r: RelicId): string {
  if (!state) return '';
  const c = state.config;
  if (r === 'assertion') return `いま、与えるダメージ +${assertionNow() ?? 0}`;
  if (r === 'harness') {
    const shield = hasSet(c, 'automation') ? 2 : 1;
    return state.answeredCount < shield ? `この戦いの最初の${shield}問で効く` : 'この戦いではもう効いた';
  }
  if (r === 'toggle') return toggleLeft ? 'この戦いでまだ使える' : 'この戦いではもう使った';
  if (r === 'lamp') {
    if (state.config.vows?.includes('dark')) return '誓約「予告が見えない」には効かない';
    return state.config.trap || state.config.rule === 'hidden' ? 'この戦いで効いている' : 'この戦いでは予告が見えるので、出番なし';
  }
  // 問題が出ているあいだは lastResult が消えているので、いまの問題の印で見る（前の答えで見ると、いつも「次の問題で効く」になっていた）
  if (r === 'log') return state.current.extended ? 'この問題は時間がのびている' : 'まちがえた次の問題で効く';
  if (r === 'rca') return state.current.afterMiss ? 'この問題に正解すると効く' : 'まちがえた次の問題で効く';
  if (r === 'smoke') return state.correctCount === 0 ? 'この戦いの最初の正解で効く' : 'この戦いではもう効いた';
  if (r === 'budget') return state.playerHp <= c.playerMaxHp / 2 ? 'いま効いている' : 'HPが半分以下になると効く';
  if (r === 'pyramid') return state.playerHp >= c.playerMaxHp * PYRAMID_HP ? 'いま効いている' : `HPが${PYRAMID_HP * 10}割以上になると効く`;
  if (r === 'canary') {
    const limit = hasSet(c, 'feedback') ? 2 : 1;
    return state.answeredCount - state.correctCount < limit ? 'この戦いの次のまちがいで効く' : 'この戦いではもう効いた';
  }
  if (r === 'ci') return `あと${CI_EVERY - (state.streak % CI_EVERY)}問続けて正解すると回復`;
  if (r === 'gate') return c.relics?.gate && !state.gated ? 'まだ使える' : 'この潜りではもう使った';
  if (r === 'profiler' || r === 'deathmarch' || r === 'mock') return 'いつも効いている';
  if (r === 'exhaustive') return 'クリティカルは出ない';
  return '階を突破するたびに効く';
}

function toggleRelicPanel(open = relicPanel.hidden) {
  relicPanel.hidden = !open || !(opts?.relics?.length);
  if (relicPanel.hidden) return;
  relicPanel.innerHTML = `<p class="relic-panel-head">持っている遺物<small>この潜りのあいだだけ効く</small></p>` + (opts?.relics ?? []).map(r =>
    `<div class="relic-panel-row"><img src="${asset(RELICS[r].image)}" alt=""><span><b>${RELICS[r].name}</b><small>${RELICS[r].effect}</small>${curseNote(RELICS[r].curse)}<em>${relicNow(r)}</em></span></div>`).join('')
    + setRows(opts?.relics, 'relic-panel-set');
  const b = handEl.querySelector<HTMLElement>('[data-relics]')?.getBoundingClientRect();
  const g = game.getBoundingClientRect();
  if (b) {
    // ボタンの上に開く。上の空きに入りきらなければ、一覧の中を流す（画面の上へはみ出していた）。
    // 左からはみ出さないよう、窓の幅の分だけ右へ寄せる（手札が1枚で遺物のボタンが中ほどにあると、317幅で左へ182px はみ出した。41・42回目のプレイテスト）
    relicPanel.style.right = `${Math.min(Math.max(4, g.right - b.right), g.width - relicPanel.offsetWidth - 4)}px`;
    relicPanel.style.bottom = `${g.bottom - b.top + 6}px`;
    relicPanel.style.maxHeight = `${Math.max(120, b.top - g.top - 10)}px`;
  }
}
// 画面の大きさや向きが変わったら、開いている遺物の一覧を置き直す（前の大きさの位置のまま、遺物のボタンと手札を覆った。45回目のプレイテスト）
addEventListener('resize', () => {
  if (!relicPanel.hidden) toggleRelicPanel(true);
});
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
  glowRelics([id], what && RELICS[id].image, RELICS[id].name, what);
}
/** 遺物の組が効いた瞬間：組の2つを光らせ、組の名前で知らせる */
function fireSet(id: RelicSetId, what: string) {
  const [a] = RELIC_SETS[id].pair;
  glowRelics([...RELIC_SETS[id].pair], RELICS[a].image, `組「${RELIC_SETS[id].name}」`, what);
}
function glowRelics(ids: RelicId[], image: string | undefined | false, name: string, what?: string) {
  const button = handEl.querySelector<HTMLElement>('[data-relics]');
  if (!button || handEl.hidden) return;
  const icons = ids.map(id => button.querySelector<HTMLElement>(`[data-relic="${id}"]`));
  button.classList.remove('fired');
  for (const icon of icons) icon?.classList.remove('fired');
  void button.offsetWidth;
  button.classList.add('fired');
  for (const icon of icons) icon?.classList.add('fired');
  if (!what || !image) return;
  playSe('relic');
  // 戦場の右下（遺物のボタンのすぐ上）に出す。戦場の中に置くので、解説が出て戦場が縮んでも、解説の文にはかからない。続けて効いたら上へ積む
  const toast = document.createElement('div');
  toast.className = 'relic-toast';
  toast.innerHTML = `<img src="${asset(image)}" alt=""><span><b>${name}</b>${what}</span>`;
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
    // 消した選択肢を残す（残していなかったころは、読み込み直すと選択肢が戻り、使ったカードだけ減っていた。40回目のプレイテスト）
    checkpoint();
  } else if (id === 'debugger') {
    freezeTimer();
    // 止めたことを残す（読み込み直すと時計が動き出し、使ったカードだけ減っていた。40回目のプレイテスト）
    checkpoint();
  } else if (id === 'retry') {
    retryArmed = true;
    // 決着の一問の札を、リトライで答え直せる形に書き直す（「まちがえると倒れる」のままだった。54回目のプレイテスト）。作戦を選んでいるところなら作戦の印も
    refreshFinisherTag();
    refreshTactics();
  }
  else if (id === 'firstaid') {
    const before = state.playerHp;
    state = healPlayer(state, FIRST_AID_HP);
    checkpoint();
    const hp = centerOf($('hpFill').parentElement!);
    playSe('heal');
    // 満タンを超えた分は出さない（実際に増えた分）
    popText(pops, `+${state.playerHp - before}`, hp.left + hp.width * 0.3, hp.y - hp.height * 1.5, 'heal-pop');
    updateBars();
    // HP が増えたので、作戦のボタンの倒れる印と決着の一問の札を付け直す（「力尽きる」のまま残った。56回目のプレイテスト）
    refreshTactics();
    refreshFinisherTag();
  } else if (id === 'laststand') {
    state = useLastStand(state);
    checkpoint();
    // 作戦のボタンの説明を、背水の効き目に書き換える
    refreshTactics();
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
  // 組み合わせの線も引き直す（resize のあとで欄の大きさが変わると、線が前の大きさのまま別の行を結んで見えた。42回目のプレイテストのあと）
  drawMatchLines();
}
// 答えの欄の大きさが、出したあとで変わったら（戦場が縮む・隠れていた欄が出る など）、選択肢の字の大きさを測り直す。
// 出した直後の1回だけ測っていたころは、地下迷宮の部屋の1問で「2つ選ぶ」の選択肢が縮まず、上下の行と重なった（24回目のプレイテスト）
let refitFrame = 0;
/** 次の描画の前に、選択肢の字の大きさを測り直す（続けて呼ばれても1回だけ測る） */
const queueRefit = () => {
  if (!answersEl.querySelector('.choice:not(.ox)')) return;
  cancelAnimationFrame(refitFrame);
  refitFrame = requestAnimationFrame(() => refit(answersEl));
};
new ResizeObserver(queueRefit).observe(answersEl);
// 字のフォントを読み込み終えると文の長さが変わるので、測り直す（答えの欄の大きさは変わらないので、上の見張りでは気づけない）
document.fonts?.addEventListener('loadingdone', queueRefit);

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
/**
 * 画面の大きさは同じまま、戦場の高さが変わったときに、resize と同じく置き直す（文の入りきらない分・吹き出し・組み合わせの列と線）。
 * 闘技場の戦場の下限（席の段と札の高さ）は resize のあとで測り直すので、resize のときは古い下限のまま測っていた。
 * 横持ちから縦に戻すと、組み合わせの線が別の行を結んで見え、初めての答え方の案内が問題文にかぶった（42回目のプレイテスト）
 */
export function relayoutBattle() {
  if (opts) makeRoomForText();
  placeHint();
  fitMatchText();
  drawMatchLines();
}

/** 項目を押したとき：反対側の項目を選んでいれば結ぶ。結んである項目を押すと外す */
function pickMatch(side: 'left' | 'right', value: string) {
  if (!state || busy || state.phase !== 'question') return;
  const q = state.current.question;
  if (q.type !== 'match') return;
  // 結んだ直後に、結んだ項目をもう一度押しても外さない（二度押しで線が外れていた。50回目のプレイテスト）
  if (justLinked(lastLink, side, value, performance.now())) return;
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
    lastLink = { left, right, t: performance.now() };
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
  // 読み込み直したあと、まだ問題を戻し終えていないなら、読み込み直す前の保存の中身をそのまま書く
  const kept = resumeSave && state.phase === 'question' ? resumeSave : null;
  const keptItems = kept ? questionItems(kept) : null;
  const asking = state.phase !== 'question' ? {}
    : kept ? { ...(kept.asking ? { asking: kept.asking } : {}), ...(kept.chose ? { chose: true } : {}) }
    : askingSince !== null ? { asking: askingSince } : tacticChosen ? { chose: true } : {};
  // 戻し終えるまでのあいだに使った道具の効き目も合わせて書く
  const cut = keptItems ? [...new Set([...keptItems.cut, ...cutGone])] : cutGone;
  const used1 = (keptItems?.cutUsed ?? false) || cutUsed;
  const froze = (keptItems?.frozen ?? false) || frozen;
  const wrong = keptItems ? [...new Set([...keptItems.wrong, ...wrongGone])] : wrongGone;
  const items = state.phase !== 'question' ? {} : {
    ...(cut.length ? { cut: [...cut] } : {}), ...(used1 ? { cutUsed: true } : {}), ...(froze ? { frozen: true } : {}), ...(wrong.length ? { wrong: [...wrong] } : {}),
  };
  opts.onCheckpoint({ state: snapshotBattle(state), answers: [...answers], ramped: rampedCount, lastResponse, ...(used.length ? { used } : {}), ...asking, ...items });
}

/** 答えた問題を覚える。sec はかかった秒（テストプレイの記録に残す。src/playlog.ts） */
function record(sec: number) {
  if (!state?.lastResult) return;
  const q = state.current.question as QuizQuestion;
  answers.push({ id: q.id, genre: q.genre, correct: state.lastResult.correct });
  const o = opts;
  const s = state;
  if (o) logNow(() => answerEntry(s, o, lastResponse, sec, Date.now()));
}

/** いま戦っている問題の ID（戦いの外なら無い）。テストプレイのメモに付ける */
export const battleQuestionId = (): string | undefined => (state && finish ? state.current.question.id : undefined);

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
    // 使い切ったら、札を受けるダメージに戻す（「答え直せる」のまま残り、2回目のまちがいでダメージを受けた。55回目のプレイテスト）
    refreshFinisherTag();
    const c = centerOf(field);
    playSe('guard');
    popText(pops, `${by}！ ダメージなし`, c.left + c.width * 0.2, c.top + c.height * 0.45, 'item-pop');
    // 浮かぶ字はすぐ消えるので、吹き出しにも残す（選んだ答えが薄くなるだけで、まちがえたのか、まだ答えられるのか分からなかった。49回目）
    showHint(`${by}で、ダメージなし。<b>もう一度答えられる</b>（時間は進んでいるよ）`, true);
    againHint = true;
    if (chosen) {
      chosen.disabled = true;
      chosen.classList.add('wrong');
      if (chosen.dataset.index !== undefined) wrongGone = [...wrongGone, Number(chosen.dataset.index)];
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
  // 答え直しの吹き出しは、答え直したら消す
  if (againHint) {
    againHint = false;
    showHint(null);
  }
  const elapsed = stopTimer();
  lastResponse = response;
  state = answerQuestion(state, response, elapsed);
  renderHand();
  record(elapsed);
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
  record(state.current.timeLimit);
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
    // 昇格試験は、判定と同時に試験官（ミーナ）が一言（押して送る手間は足さない）
    const exam = state.config.exam;
    if (opts.examiner && exam) {
      examinerSays(opts.examiner.react({
        questions: exam.questions, pass: exam.pass, correct: state.correctCount, answered: state.answeredCount,
        lastCorrect: r.correct, timedOut: r.timedOut, streak: r.combo, prevCorrect: answers.length >= 2 ? answers[answers.length - 2].correct : null,
      }));
    }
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
    const attackLine = say(r.finished ? 'あなたの 指摘が 突き刺さった！' : `あなたの ${pick(ATTACK_NAMES)}！`, 22);
    const e = centerOf(enemyImg);
    // 言い負かしたときは、クリティカルと同じ大きさで斬り、当たった音は「必殺技ヒット」を1回だけ鳴らして決める（ユーザー、2026-12-12）
    const heavy = r.critical || !!r.finished;
    const hits = !big ? 1 : heavy ? 4 : 2;
    const GAP = 110;
    slash(pops, e.x, e.y, e.width * 0.9, heavy, hits, GAP);
    playSe('slash');
    setSprite('hurt');
    if (r.finished) {
      playSe('retortHit');
      screenFlash(game, 'rgba(255, 214, 77, .6)', 320);
    }
    for (let i = 0; i < hits; i++) {
      await wait(i === 0 ? 140 : GAP);
      const jx = e.x + (Math.random() - 0.5) * e.width * 0.25;
      const jy = e.y + (Math.random() - 0.5) * e.height * 0.2;
      impact(pops, jx, jy, e.width * (heavy ? 0.75 : 0.55), heavy);
      if (!r.finished) playSe('hit');
      enemyImg.classList.add('hit');
      setTimeout(() => enemyImg.classList.remove('hit'), 70);
      knockback(heavy ? 9 : 6);
      particles.burst(jx, jy, ENEMY_COLORS, heavy ? 30 : 18, heavy ? 10 : 7);
      shake(game, heavy ? 12 : 7, 220);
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
    // 言い負かす問題は、残りの HP1 を削るだけなので、ダメージの数ではなく「言い負かした！」を出す
    // 言い負かした文字が消えてから、敵の最後の台詞を出す（同時に出すと、台詞の吹き出しに文字がかぶって読めなかった。59回目のプレイテスト）
    const slammed = r.finished ? slamRetortWin(e, big) : Promise.resolve();
    if (!r.finished) popText(pops, String(r.damageToEnemy), e.x + e.width * 0.14, e.y - e.height * 0.1, `damage big${r.critical ? ' critical' : ''}`);
    if (r.assertion) fireRelic('assertion', `ダメージ+${r.assertion}`);
    if (r.rca) fireRelic('rca', 'ダメージ2倍');
    if (state.config.relics?.smoke && state.correctCount === 1 && !r.finished) fireRelic('smoke', 'ダメージ2倍');
    if (r.hastened) popText(pops, `もっと速く！ 次は時間${Math.round(r.hastened * 10)}割`, e.x, e.y + e.height * 0.12, 'rule-pop');
    // 一度だけ起き上がるボス・第2形態になるボスは、いったんHPを0まで減らして見せてから起き上がらせる
    if (r.revived || r.awakened) setBar('enemyFill', 'enemyLag', 0);
    else updateBars();
    // 難問に正解して回復した：反撃を受ける前のHPまで棒を戻して見せ、緑の数字を出す（反撃は enemyStrike で減らす）
    // 遺物（継続的インテグレーション・組「障害対応」）の回復も、難問の回復と同じく反撃の前に見せる
    const heal = (r.healed ?? 0) + (r.ci ?? 0) + (r.incident ?? 0);
    if (heal) {
      const before = state!.playerHp + r.damageToPlayer - (r.awakeHeal ?? 0);
      setBar('hpFill', 'hpLag', before / state!.config.playerMaxHp);
      $('hpText').textContent = `${before} / ${state!.config.playerMaxHp}`;
      const hp = centerOf($('hpFill').parentElement!);
      playSe('heal');
      popText(pops, `+${heal}`, hp.left + hp.width * 0.3, hp.y - hp.height * 1.5, 'heal-pop');
      if (r.ci) fireRelic('ci', `HP+${r.ci}`);
      if (r.incident) fireSet('incident', `HP+${r.incident}`);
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
    // とどめの一撃なら、解説を待たずにその場で倒れる。言い負かしたときは、倒れる前に負け惜しみを言わせる
    if (state.enemyHp <= 0) {
      await Promise.all([attackLine, slammed, wait(big ? 420 : 200)]);
      if (r.finished && opts.retort) {
        // 図（仕様書の表など）が敵の絵を隠しているので、負け惜しみと倒れるところが見えるように片づける
        showFigure();
        // 細い画面では COMBO の札が吹き出しの後ろ4割を隠していたので、せりふのあいだは引っこめる（51回目のプレイテスト）
        comboEl.hidden = true;
        speech.textContent = opts.retort.beaten;
        speech.hidden = false;
        await waitOrSkip(readMs(opts.retort.beaten, big ? 1400 : 700));
        speech.hidden = true;
      }
      await knockOut();
      return;
    }
    // HPが0になる一撃だったが、敵が言い張って HP1 で踏みとどまった（反撃は来ない。次は言い負かす問題）
    if (r.stood) {
      await Promise.all([attackLine, verdictDone, wait(big ? 500 : 250)]);
      await standFirm();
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
  // 言い負かす問題をまちがえた：敵は勝ち誇って、言い張ったぶん HP を戻す（最後のルートコーズは戻さない）
  const retorted = !!state?.current.finisher;
  speech.textContent = retorted && opts.retort ? opts.retort.gloat : pick(opts.taunts);
  speech.hidden = false;
  if (retorted) await enemyStrike(r.damageToPlayer, `${quoted(opts.enemy)}の 言い張り！`, r.insisted, '言い張った');
  else await enemyStrike(r.damageToPlayer, `${quoted(opts.enemy)}の 開き直り！`, r.regen);
  speech.hidden = true;
  if (r.canary) fireRelic('canary', 'ダメージ半分');
  // 聞き返すボス：まちがえた問題が、少しあとにもう一度出る
  if (r.echo) {
    const plate = centerOf(enemyPlate);
    popText(pops, 'この問題、あとでまた聞かれる！', plate.x, plate.y + plate.height * 1.6, 'rule-pop');
    await wait(500);
  }
  // ベロシティを上げろ：まちがえて、縮んでいた時間が元に戻った
  if (r.paceReset) {
    const plate = centerOf(enemyPlate);
    popText(pops, '時間が元に戻った', plate.x, plate.y + plate.height * 1.6, 'rule-pop');
    await wait(500);
  }
}

/** 敵が飛びかかってきて、HPが減る（まちがえたときの攻撃と、正解したあとの反撃） */
async function enemyStrike(damage: number, line: string, regen = 0, regenLabel = '自動で修復') {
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
  if (state?.lastResult?.heldOn || state?.lastResult?.gated) {
    const c = centerOf(field);
    playSe('guard');
    popText(pops, '踏みとどまった！', c.x, c.top + c.height * 0.55, 'rule-pop held-pop');
    if (state.lastResult.gated) fireRelic('gate', '倒れる一撃を止めた');
  }
  if (regen) {
    const plate = centerOf(enemyPlate);
    playSe('heal');
    popText(pops, `+${regen} ${regenLabel}`, plate.x, plate.y + plate.height * 0.8, 'heal-pop');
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
    // 文を打ち終えた押し（pointerdown）の click では進めない。▼ が出てから押し直したときだけ進む
    // （打っている途中に1回押すと、その押しで打ち終えて、同じ押しの click で次の文へ進み、文が丸ごと飛んだ。45回目のプレイテスト）
    let pressed = false;
    const arm = () => {
      pressed = true;
    };
    const finish = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      removeEventListener('keydown', onKey, true);
      game.removeEventListener('pointerdown', arm, true);
      game.removeEventListener('click', onClick, true);
      mark.remove();
      done();
    };
    const onClick = (e: MouseEvent) => {
      // キーボードやコードの click（detail が 0）は、そのまま進める
      if (pressed || e.detail === 0) finish(e);
      else e.stopPropagation();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') finish(e); };
    addEventListener('keydown', onKey, true);
    game.addEventListener('pointerdown', arm, true);
    game.addEventListener('click', onClick, true);
  });
}

/**
 * ms だけ待つ。そのあいだに戦闘の画面を押すか Enter・スペースを押せば、すぐ進む（言い負かした敵の負け惜しみ。
 * 毎戦の決着で待ちが長かったので、読み終えた人は飛ばせるようにした。2026-12-16、ユーザー）。
 * 押した click は手札のカードなどに届かないよう、ここで止める
 */
function waitOrSkip(ms: number): Promise<void> {
  return new Promise<void>(done => {
    const finish = () => {
      clearTimeout(timer);
      removeEventListener('keydown', onKey, true);
      game.removeEventListener('click', onClick, true);
      done();
    };
    const onClick = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      finish();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      e.stopPropagation();
      finish();
    };
    const timer = setTimeout(finish, ms);
    addEventListener('keydown', onKey, true);
    game.addEventListener('click', onClick, true);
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

/**
 * 言い負かす一問の始まり：金と朱の書き文字を叩きつけ、集中線と衝撃の輪で決め所を見せる（ただの文字だった。2026-12-13、ユーザー）
 */
async function slamChance() {
  const c = centerOf(field);
  const x = c.x;
  const y = c.top + c.height * 0.42;
  playSe('hard');
  screenFlash(game, 'rgba(255, 170, 40, .45)', 380);
  if (!reducedMotion()) speedLines(pops, x, y, Math.max(c.width, c.height) * 1.5);
  const label = slamText(pops, '言い負かす一問！', x, y, 'slam-retort chance', 650);
  await label.landed;
  shockwave(pops, x, y, c.width * 0.8, 'rgba(255, 190, 70, .95)');
  particles.burst(x, y, ['#ffd84d', '#ff7a2a', '#fff3a8', '#ffffff'], 26, 8);
  shake(game, 10, 300);
}

/** 言い負かした：まばゆい金の書き文字を、光の輪と金の粒で決める。big はふつうの演出（遊び方の確認などでは控えめ） */
function slamRetortWin(e: ReturnType<typeof centerOf>, big: boolean): Promise<void> {
  const x = e.x;
  const y = e.y - e.height * 0.12;
  screenFlash(game, 'rgba(255, 246, 200, .7)', 420);
  const label = slamText(pops, '言い負かした！', x, y, 'slam-retort win', big ? 900 : 300);
  void label.landed.then(() => {
    if (!big) return;
    shockwave(pops, x, y, e.width * 1.1);
    if (!reducedMotion()) speedLines(pops, x, y, Math.max(e.width, e.height) * 1.8);
    particles.burst(x, y, ['#ffe14d', '#fff3a8', '#ffb347', '#ffffff'], 40, 10);
    shake(game, 16, 420);
  });
  return label.done;
}

/** 言い負かす問題のある敵が、HP1 で言い張って踏みとどまる */
async function standFirm() {
  if (!opts) return;
  playSe('guard');
  setSprite('attack');
  // 細い画面では COMBO の札が吹き出しの後ろ4割を隠していたので、言い張るあいだは引っこめる（51回目のプレイテスト）
  comboEl.hidden = true;
  speech.textContent = opts.retort?.insist ?? pick(opts.taunts);
  speech.hidden = false;
  enemyImg.classList.add('glitch');
  // 言い張りは、ピンクの書き文字を叩きつけ、画面をピンクに光らせて揺らす（ただの文字だった。2026-12-13、ユーザー）
  screenFlash(game, 'rgba(232, 72, 170, .5)', 380);
  shake(game, 14, 420);
  const plate = centerOf(enemyPlate);
  const said = slamText(pops, '言い張っている！', plate.x, plate.y + plate.height * 1.9, 'slam-retort insist', 700);
  void said.landed.then(() => particles.burst(plate.x, plate.y + plate.height * 1.9, ['#ff7ad9', '#e848aa', '#ffd0f6', '#ffffff'], 22, 7));
  await say(`${quoted(opts.enemy)}が 言い張っている！ 言い負かせば たおせる！`, 22);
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

/** 出典：シラバスのPDF（闘技場の用語集の問題は、ISTQB 用語集のその用語のページ）が分かれば、別のタブで開くリンクにする */
function sourceLink(q: { source: string; sourceUrl?: string }) {
  const url = sourceUrlOf(q);
  const title = q.sourceUrl ? 'ISTQB 用語集のページを別のタブで開く' : 'シラバスのPDFを別のタブで開く';
  return url ? `<a href="${url}" target="_blank" rel="noopener noreferrer" title="${title}">${esc(q.source)}</a>` : esc(q.source);
}

function showFeedback() {
  if (!state?.lastResult || !opts) return;
  renderHand();
  const r = state.lastResult;
  const q = state.current.question;
  const verdict = r.correct
    ? `<span class="verdict good">正解！${revenge ? ' リベンジ成功！' : ''}${r.healed ? ` 難問クリアでHP+${r.healed}` : ''}${r.critical && !isTest() ? ' クリティカル！' : ''}${!isTest() && correctStreakNote(r) ? ` ${correctStreakNote(r)}` : ''}</span>`
    : `<span class="verdict bad">${r.timedOut ? '時間切れ…' : '不正解…'}</span>`;
  // 背水で守って、HPが尽きるところを踏みとどまった（演出の文字はすぐ消えるので、解説の行にも残す）
  const held = r.heldOn ? '<span class="verdict held">背水で踏みとどまった！</span>' : r.gated ? '<span class="verdict held">品質ゲートで踏みとどまった！</span>' : '';
  // 言い負かす問題：言い張って踏みとどまった・言い負かした・まちがえて言い張られた（演出の文字はすぐ消えるので、解説の行にも残す）
  // 言い張られたときは、敵の HP が戻ったことを数で出す（バーでしか分からなかった。51回目のプレイテスト）
  const retort = r.stood ? '<span class="verdict held">言い張っている！ 次の作戦なしの一問で言い負かせ！</span>'
    : r.finished ? '<span class="verdict held">言い負かした！</span>'
    : r.insisted ? `<span class="verdict held">言い張られた…… 敵のHP +${r.insisted + (r.regen ?? 0)}</span>`
    : !r.correct && state.current.finisher ? '<span class="verdict held">言い張られた……</span>' : '';
  setMessage(`<div class="answer-line">${verdict}${held}${retort}${answerLines()}</div>
    <div class="explain">${withTerms(q.explain, termsFor(q as QuizQuestion, true))}</div>${abbrLine(q as QuizQuestion, q.explain, true)}
    <div class="source">出典：${sourceLink(q)}${reportButton(q.id)}</div>`);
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
  resetQuestionState();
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
  const o = opts;
  const s = state;
  if (o) logNow(() => battleEntry(s, o, won, Date.now()));
  done({ won, state, points: calcRewards(state).points, answers, ramped: rampedCount });
}

/** 敵を倒す演出（とどめの一撃の直後に流す）。解説を読んだあとは、そのまま結果へ進む */
/** 言い負かして倒したときの「K.O.」：赤と金の英字を叩きつけ、ひびの入るような衝撃で揺らす */
async function slamKnockout(e: ReturnType<typeof centerOf>) {
  screenFlash(game, 'rgba(255, 90, 40, .55)', 420);
  const label = slamText(pops, 'K.O.', e.x, e.y, 'slam-retort ko', 700);
  await label.landed;
  shockwave(pops, e.x, e.y, e.width * 1.2, 'rgba(255, 120, 60, .95)');
  particles.burst(e.x, e.y, ['#ff5a2a', '#ffd84d', '#fff3a8', '#ffffff'], 46, 11);
  shake(game, 22, 520);
  await wait(reducedMotion() ? 200 : 650);
}

async function knockOut() {
  if (!state || !opts || enemyDown) return;
  enemyDown = true;
  // ルートコーズを倒したときは、倒した音（聖魔法。4秒あって重なる）の代わりに、撃破のファンファーレを鳴らす
  const boss = opts.kind === 'boss' || opts.kind === 'final';
  // 言い負かして倒したときは「K.O.」で終わらせる
  playSe(boss ? 'bossDown' : state.lastResult?.finished ? 'knockout' : 'defeat');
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
  const sayLine = say(opts.fleeOnWin ? `${quoted(opts.enemy)}は 手負いで にげていった！` : `${quoted(opts.enemy)}を たおした！`);
  // 言い負かして倒したときは、倒した書き文字の前に「K.O.」を叩きつける（音の「K.O.」に合わせる。2026-12-13、ユーザー）
  if (state.lastResult?.finished) await slamKnockout(e);
  // 討伐成功！・ルートコーズ撃破！：後光の前に書き文字を打ち出し、着地で光をはじけさせる（ルートコーズはバグった画素も飛び散る）
  const banner = document.createElement('div');
  banner.className = `banner${boss ? ' boss' : ''}`;
  setText(banner, boss ? 'ルートコーズ撃破！' : opts.fleeOnWin ? 'あと1回！' : '討伐成功！', 'banner');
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
  // 問題ごとに戻すもの（showQuestion）のうち、保存（checkpoint）が読むものは、戦いの始めにも戻す。
  // 戻さないと、同じページの2戦目から、最初の保存に前の戦いの最後の問題の時刻が入り、
  // 1問目の作戦を選んでいるあいだに読み込み直すと、作戦を選べずに問題が出て、すぐ時間切れになった
  resetQuestionState();
  resumeItems = null;
  resumeSave = null;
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
  // 問題文が出ていたなら、その問題で効いていた道具（切り分け・デバッガ・答え直し・仲間）を、出し直したときに戻す
  if (resumeAsked !== null) resumeItems = questionItems(o.resume);
  // 問題の途中から続けるなら、戻し終えるまでの保存は、読み込み直す前の中身のまま
  if (back && back.phase === 'question' && o.resume) resumeSave = o.resume;
  if (back && o.resume) {
    state = back;
    // 第1形態を倒したとどめの解説で読み込み直したときは、本当の姿の場面をまだ見せていない。「次の問題へ」で流す
    // （流さずに次の問題へ進み、第2形態の決まりの説明が出なかった。53回目のプレイテスト）
    awakenPending = back.phase === 'feedback' && !!back.lastResult?.awakened;
    // 本当の姿になったあとの戦いを続きから始めたときは、第2形態の曲にする
    if (back.awakenAt !== undefined && !awakenPending && o.phase2?.music) playMusic(o.phase2.music);
    answers = [...o.resume.answers];
    rampedCount = o.resume.ramped;
    lastResponse = o.resume.lastResponse;
  } else {
    if (o.resume) answers = [...o.resume.answers];
    state = createBattle(o.questions, o.config, Math.random, {
      keepOrder: o.inOrder, playerHp: o.resume?.state.playerHp ?? o.startHp, streak: o.resume?.state.streak ?? o.streak,
      difficultyOf: ramp ? difficulty : undefined, solved: o.solved, asked: o.asked, fixedFirst: o.fixedFirst, rampWindow: o.rampWindow,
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
  examinerEl.hidden = !o.examiner;
  field.classList.toggle('has-examiner', !!o.examiner);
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
    if (o.examiner) {
      // 表情を替えたときに絵の読み込みで間が空かないよう、先に読んでおく
      for (const src of new Set(Object.values(CLERK_STANDS))) new Image().src = asset(src);
      // 続きからのときは、始めの一言は言わない（途中の問題で「はじめます」と言ってしまう）
      examinerSays(back ? null : o.examiner.start());
    }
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
// 問題の難しさも見せる（プレイテストの道具が、正答率を決めたペルソナの「知っている／知らない」を振るのに使う）
if (import.meta.env.DEV) Object.assign(window, { __battle: () => state, __difficulty: difficulty });
