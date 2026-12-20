// タイトル・オープニング・チュートリアル（登録 → 適性検査 → ギルドカード → 最初の依頼書）の画面
import { DEFAULT_CONFIG } from './battle';
import { asset, esc } from './html';
import { enemyArt } from './enemyArt';
import { playSe } from './audio';
import { REGIONS, battleConfigFor, difficultyStars, type Quest, type Region } from './content';
import { FL_QUESTIONS } from './questions-fl';
import { newSave, startRun, loadSave } from './progress';
import { loadJourney, clearJourney } from './journey';
import { BASICS_LINE, tutorialPending } from './lessons';
import { UI_ART } from './uiArt';
import { VOID_TALK } from './goddess';
import { defaultNet } from './online';
import { nameAllowed } from './shared/names';
import { clearArenaMatch } from './arenaView';
import { DEBUG, save, resetSave, persist, cardPops } from './app';
import { keepPops, loadPops } from './popStore';
import { render, transition, fight, overlay } from './screen';
import { btn, soundBtn, nameOf, tapNext, skipBtn, goddessStand, talk, dimBg, clerkStand, center, clerk, rankBadge, stars } from './parts';
import { guild } from './guildView';
import { nextStage } from './questView';
import { resumeJourney } from './resumeView';
import { showEnding, showTrueEnding } from './endingView';
import { installEnv, installHint, installSteps, installStepsBody, promptInstall } from './install';
import { startGate } from './turnstile';

// ===== 1 タイトル =====
export function title() {
  const hasSave = !!loadSave();
  render('title', `
    <img class="m-bg" src="${asset('bg_field.png')}" alt="">
    <img class="m-title-goddess" src="${asset(UI_ART.titleGoddess)}" alt="">
    <div class="m-title">
      <div class="m-logo"><img src="${asset(UI_ART.logo)}" alt="クイズ異世界テスト無双"></div>
      <div class="m-sub">テストせずにリリースされた異世界で、バグを退治せよ</div>
      <div class="m-title-buttons">
        ${hasSave ? btn('cont', 'つづきから', 'big-button', 'data-focus') + btn('new', 'はじめから', 'big-button sub') : btn('new', 'はじめから', 'big-button', 'data-focus')}
      </div>
      <div class="m-turnstile"></div>
      <div class="m-install" aria-live="polite"></div>
    </div>
    ${soundBtn()}
    ${DEBUG ? `<div class="m-debug"><b>デバッグ</b>${btn('dbgEnding', 'エンディング', 'm-debug-btn')}${btn('dbgTrue', '真のエンディング', 'm-debug-btn')}</div>` : ''}`, {
    // 確かめるために見る（記録は変えず、終わったらタイトルへ戻る）
    dbgEnding: () => showEnding(true),
    dbgTrue: () => showTrueEnding(true),
    // 連戦の途中で読み込み直したり閉じたりしていたら、ギルドではなく、その連戦の続きへ
    cont: () => {
      // 閉じる前に出していなかった知らせは、続きの画面で出す（src/popStore.ts）
      cardPops.push(...loadPops());
      const j = loadJourney();
      if (j) resumeJourney(j);
      else if (tutorialPending(save)) license();
      else guild();
    },
    new: () => (hasSave ? confirmNew() : prologue()),
  }, () => {
    fillInstall();
    // 記録をランキングに載せるための判定（ふつうは何も出ない。src/turnstile.ts）
    startGate(document.querySelector<HTMLElement>('#screen .m-turnstile'));
  });
}

/**
 * タイトルのホーム画面の案内（スマホのブラウザだけ。src/install.ts）。追加の確認を出せるようになったとき（タイトルを出したあとのこともある）にも呼ぶ。
 * iPhone でホーム画面から開くと記録が Safari と別になるので、遊び始める前のタイトルで知らせる
 */
export function fillInstall() {
  const el = document.querySelector<HTMLElement>('#screen .m-install');
  if (!el) return;
  const hint = installHint(installEnv());
  el.hidden = !hint;
  // 追加の確認を出せないとき（iPhone など）は、1行を押すと手順の窓を出す（1行だけでは、共有メニューの場所で迷う）
  el.innerHTML = !hint ? '' : hint.howto
    ? `<button class="m-install-line" data-install="howto">${hint.text}<span aria-hidden="true">▶</span></button>`
    : `<p>${hint.text}</p>${btn('install', 'ホーム画面に追加', 'm-tool-btn')}`;
  el.querySelector('[data-act="install"]')?.addEventListener('click', () => {
    playSe('select');
    void promptInstall();
  });
  el.querySelector('[data-install="howto"]')?.addEventListener('click', () => {
    playSe('select');
    showInstallSteps();
  });
}

