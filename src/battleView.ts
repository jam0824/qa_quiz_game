// 戦闘の画面。runBattle で始め、決着がつくと結果を返す
import {
  createBattle,
  answerQuestion,
  timeoutQuestion,
  proceed,
  calcRewards,
  isOxQuestion,
  isCorrect,
  cutChoices,
  chooseTactic,
  tacticFirst,
  BOSS_RULES,
  VOWS,
  INTENTS,
  TACTICS,
  TACTIC_IDS,
  completeOrder,
  completeMatch,
  partialResponse,
  type Tactic,
  type BattleConfig,
  type BattleState,
  type Response,
} from './battle';
import type { GenreId, QuizQuestion } from './questions';
import { ITEMS, type ItemId } from './items';
import { enemyArt, type Pose } from './enemyArt';
import { syllabusPdf } from './syllabusPdf';
import { difficulty } from './difficulty';
import { playSe, type MusicId } from './audio';
import { ParticleLayer, impact, popText, reducedMotion, screenFlash, shake, shockwave, slamText, slash, speedLines, typewriter, wait } from './effects';

// ===== 素材 =====
export const asset = (name: string) => `${import.meta.env.BASE_URL}assets/${name}`;

const ATTACK_NAMES = ['鋭い指摘', 'バグ報告', '再現手順の提示', 'エビデンス提出', '境界値の一撃', '根本原因の分析'];
/** ○×問題のボタンに出す画像（choices の添字順） */
const OX_MARKS = ['ui_maru.png', 'ui_batsu.png'];
/** はじめての戦闘で出す、答え方の案内 */
const ATTACK_HINT = '正解すると攻撃！<br><small>まちがえる・時間切れで、敵の攻撃を食らう</small>';

/** 戦闘の種類：クエスト・地域のボス・最後のボス・手配書の討伐（1問勝負）・昇格試験・適性検査（チュートリアルの1問） */
export type BattleKind = 'quest' | 'boss' | 'final' | 'wanted' | 'exam' | 'check';

export type BattleOptions = {
  kind: BattleKind;
  questions: QuizQuestion[];
  config: BattleConfig;
  /** 敵の呼び名（「〇〇の 開き直り！」などに使う） */
  enemy: string;
  taunts: string[];
  /** 敵の絵（enemyArt の敵のID）。省略すると「仕様です」 */
  art?: string;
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
  /** はじめて作戦を選ぶ戦闘で、作戦の選び方の案内を出す */
  tacticHints?: boolean;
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
  /** 持ち枠の道具のカード（手札）。戦闘中に使えるもの（切り分け・デバッガ・リトライ）を画面に出す */
  hand?: ItemId[];
  /** 道具のカードを1枚使ったとき（記録から減らすため） */
  onUseItem?: (id: ItemId) => void;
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
const enemyImg = $<HTMLImageElement>('enemy');
const speech = $('speech');
const enemyPlate = $('enemyPlate');
const comboEl = $('combo');
const pops = $('pops');
const sheet = $('examSheet');
const hintEl = $('hint');
const messageEl = $('messageBody');
const answersEl = $('answers');
const tacticBox = $('tacticBox');
const handEl = $('hand');
const intentEl = $('intent');
const ruleTag = $('ruleTag');
const vowTag = $('vowTag');
const particles = new ParticleLayer($<HTMLCanvasElement>('fx'));
const ENEMY_COLORS = ['#f0743a', '#ffb36b', '#f6e2b3', '#e04fd0', '#3fe0e0'];
const GOLD_COLORS = ['#fff3a8', '#ffd24d', '#ffffff', '#7cf09a'];

const pick = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)];
export const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

// ===== 状態 =====
let opts: BattleOptions | null = null;
let state: BattleState | null = null;
let finish: ((o: BattleOutcome) => void) | null = null;
let answers: BattleOutcome['answers'] = [];
let rampedCount = 0;
let busy = false;
/** この戦闘で敵がもう倒れたか（とどめの演出を二度流さないため） */
let enemyDown = false;
let orderPicked: string[] = [];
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
let frozen = false;
let cutUsed = false;
/** 作戦を選んでいる途中なら、選んだときに呼ぶ関数（null は、選ぶあいだに時間が切れたとき） */
let tacticPick: ((t: Tactic | null) => void) | null = null;

