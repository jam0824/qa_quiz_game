// 画面の流れ：タイトル → オープニング → チュートリアル → ギルドを中心にクエスト・昇格試験・ボス → エンディング
import { DEFAULT_CONFIG } from './battle';
import { runBattle, asset, esc, BATTLE_IMAGES, type BattleOptions, type BattleOutcome } from './battleView';
import { REGIONS, FINAL_BOSS, battleConfigFor, regionOf, type Quest, type Region } from './content';
import { ALL_QUESTIONS, freshOrder, mastery, pickQuestions, questFirst, questionsFor } from './pool';
import { FL_QUESTIONS } from './questions-fl';
import type { GenreId, QuizQuestion } from './questions';
import {
  RANKS,
  EXAM,
  EXAM_POINTS,
  newSave,
  nextRank,
  canTakeExam,
  applyQuest,
  applyFinal,
  restAtInn,
  MAX_HP,
  recordAnswers,
  countAnswers,
  applyExam,
  bossUnlocked,
  finalUnlocked,
  examGenres,
  isCleared,
  loadSave,
  storeSave,
  type Save,
} from './progress';
import { CARDS, CARD_TOTAL, collectionRate, newCards, ownedCards, type Card } from './cards';
import { createTransition, fadeFor, fxSetting } from './transition';

// 枠の素材（角の飾りは左上の絵を反転して4隅に使う）
const UI_IMAGES = {
  '--img-parchment': 'ui_parchment.png',
  '--img-corner-tl': 'ui_corner.png',
  '--img-corner-tr': 'ui_corner_tr.png',
  '--img-corner-bl': 'ui_corner_bl.png',
  '--img-corner-br': 'ui_corner_br.png',
};
for (const [name, file] of Object.entries(UI_IMAGES)) document.documentElement.style.setProperty(name, `url("${asset(file)}")`);

const game = document.getElementById('game')!;
const screen = document.getElementById('screen')!;

// ===== 状態 =====
let save: Save = loadSave() ?? newSave('');
const persist = (s: Save) => {
  save = s;
  storeSave(s);
};

// ===== 画面を出す =====
// 画面が変わるときは黒（白い空間・昇格・エンディングは白）の幕でフェードする。?fx=off で切れる
const FX = fxSetting(location.search, localStorage);
const transition = createTransition(document.getElementById('curtain')!, { enabled: () => FX });
let currentScreen: string | undefined;

type Handlers = Record<string, (el: HTMLElement) => void>;
/**
 * 画面を描き、data-act の付いた要素が押されたら handlers の同じ名前の関数を呼ぶ。
 * 描いたあとに画面の要素をさわる処理は onShown に渡す（フェードのあいだは、まだ前の画面が出ているため）
 */
function render(id: string, html: string, handlers: Handlers = {}, onShown?: () => void) {
  const fade = fadeFor(currentScreen, id);
  currentScreen = id;
  void transition.run(fade, () => {
    game.classList.remove('in-battle');
    screen.dataset.screen = id;
    screen.innerHTML = html;
    screen.querySelectorAll<HTMLElement>('[data-act]').forEach(el =>
      el.addEventListener('click', () => {
        const fn = handlers[el.dataset.act!];
        if (fn && !(el as HTMLButtonElement).disabled && !transition.busy) fn(el);
      }),
    );
    screen.querySelector<HTMLElement>('[data-focus]')?.focus({ preventScroll: true });
    onShown?.();
  });
}

async function fight(o: BattleOptions): Promise<BattleOutcome> {
  let battle!: Promise<BattleOutcome>;
  const fade = fadeFor(currentScreen, 'battle');
  currentScreen = 'battle';
  await transition.run(fade, () => {
    screen.innerHTML = '';
    game.classList.add('in-battle');
    // HPはクエスト・ボス・最後の戦いのあいだ持ち越す（昇格試験と適性検査は別勘定）
    const carry = o.kind === 'quest' || o.kind === 'boss' || o.kind === 'final';
    battle = runBattle({ ...o, fx: FX, startHp: carry ? save.hp : undefined });
  });
  const out = await battle;
  // 答えた問題を覚えておき、次からはまだ答えていない問題を先に出す
  if (o.kind !== 'check') persist(recordAnswers(save, out.answers));
  return out;
}

/** 戦闘に渡す問題：まだ答えていない問題 → 前回まちがえた問題 → 正解した問題の順 */
const fresh = (questions: QuizQuestion[]) => freshOrder(questions, save.seen);

// ===== 部品 =====
const btn = (act: string, label: string, cls = 'big-button', extra = '') => `<button class="${cls}" data-act="${act}" ${extra}>${label}</button>`;
const rankBadge = (r: string, size = '') => `<span class="m-rank r-${r} ${size}"><b>${r}</b>ランク</span>`;
const face = (who: 'smile' | 'panic' | 'clerk') =>
  `<img class="m-goddess" src="${asset(who === 'clerk' ? 'receptionist_face_smile.png' : `goddess_face_${who}.png`)}" alt="${who === 'clerk' ? '受付嬢' : '女神'}">`;
/** 女神：話の節目（転生・ボス・エンディング・戦いの感想） */
const talk = (text: string, mood: 'smile' | 'panic' = 'smile') => `
  <div class="m-bottom"><div class="window m-talk">${face(mood)}<div class="m-talk-body"><b>女神</b><p>${text}</p></div></div></div>`;
/** 受付嬢：ギルドの仕組み（登録・ランク・依頼・昇格試験） */
const clerk = (text: string) => `
  <div class="m-bottom"><div class="window m-talk">${face('clerk')}<div class="m-talk-body"><b class="m-clerk">受付嬢</b><p>${text}</p></div></div></div>`;
/** 受付嬢の全身の立ち絵。足元は会話ウィンドウの裏に隠す（背景のすぐ後に置き、手前の窓より奥に描く） */
const clerkStand = (cls = '') => `<img class="m-clerk-stand ${cls}" src="${asset('receptionist_stand.webp')}" alt="">`;
const backBtn = (act: string, label: string) => `<button class="m-back" data-act="${act}">◀ ${label}</button>`;
const stars = (n: number) => '★'.repeat(n) + '<span class="off">' + '★'.repeat(4 - n) + '</span>';
const dimBg = (img = 'bg_field.png') => `<img class="m-bg dim" src="${asset(img)}" alt=""><div class="m-shade"></div>`;
/** 真ん中に置く窓。with-clerk は受付嬢の立ち絵の分だけ右に寄せる */
const center = (html: string, cls = '') => `<div class="m-center ${cls}">${html}</div>`;
/** HPの棒。3割を切ると赤くする */
const hpGauge = (hp: number) =>
  `<div class="m-hp${hp <= MAX_HP * 0.3 ? ' low' : ''}"><span>HP</span><div class="bar"><div class="bar-fill" style="width:${(hp / MAX_HP) * 100}%"></div></div><b>${hp} / ${MAX_HP}</b></div>`;