/** ホーム画面に追加する手順の窓（タイトルの1行を押したとき） */
function showInstallSteps() {
  const ios = installEnv().ios;
  overlay(`
    <div class="window m-hintview m-install-pop">
      <h2>${installSteps(ios).head}</h2>
      ${installStepsBody(ios)}
      <div class="m-accept-buttons"><button class="big-button" data-pop="close" data-focus>閉じる</button></div>
    </div>`, '');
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
      resetSave();
      clearJourney();
      clearArenaMatch();
      keepPops([]);
      prologue();
    },
  });
}

// ===== 2〜4 オープニング（不幸な死 → 白い空間で女神が謝り、世界とお願いを話す → 到着） =====
function prologue() {
  render('prologue', `
    <img class="m-bg" src="${asset('bg_office_night.png')}" alt="">
    <div class="m-bottom"><div class="window m-narration"><p>リリース前夜、午前2時。テスト結果は真っ赤のまま。<br>……ちょっとだけ目を閉じよう。</p></div></div>
    ${tapNext()}${skipBtn()}`, {
    // 眠りに落ちて、画面がゆっくり白くなるのに合わせて鳴らす
    next: () => {
      playSe('aura');
      voidTalk();
    },
    skip: arrive,
  });
}

export function voidTalk(i = 0) {
  const [text, mood] = VOID_TALK[i];
  render('void', `
    <img class="m-bg" src="${asset('bg_void.png')}" alt="">
    ${goddessStand(mood, VOID_TALK[i - 1]?.[1], i === 0 ? 'rush' : '')}
    ${talk(text, mood)}
    ${tapNext()}${skipBtn()}`, { next: () => (i + 1 < VOID_TALK.length ? voidTalk(i + 1) : arrive()), skip: arrive });
}

function arrive() {
  render('arrive', `
    <img class="m-bg" src="${asset('bg_town.png')}" alt="">
    <div class="m-place">始まりの町</div>
    ${talk('着いた！ まずは冒険者ギルドで登録してね。登録しないと、バグ退治の依頼を受けられないの。', 'explain')}
    ${tapNext()}`, { next: register });
}

// ===== 5〜7 チュートリアル（受付で登録 → 受付が適性検査を説明 → 適性検査 → ギルドカード → 最初の依頼） =====
function register() {
  render('register', `
    ${dimBg('bg_guild.png')}
    ${clerkStand()}
    ${center(`<form class="window m-card m-form" id="regForm">
      <div class="m-accept-head">冒険者 登録用紙</div>
      <label>お名前<input class="m-input" id="nameInput" maxlength="12" autocomplete="off" placeholder="12文字まで" value="${esc(save.name)}"></label>
      <p class="m-error" id="nameError"></p>
      <p class="m-note">ギルドの名簿に、この名前で載ります${defaultNet().api ? '（ほかの転生者の名簿にも）' : ''}</p>
      <button class="big-button" type="submit">登録する</button>
    </form>`, 'with-clerk')}
    ${clerk('ようこそ、冒険者ギルドへ。受付のミーナです。新規のご登録ですね。こちらの用紙に、お名前をお願いします。')}`, {}, () => {
    const input = document.getElementById('nameInput') as HTMLInputElement;
    input.focus();
    document.getElementById('regForm')!.addEventListener('submit', e => {
      e.preventDefault();
      if (transition.busy) return;
      const name = input.value.trim();
      const error = !name ? 'お名前を書いてください' : !nameAllowed(name) ? 'この名前は名簿に載せられません。ほかの名前にしてください' : '';
      if (error) {
        document.getElementById('nameError')!.textContent = error;
        input.focus();
        return;
      }
      persist(newSave(name));
      checkIntro();
    });
  });
}