const isTest = () => opts?.kind === 'exam' || opts?.kind === 'check';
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

function setSprite(pose: Pose) {
  enemyImg.src = asset(enemyArt(opts?.art ?? 'basic-1', pose));
}

/** その敵の3枚の絵を読みこんでおく（攻撃・やられに切り替えたときに、絵が消えないように） */
const loadArt = (id: string) =>
  Promise.all((['idle', 'attack', 'hurt'] as const).map(p => new Promise<void>(done => {
    const img = new Image();
    img.onload = img.onerror = () => done();
    img.src = asset(enemyArt(id, p));
  })));

function setMessage(html: string) {
  messageEl.innerHTML = html;
}

/** 敵の名前をかぎ括弧で囲む。ボスの名前は「ルートコーズの「…」」と括弧を含むので、そのまま出す */
const quoted = (name: string) => (name.includes('「') ? name : `「${name}」`);

/** この文字数を超える文は、字を小さくして枠に収める（長い問題文でスクロールが出て最後の行が隠れないように） */
const LONG_TEXT = 70;
const XLONG_TEXT = 95;

async function say(text: string, msPerChar = 28, tag = '') {
  const size = text.length > XLONG_TEXT ? ' class="xlong"' : text.length > LONG_TEXT ? ' class="long"' : '';
  setMessage(`${tag ? `<span class="q-tag">${tag}</span>` : ''}<p id="messageText"${size}></p>`);
  await typewriter($('messageText'), text, msPerChar);
}

/** ゲーム画面の中での、要素の中心の座標 */
function centerOf(el: HTMLElement) {
  const g = game.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return { x: r.left - g.left + r.width / 2, y: r.top - g.top + r.height / 2, width: r.width, height: r.height, left: r.left - g.left, top: r.top - g.top };
}

function showHint(html: string | null) {
  hintEl.hidden = !html || !(opts?.hints || opts?.tacticHints);
  if (html) hintEl.innerHTML = html;
}

/** 昇格試験の札：何問目か、何問正解したか、合格まであと何問か */
function updateSheet() {
  if (!state || !opts) return;
  if (opts.kind === 'check') {
    sheet.className = 'm-crystal';
    sheet.innerHTML = '<div class="m-crystal-gem"></div><span>適性検査</span>';
    return;
  }
  const exam = state.config.exam!;
  const n = Math.min(state.answeredCount + (state.phase === 'question' ? 1 : 0), exam.questions);
  const need = Math.max(0, exam.pass - state.correctCount);
  const left = exam.questions - state.answeredCount;
  const status =
    need === 0 ? '合格ライン到達！' : need > left ? `合格ラインに届かない……` : `合格まで あと${need}問`;
  sheet.className = 'm-exam-sheet';
  sheet.innerHTML = `<small>${esc(opts.examTitle ?? '昇格試験')}</small><b>第${n}問 <span>/ ${exam.questions}</span></b>正解 ${state.correctCount}問 ― ${status}`;
}

// ===== 制限時間（左上の円が減っていく） =====
const timerBox = $('timerBox');
function drawTimer(left: number, limit: number) {
  $('timeRing').style.strokeDashoffset = String(100 * (1 - left / limit));
  $('timeText').textContent = String(Math.ceil(left));
  timerBox.classList.toggle('danger', left <= 5);
}