const pick = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)];
const nameOf = () => esc(save.name || '名無しの転生者');

function playerPlate(s: Save) {
  const next = nextRank(s.rank);
  const need = EXAM_POINTS[s.rank];
  const note = !next || need === null
    ? '最高ランクに到達！'
    : canTakeExam(s)
    ? `${next}ランクの昇格試験を受けられる！`
    : `${next}ランクの昇格試験まで あと ${(need - s.points).toLocaleString()}`;
  return `
  <div class="window m-plate">
    <div class="m-plate-name">${nameOf()}</div>
    ${rankBadge(s.rank)}
    <div class="m-points">貢献度 <b>${s.points.toLocaleString()}</b></div>
    <div class="m-next"><div class="bar"><div class="bar-fill m-next-fill" style="width:${need ? Math.min(s.points / need, 1) * 100 : 100}%"></div></div>
    <small>${note}</small></div>
    ${hpGauge(s.hp)}
  </div>`;
}

// ===== 1 タイトル =====
function title() {
  const hasSave = !!loadSave();
  render('title', `
    <img class="m-bg" src="${asset('bg_field.png')}" alt="">
    <div class="m-title">
      <div class="m-logo">QA転生クエスト</div>
      <div class="m-sub">テストせずにリリースされた異世界で、バグを退治せよ</div>
      <div class="m-title-buttons">
        ${hasSave ? btn('cont', 'つづきから', 'big-button', 'data-focus') + btn('new', 'はじめから', 'big-button sub') : btn('new', 'はじめから', 'big-button', 'data-focus')}
      </div>
    </div>`, {
    cont: () => guild(),
    new: () => (hasSave ? confirmNew() : prologue()),
  });
}

function confirmNew() {
  render('confirm', `
    <img class="m-bg" src="${asset('bg_field.png')}" alt="">
    <div class="m-confirm">${`<div class="window m-card">
      <h2>はじめから遊ぶ？</h2>
      <p class="m-note">いまの記録（${nameOf()}・${save.rank}ランク・貢献度 ${save.points.toLocaleString()}）は消えてしまう。</p>
      <div class="m-accept-buttons">${btn('back', 'やめる', 'big-button sub', 'data-focus')}${btn('ok', '消してはじめる')}</div>
    </div>`}</div>`, {
    back: title,
    ok: () => {
      save = newSave('');
      prologue();
    },
  });
}

// ===== 2〜4 オープニング（不幸な死 → 白い空間で女神が謝る → 転生特典 → 到着） =====
function prologue() {
  render('prologue', `
    <img class="m-bg" src="${asset('bg_office_night.png')}" alt="">
    <div class="m-bottom"><div class="window m-narration"><p>リリース前夜、午前2時。テスト結果は真っ赤のまま。<br>……ちょっとだけ、目を閉じよう。</p>${btn('next', '次へ ▶', 'm-next-btn', 'data-focus')}</div></div>`, { next: voidApology });
}

function voidApology() {
  render('void', `
    <img class="m-bg" src="${asset('bg_void.png')}" alt="">
    <img class="m-goddess-big" src="${asset('goddess_face_panic.png')}" alt="女神">
    ${talk('あっ、起きた？ ご、ごめんね！ ワタシの作った世界のバグがそっちにはみ出して、キミを巻き込んじゃったの……！', 'panic')}
    <div class="m-skip">${btn('next', '次へ ▶', 'm-next-btn', 'data-focus')}</div>`, { next: voidWorld });
}

function voidWorld() {
  render('void-world', `
    <img class="m-bg" src="${asset('bg_void.png')}" alt="">
    ${center(`<div class="window m-card m-world">
      <h2>女神の世界</h2>
      <ul>
        <li>ワタシが作った、まるごとシミュレーションの世界</li>
        <li>テストせずにリリースしたら、バグが魔物になって湧いちゃった</li>
        <li>おわびの特典：<b>キミのテストの知識</b>を、そのまま持っていける</li>
      </ul>
      ${btn('next', '転生する', 'big-button', 'data-focus')}
    </div>`)}
    ${talk('お願い、テストのプロさん。その知識で、ワタシの世界のバグを退治して！')}`, { next: arrive });
}

function arrive() {
  render('arrive', `
    <img class="m-bg" src="${asset('bg_town.png')}" alt="">
    <div class="m-place">始まりの町</div>
    ${talk('着いた！ まずは冒険者ギルドで登録してね。登録しないと、依頼を受けられないの。')}
    <div class="m-skip">${btn('next', 'ギルドへ入る ▶', 'm-next-btn', 'data-focus')}</div>`, { next: register });
}

// ===== 5〜7 チュートリアル（受付で登録 → 適性検査 → ギルドカード → 最初の依頼） =====
function register() {
  render('register', `
    ${dimBg('bg_guild.png')}
    ${clerkStand()}
    ${center(`<form class="window m-card m-form" id="regForm">
      <div class="m-accept-head">冒険者 登録用紙</div>
      <label>お名前<input class="m-input" id="nameInput" maxlength="12" autocomplete="off" placeholder="12文字まで" value="${esc(save.name)}"></label>
      <p class="m-error" id="nameError"></p>
      <p class="m-note">ギルドの名簿に、この名前で載ります</p>
      <button class="big-button" type="submit">登録する</button>
    </form>`, 'with-clerk')}
    ${clerk('ようこそ、冒険者ギルドへ。新規のご登録ですね。こちらの用紙に、お名前をお願いします。')}`, {}, () => {
    const input = document.getElementById('nameInput') as HTMLInputElement;
    input.focus();
    document.getElementById('regForm')!.addEventListener('submit', e => {
      e.preventDefault();
      if (transition.busy) return;
      const name = input.value.trim();
      if (!name) {
        document.getElementById('nameError')!.textContent = 'お名前を書いてください';
        input.focus();
        return;
      }
      persist(newSave(name));
      checkTest();
    });
  });
}

