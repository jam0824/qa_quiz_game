import {
  createBattle,
  answerQuestion,
  timeoutQuestion,
  proceed,
  calcRewards,
  isOxQuestion,
  DEFAULT_CONFIG,
  type BattleState,
  type Response,
} from './battle';
import { FL_QUESTIONS } from './questions-fl';
import { ParticleLayer, popText, reducedMotion, screenFlash, shake, slash, typewriter, wait } from './effects';

// ===== 素材と敵の設定 =====
const asset = (name: string) => `${import.meta.env.BASE_URL}assets/${name}`;

const ENEMY = {
  name: '仕様です',
  sprites: { idle: 'enemy_shiyou.png', attack: 'enemy_shiyou_attack.png', hurt: 'enemy_shiyou_hurt.png' },
  colors: ['#f0743a', '#ffb36b', '#f6e2b3', '#e04fd0', '#3fe0e0'],
  taunts: ['仕様です！', 'それ、仕様です！', 'ローカルでは動きます！', '想定外の使い方です！', '仕様書に書いてないので仕様です！'],
};
const ATTACK_NAMES = ['鋭い指摘', 'バグ報告', '再現手順の提示', 'エビデンス提出', '境界値の一撃'];
const GODDESS = { smile: 'goddess_face_smile.png', panic: 'goddess_face_panic.png' };
/** ○×問題のボタンに出す画像（choices の添字順） */
const OX_MARKS = ['ui_maru.png', 'ui_batsu.png'];
// 枠の素材（角の飾りは左上の絵を反転して4隅に使う）
const UI_IMAGES = {
  '--img-parchment': 'ui_parchment.png',
  '--img-corner-tl': 'ui_corner.png',
  '--img-corner-tr': 'ui_corner_tr.png',
  '--img-corner-bl': 'ui_corner_bl.png',
  '--img-corner-br': 'ui_corner_br.png',
};

// ===== 画面の部品 =====
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const game = $('game');
const field = $('field');
const enemyWrap = $('enemyWrap');
const enemyImg = $<HTMLImageElement>('enemy');
const speech = $('speech');
const enemyPlate = $('enemyPlate');
const comboEl = $('combo');
const pops = $('pops');
const overlay = $('overlay');
const messageEl = $('messageBody');
const answersEl = $('answers');
const particles = new ParticleLayer($<HTMLCanvasElement>('fx'));

const pick = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)];
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

// ===== 状態 =====
let state: BattleState | null = null;
let busy = false;
let orderPicked: string[] = [];
/** 直前の答え（解説で「あなたの答え」を見せるため。時間切れなら null） */
let lastResponse: Response | null = null;
// 組み合わせ問題：結んだ組（左→右）と、いま選んでいる項目
const matchLinks = new Map<string, string>();
let matchSelected: { side: 'left' | 'right'; value: string } | null = null;
const MATCH_KEYS = ['A', 'B', 'C', 'D', 'E', 'F'];
let timerStart = 0;
let timerFrame = 0;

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

function setSprite(kind: keyof typeof ENEMY.sprites) {
  enemyImg.src = asset(ENEMY.sprites[kind]);
}

function setMessage(html: string) {
  messageEl.innerHTML = html;
}

async function say(text: string, msPerChar = 28) {
  setMessage('<p id="messageText"></p>');
  await typewriter($('messageText'), text, msPerChar);
}

/** ゲーム画面の中での、要素の中心の座標 */
function centerOf(el: HTMLElement) {
  const g = game.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  return { x: r.left - g.left + r.width / 2, y: r.top - g.top + r.height / 2, width: r.width, height: r.height, left: r.left - g.left, top: r.top - g.top };
}

// ===== 制限時間（左上の円が減っていく） =====
const timerBox = $('timerBox');
function drawTimer(left: number, limit: number) {
  $('timeRing').style.strokeDashoffset = String(100 * (1 - left / limit));
  $('timeText').textContent = String(Math.ceil(left));
  timerBox.classList.toggle('danger', left <= 5);
}

function startTimer(limit: number) {
  timerStart = performance.now();
  const loop = () => {
    const elapsed = (performance.now() - timerStart) / 1000;
    const left = Math.max(0, limit - elapsed);
    drawTimer(left, limit);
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
  return (performance.now() - timerStart) / 1000;
}

// ===== 出題 =====
async function showQuestion() {
  if (!state) return;
  const p = state.current;
  orderPicked = [];
  matchLinks.clear();
  matchSelected = null;
  answersEl.innerHTML = '';
  drawTimer(p.timeLimit, p.timeLimit);
  timerBox.hidden = false;
  await say(p.question.text, 18);
  renderAnswers();
  startTimer(p.timeLimit);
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
    return;
  }
  const picked = orderPicked.length
    ? orderPicked.map(item => `<span class="chip">${esc(item)}</span>`).join('<span>→</span>')
    : '<span class="hint">選んだ順にここへ並ぶよ（Backspaceでやり直し）</span>';
  answersEl.innerHTML = `<div class="order-picked">${picked}</div>${p.orderItems
    .map((item, i) => `<button class="choice" data-item="${esc(item)}" ${orderPicked.includes(item) ? 'disabled' : ''}><span class="key">${i + 1}</span><span>${esc(item)}</span></button>`)
    .join('')}`;
  answersEl.querySelectorAll<HTMLButtonElement>('[data-item]').forEach(btn => btn.addEventListener('click', () => pickOrder(btn.dataset.item!)));
}