function startTimer(limit: number) {
  timerBox.hidden = false;
  timerStart = performance.now();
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
  orderPicked = [];
  matchLinks.clear();
  matchSelected = null;
  answersEl.innerHTML = '';
  answersEl.className = 'window answers';
  frozen = false;
  cutUsed = false;
  timerBox.classList.remove('frozen');
  drawTimer(p.timeLimit, p.timeLimit);
  // 時計は動き出すときに出す（問題文の前に作戦を選ぶ戦いで、残り秒数から問題の長さが透けないように）
  timerBox.hidden = true;
  if (isTest()) updateSheet();
  showIntent();
  if (p.ramped) {
    // 連続正解が続いたので、難しい問題が来た
    rampedCount++;
    const plate = centerOf(enemyPlate);
    popText(pops, `${state!.streak}問連続正解！ 難問`, plate.x, plate.y + plate.height * 1.6, 'rule-pop');
  }
  if (usesTactics()) {
    // 問題文を読んでから作戦を選び、そのあとで選択肢が出る（問題文の前に選ぶボスや誓約もある）
    const blind = tacticFirst(state.config);
    const blindLine = state.config.rule === 'blind' ? '何を元にテストするのか分からない……！ 問題文の前に、作戦を決めよう。' : '誓約により、問題文の前に作戦を決める！';
    // 作戦を選ぶあいだは、問題文に「次の問題」の札を付ける（まだ答える番ではないと分かるように）
    await say(blind ? blindLine : p.question.text, 18, blind ? '' : '次の問題　作戦のあとに答える');
    // 問題文が出たら時計を動かす。止めておくと、作戦を選ぶあいだにいくらでも考えられてしまう
    // （制限時間には、作戦を選ぶぶんが足してある）。問題文の前に選ぶ戦いは、問題文が出てから動かす
    if (!blind) startTimer(p.timeLimit);
    const tactic = await askTactic(!!opts?.tacticHints);
    if (!tactic) {
      await timeUp();
      return;
    }
    state = chooseTactic(state, tactic);
    messageEl.querySelector('.q-tag')?.remove();
    if (tactic !== 'normal') {
      const c = centerOf(field);
      // 敵の絵に重ならないよう、左寄りに出す
      popText(pops, `${TACTICS[tactic].name}！`, c.left + c.width * 0.22, c.top + c.height * 0.55, `tactic-pop t-${tactic}`);
    }
    if (blind) await say(p.question.text, 18);
    renderAnswers();
    if (blind) startTimer(p.timeLimit);
  } else {
    await say(p.question.text, 18);
    renderAnswers();
    startTimer(p.timeLimit);
  }
  renderHand();
}

/**
 * 作戦のボタンを戦場に出し、選ばれるのを待つ（数字のキーでも選べる）。
 * 答えの欄に並べると、横の問題文の選択肢に見えるので、答えの欄は空けて「ここに出る」とだけ書く
 */
function askTactic(teach: boolean): Promise<Tactic | null> {
  answersEl.className = 'window answers waiting';
  answersEl.innerHTML = '<p class="answers-wait">答えの選択肢は、作戦を選んだあとに、ここに出る</p>';
  const guide = teach ? '<small>自信があれば攻める、なければ守る</small>' : '';
  tacticBox.innerHTML = `<p class="tactic-head">作戦を選ぶ${guide}</p>` + TACTIC_IDS.map((id, i) =>
    `<button class="tactic t-${id}" data-tactic="${id}"><span class="key">${i + 1}</span><span><b>${TACTICS[id].name}</b><small>${TACTICS[id].note}</small></span></button>`).join('');
  tacticBox.hidden = false;
  return new Promise(resolve => {
    tacticPick = t => {
      tacticPick = null;
      if (t) playSe('tactic');
      tacticBox.hidden = true;
      tacticBox.innerHTML = '';
      answersEl.innerHTML = '';
      answersEl.className = 'window answers';
      resolve(t);
    };
    tacticBox.querySelectorAll<HTMLButtonElement>('[data-tactic]').forEach(b => b.addEventListener('click', () => tacticPick?.(b.dataset.tactic as Tactic)));
    tacticBox.querySelector<HTMLButtonElement>('[data-tactic="normal"]')?.focus({ preventScroll: true });
  });
}

/** 敵の予告を出す（予告を使わない戦闘では隠す） */
function showIntent() {
  if (!state) return;
  intentEl.hidden = !state.config.intents;
  if (intentEl.hidden) return;
  const id = state.current.shownIntent;
  intentEl.className = `intent i-${id}`;
  // 連続正解で難しい問題が来たときは、予告の札の下に出しておく
  const ramp = state.current.ramped ? `<em class="ramp">${state.streak}問連続正解 → 難問</em>` : '';
  intentEl.innerHTML = (id === 'unknown'
    ? '<b>敵の予告</b><span>？？？</span><small>次の行動が読めない</small>'
    : `<b>敵の予告</b><span>${INTENTS[id].name}</span><small>${INTENTS[id].note}</small>`) + ramp;
  void intentEl.offsetWidth;
  intentEl.classList.add('pop');
}

// ===== 道具のカード（手札） =====
const BATTLE_ITEMS = new Set<ItemId>(['cut', 'debugger', 'retry']);