async function checkTest() {
  // 答え方を覚える1問。○×で、はじめてでも答えやすいもの
  const q = FL_QUESTIONS.find(x => x.id === 'fl-12') ?? FL_QUESTIONS[0];
  await fight({
    kind: 'check', questions: [q], enemy: '', taunts: [],
    config: { ...DEFAULT_CONFIG, exam: { questions: 1, pass: 0 } }, hints: true,
  });
  license();
}

function license() {
  render('license', `
    ${dimBg('bg_guild.png')}
    ${clerkStand()}
    ${center(`<div class="window m-card m-issue">
      <div class="m-license-label">GUILD LICENSE</div>
      <div class="m-plate-name">${nameOf()}</div>
      ${rankBadge('F')}
      <ol class="m-howto">
        <li>依頼をこなすと<b>貢献度</b>が貯まる</li>
        <li>貯まると<b>昇格試験</b>を受けられる</li>
        <li>合格すると<b>ランクが上がる</b>（F → S）</li>
      </ol>
      ${btn('next', '受け取る', 'big-button', 'data-focus')}
    </div>`, 'with-clerk')}
    ${clerk('こちらがギルドカードです。最初はみなさん Fランクから。くわしい仕組みは、そのときどきにご案内しますね。')}`, {
    next: () => accept(REGIONS[0], REGIONS[0].quests[0], { first: true }),
  });
}

// ===== 8 ギルド =====
function guildLine(): string {
  const next = nextRank(save.rank);
  if (canTakeExam(save) && next) return `貢献度が届きましたね。${next}ランクの昇格試験を受けられますよ。`;
  if (save.hp <= MAX_HP * 0.3) return 'ずいぶんお疲れですね……。次の依頼の前に、宿屋で休んでいってください。';
  if (save.finalDefeated) return 'おかえりなさい、英雄さん。……とはいえ小さなバグの依頼は、まだまだ届いていますよ？';
  if (finalUnlocked(save)) return '世界の中心に、最後のルートコーズが現れました。地図から向かえます。どうか、ご無事で。';
  const boss = REGIONS.find(r => bossUnlocked(save, r.genre) && !save.bosses.includes(r.genre));
  if (boss) return `緊急のお知らせです。${boss.place}に、ルートコーズが現れました。地図から挑めます。`;
  return pick([
    'おかえりなさい。依頼は「クエストへ」から、地図で地域を選んでくださいね。',
    'どの地域の依頼も受けられますよ。苦手なジャンルから攻めるのも手です。',
    '地域の依頼を4つ全部こなすと、その地域のルートコーズが現れるそうです。',
  ]);
}

function guild(line = guildLine()) {
  const next = nextRank(save.rank);
  render('guild', `
    <img class="m-bg" src="${asset('bg_guild.png')}" alt="">
    ${clerkStand('at-guild')}
    <div class="m-guild">
      ${playerPlate(save)}
      <div class="m-menu">
        ${canTakeExam(save) && next ? `<button class="m-menu-btn exam" data-act="exam"><span>${next}ランク昇格試験</span><small>受けられるようになった！</small></button>` : ''}
        <button class="m-menu-btn main" data-act="map" data-focus><span>クエストへ</span><small>世界地図で地域を選ぶ</small></button>
        <button class="m-menu-btn" data-act="inn"><span>宿屋</span><small>${save.hp < MAX_HP ? `泊まってHPを回復する（いま ${save.hp} / ${MAX_HP}）` : 'HPは満タン'}</small></button>
        <button class="m-menu-btn" data-act="roster"><span>ギルド名簿</span><small>ほかの転生者と比べる</small></button>
        <button class="m-menu-btn" data-act="book"><span>コレクションブック</span><small>集めたカード ${collectionRate(save).owned} / ${CARD_TOTAL}</small></button>
        <button class="m-menu-btn" data-act="card"><span>ギルドカード</span><small>自分の記録を見る</small></button>
      </div>
    </div>
    ${clerk(line)}`, {
    exam: examConfirm,
    map: () => worldMap(),
    inn: () => inn(),
    roster,
    book: () => book(),
    card: () => card(),
  });
}

// ===== 宿屋 =====
/** 泊まるとHPが満タンに戻る。HPはクエストのあいだ持ち越すので、回復はここだけ */
function inn(rested = false) {
  const full = save.hp >= MAX_HP;
  render(rested ? 'inn-morning' : 'inn', `
    ${dimBg('bg_town.png')}
    ${center(`<div class="window m-card m-inn">
      <h2>宿屋</h2>
      ${hpGauge(save.hp)}
      <p>${rested ? 'ぐっすり眠って、HPが全回復した！' : full ? 'HPは満タン。いまは休まなくても大丈夫そうだ。' : 'ひと晩泊まれば、HPが全回復する。'}</p>
      <div class="m-accept-buttons">${rested || full
        ? btn('back', 'ギルドへ戻る', 'big-button', 'data-focus')
        : btn('back', 'やめる', 'big-button sub') + btn('stay', '泊まる', 'big-button', 'data-focus')}</div>
    </div>`)}`, {
    back: () => guild(),
    stay: () => {
      persist(restAtInn(save));
      inn(true);
    },
  });
}

// ===== 9 世界地図 =====
let mapSelected: GenreId | 'final' = 'basic';
const LEVEL_CLASS: Record<Region['level'], string> = { 入門: 'easy', 中級: 'mid', 上級: 'hard' };
const LEVEL_NOTE: Record<Region['level'], string> = {
  入門: '入門（まずはここ）',
  中級: '中級（専門分野）',
  上級: '上級（応用編）',
};