function pickOrder(item: string) {
  if (!state || busy || state.phase !== 'question' || state.current.question.type !== 'order') return;
  if (orderPicked.includes(item)) return;
  orderPicked.push(item);
  if (orderPicked.length === state.current.question.items.length) {
    submit({ type: 'order', sequence: orderPicked.slice() }, null);
  } else {
    renderAnswers();
  }
}

/** 並べ替え・組み合わせの途中の答えを、最初からやり直す */
function resetAnswer() {
  if (!state || busy || state.phase !== 'question') return;
  orderPicked = [];
  matchLinks.clear();
  matchSelected = null;
  renderAnswers();
}

// ===== 組み合わせ問題（左右の項目を線で結ぶ） =====
const linkedLeftOf = (right: string) => [...matchLinks].find(([, r]) => r === right)?.[0];

function renderMatch() {
  if (!state) return;
  const p = state.current;
  const item = (side: 'left' | 'right', value: string, key: string, link: string | undefined) => {
    const linkIndex = link === undefined ? -1 : p.matchLeft.indexOf(link);
    const selected = matchSelected?.side === side && matchSelected.value === value;
    return `<button class="choice match-item${selected ? ' selected' : ''}" data-side="${side}" data-value="${esc(value)}"${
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
  } else {
    unlink(side, value);
    const same = matchSelected?.side === side && matchSelected.value === value;
    matchSelected = same ? null : { side, value };
  }
  renderMatch();
  if (matchLinks.size === q.pairs.length) submit({ type: 'match', pairs: [...matchLinks] }, null);
}

// ===== 解答と演出 =====
async function submit(response: Response, chosen: HTMLButtonElement | null) {
  if (!state || busy || state.phase !== 'question') return;
  busy = true;
  const elapsed = stopTimer();
  lastResponse = response;
  state = answerQuestion(state, response, elapsed);
  if (state.current.question.type === 'order') renderAnswers();
  markAnswers(chosen);
  await playOutcome();
  showFeedback();
  busy = false;
}

async function onTimeout() {
  if (!state || busy || state.phase !== 'question') return;
  busy = true;
  stopTimer();
  lastResponse = null;
  state = timeoutQuestion(state);
  markAnswers(null);
  await playOutcome();
  showFeedback();
  busy = false;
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

async function playOutcome() {
  if (!state?.lastResult) return;
  const r = state.lastResult;
  const fieldCenter = centerOf(field);
  if (r.correct) {
    popText(pops, '正解！', fieldCenter.left + fieldCenter.width * 0.2, fieldCenter.top + fieldCenter.height * 0.45, 'verdict-good');
    const attackLine = say(`あなたの ${pick(ATTACK_NAMES)}！`, 22);
    await wait(260);
    const e = centerOf(enemyImg);
    slash(pops, e.x, e.y, e.width * 0.8, r.critical);
    await wait(r.critical ? 300 : 140);
    enemyImg.classList.add('hit');
    setSprite('hurt');
    particles.burst(e.x, e.y, ENEMY.colors, r.critical ? 46 : 24, r.critical ? 9 : 6);
    if (r.critical) {
      popText(pops, 'CRITICAL!', e.x, e.y - e.height * 0.32, 'label-critical');
      shake(game, 16, 450);
    }
    popText(pops, String(r.damageToEnemy), e.x + e.width * 0.12, e.y - e.height * 0.08, `damage${r.critical ? ' critical' : ''}`);
    shake(enemyWrap, r.critical ? 22 : 12, 380);
    updateBars();
    showCombo(r.combo);
    await wait(130);
    enemyImg.classList.remove('hit');
    await Promise.all([attackLine, wait(500)]);
    setSprite('idle');
    return;
  }

  comboEl.hidden = true;
  popText(pops, r.timedOut ? '時間切れ！' : 'ざんねん！', fieldCenter.left + fieldCenter.width * 0.2, fieldCenter.top + fieldCenter.height * 0.45, 'verdict-bad');
  speech.textContent = pick(ENEMY.taunts);
  speech.hidden = false;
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
  const line = say(`${ENEMY.name}の 開き直り！`, 22);
  await wait(200);
  screenFlash(game, 'rgba(255, 50, 50, .55)');
  shake(game, 14, 420);
  const hp = centerOf($('hpFill').parentElement!);
  popText(pops, `-${r.damageToPlayer}`, hp.left + hp.width * 0.3, hp.y - hp.height * 1.5, 'player-damage');
  updateBars();
  await Promise.all([lunge, line, wait(700)]);
  setSprite('idle');
  speech.hidden = true;
}

function showCombo(combo: number) {
  if (combo < 2) {
    comboEl.hidden = true;
    return;
  }
  comboEl.hidden = false;
  comboEl.textContent = `${combo} COMBO!`;
  comboEl.animate([{ transform: 'scale(1.6) rotate(-8deg)' }, { transform: 'scale(1) rotate(-4deg)' }], { duration: 300, easing: 'ease-out', fill: 'forwards' });
}

/** 解説の窓に出す「正解」と「あなたの答え」 */
function answerLines(): string {
  if (!state?.lastResult) return '';
  const q = state.current.question;
  const r = lastResponse;
  const wrong = !state.lastResult.correct && r !== null;
  if (q.type === 'choice') {
    const show = (idx: number) =>
      isOxQuestion(q) ? `<img class="inline-mark" src="${asset(OX_MARKS[idx])}" alt="${esc(q.choices[idx])}">` : esc(q.choices[idx]);
    const yours = wrong && r.type === 'choice' ? `<span class="yours">あなたの答え：${show(r.index)}</span>` : '';
    return `<span>正解：${show(q.answer)}</span>${yours}`;
  }
  if (q.type === 'order') {
    const yours = wrong && r.type === 'order' ? `<span class="yours">あなたの答え：${esc(r.sequence.join(' → '))}</span>` : '';
    return `<span>正解：${esc(q.items.join(' → '))}</span>${yours}`;
  }
  // 組み合わせ：正しい組を並べ、まちがえた組にはあなたの結び先を添える
  const given = new Map(r?.type === 'match' ? r.pairs : []);
  const items = q.pairs.map(([left, right]) => {
    const mine = given.get(left);
    const ng = mine !== right;
    const note = ng && mine !== undefined ? ` <small>（あなた：${esc(mine)}）</small>` : '';
    return `<li${ng ? ' class="ng"' : ''}>${esc(left)} ― ${esc(right)}${note}</li>`;
  });
  return `<span>正解：</span><ul class="pairs">${items.join('')}</ul>`;
}

function showFeedback() {
  if (!state?.lastResult) return;
  const r = state.lastResult;
  const q = state.current.question;
  const verdict = r.correct
    ? `<span class="verdict good">正解！${r.critical ? ' クリティカル！' : ''}${r.combo >= 2 ? ` ${r.combo}コンボ！` : ''}</span>`
    : `<span class="verdict bad">${r.timedOut ? '時間切れ…' : '不正解…'}</span>`;
  setMessage(`<div class="answer-line">${verdict}${answerLines()}</div>
    <div class="explain">${esc(q.explain)}</div>
    <div class="source">出典：${esc(q.source)}</div>`);
  const next = document.createElement('button');
  next.className = 'choice next';
  next.id = 'nextBtn';
  next.innerHTML = state.enemyHp <= 0 || state.playerHp <= 0 ? '結果へ ▶' : '次の問題へ ▶';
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
  state = proceed(state);
  if (state.phase === 'won') await victory();
  else if (state.phase === 'lost') await defeat();
  else await showQuestion();
  busy = false;
}

// ===== 勝敗 =====
function resultCard(won: boolean) {
  if (!state) return '';
  const rewards = calcRewards(state);
  const face = won ? GODDESS.smile : GODDESS.panic;
  const line = won
    ? '<b>女神</b><br>さすがテストのプロ！ この調子で、世界中のバグもよろしくね〜。<br>……え、ワタシのコード？ 見なくていいよ!?'
    : '<b>女神</b><br>ちょっと!? テストのプロでしょ!? <br>もう1回！ もう1回だけお願い！';
  return `<div class="window card">
    <h2>${won ? '討伐成功！' : 'クエスト失敗……'}</h2>
    <div class="goddess"><img src="${asset(face)}" alt="女神"><div class="bubble">${line}</div></div>
    <dl class="stats">
      <dt>正解数</dt><dd>${rewards.correctCount} / ${state.answeredCount}</dd>
      <dt>最大コンボ</dt><dd>${state.maxCombo}</dd>
      <dt>獲得した貢献度</dt><dd><span id="points">0</span></dd>
    </dl>
    <button class="big-button" id="retryBtn">もう一度戦う</button>
  </div>`;
}

function countUp(el: HTMLElement, to: number, ms = 900) {
  const start = performance.now();
  const step = () => {
    const t = Math.min(1, (performance.now() - start) / ms);
    el.textContent = String(Math.round(to * (1 - (1 - t) ** 3)));
    if (t < 1) requestAnimationFrame(step);
  };
  step();
}

async function victory() {
  if (!state) return;
  timerBox.hidden = true;
  enemyPlate.hidden = true;
  comboEl.hidden = true;
  const e = centerOf(enemyImg);
  const box = enemyImg.getBoundingClientRect();
  const size = Math.min(box.width, box.height); // object-fit: contain で表示される正方形の大きさ
  particles.dissolve(enemyImg, { x: e.x - size / 2, y: e.y - size / 2, width: size, height: size });
  enemyImg.classList.add('hidden-enemy');
  const sayLine = say(`${ENEMY.name}を たおした！`);
  const banner = document.createElement('div');
  banner.className = 'banner';
  banner.textContent = '討伐成功！';
  game.appendChild(banner);
  banner.animate([{ transform: 'scale(2.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: 0.3 }, { transform: 'scale(1)', opacity: 1 }], { duration: 1500, easing: 'ease-out' });
  await Promise.all([sayLine, wait(1700)]);
  banner.remove();
  showResult(true);
}

async function defeat() {
  timerBox.hidden = true;
  game.classList.add('defeated');
  comboEl.hidden = true;
  await say('あなたは 力尽きた……');
  await wait(900);
  showResult(false);
}

function showResult(won: boolean) {
  if (!state) return;
  overlay.innerHTML = resultCard(won);
  countUp($('points'), calcRewards(state).points);
  const retry = $<HTMLButtonElement>('retryBtn');
  retry.addEventListener('click', startBattle);
  retry.focus({ preventScroll: true });
}

// ===== 開始 =====
function showTitle() {
  overlay.innerHTML = `<div class="window card">
    <h1>QA転生クエスト</h1>
    <p class="lead">テストせずにリリースされた異世界。<br>バグが魔物になって、あちこちに湧いている……！</p>
    <div class="vs">討伐依頼：バグ「${ENEMY.name}」をたおせ</div>
    <div class="genre">出題ジャンル：テストの基礎（Foundation Level）</div>
    <button class="big-button" id="startBtn">クエスト開始</button>
    <div class="keys">クイズに正解すると攻撃。早く答えるほどクリティカル、連続正解でコンボ。<br>間違えるか時間切れで反撃される。<br>操作：クリック／数字キー（組み合わせは右側をA〜D）、次へはEnter</div>
  </div>`;
  const btn = $<HTMLButtonElement>('startBtn');
  btn.addEventListener('click', startBattle);
  btn.focus({ preventScroll: true });
}

async function startBattle() {
  if (busy) return;
  busy = true;
  overlay.innerHTML = '';
  state = createBattle(FL_QUESTIONS, DEFAULT_CONFIG);
  game.classList.remove('defeated');
  comboEl.hidden = true;
  speech.hidden = true;
  answersEl.innerHTML = '';
  setSprite('idle');
  updateBars(true);
  enemyPlate.hidden = true;
  timerBox.hidden = true;
  enemyImg.classList.add('hidden-enemy');
  particles.resize();
  await wait(250);
  enemyImg.classList.remove('hidden-enemy');
  enemyImg.classList.add('glitch');
  await wait(450);
  enemyImg.classList.remove('glitch');
  enemyPlate.hidden = false;
  await say(`バグ「${ENEMY.name}」が あらわれた！`);
  await wait(450);
  busy = false;
  await showQuestion();
}

// ===== キーボード操作 =====
window.addEventListener('keydown', e => {
  const startOrRetry = document.getElementById('startBtn') ?? document.getElementById('retryBtn');
  if (startOrRetry && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    startOrRetry.click();
    return;
  }
  if (!state) return;
  if (state.phase === 'feedback' && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    goNext();
    return;
  }
  if (state.phase !== 'question' || busy) return;
  if (e.key === 'Backspace') {
    resetAnswer();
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

// 画像を読み込んでから始める
function preload() {
  const names = [...Object.values(ENEMY.sprites), ...Object.values(GODDESS), ...Object.values(UI_IMAGES), ...OX_MARKS, 'bg_field.png'];
  return Promise.all(
    names.map(name => new Promise<void>(resolve => {
      const img = new Image();
      img.onload = img.onerror = () => resolve();
      img.src = asset(name);
    })),
  );
}

for (const [name, file] of Object.entries(UI_IMAGES)) document.documentElement.style.setProperty(name, `url("${asset(file)}")`);
updateBars(true);
preload().then(showTitle);