/** いまその道具を使えるか */
function canUse(id: ItemId): boolean {
  // 問題が出ているあいだだけ使える（次の問題を出している途中は busy だが、選択肢が並んだら使ってよい）
  if (!state || state.phase !== 'question' || tacticPick) return false;
  if (id === 'cut') return !cutUsed && cutChoices(state.current).length > 0;
  if (id === 'debugger') return !frozen;
  return !retryArmed;
}

/** 戦闘で使える道具のカードを、HPの横に並べる。押すと使う */
function renderHand() {
  const cards = hand.map((id, i) => ({ id, i })).filter(c => BATTLE_ITEMS.has(c.id));
  handEl.hidden = isTest() || (!cards.length && !retryArmed);
  handEl.innerHTML =
    cards
      .map(({ id, i }) => `<button class="hand-card" data-hand="${i}" ${canUse(id) ? '' : 'disabled'} title="${esc(ITEMS[id].effect)}">
        <img src="${asset(ITEMS[id].image)}" alt=""><span>${esc(ITEMS[id].name)}</span></button>`)
      .join('') + (retryArmed ? '<span class="hand-armed">リトライ準備OK</span>' : '');
  handEl.querySelectorAll<HTMLButtonElement>('[data-hand]').forEach(b => b.addEventListener('click', () => playItem(Number(b.dataset.hand))));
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
    const gone = cutChoices(state.current);
    answersEl.querySelectorAll<HTMLButtonElement>('[data-index]').forEach(b => {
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
  renderHand();
}

function renderAnswers() {
  if (!state) return;
  const p = state.current;
  const q = p.question;
  const ox = isOxQuestion(q);
  answersEl.classList.remove('feedback');
  answersEl.classList.toggle('order', q.type === 'order');
  answersEl.classList.toggle('ox', ox);
  answersEl.classList.toggle('match', q.type === 'match');
  if (q.type === 'match') {
    renderMatch();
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
 * 選択肢の文が長くて枠からはみ出すときは、収まるまで字を小さくする。
 * 折り返しは画面の大きさで変わるので、文字数では決めず、出してから測る
 */
function shrinkToFit(root: HTMLElement) {
  // 出した直後はまだ答えの欄の大きさが決まりきっていないので、次の描画の前に測る
  requestAnimationFrame(() => root.querySelectorAll<HTMLElement>('.choice:not(.ox)').forEach(btn => {
    const text = btn.lastElementChild as HTMLElement | null;
    if (!text) return;
    // 枠の飾り（::after）がはみ出しているので、ボタンの scrollHeight ではなく、文の高さを中身の高さと比べる
    const fits = () => {
      const cs = getComputedStyle(btn);
      return text.offsetHeight <= btn.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) + 1;
    };
    for (let step = 1; step <= 5 && !fits(); step++) {
      btn.style.fontSize = `${1 - step * 0.06}em`;
      btn.style.lineHeight = '1.12';
    }
  }));
}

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
  orderPicked.push(item);
  // 残り1つは自動で最後に置く
  orderPicked = completeOrder(state.current.orderItems, orderPicked);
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
window.addEventListener('resize', drawMatchLines);

/** 項目を押したとき：反対側の項目を選んでいれば結ぶ。結んである項目を押すと外す */
function pickMatch(side: 'left' | 'right', value: string) {
  if (!state || busy || state.phase !== 'question') return;
  const q = state.current.question;
  if (q.type !== 'match') return;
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
    // 結んで残りが1組になったら、その1組も自動で結ぶ（外したときは結ばない。直している途中で答えが出てしまうため）
    for (const [l, r] of completeMatch(state.current.matchLeft, state.current.matchRight, [...matchLinks])) matchLinks.set(l, r);
  } else {
    unlink(side, value);
    const same = matchSelected?.side === side && matchSelected.value === value;
    matchSelected = same ? null : { side, value };
  }
  renderMatch();
  if (matchLinks.size === q.pairs.length) submit({ type: 'match', pairs: [...matchLinks] }, null);
}

// ===== 解答と演出 =====
function record() {
  if (!state?.lastResult) return;
  const q = state.current.question as QuizQuestion;
  answers.push({ id: q.id, genre: q.genre, correct: state.lastResult.correct });
}

async function submit(response: Response, chosen: HTMLButtonElement | null) {
  if (!state || busy || state.phase !== 'question') return;
  // リトライの準備ができていれば、まちがえても1回だけダメージを受けずに答え直す（時間は止めない）
  if (retryArmed && !isCorrect(state.current.question, response)) {
    retryArmed = false;
    opts?.onUseItem?.('retry');
    const c = centerOf(field);
    popText(pops, 'リトライ！ ダメージなし', c.left + c.width * 0.2, c.top + c.height * 0.45, 'item-pop');
    if (chosen) {
      chosen.disabled = true;
      chosen.classList.add('wrong');
    } else {
      orderPicked = [];
      matchLinks.clear();
      matchSelected = null;
      renderAnswers();
    }
    renderHand();
    return;
  }
  busy = true;
  const elapsed = stopTimer();
  lastResponse = response;
  state = answerQuestion(state, response, elapsed);
  renderHand();
  record();
  if (state.current.question.type === 'order') renderAnswers();
  markAnswers(chosen);
  await playOutcome();
  showFeedback();
  busy = false;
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
  lastResponse = partialResponse(state.current.question, orderPicked, [...matchLinks]);
  state = timeoutQuestion(state);
  renderHand();
  record();
  markAnswers(null);
  await playOutcome();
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
      popText(pops, 'CRITICAL!!', e.x, e.y - e.height * 0.34, 'label-critical');
    }
    popText(pops, String(r.damageToEnemy), e.x + e.width * 0.14, e.y - e.height * 0.1, `damage big${r.critical ? ' critical' : ''}`);
    if (r.blocked) popText(pops, '効いてない！ 2問続けて正解しよう', e.x, e.y + e.height * 0.12, 'rule-pop');
    // 一度だけ起き上がるボスは、いったんHPを0まで減らして見せてから起き上がらせる
    if (r.revived) setBar('enemyFill', 'enemyLag', 0);
    else updateBars();
    showCombo(r.streak);
    if (r.revived) {
      await Promise.all([attackLine, verdictDone, wait(big ? 500 : 250)]);
      await reviveBoss();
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
  if (regen) {
    const plate = centerOf(enemyPlate);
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
  intentEl.innerHTML = `<b>本当は</b><span>${INTENTS[real].name}</span><small>予告はウソだった！</small>`;
  void intentEl.offsetWidth;
  intentEl.classList.add('pop');
  const plate = centerOf(enemyPlate);
  popText(pops, '予告はウソ！', plate.x, plate.y + plate.height, 'rule-pop');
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
  comboEl.textContent = `${streak} COMBO!`;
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
  const r = state.lastResult;
  const q = state.current.question;
  const verdict = r.correct
    ? `<span class="verdict good">正解！${r.critical && !isTest() ? ' クリティカル！' : ''}${r.streak >= 2 && !isTest() ? ` ${r.streak}問連続正解！` : ''}</span>`
    : `<span class="verdict bad">${r.timedOut ? '時間切れ…' : '不正解…'}</span>`;
  setMessage(`<div class="answer-line">${verdict}${answerLines()}</div>
    <div class="explain">${esc(q.explain)}</div>
    <div class="source">出典：${sourceLink(q.source)}</div>`);
  if (opts.kind === 'check') showHint(r.correct ? '答えたあとは、解説と出典が出るよ' : 'まちがえても大丈夫。解説で覚えよう');
  else showHint(null);
  const next = document.createElement('button');
  next.className = 'choice next';
  next.id = 'nextBtn';
  next.innerHTML = opts.kind === 'check' ? '次へ ▶' : willEnd() ? '結果へ ▶' : '次の問題へ ▶';
  next.addEventListener('click', goNext);
  // 答えのボタンは片づけて、解説の窓を答えの欄まで広げる（正解とあなたの答えは窓の中に書く）
  answersEl.innerHTML = '';
  answersEl.classList.add('feedback');
  answersEl.appendChild(next);
  next.focus({ preventScroll: true });
}

async function goNext() {
  if (!state || busy || state.phase !== 'feedback') return;
  busy = true;
  showHint(null);
  state = proceed(state);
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
  // 戦闘の画面は次の画面の下に残るので、押せるボタンを片づけておく（キーボードで触れないように）
  answersEl.innerHTML = '';
  done({ won, state, points: calcRewards(state).points, answers, ramped: rampedCount });
}

/** 敵を倒す演出（とどめの一撃の直後に流す）。解説を読んだあとは、そのまま結果へ進む */
async function knockOut() {
  if (!state || !opts || enemyDown) return;
  enemyDown = true;
  playSe('defeat');
  timerBox.hidden = true;
  enemyPlate.hidden = true;
  intentEl.hidden = true;
  ruleTag.hidden = true;
  vowTag.hidden = true;
  comboEl.hidden = true;
  const e = centerOf(enemyImg);
  const box = enemyImg.getBoundingClientRect();
  const size = Math.min(box.width, box.height); // object-fit: contain で表示される正方形の大きさ
  particles.dissolve(enemyImg, { x: e.x - size / 2, y: e.y - size / 2, width: size, height: size });
  enemyImg.classList.add('hidden-enemy');
  const sayLine = say(`${quoted(opts.enemy)}を たおした！`);
  const banner = document.createElement('div');
  banner.className = 'banner';
  banner.textContent = opts.kind === 'quest' || opts.kind === 'wanted' ? '討伐成功！' : 'ルートコーズ撃破！';
  game.appendChild(banner);
  banner.animate([{ transform: 'scale(2.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: 0.3 }, { transform: 'scale(1)', opacity: 1 }], { duration: 1500, easing: 'ease-out' });
  await Promise.all([sayLine, wait(1700)]);
  banner.remove();
}

async function victory() {
  if (!state || !opts) return;
  timerBox.hidden = true;
  if (!isTest()) await knockOut(); // ふつうはとどめの時点で倒れているので、ここでは何もしない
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
  answers = [];
  rampedCount = 0;
  busy = true;
  enemyDown = false;
  hand = isTest() ? [] : [...(o.hand ?? [])];
  retryArmed = false;
  tacticPick = null;
  tacticBox.hidden = true;
  handEl.hidden = true;
  intentEl.hidden = true;
  // ボスのルールと、立てた誓約を札に出す（誓約は短い名前でまとめて1枚に）
  ruleTag.hidden = !o.config.rule;
  ruleTag.classList.remove('spent');
  ruleTag.textContent = o.config.rule ? BOSS_RULES[o.config.rule].tag : '';
  const vows = o.config.vows ?? [];
  vowTag.hidden = !vows.length;
  vowTag.textContent = vows.length ? `誓約 ${vows.map(v => VOWS[v].short).join('・')}` : '';
  // 敵と戦う戦い（試験・手配書を除く）では、連続正解が続くと難しい問題を先に出す。はじめての戦い（案内つき）では出さない
  const ramp = (o.kind === 'quest' || o.kind === 'boss' || o.kind === 'final') && !o.hints;
  state = createBattle(o.questions, o.config, Math.random, { keepOrder: o.inOrder, playerHp: o.startHp, streak: o.streak, difficultyOf: ramp ? difficulty : undefined, solved: o.solved, asked: o.asked });
  const result = new Promise<BattleOutcome>(resolve => (finish = resolve));

  game.classList.remove('defeated');
  game.dataset.battle = o.kind;
  if (!isTest()) await loadArt(o.art ?? 'basic-1');
  bgImg.src = asset(isTest() ? 'bg_guild.png' : o.bg ?? 'bg_field.png');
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
  updateBars(true);
  particles.resize();

  if (isTest()) {
    updateSheet();
    await say(o.kind === 'check' ? '水晶に手をかざすと、問題が浮かんできた……！' : `${o.examTitle ?? '昇格試験'}、はじめ！`);
    await wait(400);
  } else {
    enemyImg.classList.add('hidden-enemy');
    await wait(250);
    enemyImg.classList.remove('hidden-enemy');
    enemyImg.classList.add('glitch');
    await wait(450);
    enemyImg.classList.remove('glitch');
    enemyPlate.hidden = false;
    await say(o.kind === 'quest' ? `バグ「${o.enemy}」が あらわれた！` : o.kind === 'wanted' ? `${o.enemy}を 見つけた！ 1問勝負だ！` : `${o.enemy}が 立ちはだかる！`);
    await wait(450);
  }
  busy = false;
  if (o.kind === 'check') showHint('正しいと思うほうを押してね<br><small>左上の円が残り時間</small>');
  else if (o.hints) showHint(ATTACK_HINT);
  await showQuestion();
  return result;
}

// ===== キーボード操作 =====
window.addEventListener('keydown', e => {
  if (!state || !finish || !game.classList.contains('in-battle')) return;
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