function worldMap(selected: GenreId | 'final' = mapSelected) {
  mapSelected = selected;
  const bossState = (r: Region) => (save.bosses.includes(r.genre) ? 'cleared' : bossUnlocked(save, r.genre) ? 'open' : 'locked');
  const finalOpen = finalUnlocked(save);
  const r = selected === 'final' ? undefined : regionOf(selected);
  const done = (reg: Region) => reg.quests.filter(q => isCleared(save, q.id)).length;
  render('map', `
    <div class="m-mapscroll"><div class="m-map">
    <img class="m-bg" src="${asset('map_world.png')}" alt="">
    ${REGIONS.map(g => `
      <button class="m-pin ${bossState(g)}${g.genre === selected ? ' selected' : ''}" style="left:${g.x}%;top:${g.y}%" data-act="pin" data-genre="${g.genre}">
        <span class="m-pin-genre"><i class="m-lv lv-${LEVEL_CLASS[g.level]}">${g.level}</i>${g.label}</span>
        <span class="m-pin-state">${bossState(g) === 'cleared' ? '✔ ボス撃破' : bossState(g) === 'open' ? 'ボス出現中' : `${done(g)} / 4`}</span>
      </button>`).join('')}
    <button class="m-pin final${finalOpen ? ' open' : ''}${selected === 'final' ? ' selected' : ''}" style="left:50%;top:30%" data-act="pin" data-genre="final"><span class="m-pin-genre">最後のルートコーズ</span><span class="m-pin-state">${save.finalDefeated ? '✔ 撃破' : finalOpen ? '挑める！' : '🔒 全地域のボスを倒すと開く'}</span></button>
    </div></div>
    <div class="m-topbar">${backBtn('back', 'ギルドへ戻る')}<div class="m-heading">世界地図</div><div class="m-progress">ボス撃破 ${save.bosses.length} / ${REGIONS.length}</div></div>
    <div class="window m-side">
      ${r ? `
      <div class="m-side-label">選んでいる地域</div>
      <h3>${r.label}</h3>
      <div class="m-side-place">${r.place}</div>
      <dl class="m-dl"><dt>難しさ</dt><dd>${LEVEL_NOTE[r.level]}</dd><dt>出題</dt><dd>${r.src}</dd><dt>クエスト</dt><dd>${done(r)} / 4 達成</dd><dt>ボス</dt><dd>${bossState(r) === 'cleared' ? '撃破' : bossState(r) === 'open' ? '出現中' : 'まだ'}</dd></dl>
      ${r.level !== '入門' && !save.bosses.includes('basic') ? '<p class="m-note">はじめてなら、まずは「テストの基礎」がおすすめ</p>' : ''}
      ${btn('go', 'この地域へ', 'big-button', 'data-focus')}` : `
      <div class="m-side-label">世界の中心</div>
      <h3>最後のルートコーズ</h3>
      <div class="m-side-place">バグの大元</div>
      <dl class="m-dl"><dt>出題</dt><dd>全部のジャンル</dd><dt>開く条件</dt><dd>8地域のボスを倒す（${save.bosses.length} / 8）</dd></dl>
      ${finalOpen ? btn('final', '挑む', 'big-button', 'data-focus') : '<button class="big-button" disabled>まだ挑めない</button>'}`}
    </div>`, {
    back: () => guild(),
    pin: el => worldMap(el.dataset.genre as GenreId | 'final'),
    go: () => questList(r!),
    final: () => bossIntro(null),
  }, () => {
    // スマホの地図は横に流すので、選んでいる地域が見える位置にしておく
    const scroller = screen.querySelector<HTMLElement>('.m-mapscroll');
    const pin = screen.querySelector<HTMLElement>('.m-pin.selected');
    if (scroller && pin) scroller.scrollLeft = pin.offsetLeft - scroller.clientWidth / 2;
  });
}

// ===== 10 クエスト一覧 =====
function questList(r: Region) {
  const beaten = save.bosses.includes(r.genre);
  const open = beaten || bossUnlocked(save, r.genre);
  const firstTodo = r.quests.findIndex(q => !isCleared(save, q.id));
  render('quests', `
    ${dimBg()}
    <div class="m-topbar">${backBtn('back', '世界地図へ')}<div class="m-heading"><i class="m-lv lv-${LEVEL_CLASS[r.level]}">${r.level}</i>${r.label} ― ${r.place}</div></div>
    <div class="window m-list">
      ${r.quests.map((q, i) => `
        <button class="m-row ${isCleared(save, q.id) ? 'done' : ''}${i === firstTodo ? ' selected' : ''}" data-act="quest" data-i="${i}" ${i === firstTodo ? 'data-focus' : ''}>
          <span class="m-row-mark">${isCleared(save, q.id) ? '✔' : ''}</span>
          <span class="m-row-name">${q.name}</span>
          <span class="m-stars">${stars(q.stars)}</span>
        </button>`).join('')}
      <button class="m-row boss${open ? ' open' : ''}${open && !beaten ? ' selected' : ''}" ${open ? 'data-act="boss"' : 'disabled'} ${open && !beaten && firstTodo < 0 ? 'data-focus' : ''}>
        <span class="m-row-mark">${beaten ? '✔' : '👑'}</span>
        <span class="m-row-name">${open ? r.boss.name : 'ルートコーズ'}${beaten ? '<small>撃破ずみ（何度でも挑める）</small>' : open ? '<small>出現中！</small>' : '<small>🔒 ほかの4つを達成すると開く</small>'}</span>
        <span class="m-stars">${stars(4)}</span>
      </button>
    </div>`, {
    back: () => worldMap(r.genre),
    quest: el => accept(r, r.quests[Number(el.dataset.i)]),
    boss: () => bossIntro(r),
  });
}

// ===== 11 クエスト受注 =====
function accept(r: Region, q: Quest, o: { first?: boolean } = {}) {
  const c = battleConfigFor('quest', q.stars);
  render('accept', `
    ${dimBg(o.first ? 'bg_guild.png' : 'bg_field.png')}
    ${o.first ? clerkStand() : ''}
    ${center(`<div class="window m-card m-accept">
      <div class="m-accept-head">討伐依頼</div>
      <div class="m-accept-body">
        <img class="m-accept-enemy" src="${asset('enemy_shiyou.png')}" alt="" style="filter:${r.tint === 'none' ? 'none' : r.tint}">
        <div>
          <h2>${q.name}</h2>
          <dl class="m-dl"><dt>ジャンル</dt><dd>${r.label}（${r.src}）</dd><dt>難しさ</dt><dd class="m-stars">${stars(q.stars)}</dd><dt>報酬</dt><dd>正解1問につき貢献度 ${c.pointsPerCorrect}、討伐で +${c.clearBonus}</dd></dl>
          ${hpGauge(save.hp)}
          <p class="m-note">${q.note}</p>
        </div>
      </div>
      <div class="m-accept-buttons">${o.first ? '' : btn('back', 'やめる', 'big-button sub')}${btn('go', '挑む', 'big-button', 'data-focus')}</div>
    </div>`, o.first ? 'with-clerk' : '')}
    ${o.first ? clerk('さっそくですが、初心者向けの依頼があります。草原に出る小さなバグの退治です。') : ''}`, {
    back: () => questList(r),
    go: () => questBattle(r, q, o.first),
  });
}