/** 登録のあと、適性検査の前に受付が話すこと。押すたびに1つずつ進む。水晶の話になったら水晶を見せる */
function checkIntro(i = 0) {
  const lines = [
    `${nameOf()}さんですね。ご登録ありがとうございます！`,
    'ギルドカードをお渡しする前に、かんたんな適性検査を受けていただきます。',
    'この水晶に手をかざすと、テストの問題が1問浮かんできます。正しいと思う答えを選んでくださいね。',
    'まちがえても登録はできますから、気楽にどうぞ。',
  ];
  render('check-intro', `
    ${dimBg('bg_guild.png')}
    ${clerkStand()}
    ${i >= 2 ? center(`<img class="m-crystal-gem" src="${asset(UI_ART.crystal)}" alt="">`, 'with-clerk') : ''}
    ${clerk(lines[i])}
    ${tapNext()}`, { next: () => (i + 1 < lines.length ? checkIntro(i + 1) : checkTest()) });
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

/** ギルドカードを渡し、受付がランクの仕組みを話す。押すたびに1つずつ進む */
export function license(i = 0) {
  const lines = [
    `お待たせしました。こちらが${nameOf()}さんのギルドカードです！`,
    '最初はみなさん Fランクから。いちばん上は Sランクです。',
    '依頼をこなすと、ギルドへの貢献度が貯まります。',
    // Fランクの試験はボスが要らない（貢献度だけ）。ボスの条件は、名札のバーの王冠で見える（28回目：ボスが要ると言っていた）
    '貢献度を貯めると、昇格試験を受けられます。合格すればランクが上がりますよ。',
    'くわしい仕組みは、そのときどきにご案内しますね。',
  ];
  render('license', `
    ${dimBg('bg_guild.png')}
    ${clerkStand()}
    ${center(`<div class="window m-card m-issue">
      <div class="m-license-label">GUILD LICENSE</div>
      <div class="m-plate-name">${nameOf()}</div>
      ${rankBadge('F')}
    </div>`, 'with-clerk')}
    ${clerk(lines[i])}
    ${tapNext()}`, { next: () => (i + 1 < lines.length ? license(i + 1) : basics()) });
}

/**
 * 最初の依頼の前に、受付がひと言。戦い方は、戦いの中で女神が、その場で指して教える
 * （前は受付が箇条書きの窓で戦い方の基本を4行まとめて話していた。docs/teach_in_place.md、2026-12-08）
 */
export function basics() {
  // 最初の依頼書。敵はまだ影だけ見せ、「依頼を見る」で姿と中身を出す
  render('basics', `
    ${dimBg('bg_guild.png')}
    ${clerkStand()}
    ${center(`<div class="m-firstquest">
      <span class="m-fq-head">QUEST</span>
      <span class="m-fq-sub">はじめての依頼</span>
      <span class="m-fq-pic"><img src="${asset(enemyArt(REGIONS[0].quests[0].id))}" alt=""><b aria-hidden="true">？</b></span>
      ${btn('next', '依頼を見る', 'big-button', 'data-focus')}
    </div>`, 'with-clerk')}
    ${clerk(BASICS_LINE)}`, {
    next: () => accept(REGIONS[0], REGIONS[0].quests[0]),
  });
}

// ===== 11 最初の依頼（チュートリアル） =====
function accept(r: Region, q: Quest) {
  const c = battleConfigFor('quest', q.stars, r.level);
  render('accept', `
    ${dimBg('bg_guild.png')}
    ${clerkStand()}
    ${center(`<div class="window m-card m-accept">
      <div class="m-accept-head">討伐依頼</div>
      <div class="m-accept-body">
        <img class="m-accept-enemy" src="${asset(enemyArt(q.id))}" alt="">
        <div>
          <h2>${q.name}</h2>
          <dl class="m-dl"><dt>ジャンル</dt><dd>${r.label}（${r.src}）</dd><dt>難しさ</dt><dd class="m-stars">${stars(difficultyStars(r.level, r.quests.indexOf(q), r.quests.length + 1))}</dd><dt>報酬</dt><dd>正解1問につき貢献度 ${c.pointsPerCorrect}、討伐で +${c.clearBonus}</dd></dl>
          <p class="m-note">${q.note}</p>
        </div>
      </div>
      <div class="m-accept-buttons">${btn('go', '挑む', 'big-button', 'data-focus')}</div>
    </div>`, 'with-clerk')}
    ${clerk('さっそくですが、初心者向けの依頼があります。草原に出る小さなバグの退治です。')}`, {
    go: () => nextStage(r, startRun(r.genre), true),
  });
}