async function questBattle(r: Region, q: Quest, first = false) {
  const before = save;
  const out = await fight({
    kind: 'quest', questions: questFirst(questionsFor(r.genre), q.focus, save.seen), inOrder: true, config: battleConfigFor('quest', q.stars),
    enemy: q.enemy, taunts: q.taunts, tint: r.tint, bgFilter: r.tint, hints: first,
  });
  persist(applyQuest(save, outcomeOf(out, q.id, r.genre, false)));
  const notes: string[] = [];
  const next = nextRank(save.rank);
  if (!canTakeExam(before) && canTakeExam(save) && next) notes.push(`貢献度が ${EXAM_POINTS[save.rank]} に届いた！<br>${rankBadge(next, 'sm')} 昇格試験を<br>受けられるようになった`);
  if (!bossUnlocked(before, r.genre) && bossUnlocked(save, r.genre)) notes.push(`${r.place}に<br>ルートコーズが現れた！`);
  notes.unshift(...newCards(before, save).map(cardNote));
  const toGuild = () => guild(!out.won ? BACK_HURT
    : first ? '初依頼の達成、おつかれさまでした！ ほかの依頼は「クエストへ」から、地図で選べますよ。' : undefined);
  result(out, {
    head: out.won ? '討伐成功！' : '討伐失敗……',
    notes,
    line: out.won
      ? pick(['さすがテストのプロ！ ……え、ワタシのコード？ 見なくていいよ!?', 'やった！ この調子で、ほかのバグもよろしくね〜。', 'いい指摘！ ワタシのバグ、ちょっと減った気がする！'])
      : pick(['ドンマイ！ 解説を読んだら、次はきっと勝てるよ。……バグが強いのはワタシのせいだけど。', 'ちょっと!? テストのプロでしょ!? もう1回！ もう1回だけお願い！']),
    // 負けたらギルドへ運ばれる（その場でやり直さない）。勝てば残ったHPのまま次へ
    buttons: out.won ? [
      ['retry', 'もう一度', 'sub', () => questBattle(r, q, first)],
      ...(first ? [] : [['list', '依頼一覧へ', 'sub', () => questList(r)] as const]),
      ['guild', 'ギルドへ戻る', '', toGuild],
    ] : [['guild', 'ギルドへ戻る', '', toGuild]],
  });
}

/** 負けてギルドへ運ばれたときの受付嬢の台詞 */
const BACK_HURT = 'おかえりなさい……！ 倒れて運ばれてきたんですよ。手当てをしたので、HPは満タンです。';

const outcomeOf = (out: BattleOutcome, questId: string, genre: GenreId, boss: boolean) => ({
  questId, genre, boss, won: out.won, points: out.points, answered: out.state.answeredCount, correct: out.state.correctCount,
  hpLeft: out.state.playerHp,
});

// ===== 13 結果 =====
type ResultOpts = {
  head: string;
  notes: string[];
  line: string;
  stats?: [string, string][];
  buttons: (readonly [string, string, string, () => void])[];
};
function result(out: BattleOutcome, o: ResultOpts) {
  const stats = o.stats ?? [
    ['正解数', `${out.state.correctCount} / ${out.state.answeredCount}`],
    ['最大コンボ', String(out.state.maxCombo)],
    ['獲得した貢献度', `+ ${out.points}`],
    ...(out.won && !out.state.config.exam ? [['残りHP', `${out.state.playerHp} / ${MAX_HP}`] as [string, string]] : []),
  ];
  const handlers: Handlers = {};
  for (const [act, , , fn] of o.buttons) handlers[act] = fn;
  render('result', `
    ${dimBg(out.state.config.exam ? 'bg_guild.png' : 'bg_field.png')}
    ${center(`<div class="window m-card m-result-card">
      <h2 class="${out.won ? '' : 'm-lose'}">${o.head}</h2>
      <div class="m-result">
        <dl class="m-dl big">${stats.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
        ${o.notes.length ? `<div class="m-extra">${o.notes.map(n => `<div class="m-rankup">${n}</div>`).join('')}</div>` : ''}
      </div>
      <div class="m-accept-buttons">${o.buttons.map(([act, label, cls], i) => btn(act, label, `big-button ${cls}`, i === o.buttons.length - 1 ? 'data-focus' : '')).join('')}</div>
    </div>`)}
    ${talk(o.line, out.won ? 'smile' : 'panic')}`, handlers);
}

// ===== 14 昇格試験・15 昇格 =====
function examConfirm() {
  const next = nextRank(save.rank)!;
  const genres = examGenres(save).map(g => regionOf(g).label).join('、');
  render('exam', `
    ${dimBg('bg_guild.png')}
    ${clerkStand()}
    ${center(`<div class="window m-card m-accept">
      <div class="m-accept-head">昇格試験</div>
      <div class="m-accept-body">
        <div class="m-emblem r-${next} m-exam-emblem"><b>${next}</b><span>ランク</span></div>
        <div>
          <h2>${next}ランク昇格試験</h2>
          <dl class="m-dl"><dt>出題</dt><dd>${genres}</dd><dt>問題数</dt><dd>最大${EXAM.questions}問</dd><dt>合格</dt><dd>${EXAM.pass}問 正解した時点で合格</dd><dt>落ちたら</dt><dd>何も失わない。また受けられる</dd></dl>
          <p class="m-note">これまでに遊んだジャンルから、まだ見ていない問題を中心に出る。HPは減らない。</p>
        </div>
      </div>
      <div class="m-accept-buttons">${btn('back', 'あとで', 'big-button sub')}${btn('go', '受ける', 'big-button', 'data-focus')}</div>
    </div>`, 'with-clerk')}
    ${clerk(`昇格試験は最大${EXAM.questions}問。${EXAM.pass}問正解したら、その場で合格です。落ちても何も失いませんから、気楽にどうぞ。`)}`, {
    back: () => guild(),
    go: examBattle,
  });
}

async function examBattle() {
  const next = nextRank(save.rank)!;
  const out = await fight({
    kind: 'exam', questions: pickQuestions(examGenres(save), EXAM.questions, Math.random, save.seen), enemy: '', taunts: [],
    config: { ...DEFAULT_CONFIG, exam: EXAM }, examTitle: `${next}ランク昇格試験`,
  });
  persist(countAnswers(save, out.answers));
  if (out.won) {
    persist(applyExam(save, true));
    rankUp();
    return;
  }
  result(out, {
    head: '昇格試験 不合格……',
    stats: [['正解数', `${out.state.correctCount} / ${out.state.answeredCount}`], ['合格ライン', `${EXAM.pass}問`], ['失ったもの', 'なし']],
    notes: ['いつでも<br>また受けられる'],
    line: `${EXAM.pass - out.state.correctCount === 1 ? 'あと1問だったのに〜！' : 'うーん、惜しい！'} 解説を読んで、また挑もう！`,
    buttons: [['retry', 'もう一度受ける', 'sub', examBattle], ['guild', 'ギルドへ戻る', '', () => guild()]],
  });
}

function rankUp() {
  const now = RANKS.indexOf(save.rank);
  render('rankup', `
    ${dimBg('bg_guild.png')}
    <div class="m-rays"></div>
    ${center(`<div class="m-rankup-big">
      <div class="m-pass">昇格試験 合格！</div>
      <div class="m-rankup-label">ランクアップ</div>
      <div class="m-emblem r-${save.rank}"><b>${save.rank}</b><span>ランク</span></div>
      <div class="m-rank-steps">${RANKS.map((r, i) => `<span class="${i < now ? 'past' : i === now ? 'now' : ''}">${r}</span>`).join('<i>›</i>')}</div>
      ${btn('next', 'つづける', 'big-button', 'data-focus')}
    </div>`)}`, {
    next: () => guild(save.rank === 'S' ? 'Sランク……！ ギルドの歴史に名前が残りますよ。' : `${save.rank}ランクへの昇格、おめでとうございます！ これからも頼りにしていますね。`),
  });
}

// ===== 18 ボス登場・ボス戦 =====
/** r が null なら最後のルートコーズ */
function bossIntro(r: Region | null) {
  const final = r === null;
  const boss = r ? r.boss : FINAL_BOSS;
  const short = boss.name.replace(/^ルートコーズの/, '');
  render('boss', `
    <img class="m-bg boss${final ? ' final' : ''}" src="${asset('bg_field.png')}" alt="">
    <div class="m-boss-glitch${final ? ' final' : ''}"></div>
    <img class="m-boss${final ? ' final' : ''}" src="${asset('enemy_shiyou_attack.png')}" alt=""${r && r.tint !== 'none' ? ` style="filter:${r.tint} brightness(.45) saturate(1.6) hue-rotate(250deg) ${BOSS_GLOW}"` : ''}>
    <div class="m-boss-name${short.length > 9 ? ' long' : ''}"><small>ルートコーズ</small>${short}</div>
    <div class="m-boss-go"><div class="window m-boss-hp">${hpGauge(save.hp)}</div>${btn('back', 'にげる', 'big-button sub')} ${btn('go', '戦う', 'big-button', 'data-focus')}</div>
    ${talk(boss.line, 'panic')}`, {
    back: () => (r ? questList(r) : worldMap('final')),
    go: () => (r ? bossBattle(r) : finalBattle()),
  });
}

const BOSS_GLOW = 'drop-shadow(0 0 18px rgba(224, 79, 208, .9))';

async function bossBattle(r: Region) {
  const before = save;
  const out = await fight({
    kind: 'boss', questions: questFirst(questionsFor(r.genre), r.boss.focus, save.seen), inOrder: true, config: battleConfigFor('boss'),
    enemy: r.boss.name, taunts: r.boss.taunts, bgFilter: `${r.tint === 'none' ? '' : r.tint} brightness(.4) saturate(1.2)`, tint: `${r.tint === 'none' ? '' : r.tint} hue-rotate(250deg) brightness(.55) saturate(1.6) ${BOSS_GLOW}`,
  });
  persist(applyQuest(save, outcomeOf(out, r.boss.id, r.genre, true)));
  const notes: string[] = [];
  notes.push(...newCards(before, save).map(cardNote));
  if (out.won && !before.bosses.includes(r.genre)) notes.push(`${r.place}の<br>バグが止まった！`);
  if (!finalUnlocked(before) && finalUnlocked(save)) notes.push('世界の中心への<br>道が開いた！');
  if (!canTakeExam(before) && canTakeExam(save)) notes.push(`${rankBadge(nextRank(save.rank)!, 'sm')} 昇格試験を<br>受けられるようになった`);
  result(out, {
    head: out.won ? 'ルートコーズ撃破！' : '討伐失敗……',
    notes,
    line: out.won
      ? finalUnlocked(save) && !save.finalDefeated
        ? 'これで全部の地域……！ あとは世界の中心。ワタシの、いちばん古いやらかしが待ってる。'
        : `${r.place}、静かになったね……。ほかの地域にも、ワタシの「やらかし」が眠ってるの。`
      : 'ルートコーズは手強いね……。もう一回いこ！',
    buttons: out.won ? [
      ['retry', 'もう一度', 'sub', () => bossBattle(r)],
      ['guild', 'ギルドへ', 'sub', () => guild()],
      ['map', '世界地図へ', '', () => worldMap(finalUnlocked(save) && !save.finalDefeated ? 'final' : r.genre)],
    ] : [['guild', 'ギルドへ戻る', '', () => guild(BACK_HURT)]],
  });
}

async function finalBattle() {
  const out = await fight({
    kind: 'final', questions: fresh(ALL_QUESTIONS), inOrder: true, config: battleConfigFor('final'),
    enemy: FINAL_BOSS.name, taunts: FINAL_BOSS.taunts, bgFilter: 'hue-rotate(250deg) brightness(.35) saturate(1.5)', tint: `brightness(.4) saturate(2) hue-rotate(290deg) drop-shadow(0 0 26px rgba(255, 60, 200, 1))`,
  });
  persist(applyFinal(save, out.won, out.points, out.answers, out.state.playerHp));
  if (out.won) {
    ending();
    return;
  }
  result(out, {
    head: '討伐失敗……',
    notes: [],
    line: 'あとちょっとだったのに……！ ワタシも応援してるから！',
    buttons: [['guild', 'ギルドへ戻る', '', () => guild(BACK_HURT)]],
  });
}

// ===== 19 エンディング =====
function ending() {
  render('ending', `
    ${dimBg()}
    ${center(`<div class="window m-card m-ending">
      <h2>再発防止策</h2>
      <ol>
        <li>リリースの前に、ちゃんとテストする</li>
        <li>レビューを「あとで見る」にしない</li>
        <li>「仕様です」で片づけず、根本原因を探す</li>
        <li>テストの専門家を、最初からチームに入れる</li>
      </ol>
      <p class="m-sign">― 世界の開発者　女神（反省中）</p>
      <div class="m-accept-buttons">${btn('next', 'ギルドへ戻る', 'big-button', 'data-focus')}</div>
    </div>`)}
    ${talk(`ほんとにありがとう、${nameOf()}……！ 次の世界は、最初からキミと一緒に作りたいな。`)}`, {
    next: () => guild(),
  });
}

// ===== 16 ギルド名簿 =====
// ほかの転生者（いまは決まった顔ぶれ。記録の保存先ができたら差し替える）
const OTHERS: [string, string, number][] = [
  ['境界値マニア', 'S', 9820], ['デシジョン姫', 'A', 7540], ['探索の旅人', 'A', 6123], ['リグレ職人', 'B', 3012],
  ['ペアワイズ', 'B', 2580], ['静的解析おじさん', 'C', 1710], ['名無しの転生者', 'D', 950], ['はじめてのQA', 'E', 420], ['見習いテスター', 'F', 60],
];
function roster() {
  const rows = [...OTHERS.map(([n, r, p]) => ({ name: esc(n), rank: r, points: p, me: false })), { name: `${nameOf()}（あなた）`, rank: save.rank, points: save.points, me: true }]
    .sort((a, b) => b.points - a.points || Number(a.me) - Number(b.me));
  render('roster', `
    ${dimBg('bg_guild.png')}
    <div class="m-topbar">${backBtn('back', 'ギルドへ戻る')}<div class="m-heading">ギルド名簿</div></div>
    <div class="window m-list m-roster">
      <div class="m-roster-head"><span>#</span><span>名前</span><span>ランク</span><span>貢献度</span></div>
      ${rows.map((x, i) => `<div class="m-roster-row${x.me ? ' me' : ''}"><span>${i + 1}</span><span>${x.name}</span><span>${rankBadge(x.rank, 'sm')}</span><span>${x.points.toLocaleString()}</span></div>`).join('')}
    </div>`, { back: () => guild() });
}

// ===== 17 ギルドカード（コレクションの No.001 を開いた画面） =====
function card(back: () => void = () => guild()) {
  // 習得率：最後に答えたとき正解だった問題の割合（まちがえても、正解し直せば戻る）
  const pct = (m: { mastered: number; total: number }) => Math.floor((m.mastered / m.total) * 100);
  const all = mastery(save.seen);
  render('card', `
    ${dimBg('bg_guild.png')}
    <div class="m-topbar">${backBtn('back', back === bookBack ? 'ブックへ戻る' : 'ギルドへ戻る')}<div class="m-heading">ギルドカード <small class="m-card-no">No.001</small></div></div>
    <div class="window m-license">
      <div class="m-license-left">
        <div class="m-license-label">GUILD LICENSE</div>
        <div class="m-plate-name">${nameOf()}</div>
        ${rankBadge(save.rank)}
        <dl class="m-dl"><dt>貢献度</dt><dd>${save.points.toLocaleString()}</dd><dt>クエスト</dt><dd>${save.clearedQuests.filter(id => !id.endsWith('-boss')).length} 達成</dd><dt>習得率</dt><dd>${pct(all)}%（${all.mastered.toLocaleString()} / ${all.total.toLocaleString()}問）</dd></dl>
        <div class="m-license-label">倒したルートコーズ</div>
        <div class="m-bosses">${REGIONS.map(r => `<span class="${save.bosses.includes(r.genre) ? 'got' : ''}" title="${r.label}">${save.bosses.includes(r.genre) ? '👑' : '？'}</span>`).join('')}<span class="final${save.finalDefeated ? ' got' : ''}">${save.finalDefeated ? '👑' : '？'}</span></div>
      </div>
      <div class="m-license-right">
        <div class="m-license-label">ジャンルごとの習得率</div>
        ${REGIONS.map(r => {
          const m = mastery(save.seen, r.genre);
          return `<div class="m-acc"><span>${r.label}</span><div class="bar"><div class="bar-fill m-acc-fill" style="width:${(m.mastered / m.total) * 100}%"></div></div><b>${pct(m)}%<small>${m.mastered} / ${m.total}</small></b></div>`;
        }).join('')}
        <p class="m-note">最後に答えたとき正解だった問題の割合。まちがえた問題も、正解し直せば戻る。</p>
      </div>
    </div>`, { back });
}

// ===== 21 コレクションブック =====
const NO = (no: number) => `No.${String(no).padStart(3, '0')}`;
const bookBack = () => book();

/** 結果画面に出す「カードを手に入れた」のお知らせ */
const cardNote = (c: Card) =>
  `<span class="m-got-card r${c.rarity}">${c.image ? `<img src="${asset(c.image)}" alt="">` : ''}<span>カードを手に入れた！<br>${NO(c.no)}「${esc(c.name)}」</span></span>`;

function book() {
  const owned = new Set(ownedCards(save));
  const { owned: n, total } = collectionRate(save);
  const slot = (no: number) => {
    const c = CARDS[no - 1];
    if (!c || !owned.has(no)) return `<div class="m-slot empty"><b>${NO(no)}</b><span>???</span></div>`;
    const pic = c.kind === 'guild'
      ? `<span class="m-slot-guild"><b>${save.rank}</b><small>ランク</small></span>`
      : `<img src="${asset(c.image!)}" alt="" loading="lazy">`;
    return `<button class="m-slot r${c.rarity}" data-act="open" data-no="${no}">${pic}<b>${NO(no)}</b><span>${esc(c.name)}</span></button>`;
  };
  render('book', `
    ${dimBg('bg_guild.png')}
    <div class="m-topbar">${backBtn('back', 'ギルドへ戻る')}<div class="m-heading">コレクションブック</div><span class="m-progress">収集率 ${n} / ${total}（${Math.round((n / total) * 100)}%）</span></div>
    <div class="window m-book">${Array.from({ length: total }, (_, i) => slot(i + 1)).join('')}</div>`, {
    back: () => guild(),
    open: el => {
      const no = Number(el.dataset.no);
      if (no === 1) card(bookBack);
      else openCard(CARDS[no - 1]);
    },
  });
}

// カードは画面を切り替えず、ブックの上に重ねて出す。押した枠から抜き出すように飛び出し、閉じると枠へ戻る
const POP_OPEN_MS = 260;
const POP_CLOSE_MS = 170;
/** ブックの中の、そのカードの枠 */
const slotOf = (no: number) => screen.querySelector<HTMLElement>(`.m-slot[data-no="${no}"]`);
/** 枠の位置・大きさから、真ん中のカードまでの変形（枠が見つからなければ少し縮めるだけ） */
function fromSlot(view: HTMLElement, no: number): string {
  const s = slotOf(no)?.getBoundingClientRect();
  const v = view.getBoundingClientRect();
  if (!s || !v.width) return 'scale(.6)';
  const dx = s.left + s.width / 2 - (v.left + v.width / 2);
  const dy = s.top + s.height / 2 - (v.top + v.height / 2);
  return `translate(${dx}px, ${dy}px) scale(${s.width / v.width}) rotate(-8deg)`;
}

/** カードを1枚ひらいて、名前・レア度・言い伝え・教えを見る。前後の持っているカードへめくれる */
function openCard(first: Card) {
  screen.querySelector('.m-cardpop')?.remove();
  const pop = document.createElement('div');
  pop.className = 'm-cardpop';
  screen.append(pop);
  let current = first;
  let closing = false;

  const close = () => {
    if (closing) return;
    closing = true;
    removeEventListener('keydown', onKey);
    const view = pop.querySelector<HTMLElement>('.m-cardview');
    if (!FX || !view) return pop.remove();
    pop.querySelector<HTMLElement>('.m-cardpop-shade')!.animate([{ opacity: 1 }, { opacity: 0 }], { duration: POP_CLOSE_MS, fill: 'forwards' });
    view.animate([{ transform: 'none', opacity: 1 }, { transform: fromSlot(view, current.no), opacity: 0.3 }], { duration: POP_CLOSE_MS, easing: 'ease-in', fill: 'forwards' })
      .finished.then(() => pop.remove());
  };
  const onKey = (e: KeyboardEvent) => {
    if (!pop.isConnected) return removeEventListener('keydown', onKey);
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') pop.querySelector<HTMLButtonElement>('[data-pop="prev"]:not(:disabled)')?.click();
    if (e.key === 'ArrowRight') pop.querySelector<HTMLButtonElement>('[data-pop="next"]:not(:disabled)')?.click();
  };
  addEventListener('keydown', onKey);

  const show = (c: Card) => {
    current = c;
    const owned = ownedCards(save).filter(no => no !== 1);
    const i = owned.indexOf(c.no);
    const prev = owned[i - 1], next = owned[i + 1];
    pop.innerHTML = `
      <div class="m-cardpop-shade" data-pop="close"></div>
      <div class="window m-cardview r${c.rarity}">
        <div class="m-cardview-pic"><img src="${asset(c.image!)}" alt=""></div>
        <div class="m-cardview-text">
          <div class="m-cardview-no">${NO(c.no)} <span class="m-stars">${'★'.repeat(c.rarity)}</span></div>
          <h2>${esc(c.name)}</h2>
          <p class="m-lore">${esc(c.lore)}</p>
          <div class="m-license-label">教え</div>
          <p class="m-lesson">${esc(c.lesson)}</p>
          <div class="m-accept-buttons">
            <button class="big-button sub" data-pop="prev" ${prev ? '' : 'disabled'}>◀ 前</button>
            <button class="big-button sub" data-pop="next" ${next ? '' : 'disabled'}>次 ▶</button>
            <button class="big-button" data-pop="close">閉じる</button>
          </div>
        </div>
      </div>`;
    pop.querySelectorAll<HTMLElement>('[data-pop]').forEach(el =>
      el.addEventListener('click', () => {
        const act = el.dataset.pop;
        if (act === 'close') close();
        if (act === 'prev' && prev) show(CARDS[prev - 1]);
        if (act === 'next' && next) show(CARDS[next - 1]);
      }),
    );
    pop.querySelector<HTMLElement>(`[data-pop="${next ? 'next' : 'close'}"]`)?.focus({ preventScroll: true });
  };

  show(first);
  const view = pop.querySelector<HTMLElement>('.m-cardview')!;
  if (FX) {
    pop.querySelector<HTMLElement>('.m-cardpop-shade')!.animate([{ opacity: 0 }, { opacity: 1 }], { duration: POP_OPEN_MS });
    // 少しはみ出して止まる動きで「抜き出した」感じにする
    view.animate([{ transform: fromSlot(view, first.no), opacity: 0.4 }, { transform: 'none', opacity: 1 }], {
      duration: POP_OPEN_MS,
      easing: 'cubic-bezier(.2, .9, .3, 1.25)',
    });
  }
}

// ===== 開始 =====
// 画像を読み込んでから始める
function preload() {
  const names = [
    ...BATTLE_IMAGES, ...Object.values(UI_IMAGES), 'goddess_face_smile.png', 'goddess_face_panic.png', 'receptionist_face_smile.png', 'receptionist_stand.webp',
    'bg_office_night.png', 'bg_void.png', 'bg_town.png', 'map_world.png',
  ];
  return Promise.all(
    names.map(name => new Promise<void>(resolve => {
      const img = new Image();
      img.onload = img.onerror = () => resolve();
      img.src = asset(name);
    })),
  );
}

// 開発中の確認用：URL に #guild などを付けると、その画面から始める（記録が無ければタイトル）。
// ?seed を付けると、途中まで進めた記録を入れてから始める（撮影用。本番のビルドには入らない）
const DEV_JUMP: Record<string, () => void> = {
  guild: () => guild(), inn: () => inn(), map: () => worldMap(), card: () => card(), book, roster, ending, exam: examConfirm,
  quests: () => questList(REGIONS[0]), quest: () => questBattle(REGIONS[0], REGIONS[0].quests[1]), boss: () => bossIntro(REGIONS[0]),
};
if (import.meta.env.DEV && new URLSearchParams(location.search).has('seed')) {
  let s = newSave('テスト太郎');
  for (const q of REGIONS[0].quests) s = applyQuest(s, { questId: q.id, genre: 'basic', won: true, points: 60, answered: 5, correct: 4, boss: false, hpLeft: 100 });
  for (const g of ['ai', 'mgmt'] as GenreId[]) s = applyQuest(s, { questId: `${g}-1`, genre: g, won: true, points: 50, answered: 5, correct: 3, boss: false, hpLeft: 100 });
  persist(applyExam(s, true));
}
preload().then(() => {
  const jump = DEV_JUMP[location.hash.slice(1)];
  if (jump && loadSave()) jump();
  else title();
});
