// 闘技場の画面：入口（はじめては実況のおねーさんの説明）→ 入場 → 予選 → 予選の結果 → 決勝 → 結果（称号・共有）。記録（称号の一覧・戦績）。
// 大会の問題は戦闘の画面（battleView の昇格試験と同じ出し方）で出し、戦場に8人の席を重ねる。
import { writesFrozen } from './stale';
import './arena.css';
import {
  LEAGUES, LEAGUE_IDS, PLAYER, PRELIM_QUESTIONS, FINAL_QUESTIONS, FINALISTS, GENRE_LABEL, GHOST_FACES, ghostFeat, correctSummary, entranceAfterWait, demoteNote,
  afterReload, arenaOf, canEnter, hasTie, contestant, entryFee, seatGhosts, seatShortNames, useGhosts, finalists, limitOf, markOf, placing, questionOf, roundRows, settle, startTournament,
  type ArenaRecord, type LeagueId, type Mark, type Tournament,
} from './arena';
import { TITLES, TITLE_GROUPS, TITLE_IDS, notable, showcase, PLATES, plate, type Tier, type TitleId } from './arenaTitles';
import type { GhostData } from './shared/record';
import * as AL from './arenaLines';
import { wrapChunks } from './wordWrap';
import { ANNOUNCER, ANNOUNCER_FACES, ANNOUNCER_STANDS, fill, chooseReaction, lastQuestionLine, speaker, finalEndScene, prelimEndScene, marginTier, tieBreakBy, CLOSE_GAP, waitingCheer, type Cheer, type Line } from './arenaLines';
import { asset, esc } from './html';
import { relayoutBattle } from './battleView';
import { placeFigure } from './battleLayout';
import { DEFAULT_CONFIG, isOxQuestion } from './battle';
import type { QuizQuestion } from './questions';
import { countAnswers, recordAnswers } from './progress';
import { openToPlayer } from './forms';
import { boardRankers, defaultNet, fetchGhosts, refreshBoard, syncRecord } from './online';
import { rankingNote, rankingRows, type Ranker } from './arenaRanking';
import { topWithMe } from './roster';
import { save, persist, FX, QUERY, screen } from './app';
import { render, showBattle, currentScreen, holdClicks } from './screen';
import { PORTRAIT, btn, backBtn, coin, tapNext, playerName } from './parts';
import { guild } from './guildView';
import { pickLine } from './lines';
import { gold } from './gold';
import { arenaMusic, playMusic, playSe, stopMusic, type MusicId } from './audio';
import { wait, reducedMotion } from './effects';

// ===== 素材 =====
const tall = () => matchMedia(PORTRAIT).matches;
const BG = { prelim: 'bg_arena', final: 'bg_arena_final' } as const;
const bgFile = (which: keyof typeof BG, t = tall()) => `${BG[which]}_${t ? 'tall' : 'wide'}.webp`;
const WORDS = {
  prelim: 'arena/word_prelim.webp', final: 'arena/word_final.webp', last: 'arena/word_last.webp', pass: 'arena/word_pass.webp', out: 'arena/word_out.webp',
  champion: 'arena/word_champion.webp', runnerup: 'arena/word_runnerup.webp', title: 'arena/word_title.webp', promote: 'arena/word_promote.webp',
  fastest: 'arena/word_fastest.webp', reversal: 'arena/word_reversal.webp',
} as const;
const PLAYER_SEAT = 'arena/seat_player.webp';
const SHARE_FRAME = 'arena/share_frame.webp';
/** 先に読んでおく絵（闘技場に入ったときに読む） */
export const ARENA_IMAGES = [
  ...Object.values(ANNOUNCER_STANDS), ...Object.values(ANNOUNCER_FACES), ...Object.values(PLATES), ...Object.values(WORDS),
  ...LEAGUE_IDS.map(l => `arena/${LEAGUES[l].emblem}`), PLAYER_SEAT, SHARE_FRAME, 'arena/rank_1.webp', 'arena/rank_2.webp', 'arena/rank_3.webp', 'arena/rank_4.webp',
  bgFile('prelim', false), bgFile('prelim', true), bgFile('final', false), bgFile('final', true),
];
let preloaded = false;
function preloadArena() {
  if (preloaded) return;
  preloaded = true;
  for (const name of ARENA_IMAGES) new Image().src = asset(name);
  for (const c of LEAGUE_IDS.flatMap(l => LEAGUES[l].seats)) new Image().src = asset(contestant(c).face);
  for (const f of GHOST_FACES) new Image().src = asset(f);
}

// ===== 部品 =====
/** 出してよい問題（まだ開いていない答え方を除く） */
const allow = (q: QuizQuestion) => openToPlayer(save, q);
/**
 * 大会の1問の答えを、答えたその場で記録に残す（習得率・まだ答えていない問題を先に出す順・手配書に使う）。
 * 回の終わりにまとめて残していたころは、途中で読み込み直すと、それまでに答えた問題が記録から消えた（40・53回目のプレイテスト）
 */
function noteArenaAnswer(id: string, correct: boolean) {
  const a = { id, genre: questionOf(id)!.genre, correct };
  persist(countAnswers(recordAnswers(save, [a]), [a]));
}
const rec = (): ArenaRecord => arenaOf(save);
const setRec = (r: ArenaRecord) => persist({ ...save, arena: r });
/** 実況の台詞の中で呼ぶ名前（ルートコーズの名前は文なので「」で囲む） */
const seatName = (id: string) => (id === PLAYER ? playerName() : speaker(contestant(id).name, contestant(id).kind === 'root'));
const bgPicture = (which: keyof typeof BG, cls = 'm-bg') =>
  `<picture class="a-bg-pic"><source media="${PORTRAIT}" srcset="${asset(bgFile(which, true))}"><img class="${cls}" src="${asset(bgFile(which, false))}" alt=""></picture>`;
const shade = () => '<div class="m-shade a-shade"></div>';
const vars = (extra: Record<string, string | number> = {}) => ({ name: playerName(), ...extra });
const say = (line: Line, v: Record<string, string | number> = {}): Line => [fill(line[0], vars(v)), line[1]];
const pick = (key: string, list: readonly Line[], v: Record<string, string | number> = {}): Line => say(pickLine(`arena:${key}`, list), v);
const pickText = (key: string, list: readonly string[]) => pickLine(`arena:${key}`, list);
/** 実況のおねーさんの台詞の窓（顔のアイコンつき。立ち絵を出す画面では顔を隠す） */
const call = ([text, mood]: Line) => `
  <div class="m-bottom"><div class="window m-talk a-talk"><img class="m-goddess is-announcer" src="${asset(ANNOUNCER_FACES[mood])}" alt="${ANNOUNCER}"><div class="m-talk-body"><b class="a-announcer-name">${AL.ANNOUNCER_ROLE} ${ANNOUNCER}</b><p>${text}</p></div></div></div>`;
const stand = (mood: Cheer, cls = '') => `<img class="a-stand ${cls}" src="${asset(ANNOUNCER_STANDS[mood])}" alt="">`;
const emblem = (l: LeagueId, cls = '') => `<img class="a-emblem ${cls}" src="${asset(`arena/${LEAGUES[l].emblem}`)}" alt="${LEAGUES[l].name}">`;
const titleTag = (id: TitleId | null) => (id ? `【${TITLES[id].name}】` : '');
/** 賞金が足りずに挑めないとき、いくら足りないかを出す（稼ぎ方はキララが言う） */
const shortNote = (fee: number, money: number) => `<p class="a-short">賞金があと ${gold(fee - money)} 足りない</p>`;
const wordImg = (w: keyof typeof WORDS, cls = '') => `<img class="a-word ${cls}" src="${asset(WORDS[w])}" alt="">`;

// ===== 大会の途中（読み込み直しても続きから） =====
const MATCH_KEY = 'qa-isekai-quest/arena-match';
function storeMatch(t: Tournament | null) {
  // 古いページ（読み込み直す途中）からは書かない（src/stale.ts）
  if (writesFrozen()) return;
  try {
    if (t) localStorage.setItem(MATCH_KEY, JSON.stringify(t));
    else localStorage.removeItem(MATCH_KEY);
  } catch {
    // 覚えておけなくても、大会は続けられる
  }
}
/** はじめから遊ぶときに、前の記録の大会の途中を消す */
export const clearArenaMatch = () => storeMatch(null);
function loadMatch(): Tournament | null {
  try {
    const raw = localStorage.getItem(MATCH_KEY);
    if (!raw) return null;
    const t = JSON.parse(raw) as Tournament;
    // 座っていたゴーストの名前などを引けるようにする（答えは大会の記録の中にあるので、置き場に取り直さない）
    if (t && typeof t === 'object' && t.ghosts && typeof t.ghosts === 'object') useGhosts(t);
    const ok = LEAGUE_IDS.includes(t.league) && Array.isArray(t.seats) && t.seats.includes(PLAYER) && Array.isArray(t.questions)
      && t.questions.length === PRELIM_QUESTIONS + FINAL_QUESTIONS && t.questions.every(id => !!questionOf(id)) && Array.isArray(t.player)
      && t.seats.every(s => s === PLAYER || !!contestant(s));
    return ok ? t : null;
  } catch {
    return null;
  }
}

// ===== 入口 =====
/** ギルドから闘技場へ。はじめては実況のおねーさんが説明する。大会の途中なら、入口に「大会の続きから」のボタンが出る */
export function arenaEntry() {
  preloadArena();
  if (!rec().toldIntro) return tutorial(0);
  lobby();
}

function tutorial(i: number, prev?: Cheer) {
  // 最後のルートコーズを倒す前にも入れるので、倒していない人は英雄として迎えない（2026-12-08）
  const lines = AL.tutorialLines(!!defaultNet().api, save.finalDefeated);
  const line = say(lines[i], { fee: gold(LEAGUES.unit.fee) });
  render('arena-talk', `
    ${bgPicture('prelim')}${shade()}
    ${prev && prev !== line[1] && FX ? stand(prev, 'big fade-out') : ''}${stand(line[1], `big${prev && prev !== line[1] && FX ? ' fade-in' : i === 0 ? ' enter' : ''}`)}
    ${i === 0 ? `<div class="a-hall-title">${emblem('unit', 'hall')}<b>ギルド闘技場</b></div>` : ''}
    ${tapNext()}
    ${call(line)}`, {
    next: () => {
      if (i + 1 < lines.length) tutorial(i + 1, line[1]);
      else {
        setRec({ ...rec(), toldIntro: true });
        lobby();
      }
    },
  });
}

function lobby(line?: Line) {
  const r = rec();
  const s = save;
  const pending = loadMatch();
  const L = LEAGUES[r.league];
  const fee = entryFee(r, r.league);
  const can = canEnter(r, s.money);
  const note = demoteNote(r);
  line ??= pending ? (pending.asking === pending.player.length ? ['大会の途中ですよ！ 出ていた問題は時間切れになっちゃいますけど、続きからいきましょう！', 'sorry'] : ['大会の途中ですよ！ 続きから戦いましょう！', 'point']) : !can ? pick('poor', AL.LOBBY_POOR) : !r.trialUsed ? say(AL.LOBBY_FIRST[0]) : r.champion ? pick('champ', AL.LOBBY_CHAMPION) : pick('lobby', AL.LOBBY);
  render('arena', `
    ${bgPicture('prelim')}${shade()}
    ${stand(line[1])}
    ${/* 戻るボタンは上の段（.m-topbar）に置く。じかに置くと、あとの窓の枠に覆われて、マウスでも指でも押せなかった（44回目のプレイテスト） */ ''}
    <div class="m-topbar a-top">${backBtn('back', 'ギルドへ')}</div>
    <div class="m-center with-clerk a-lobby-wrap">
      <div class="window m-card a-lobby">
        <div class="m-accept-head">ギルド闘技場</div>
        <div class="a-lobby-body">
          ${emblem(r.league, 'big')}
          <div class="a-lobby-info">
            <h2>${L.name}${r.champion ? '<span class="a-champ-tag">最終防衛線</span>' : ''}</h2>
            <dl class="m-dl">
              <dt>挑戦料</dt><dd class="a-money">${fee ? `${coin()}${gold(fee)}` : '<b class="a-free">お試し 無料</b>'}</dd>
              <dt>手持ちの賞金</dt><dd class="a-money${can ? '' : ' short'}">${coin()}${gold(s.money)}</dd>
              <dt>名乗る称号</dt><dd>${r.wearing ? plate(r.wearing, 'small') : '<span class="a-none">なし</span>'}</dd>
            </dl>
          </div>
        </div>
        <div class="m-accept-buttons">
          ${btn('records', '称号・記録', 'big-button sub')}
          ${btn('ranking', 'ランキング', 'big-button sub')}
          ${pending ? btn('resume', '大会の続きから', 'big-button', 'data-focus') : btn('go', fee ? `挑戦する（${gold(fee)}）` : '挑戦する（無料）', 'big-button', `data-focus${can ? '' : ' disabled'}`)}
        </div>
        ${!pending && !can ? shortNote(fee, s.money) : ''}
        ${note ? `<p class="a-lobby-note">${note}</p>` : ''}
      </div>
    </div>
    ${call(line)}`, {
    back: () => guild(),
    records: () => records(),
    ranking: () => ranking(r.league),
    resume: () => pending && resumeMatch(pending),
    go: () => (fee ? confirmPay(fee, enter) : enter()),
  });
}

/**
 * 挑戦料を払う前に確かめる（お試しの無料の1回は確かめない）。押しまちがいで 150G を使った人がいた（27回目のプレイテスト）。
 * 取り消しではなく先に確かめる：入場のあとに取り消せると、相手の顔ぶれを見て選び直せてしまうため
 */
function confirmPay(fee: number, onOk: () => void) {
  const money = save.money;
  const box = document.createElement('div');
  box.className = 'a-share a-confirm';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', '挑戦料を払う');
  box.innerHTML = `<div class="window m-card a-share-card a-confirm-card">
    <div class="m-accept-head">${rec().champion ? '最終防衛線の防衛戦に挑む？' : `${LEAGUES[rec().league].name}に挑戦する？`}</div>
    <p class="a-confirm-money">手持ちの賞金 ${coin()}${gold(money)} → ${coin()}${gold(money - fee)}</p>
    ${/* 結果の画面の「もう一度」からも、降格がかかっているかが分かるように（入口にしか出ていなかった。33回目） */ ''}
    ${demoteNote(rec()) ? `<p class="a-lobby-note">${demoteNote(rec())}</p>` : ''}
    <div class="m-accept-buttons">
      <button class="big-button sub" data-pay="no">やめる</button>
      <button class="big-button" data-pay="ok">挑戦する（${gold(fee)}）</button>
    </div>
  </div>`;
  const close = openModal(box);
  box.addEventListener('click', e => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-pay]');
    if (!el && e.target !== box) return;
    playSe('select');
    close();
    if (el?.dataset.pay === 'ok') onOk();
  });
  box.querySelector<HTMLElement>('[data-pay="no"]')?.focus();
}

/** 挑戦料を払って大会を組み、入場へ */
function enter() {
  if (entering) return;
  const r = rec();
  const s = save;
  if (!canEnter(r, s.money)) return lobby();
  const fee = entryFee(r, r.league);
  // お試しは、払った時点で使ったことにする（読み込み直して、もう一度お試しにできないように）
  persist({ ...s, money: s.money - fee, arena: { ...r, trialUsed: true } });
  if (fee) playSe('buy');
  const seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) >>> 0;
  const base = startTournament(r.league, seed, save.seen, allow);
  // 待っているあいだに読み込み直しても、NPCだけの大会として続けられるよう先に残す
  storeMatch(base);
  entering = true;
  // 挑んだ画面（入口か結果の画面）。待つあいだにギルドなどへ移っていたら入場は出さない（次に入ると「大会の続きから」）
  const from = currentScreen;
  // 待つあいだ（長くて2.5秒）は、挑んだ画面を押せなくする（結果の画面で称号の札を押すと名乗りが替わっていた。29回目）
  screen.inert = true;
  void fetchGhosts(r.league, base.questions, seed).catch(() => []).then(ghosts => {
    entering = false;
    screen.inert = false;
    const t = seatGhosts(base, ghosts, playerName());
    storeMatch(t);
    if (entranceAfterWait(from, currentScreen)) entrance(t, 0);
  });
}
/** ゴーストを取っているあいだ（長くて2.5秒）に、もう一度挑戦を押せないように */
let entering = false;

/** 入場の札。i は並びの何番目か（順に飛び込んでくる） */
function seatCard(id: string, i: number, spot: boolean) {
  const attrs = `style="--i:${i}"`;
  if (id === PLAYER) {
    const w = rec().wearing;
    return `<div class="a-card me${spot ? ' spot' : ''}" ${attrs}><img class="a-face" src="${asset(PLAYER_SEAT)}" alt=""><b>${esc(playerName())}</b>${w ? plate(w, 'tiny') : '<small class="a-tag">あなた</small>'}</div>`;
  }
  const c = contestant(id);
  // 名乗っているゴーストは、ランクも並べる（名乗りの札だけを出していたころは、Sランクのゴーストのランクが見えなかった。29回目）
  const rank = `<small class="a-tag">${c.rank}ランク</small>`;
  const tag = c.kind === 'root' ? '<small class="a-tag root">ルートコーズ</small>'
    : c.kind === 'ghost' && c.wearing && c.wearing in TITLES ? `${rank}${plate(c.wearing as TitleId, 'tiny')}`
    : rank;
  // 得意な分野は、札を押したときだけ出す（札に全部を書くと詰めこみすぎだった。2026-12-08）
  return `<div class="a-card ${c.kind}" ${attrs} data-act="fav" title="押すと得意な分野"><img class="a-face" src="${asset(c.face)}" alt=""><b>${esc(c.name)}</b>${tag}${c.fav.length ? `<small class="a-fav" hidden>得意：${c.fav.length > 3 ? '全分野' : c.fav.map(g => GENRE_LABEL[g]).join('・')}</small>` : ''}</div>`;
}

/** 入場：8人の札が順に出てくる。step 0 は呼び込み、step 1 は自分の紹介（そのボタンで予選へ） */
function entrance(t: Tournament, step: number) {
  const L = LEAGUES[t.league];
  const ghosts = t.seats.filter(id => id !== PLAYER && contestant(id).kind === 'ghost').length;
  const hero = save.finalDefeated;
  // 最終防衛線を持っている人は、防衛戦の王者として紹介する（32回目）
  const champion = rec().champion;
  const line = step === 1 ? pick(champion ? 'entrance-me-champion' : hero ? 'entrance-me-hero' : 'entrance-me', AL.entrancePlayerLines(hero, champion), { title: titleTag(rec().wearing) })
    : ghosts ? pick('entrance-ghost', AL.ENTRANCE_GHOST, { league: L.name, n: ghosts })
    : pick('entrance', AL.ENTRANCE, { league: L.name });
  if (step === 0) playSe('rankup');
  render(step === 0 ? 'arena-entrance' : 'arena-entrance2', `
    ${bgPicture('prelim')}${shade()}
    <div class="a-entrance${step === 0 ? ' fly' : ' still'}">
      <div class="a-entrance-head">${emblem(t.league)}<b>${L.name} 大会</b></div>
      <div class="a-cards">${t.seats.map((id, i) => seatCard(id, i, step === 1 && id === PLAYER)).join('')}</div>
      ${step === 1 && rec().wearing ? `<div class="a-spot-plate">${plate(rec().wearing!)}</div>` : ''}
      <div class="m-accept-buttons">${step === 1 ? btn('go', '予選開始！', 'big-button', 'data-focus') : btn('next', '次へ', 'big-button', 'data-focus')}</div>
    </div>
    ${call(line)}`, {
    next: () => entrance(t, 1),
    fav: el => el.querySelector('.a-fav')?.toggleAttribute('hidden'),
    go: () => void round(t, 'prelim'),
  });
}

/**
 * 大会の途中から：予選か決勝の、まだ答えていない問題から。
 * 問題が出ているあいだに読み込み直していたら、その問題は時間切れにする（問題を見てから考え直せないように）
 */
function resumeMatch(saved: Tournament) {
  const t = afterReload(saved);
  const lost = t.player.length > saved.player.length;
  storeMatch(t);
  // 出ていた問題は時間切れ。ふつうの時間切れと同じく記録に残す（残していなかったので、分からない問題が出たら読み込み直して手配書を逃げられた。54回目のプレイテスト）
  if (lost) noteArenaAnswer(t.questions[saved.player.length], false);
  const note = lost ? '読み込み直す前に出ていた問題は、時間切れです！ 大会の続きから！' : undefined;
  if (t.player.length < PRELIM_QUESTIONS) return void round(t, 'prelim', note);
  const inFinal = finalists(t).includes(PLAYER);
  if (!inFinal) return finish(t);
  if (t.player.length === PRELIM_QUESTIONS) return prelimResult(t);
  if (t.player.length < PRELIM_QUESTIONS + FINAL_QUESTIONS) return void round(t, 'final', note);
  finish(t);
}

// ===== 大会（戦闘の画面に席を重ねる） =====
type Seats = { el: HTMLElement; timers: number[]; leader?: string; place: () => void };

function seatsOverlay(t: Tournament, kind: 'prelim' | 'final'): Seats {
  document.getElementById('arenaSeats')?.remove();
  const field = document.getElementById('field')!;
  const el = document.createElement('div');
  el.id = 'arenaSeats';
  el.className = `a-seats ${kind}`;
  const ids = kind === 'prelim' ? t.seats : finalists(t);
  const shorts = seatShortNames(ids);
  el.innerHTML = `<div class="a-seat-row n${ids.length}">${ids.map(id => {
    const me = id === PLAYER;
    const c = me ? null : contestant(id);
    return `<div class="a-seat${me ? ' me' : ` ${c!.kind}`}" data-seat="${id}">
      <span class="a-seat-rank"></span>
      <img class="a-seat-face" src="${asset(me ? PLAYER_SEAT : c!.face)}" alt="">
      <span class="a-seat-light" aria-hidden="true"></span>
      <span class="a-seat-mark" aria-hidden="true"></span>
      <b class="a-seat-name"><span class="full">${wordBreaks(me ? playerName() : c!.name)}</span><span class="short">${esc(shorts[id])}</span></b>
      <span class="a-seat-pts">0</span>
    </div>`;
  }).join('')}</div>
  <div class="a-callout" hidden><img src="${asset(ANNOUNCER_FACES.shout)}" alt=""><p></p></div>`;
  field.appendChild(el);
  // 問題の図（表・コード）は席の段の下から出す。戦場は答え方や解説で縮むので、席の段の高さが変わるたびに測り直す
  // （図は戦場の上から13%に出していたので、表の見出しの行が席の裏に隠れた。29回目のプレイテスト）
  // 縦持ちでは、「第N問 / 8」の札を席の段の下の左に置き、図は札の右から出す（札の右端も測る）。
  // 戦場は、席の段と札が入る高さより縮めない（arena.css の --arena-floor）
  const row = el.querySelector<HTMLElement>('.a-seat-row')!;
  const place = () => {
    // 大会が終わって席を外したら、見張りもやめる（次の大会の席の測りを、外した席の 0 で上書きしないように）
    if (!el.isConnected) return void watch.disconnect();
    const seatsBottom = row.offsetTop + row.offsetHeight;
    const moved = field.style.getPropertyValue('--seats-bottom') !== `${seatsBottom}px`;
    field.style.setProperty('--seats-bottom', `${seatsBottom}px`);
    // 席の段が高くなると（名前が2行に折れたなど）、図の上の端が下がる。戦場の大きさは変わらないので図の見張りは気づかず、
    // 字を縮め直さないまま表の最後の行が切れた（PC 1280×800。61回目のプレイテスト）。ここで置き直す
    if (moved) placeFigure();
    // 札（何問目か）は戦いが始まってから出るので、出たときにも測り直す
    if (!sheet.classList.contains('m-arena-sheet')) return;
    field.style.setProperty('--sheet-right', `${sheet.offsetLeft + sheet.offsetWidth}px`);
    const gap = parseFloat(getComputedStyle(sheet).fontSize) * 0.3;
    // 実況の吹き出しが出ているときは、吹き出しも入る高さにする（「最後の問題です！」の下が戦場の下で切れた。42回目のプレイテスト）
    const said = callout.hidden ? 0 : callout.offsetTop + callout.offsetHeight + gap;
    const floor = `${Math.ceil(Math.max(seatsBottom + gap * 2 + sheet.offsetHeight, said))}px`;
    const game = field.closest<HTMLElement>('.game');
    if (!game || game.style.getPropertyValue('--arena-floor') === floor) return;
    game.style.setProperty('--arena-floor', floor);
    // 戦場の高さが変わったので、答えの欄の文・吹き出し・組み合わせの線を置き直す
    relayoutBattle();
  };
  const sheet = document.getElementById('examSheet')!;
  const callout = el.querySelector<HTMLElement>('.a-callout')!;
  const watch = new ResizeObserver(place);
  place();
  watch.observe(row);
  watch.observe(sheet);
  watch.observe(callout);
  return { el, timers: [], place };
}

/** 席の点と順位を、いまの答えまでで書きかえる */
function updateSeats(s: Seats, t: Tournament, kind: 'prelim' | 'final', upTo: number) {
  const rows = roundRows(t, kind, upTo);
  rows.forEach((r, i) => {
    const seat = s.el.querySelector<HTMLElement>(`[data-seat="${r.id}"]`);
    if (!seat) return;
    seat.querySelector('.a-seat-pts')!.textContent = String(r.points);
    setRank(seat.querySelector<HTMLElement>('.a-seat-rank')!, upTo ? i + 1 : 0);
    seat.classList.toggle('lead', upTo > 0 && i === 0 && r.points > 0);
    seat.classList.toggle('cut', kind === 'prelim' && upTo > 0 && i >= FINALISTS);
  });
  return rows;
}

/** 1〜4位の順位の数字の絵（金・銀・銅・決勝の圏内の青緑）。5位から下は小さな字のまま */
const RANK_ART: Record<number, string> = { 1: 'arena/rank_1.webp', 2: 'arena/rank_2.webp', 3: 'arena/rank_3.webp', 4: 'arena/rank_4.webp' };
/**
 * 席の順位を出す。1〜4位は書き文字の数字の絵にし、順位が上がったら弾ませる
 * （白い小さな数字だけだと、予選で決勝の圏内（4位以内）にいるか、決勝で表彰台かが一目で分からなかった。2026-12-13、ユーザー）
 */
function setRank(el: HTMLElement, rank: number) {
  const before = Number(el.dataset.rank ?? 0);
  el.dataset.rank = String(rank);
  const art = RANK_ART[rank];
  el.classList.toggle('pic', !!art);
  if (art) el.innerHTML = `<img src="${asset(art)}" alt="${rank}位">`;
  else el.textContent = rank ? String(rank) : '';
  if (FX && art && before && rank < before) {
    el.classList.remove('up');
    void el.offsetWidth;
    el.classList.add('up');
  }
}

function callout(s: Seats, [text, mood]: Line) {
  const box = s.el.querySelector<HTMLElement>('.a-callout')!;
  box.hidden = false;
  box.querySelector('img')!.src = asset(ANNOUNCER_FACES[mood]);
  box.querySelector('p')!.textContent = text;
  box.classList.remove('pop');
  void box.offsetWidth;
  box.classList.add('pop');
}

/** 名前を、折り返してよい所（src/wordWrap.ts）にだけ <wbr> を入れて出す（CSS の word-break: keep-all と組み合わせる） */
const wordBreaks = (name: string) => wrapChunks(name).map(esc).join('<wbr>');

/** 大きな書き文字の絵を戦場の真ん中に出す */
async function slamWord(w: keyof typeof WORDS, ms = 1100) {
  const field = document.getElementById('field')!;
  const img = document.createElement('img');
  img.className = 'a-slam';
  img.src = asset(WORDS[w]);
  img.alt = '';
  field.appendChild(img);
  await wait(FX ? ms : 400);
  img.remove();
}

/** 予選・決勝の1回ぶん：まだ答えていない問題を出し、答えるたびに全員の○×と点を見せる */
async function round(t: Tournament, kind: 'prelim' | 'final', note?: string) {
  const start = kind === 'prelim' ? 0 : PRELIM_QUESTIONS;
  const count = kind === 'prelim' ? PRELIM_QUESTIONS : FINAL_QUESTIONS;
  const done = Math.max(0, t.player.length - start);
  const ids = t.questions.slice(start + done, start + count);
  const final = kind === 'final';
  const seats = seatsOverlay(t, kind);
  updateSeats(seats, t, kind, done);
  const fx = FX;
  const music: MusicId = arenaMusic(kind);
  let lastLeader = roundRows(t, kind, done)[0]?.id;
  const out = showBattle({
    kind: 'arena', questions: ids.map(questionOf), enemy: '', taunts: [], inOrder: true,
    config: { ...DEFAULT_CONFIG, exam: { questions: ids.length, pass: 0 } },
    bg: bgFile(kind === 'final' ? 'final' : 'prelim'), music, fx,
    arena: {
      intro: note ? note : done ? '大会の続きから！' : pickText(final ? 'final-start' : 'prelim-start', final ? AL.FINAL_START : AL.PRELIM_START),
      endLabel: final ? '結果発表へ ▶' : '予選の結果へ ▶',
      sheet: (answered, asking) => {
        const n = Math.min(count, Math.max(1, done + answered + (asking ? 1 : 0)));
        const rows = roundRows(t, kind, done + answered);
        const me = rows.findIndex(r => r.id === PLAYER) + 1;
        return `<small>${final ? '決勝戦' : '予選'}</small><b>第${n}問<span> / ${count}</span></b>${done + answered ? `<span class="a-sheet-rank">いま ${me}位</span>` : ''}`;
      },
      onAsk: (i, limit) => {
        const gi = start + done + i;
        // 問題を出したことを残す（このあと読み込み直したら、この問題は時間切れにする）
        t.asking = gi;
        storeMatch(t);
        seats.timers.forEach(clearTimeout);
        seats.timers = [];
        seats.el.querySelectorAll('.a-seat').forEach(el => el.classList.remove('answered', 'ok', 'ng', 'fastest'));
        seats.el.querySelectorAll<HTMLElement>('.a-seat-mark').forEach(m => (m.textContent = ''));
        // 図のある問題では、前の問題の実況の吹き出しを下げる（席の段の下に出す図の上の行を隠すので）。
        // 最後の問題でも「最後の問題です！」を出さない（出し直していて、ASIL の表の見出しやコードの IF の行を、答えるあいだずっと隠した。33回目）
        const figure = !!questionOf(t.questions[gi]).figure;
        if (figure) seats.el.querySelector<HTMLElement>('.a-callout')!.hidden = true;
        seats.place();
        if (done + i === count - 1 && figure) {
          if (fx) void slamWord('last', 1000);
        } else if (done + i === count - 1) {
          // 最後の問題の前：予選は「決勝の4人が決まる」、決勝は点差で逆転がありえるかを見て言う
          const rows = roundRows(t, kind, done + i);
          const meRank = rows.findIndex(x => x.id === PLAYER) + 1;
          const which = lastQuestionLine(kind, rows.map(x => x.points), meRank);
          const list = {
            'prelim-last': AL.LAST_PRELIM, 'final-open': AL.LAST_FINAL_OPEN, 'final-open-me': AL.LAST_FINAL_OPEN_ME, 'final-locked-me': AL.LAST_FINAL_LOCKED_ME,
            'final-locked-other': AL.LAST_FINAL_LOCKED_OTHER, 'final-locked-last': AL.LAST_FINAL_LOCKED_LAST,
          }[which];
          callout(seats, pick(which, list, { who: which === 'final-locked-me' || which === 'final-open-me' ? playerName() : seatName(rows[0].id) }));
          if (fx) void slamWord('last', 1000);
        } else seats.el.querySelector<HTMLElement>('.a-callout')!.hidden = true;
        // 相手は、答えた時刻に○×が出る（2026-12-13、ユーザー。前は光るだけで、正誤は自分が答えたあとにまとめてめくっていた）。
        // 正誤だけで、どの答えを選んだかは見せないので、答えのヒントにはならない。自分がまだ答えていない相手の分は、自分が答えたあとに一斉にめくる
        const ids = kind === 'prelim' ? t.seats : finalists(t);
        const others = ids.filter(id => id !== PLAYER).length;
        const live = { correct: 0, wrong: 0, said: false };
        for (const id of ids) {
          if (id === PLAYER) continue;
          const m = markOf(t, id, gi)!;
          if (m.timedOut) continue;
          const at = (m.elapsed / limitOf(questionOf(t.questions[gi]))) * limit * 1000;
          seats.timers.push(window.setTimeout(() => {
            const seat = seats.el.querySelector<HTMLElement>(`[data-seat="${id}"]`);
            if (!seat) return;
            seat.classList.add('answered', m.correct ? 'ok' : 'ng');
            seat.querySelector('.a-seat-mark')!.textContent = m.correct ? '○' : '×';
            if (m.correct) live.correct++;
            else live.wrong++;
            // 答えているあいだは、プレイヤーへの声かけだけ（1問に1回。図のある問題では、図を隠すので出さない）
            const cheer = figure ? null : waitingCheer({ others, correct: live.correct, wrong: live.wrong, elapsedRatio: at / (limit * 1000), said: live.said });
            if (!cheer) return;
            live.said = true;
            const q = questionOf(t.questions[gi]);
            const ox = !!q && isOxQuestion(q);
            callout(seats, pick(`wait-${cheer}${ox ? '-ox' : ''}`, AL.waitLines(cheer, ox), { who: playerName() }));
          }, at));
        }
      },
      onAnswer: async r => {
        const gi = start + done + r.i;
        seats.timers.forEach(clearTimeout);
        seats.timers = [];
        const mark: Mark = { correct: r.correct, elapsed: Math.round(Math.min(r.elapsed, r.limit) * 10) / 10, ...(r.timedOut ? { timedOut: true } : {}) };
        t.player = [...t.player.slice(0, gi), mark];
        delete t.asking;
        storeMatch(t);
        noteArenaAnswer(t.questions[gi], r.correct);
        // 全員の○×を順にめくる
        const ids = kind === 'prelim' ? t.seats : finalists(t);
        const marks = ids.map(id => [id, markOf(t, id, gi)!] as const);
        // 同じ秒数で並んだら自分を先に（記録の「最速で正解した数」は同着を自分に数えるのに、実況は「先を越されました」と言っていた。30回目）
        const fastest = marks.filter(([, m]) => m.correct).sort((a, b) => a[1].elapsed - b[1].elapsed || Number(b[0] === PLAYER) - Number(a[0] === PLAYER))[0];
        for (const [id, m] of marks) {
          const seat = seats.el.querySelector<HTMLElement>(`[data-seat="${id}"]`)!;
          // 答えているあいだにもう○×を出した相手は、めくり直さない
          const shown = seat.classList.contains('ok') || seat.classList.contains('ng');
          seat.classList.add('answered', m.correct ? 'ok' : 'ng');
          seat.querySelector('.a-seat-mark')!.textContent = m.correct ? '○' : '×';
          if (fx && !shown) await wait(70);
        }
        if (fastest) seats.el.querySelector(`[data-seat="${fastest[0]}"]`)?.classList.add('fastest');
        const beforeRows = roundRows(t, kind, done + r.i);
        const before = beforeRows.map(x => x.id);
        const rows = updateSeats(seats, t, kind, done + r.i + 1);
        // 実況：画面の事実（点差・残りの問題・秒数）から場面を決めて言う（src/arenaLines.ts の chooseReaction）
        const leader = rows[0].id;
        const meRank = rows.findIndex(x => x.id === PLAYER) + 1;
        const qLimit = limitOf(questionOf(t.questions[gi]));
        // 褒める場面の材料：続けて正解した数（大会の中で）・ここまで全問正解か・前の順位・抜いた本物の転生者
        let meStreak = 0;
        for (let k = t.player.length - 1; k >= 0 && t.player[k].correct; k--) meStreak++;
        const prevMeRank = before.indexOf(PLAYER) + 1;
        const after = rows.map(x => x.id);
        const passed = before.slice(0, prevMeRank - 1).find(id => id in (t.ghosts ?? {}) && after.indexOf(id) > meRank - 1);
        const pointsBefore = (id: string) => beforeRows.find(x => x.id === id)?.points ?? 0;
        const reaction = chooseReaction({
          kind, index: done + r.i, count, seats: ids.length, correctCount: marks.filter(([, m]) => m.correct).length, meCorrect: r.correct,
          fastest: fastest && { me: fastest[0] === PLAYER, ratio: fastest[1].elapsed / qLimit },
          standings: rows.map(x => x.points), meRank, leaderChanged: leader !== lastLeader,
          meStreak, perfect: t.player.every(m => m.correct), prevMeRank, passedGhost: !!passed,
          aboveGap: meRank > 1 ? rows[meRank - 2].points - rows[meRank - 1].points : undefined, meNear: r.near,
          // ひとつ上の人との、この問題の前の点差（差が縮んだときだけ「迫る」と言う。33回目）
          aboveGapBefore: meRank > 1 ? pointsBefore(rows[meRank - 2].id) - pointsBefore(PLAYER) : undefined,
        });
        const sec = fastest ? fastest[1].elapsed.toFixed(1) : '';
        const firstHit = r.correct && t.player.filter(m => m.correct).length === 1;
        const me = playerName();
        /** 決勝の決着（逆転でないとき）：自分の優勝なら2位との、自分が2位なら1位との点差の段階で言い分ける */
        const finalEnd = (): Line => {
          const scene = finalEndScene(meRank, rows.map(x => x.points));
          const gap = rows[0].points - rows[1].points;
          const by = tieBreakBy(rows[0], rows[1]);
          const v = { who: me, winner: seatName(leader), rank: meRank, gap: scene === 'other' ? rows[0].points - rows[meRank - 1].points : gap, by };
          const list = {
            'me-tie': AL.FINAL_END_ME_TIE, 'me-neck': AL.FINAL_END_ME_NECK, 'me-close': AL.FINAL_END_ME_CLOSE, 'me-clear': AL.FINAL_END_ME_CLEAR,
            'other-tie': AL.FINAL_END_OTHER_TIE, 'other-neck': AL.FINAL_END_OTHER_NECK, 'other-close': AL.FINAL_END_OTHER_CLOSE, other: AL.FINAL_END_OTHER,
          }[scene];
          return pick(`final-end-${scene}`, list, v);
        };
        const line: Line = {
          allmiss: () => pick('allmiss', AL.REACT_ALL_MISS),
          'lead-me': () => pick('lead-me', AL.REACT_LEAD_ME, { who: me }),
          lead: () => pick('lead', AL.REACT_LEAD_OTHER, { who: seatName(leader) }),
          border: () => pick('border', AL.REACT_BORDER, { who: me, rank: meRank }),
          'fast-me': () => pick('fast-me', AL.REACT_FASTEST_ME, { who: me, sec }),
          'quick-me': () => pick('quick-me', AL.REACT_QUICKEST_ME, { who: me, sec }),
          fast: () => pick('fast', AL.REACT_FASTEST_OTHER, { who: seatName(fastest![0]), sec }),
          'miss-me': () => pick('miss-me', AL.REACT_MISS_ME, { who: me }),
          'miss-me-late': () => pick('miss-me-late', AL.REACT_MISS_ME_LATE, { who: me }),
          'miss-hard': () => pick('miss-hard', AL.REACT_MISS_HARD),
          'miss-me-top': () => pick('miss-me-top', AL.REACT_MISS_ME_TOP, { who: me }),
          'miss-me-in': () => pick('miss-me-in', AL.REACT_MISS_ME_IN, { who: me, rank: meRank }),
          // 予選の終わり：境目との点差・上位の団子を言う（30回目）
          'prelim-end': () => {
            const { scene, gap } = prelimEndScene(rows.map(x => x.points), meRank, prevMeRank);
            const list = { in: AL.PRELIM_END_IN, 'in-tie': AL.PRELIM_END_IN_TIE, 'in-close': AL.PRELIM_END_IN_CLOSE, 'in-pack': AL.PRELIM_END_IN_PACK, out: AL.PRELIM_END_OUT, 'out-tie': AL.PRELIM_END_OUT_TIE, 'out-close': AL.PRELIM_END_OUT_CLOSE, 'out-fell': AL.PRELIM_END_OUT_FELL }[scene];
            return pick(`prelim-end-${scene}`, list, { who: me, rank: meRank, gap });
          },
          // 決勝の決着：優勝を決めた点差を言う（2点差・4点差の決着を拾っていなかった。26回目）。自分が2位なら、1位との点差の段階で言う（30回目）
          'final-end-me': () => finalEnd(),
          'final-end-other': () => finalEnd(),
          // プレイヤーを褒める場面（2026-12-08）
          'streak-me': () => pick('streak-me', AL.REACT_STREAK_ME, { who: me, n: meStreak }),
          'perfect-me': () => pick('perfect-me', AL.REACT_PERFECT_ME, { who: me, n: t.player.length }),
          'rise-in': () => pick('rise-in', AL.REACT_RISE_IN, { who: me, rank: meRank }),
          'pass-ghost': () => pick('pass-ghost', AL.REACT_PASS_GHOST, { who: me, rival: seatName(passed!) }),
          // 自分の正解を、いちばんでなくても褒める・自分のミスで首位を明け渡したら惜しいと寄り添う（プレイヤーびいき。32回目）
          // この大会で初めての正解には、前にも正解した前提の台詞（「この問題も逃しません」）を使わない（50回目）
          'correct-me': () => pick('correct-me', firstHit ? AL.REACT_CORRECT_ME.filter(([x]) => !AL.AGAIN_WORDS.test(x)) : AL.REACT_CORRECT_ME, { who: me }),
          'correct-me-top': () => pick('correct-me-top', firstHit ? AL.REACT_CORRECT_TOP.filter(([x]) => !AL.AGAIN_WORDS.test(x)) : AL.REACT_CORRECT_TOP, { who: me }),
          'correct-me-chase': () => pick('correct-me-chase', AL.REACT_CORRECT_CHASE, { who: me, rival: seatName(rows[meRank - 2].id), gap: rows[meRank - 2].points - rows[meRank - 1].points }),
          'miss-near': () => pick('miss-near', AL.REACT_MISS_NEAR, { who: me }),
          'miss-close': () => pick('miss-close', AL.REACT_MISS_CLOSE, { who: me, rival: seatName(rows[meRank - 2].id), gap: rows[meRank - 2].points - rows[meRank - 1].points }),
          'miss-lost-lead': () => {
            const gap = rows[0].points - rows[meRank - 1].points;
            // 同点で決め手の差のとき・30点を超えるときは、点差を言わない台詞だけから選ぶ（「でも差は68点！」は慰めにならなかった。33回目）
            return gap > 0 && gap <= CLOSE_GAP
              ? pick('miss-lost-lead', AL.REACT_MISS_LOST_LEAD, { who: me, lead: seatName(leader), gap })
              : pick('miss-lost-lead-tie', AL.REACT_MISS_LOST_LEAD.filter(([x]) => !x.includes('{gap}')), { who: me, lead: seatName(leader) });
          },
          // 決勝の途中のトップ争い（30回目）
          // 決勝の自分のいるトップ争いで、僅差で首位が入れ替わった（31回目）
          'duel-take': () => pick('duel-take', AL.REACT_DUEL_TAKE, { lead: seatName(rows[0].id), chase: seatName(rows[1].id), gap: rows[0].points - rows[1].points }),
          duel: () => {
            const gap = rows[0].points - rows[1].points;
            return pick(gap ? 'duel' : 'duel-tie', gap ? AL.REACT_DUEL : AL.REACT_DUEL_TIE, { lead: seatName(rows[0].id), chase: seatName(rows[1].id), gap });
          },
          // 最後の問題でトップが入れ替わった決着は「逆転」と言う（「逃げ切りました」「最後まで崩れず」と言っていた。27回目）
          'final-end-me-reversal': () => pick('final-end-me-rev', AL.FINAL_END_ME_REVERSAL, { who: me, gap: rows[0].points - (rows[1]?.points ?? 0) }),
          'final-end-other-reversal': () => {
            // 30点を超える差では点差の数字を言わない（「124点及ばず3位」と言っていた。33回目）
            const gap = rows[0].points - rows[meRank - 1].points;
            return gap <= CLOSE_GAP
              ? pick('final-end-other-rev', AL.FINAL_END_OTHER_REVERSAL, { who: me, winner: seatName(leader), rank: meRank, gap })
              : pick('final-end-other-rev-far', AL.FINAL_END_OTHER_REVERSAL_FAR, { who: me, winner: seatName(leader), rank: meRank });
          },
          // 全問正解で優勝を逃した決着は、自分の全問正解から言う（50回目）
          'final-end-perfect-lost': () => pick('final-end-perfect-lost', AL.FINAL_END_PERFECT_LOST, { who: me, winner: seatName(leader), rank: meRank }),
          // 首位から最後の問題で落ちた（33回目）
          'final-end-lost-lead': () => pick('final-end-lost-lead', AL.FINAL_END_LOST_LEAD, { who: me, winner: seatName(leader), rank: meRank }),
          // 自分も正解したのに速さで首位を取られた・首位のまま正解して2位と競っている（33回目）
          'correct-me-overtaken': () => pick('correct-me-overtaken', AL.REACT_CORRECT_OVERTAKEN, { who: me, lead: seatName(leader), gap: rows[0].points - rows[meRank - 1].points }),
          'correct-me-top-close': () => pick('correct-me-top-close', AL.REACT_CORRECT_TOP_CLOSE, { who: me, chase: seatName(rows[1].id), gap: rows[0].points - rows[1].points }),
        }[reaction]();
        // 決勝の後半で、自分が単独のトップを奪ったら「大逆転！」
        const reversal = final && done + r.i + 1 >= count - 2 && leader === PLAYER && lastLeader !== PLAYER && rows[0].points > (rows[1]?.points ?? 0);
        lastLeader = leader;
        callout(seats, line);
        if (reversal && fx) {
          playSe('examReady');
          playSe('cheer');
          void slamWord('reversal', 1100);
        } else if (reaction === 'fast-me' && fx) {
          playSe('cheer');
          void slamWord('fastest', 900);
        }
        await wait(fx ? 900 : 250);
      },
    },
  });
  // 予選・決勝の始めの書き文字（続きから始めるときは出さない）
  if (!done) {
    playSe('gong');
    void wait(30).then(() => slamWord(final ? 'final' : 'prelim', 1300));
  }
  await out;
  seats.timers.forEach(clearTimeout);
  seats.el.remove();
  if (kind === 'prelim') prelimResult(t);
  else finish(t);
}

// ===== 予選の結果 =====
function standings(t: Tournament, kind: 'prelim' | 'final', cutAt = 0) {
  const rows = roundRows(t, kind);
  // 同点の決め方は、同じ点の人がいるときだけ出す（いつも出していて、説明が多すぎた）
  const tie = hasTie(rows) ? '<p class="a-tie">同点は、正解の数 → 答えた時間の合計で決めたよ</p>' : '';
  return `<ol class="a-standings">${rows.map((r, i) => {
    const me = r.id === PLAYER;
    const c = me ? null : contestant(r.id);
    return `<li class="${me ? 'me' : ''}${cutAt && i < cutAt ? ' pass' : ''}${cutAt && i === cutAt - 1 ? ' edge' : ''}" style="--i:${rows.length - 1 - i}">
      <span class="a-place">${i + 1}</span><img class="a-face" src="${asset(me ? PLAYER_SEAT : c!.face)}" alt="">
      <b>${esc(me ? playerName() : c!.name)}</b><span class="a-correct">${r.correct}問正解</span><span class="a-pts">${r.points}<small>点</small></span></li>`;
  }).join('')}</ol>${tie}`;
}

function prelimResult(t: Tournament) {
  const p = placing(t);
  const pass = p.finalist;
  // 正しく答えたこと（予選を全問正解・正解の数で決勝の人を上回った）を先に言う（31回目）
  const prelimRows = roundRows(t, 'prelim');
  const correct = t.player.slice(0, PRELIM_QUESTIONS).filter(m => m.correct).length;
  const scene = AL.prelimResultScene({
    pass, place: p.prelimPlace, correct, total: PRELIM_QUESTIONS,
    finalistMinCorrect: Math.min(...prelimRows.slice(0, FINALISTS).map(r => r.correct)),
  });
  const line = {
    'pass-perfect': () => pick('pass-perfect', AL.PRELIM_PASS_PERFECT), 'pass-edge': () => pick('pass-edge', AL.PRELIM_PASS_EDGE), pass: () => pick('pass', AL.PRELIM_PASS),
    'out-perfect': () => pick('out-perfect', AL.PRELIM_OUT_PERFECT), 'out-more': () => pick('out-more', AL.PRELIM_OUT_MORE, { n: correct }),
    'out-same': () => pick('out-same', AL.PRELIM_OUT_SAME, { n: correct }),
    'out-edge': () => pick('out-edge', AL.PRELIM_OUT_EDGE), out: () => pick('out', AL.PRELIM_OUT),
  }[scene]();
  playSe(pass ? 'examReady' : 'lose');
  render('arena-prelim', `
    ${bgPicture('prelim')}${shade()}
    ${stand(line[1], 'at-prelim')}
    <div class="m-center with-clerk a-result-wrap">
      <div class="window m-card a-result">
        <div class="a-result-scroll">
          ${wordImg(pass ? 'pass' : 'out', 'head')}
          ${standings(t, 'prelim', FINALISTS)}
        </div>
        <div class="a-result-foot"><div class="m-accept-buttons">${pass ? btn('final', '決勝へ！', 'big-button', 'data-focus') : btn('result', '結果へ', 'big-button', 'data-focus')}</div></div>
      </div>
    </div>
    ${call(line)}`, {
    final: () => void round(t, 'final'),
    result: () => finish(t),
  });
}

// ===== 結果 =====
function finish(t: Tournament) {
  const before = rec();
  const r = settle(before, t, Date.now());
  setRec(r.record);
  storeMatch(null);
  void syncRecord(save);
  result(t, r);
}

type Settled = ReturnType<typeof settle>;

/**
 * 自分の予選の点と決勝の点（決勝に出ていなければ決勝の点は無し）。順位は決勝の点だけで決まるので、結果と共有では決勝の点を主に出す
 * （予選＋決勝の合計を出していたころは、合計の低い人に負けたように見えた。26回目のプレイテスト）
 */
function pointsOf(t: Tournament): { prelim: number; final?: number } {
  const prelim = roundRows(t, 'prelim').find(x => x.id === PLAYER)!.points;
  if (!finalists(t).includes(PLAYER) || t.player.length <= PRELIM_QUESTIONS) return { prelim };
  return { prelim, final: roundRows(t, 'final').find(x => x.id === PLAYER)!.points };
}

function result(t: Tournament, r: Settled) {
  const L = LEAGUES[t.league];
  const champ = r.place === 1;
  const word: keyof typeof WORDS | null = champ ? 'champion' : r.place === 2 ? 'runnerup' : null;
  const lines: Line[] = [];
  const opening = AL.resultOpening(r.place, r.finalist);
  if (opening === 'champion') lines.push(pick('champion', AL.CHAMPION, { league: L.name }));
  else if (opening === 'second') {
    // 1位との点差の段階で言い分け、近ければ何点差かを言う（「わずかな差でした」だけで点差を言っていなかった。30回目）
    const rows = roundRows(t, 'final');
    const mine = rows.find(x => x.id === PLAYER)!;
    const gap = rows[0].points - mine.points;
    const tier = marginTier(gap);
    const list = { tie: AL.RUNNER_UP_TIE, neck: AL.RUNNER_UP_NECK, close: AL.RUNNER_UP_CLOSE, clear: AL.RUNNER_UP_FAR }[tier];
    lines.push(pick(`second-${tier}`, list, { gap, by: tieBreakBy(rows[0], mine) }));
  } else if (opening === 'rest') lines.push(pick('rest', AL.FINAL_REST, { place: r.place }));
  // 予選で落ちたときは、予選の結果の画面で慰めているので、ここでは結果を見せる言葉から始める
  else lines.push(pick('out-result', AL.PRELIM_OUT_RESULT));
  // 決勝で全問正解したのに優勝を逃したら、正しさを褒める（全問正解で2〜4位のとき、何も触れなかった。31回目）。全問正解で優勝したときも褒める（32回目）
  const perfect = t.player.length === PRELIM_QUESTIONS + FINAL_QUESTIONS && t.player.every(m => m.correct);
  if (perfect) lines.push(champ ? pick('perfect-win', AL.PERFECT_WIN) : pick('perfect-not-win', AL.PERFECT_NOT_WIN));
  else if (r.finalist && !champ && t.player.length > PRELIM_QUESTIONS) {
    // 決勝の正解の数が優勝した人と同じで、速さで負けたら、正しさを褒める（32回目）
    const rows = roundRows(t, 'final');
    const mine = rows.find(x => x.id === PLAYER)!;
    if (mine.correct > 0 && mine.correct === rows[0].correct) lines.push(pick('same-correct-lost', AL.SAME_CORRECT_LOST, { winner: seatName(rows[0].id), n: mine.correct }));
  }
  // 決勝の点が自己ベストを超えたら言う
  if (r.newBest) lines.push(pick('new-best', AL.NEW_BEST, { points: pointsOf(t).final ?? 0 }));
  if (r.defended) lines.push(pick('defended', AL.DEFENDED));
  if (r.lostChampion) lines.push(pick('lost-champ', AL.LOST_CHAMPION));
  if (r.rewore) lines.push(say(AL.REWORE, { title: TITLES[r.rewore].name }));
  if (r.promoted) lines.push(r.promoted === 'system' ? pick('promote-system', AL.PROMOTE_SYSTEM) : pick('promote', AL.PROMOTE, { league: LEAGUES[r.promoted].name }));
  if (r.demoted) lines.push(pick('demote', AL.DEMOTE, { league: LEAGUES[r.demoted].name }));
  // 知らせる称号：同じ組の精鋭・双璧・覇者は、いちばん上の1つだけ（下の称号も持ち物には入る）。珍しい札から
  const shown = showcase(notable(r.earned));
  for (const id of shown) {
    const title = TITLES[id].name;
    if (id === 'all-red') lines.push(pick('title-red', AL.NEW_TITLE_RED, { title }));
    else lines.push(TITLES[id].tier === 'rainbow' ? pick('title-rare', AL.NEW_TITLE_RARE, { title }) : pick('title', AL.NEW_TITLE, { title }));
  }
  if (champ) {
    playMusic('victory');
    playSe('rankup');
  } else if (r.finalist) playMusic('victory');
  else {
    stopMusic();
    playSe('lose');
  }
  const finalRows = r.finalist && t.player.length > PRELIM_QUESTIONS;
  const pts = pointsOf(t);
  const nextFee = entryFee(r.record, r.record.league);
  const can = canEnter(r.record, save.money);
  // 台詞が続くあいだは会話の窓に焦点を置く（Enter で会話を送るつもりが、次の大会の確かめの窓が開いた。50回目のプレイテスト）
  const talkFirst = lines.length > 1;
  render('arena-result', `
    ${bgPicture(r.finalist ? 'final' : 'prelim')}${shade()}
    ${champ && FX && !reducedMotion() ? confetti() : ''}
    ${stand(lines[0][1], 'at-result')}
    <div class="m-center with-clerk a-result-wrap">
      <div class="window m-card a-result final">
        <div class="a-result-scroll">
          <div class="a-result-hero">
          ${word ? wordImg(word, 'head') : `<h2 class="a-place-head">${r.place}位</h2>`}
          <p class="a-score">${emblem(t.league, 'tiny')}${L.name} ・ ${pts.final !== undefined ? `決勝 <b>${pts.final}</b>点` : `予選 <b>${pts.prelim}</b>点`}</p>
          ${/* 連覇・防衛成功は、共有の絵と同じ言葉で結果の画面にも出す（キララの台詞だけで、画面に出ていなかった。33回目） */ ''}
          ${featsOf(r).length ? `<p class="a-score-sub a-up a-feats">${featsOf(r).join(' ')}</p>` : ''}
          ${r.promoted ? `<p class="a-score-sub a-up">${emblem(r.promoted, 'tiny')}${LEAGUES[r.promoted].name}へ昇格！${wordImg('promote', 'inline')}</p>` : ''}
          ${r.demoted ? `<p class="a-score-sub a-down">${LEAGUES[r.demoted].name}へ降格</p>` : ''}
          ${/* 新しい称号は珍しい札から3枚まで（5枚並べると、スマホで点と表とボタンが流さないと見えなかった。残りは称号・記録で名乗れる） */ ''}
          ${shown.length ? `<div class="a-new-titles">${wordImg('title', 'small')}<div class="a-new-plates">${shown.slice(0, 3).map(id => `<button class="a-wear${rec().wearing === id ? ' on' : ''}" data-act="wear" data-title="${id}" title="名乗る">${plate(id)}<small>${rec().wearing === id ? '名乗っている' : ''}</small></button>`).join('')}</div><p class="a-wear-hint" data-more="${shown.length > 3 ? `ほか${shown.length - 3}個は「称号・記録」で` : ''}">押すと名乗れるよ${shown.length > 3 ? `（ほか${shown.length - 3}個は「称号・記録」で）` : ''}</p></div>` : ''}
          </div>
          <div class="a-result-body">
            <div class="a-result-left">
              ${standings(t, finalRows ? 'final' : 'prelim', finalRows ? 0 : FINALISTS)}
            </div>
            <div class="a-result-right">
              <p class="a-result-stats">${pts.final !== undefined ? `予選 ${pts.prelim}点 ・ ` : ''}${correctSummary(t)}</p>
            </div>
          </div>
        </div>
        <div class="a-result-foot">
          ${can ? '' : shortNote(nextFee, save.money)}
          <div class="m-accept-buttons">
            ${btn('share', '結果を共有', 'big-button sub a-share-btn')}
            ${btn('lobby', '闘技場へ', 'big-button sub')}
            ${btn('again', `${r.record.league === t.league ? 'もう一度' : `${LEAGUES[r.record.league].name}に挑戦`}（${gold(nextFee)}）`, 'big-button', `${talkFirst ? '' : 'data-focus'}${can ? '' : ' disabled'}`)}
          </div>
        </div>
      </div>
    </div>
    ${tapTalk(lines, talkFirst)}`, {
    share: () => void openShare(t, r),
    lobby: () => lobby(),
    again: () => (nextFee ? confirmPay(nextFee, enter) : enter()),
    // 名乗る：画面を描き直さずに札の印だけ替える（描き直すと、キララの台詞が最初からやり直しになっていた）
    wear: el => {
      const id = el.dataset.title as TitleId;
      setRec({ ...rec(), wearing: id });
      document.querySelectorAll<HTMLElement>('.a-wear').forEach(b => {
        const on = b.dataset.title === id;
        b.classList.toggle('on', on);
        b.querySelector('small')!.textContent = on ? '名乗っている' : '';
      });
      // 名乗ったあとは「押すと名乗れるよ」を消す（名乗ったあとも残っていた。32回目のプレイテスト）
      const hint = document.querySelector<HTMLElement>('.a-wear-hint');
      if (hint) {
        hint.textContent = hint.dataset.more ?? '';
        hint.hidden = !hint.textContent;
      }
    },
    talk: el => {
      // 台詞が2つ以上あるときは、押すたびに次へ
      const i = Number(el.dataset.i ?? 0) + 1;
      if (i >= lines.length) return;
      el.dataset.i = String(i);
      el.querySelector('p')!.innerHTML = lines[i][0];
      el.querySelector<HTMLImageElement>('img')!.src = asset(ANNOUNCER_FACES[lines[i][1]]);
      document.querySelector<HTMLImageElement>('.a-stand')!.src = asset(ANNOUNCER_STANDS[lines[i][1]]);
      el.querySelector('.a-talk-more')?.toggleAttribute('hidden', i >= lines.length - 1);
      // 最後の台詞まで送ったら、次の大会のボタンへ焦点を移す
      if (i >= lines.length - 1) (document.querySelector<HTMLElement>('[data-act="again"]:not(:disabled)') ?? document.querySelector<HTMLElement>('[data-act="lobby"]'))?.focus();
    },
  });
}

/** 台詞が続くときは、会話の窓を押すと次の台詞へ（▼ の印） */
const tapTalk = (lines: Line[], focus = false) => `
  <div class="m-bottom"><button class="window m-talk a-talk a-talk-btn" data-act="talk" data-i="0"${focus ? ' data-focus' : ''}><img class="m-goddess is-announcer" src="${asset(ANNOUNCER_FACES[lines[0][1]])}" alt="${ANNOUNCER}"><div class="m-talk-body"><b class="a-announcer-name">${AL.ANNOUNCER_ROLE} ${ANNOUNCER}</b><p>${lines[0][0]}</p></div>${lines.length > 1 ? '<span class="a-talk-more" aria-hidden="true">▼</span>' : ''}</button></div>`;

/** 紙吹雪（優勝のとき） */
function confetti() {
  const colors = ['#ffd24d', '#ff5a5a', '#5ab0ff', '#7cf09a', '#ffffff', '#ff8ae6'];
  return `<div class="a-confetti" aria-hidden="true">${Array.from({ length: 60 }, (_, i) =>
    `<i style="--x:${(i * 37) % 100}%;--d:${(i % 10) * 0.18}s;--r:${(i * 53) % 360}deg;--c:${colors[i % colors.length]};--s:${0.8 + (i % 5) * 0.15};--t:${2.6 + (i % 7) * 0.25}s"></i>`).join('')}</div>`;
}

// ===== 記録（称号の一覧・戦績） =====
/** 数を積み上げる称号の進み具合（「あと 3」と棒） */
const progressBar = (p?: [number, number]) => (p
  ? `<span class="a-progress"><span class="a-progress-bar"><i style="width:${Math.round((p[0] / p[1]) * 100)}%"></i></span><b>${p[0]} / ${p[1]}</b><span>あと ${p[1] - p[0]}</span></span>`
  : '');
/** 名乗る称号を変えて描き直す。一覧の流した位置はそのまま */
function redraw(change: () => void) {
  const top = document.querySelector('.a-records-body')?.scrollTop ?? 0;
  change();
  records();
  const body = document.querySelector('.a-records-body');
  if (body) body.scrollTop = top;
}

function records() {
  const r = rec();
  const owned = r.titles.length;
  render('arena-records', `
    ${bgPicture('prelim')}${shade()}
    <div class="m-topbar a-top">${backBtn('back', '闘技場へ')}</div>
    <div class="m-center a-records-wrap">
      <div class="window m-card a-records">
        <div class="m-accept-head">称号と記録</div>
        <div class="a-records-body">
          <section class="a-record-stats">
            <h3>戦績</h3>
            <dl class="m-dl">
              <dt>いまの組</dt><dd>${emblem(r.league, 'tiny')}${LEAGUES[r.league].name}</dd>
              <dt>最高の組</dt><dd>${emblem(r.best, 'tiny')}${LEAGUES[r.best].name}</dd>
              <dt>出た大会</dt><dd>${r.entries}回</dd>
              <dt>優勝</dt><dd>${r.wins}回</dd>
              <dt>準優勝</dt><dd>${r.runnerUps}回</dd>
              <dt>最長の連覇</dt><dd>${r.bestStreak}連覇${r.streak >= 2 ? `（いま${r.streak}連覇中）` : ''}</dd>
              <dt>決勝の最高点</dt><dd>${r.bestFinal ? `${r.bestFinal}点` : '<small class="a-note">決勝に進むと記録します</small>'}</dd>
              <dt>最速で正解した数</dt><dd>${r.fastest}問</dd>
            </dl>
            <p class="a-wearing">名乗る称号：${r.wearing ? plate(r.wearing, 'small') : 'なし'}${r.wearing ? btn('unwear', '外す', 'm-tool-btn') : ''}</p>
          </section>
          <section class="a-title-list">
            <h3>称号 <small>${owned} / ${TITLE_IDS.length}</small></h3>
            ${TITLE_GROUPS.map(g => `<h4>${g.label}</h4><div class="a-titles">${TITLE_IDS.filter(id => TITLES[id].group === g.group).map(id => {
              const t = TITLES[id];
              const has = r.titles.includes(id);
              // 一覧には札と進み具合だけを並べ、押すと条件と「名乗る」を出す（条件の文を全部並べると、スマホで縦に約5画面ぶんあった。2026-12-08）
              const row = (cls: string, face: string, more: string) =>
                `<div class="a-title-row ${cls}"><button class="a-title-pick" data-act="pick" aria-expanded="false">${face}</button><div class="a-title-more">${more}</div></div>`;
              if (!has && t.hidden) return row('unknown', '<span class="a-plate locked"><span>？？？</span></span>', '<small>条件はひみつ</small>');
              if (!has) return row('locked', `<span class="a-plate locked" style="--len: ${[...t.name].length}"><span>${esc(t.name)}</span></span>${progressBar(t.progress?.(r))}`, `<small>${esc(t.how)}</small>`);
              const on = r.wearing === id;
              return row(`has${on ? ' wearing' : ''}`, `${plate(id)}${on ? '<i class="a-wear-mark">名乗っている</i>' : ''}`,
                `<small>${esc(t.how)}</small>${on ? '' : btn('wear', '名乗る', 'm-tool-btn', `data-title="${id}"`)}`);
            }).join('')}</div>`).join('')}
          </section>
        </div>
      </div>
    </div>`, {
    back: () => lobby(),
    pick: el => {
      const row = el.closest<HTMLElement>('.a-title-row')!;
      const open = !row.classList.contains('open');
      document.querySelectorAll<HTMLElement>('.a-title-row.open').forEach(x => {
        x.classList.remove('open');
        x.querySelector('.a-title-pick')?.setAttribute('aria-expanded', 'false');
      });
      row.classList.toggle('open', open);
      el.setAttribute('aria-expanded', String(open));
    },
    wear: el => redraw(() => setRec({ ...rec(), wearing: el.dataset.title as TitleId })),
    unwear: () => redraw(() => setRec({ ...rec(), wearing: null })),
  });
}

// ===== ランキング（組ごとの決勝の最高点） =====
/** 出すのは上位10人まで。自分がその外なら、区切りの下に自分の行を本当の順位で足す（名簿と同じ） */
const RANKING_LIMIT = 10;
/** いま開いている組（一覧を取り直して描き直すとき、押したタブに戻さないように） */
let rankingLeague: LeagueId = 'unit';

function ranking(league: LeagueId) {
  rankingLeague = league;
  const r = rec();
  const me: Ranker = { name: playerName(), league: r.league, wearing: r.wearing, bestBy: r.bestBy, me: true };
  const view = topWithMe(rankingRows(league, boardRankers(), me), RANKING_LIMIT, x => x.ranker.me);
  const note = rankingNote(league, r);
  const row = ({ no, member: x }: (typeof view.top)[number]) => `
    <div class="a-rank-row${x.ranker.me ? ' me' : ''}">
      <span class="a-rank-no">${no}</span>
      <span class="a-rank-who">${x.ranker.wearing ? plate(x.ranker.wearing, 'tiny') : ''}<b>${esc(x.ranker.name)}${x.ranker.me ? '<small>（あなた）</small>' : ''}</b>${x.promoted ? `<i class="a-rank-up">${LEAGUES[x.ranker.league].name}へ昇格</i>` : ''}</span>
      <span class="a-rank-pts">${x.points}<small>点</small></span>
    </div>`;
  render('arena-ranking', `
    ${bgPicture('prelim')}${shade()}
    <div class="m-topbar a-top">${backBtn('back', '闘技場へ')}</div>
    <div class="m-center a-ranking-wrap">
      <div class="window m-card a-ranking">
        <div class="m-accept-head">ランキング</div>
        <div class="a-rank-tabs" role="tablist">${LEAGUE_IDS.map(l => `<button role="tab" data-act="tab" data-league="${l}" aria-selected="${l === league}"${l === league ? ' class="on"' : ''}>${emblem(l, 'tiny')}${LEAGUES[l].name}</button>`).join('')}</div>
        <p class="a-rank-what">決勝の最高点</p>
        <div class="a-rank-body">
          ${view.top.map(row).join('')}
          ${view.me ? `${view.gap ? '<div class="a-rank-gap" aria-hidden="true">⋮</div>' : ''}${row(view.me)}` : ''}
          ${note ? `<p class="a-rank-note">${note}</p>` : ''}
        </div>
      </div>
    </div>`, {
    back: () => lobby(),
    tab: el => ranking(el.dataset.league as LeagueId),
  });
  // 一覧が古ければ取り直し、変わったら描き直す（取れなければ、残っている一覧のまま）
  void refreshBoard().then(changed => changed && currentScreen === 'arena-ranking' && ranking(rankingLeague));
}

// ===== 共有（結果の絵を作って、SNS に出す） =====
function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

const GAME_NAME = 'クイズ異世界テスト無双';
/**
 * 共有の絵で「優勝！」の横に添える手柄：連覇と、最終防衛線の防衛（キララは「防衛成功！」と言うのに、共有に出なかった。27回目のプレイテスト）。
 * 共有の文は shareText で「2連覇・最終防衛線を防衛！」と書く。本物の転生者に勝った数は、絵では点の行の下に1行で出す
 */
const featsOf = (r: Settled): string[] => r.place === 1 ? [
  ...(r.record.streak >= 2 ? [`${r.record.streak}連覇！`] : []),
  ...(r.defended ? ['防衛成功！'] : []),
] : [];

/** 共有の文。例：「闘技場の総合組で優勝！（決勝 707点） 2連覇・最終防衛線を防衛！ 本物の転生者4人に勝利！ 称号【…】を手に入れた！」 */
const shareText = (t: Tournament, r: Settled) => {
  const L = LEAGUES[t.league].name;
  const head = r.place === 1 ? `闘技場の${L}で優勝！` : r.place === 2 ? `闘技場の${L}で準優勝！` : `闘技場の${L}で${r.place}位！`;
  const pts = pointsOf(t);
  const won = r.place === 1 ? [...(r.record.streak >= 2 ? [`${r.record.streak}連覇`] : []), ...(r.defended ? ['最終防衛線を防衛'] : [])] : [];
  const ghost = ghostFeat(t);
  // 全問正解は、勝っても負けても自慢になる（共有の文に入っていなかった。32回目）
  const perfect = t.player.length > 0 && t.player.every(m => m.correct) ? [`全${t.player.length}問正解`] : [];
  const feats = [...won, ...perfect];
  const featText = `${feats.length ? ` ${feats.join('・')}！` : ''}${ghost ? ` ${ghost}！` : ''}`;
  const shown = showcase(notable(r.earned));
  const titles = shown.length ? ` 称号${shown.map(id => `【${TITLES[id].name}】`).join('')}を手に入れた！` : '';
  return `${head}（${pts.final !== undefined ? `決勝 ${pts.final}点` : `予選 ${pts.prelim}点`}）${featText}${titles} #${GAME_NAME}`;
};

/** 結果の絵（1200×630）：台紙・組の紋章・順位・名前と称号・点 */
async function shareImage(t: Tournament, r: Settled): Promise<Blob | null> {
  const c = document.createElement('canvas');
  c.width = 1200;
  c.height = 630;
  const g = c.getContext('2d');
  if (!g) return null;
  const tiers = Object.keys(PLATES) as Tier[];
  const [frame, em, face, ...plateImgs] = await Promise.all([
    loadImage(asset(SHARE_FRAME)), loadImage(asset(`arena/${LEAGUES[t.league].emblem}`)),
    // 実況のキララは、上位なら万歳、それ以外はにっこり（7位で万歳はおかしいので）
    loadImage(asset(ANNOUNCER_STANDS[r.place <= 2 ? 'cheer' : 'smile'])),
    ...tiers.map(tier => loadImage(asset(PLATES[tier]))),
  ]);
  const plateOf = (id: TitleId) => plateImgs[tiers.indexOf(TITLES[id].tier)];
  g.fillStyle = '#3a0d12';
  g.fillRect(0, 0, 1200, 630);
  if (frame) g.drawImage(frame, 0, 0, 1200, 630);
  const font = (px: number) => `800 ${px}px "M PLUS Rounded 1c", sans-serif`;
  const outline = (text: string, x: number, y: number, px: number, fill: string, align: CanvasTextAlign = 'left') => {
    g.font = font(px);
    g.textAlign = align;
    g.lineJoin = 'round';
    g.lineWidth = px / 6;
    g.strokeStyle = '#2a0a0a';
    g.strokeText(text, x, y);
    g.fillStyle = fill;
    g.fillText(text, x, y);
  };
  /** 字の大きさを、幅 maxW に収まるまで下げる（minPx より小さくはしない）。決めた大きさを返す */
  const fit = (text: string, px: number, maxW: number, minPx = 18) => {
    let size = px;
    g.font = font(size);
    while (size > minPx && g.measureText(text).width > maxW) g.font = font(--size);
    return size;
  };
  // 台紙の内側の枠（およそ x 80〜1110、y 105〜545）に全部を収める。左が字の列（x 110〜820）、右に実況のキララ
  const LEFT = 110, TEXT_W = 710;
  if (face) {
    const h = 400;
    const w = (face.width / face.height) * h;
    g.drawImage(face, 1105 - w, 545 - h, w, h);
  }
  if (em) g.drawImage(em, LEFT, 125, 150, 150);
  // ゲームの名前は、台紙の上の赤いリボンの中に
  outline(GAME_NAME, 600, 66, 34, '#ffe9a8', 'center');
  const head = `ギルド闘技場 ${LEAGUES[t.league].name}`;
  outline(head, 280, 170, fit(head, 36, 540), '#fff');
  const placeText = r.place === 1 ? '優勝！' : r.place === 2 ? '準優勝！' : `${r.place}位`;
  const placePx = r.place <= 2 ? 92 : 80;
  outline(placeText, 280, 262, placePx, r.place === 1 ? '#ffd24d' : '#fff');
  // 優勝の手柄（N連覇・防衛成功）は「優勝！」の右に縦に積む（字の列の右端 x 820 までに収める）
  const feats = featsOf(r);
  if (feats.length) {
    g.font = font(placePx);
    const fx = 280 + g.measureText(placeText).width + 20;
    feats.forEach((f, i) => outline(f, fx, (feats.length === 1 ? 250 : 222 + i * 40), fit(f, 32, 820 - fx), '#ffe9a8'));
  }
  const pts = pointsOf(t);
  outline(`${pts.final !== undefined ? `決勝 ${pts.final}点` : `予選 ${pts.prelim}点`} ・ ${correctSummary(t)}`, 280, 316, 30, '#fff');
  // 本物の転生者に勝った数は、点の行の下に1行で（「優勝！」の横に3つ目として積むと、字が小さくなりすぎた。29回目）。
  // 出すときは、名前と名乗りの札を少し小さくして下へずらし、いちばん下の新しい称号の札が内枠の金の線（y 527 あたり）にかからないようにする
  // （名前と札を同じ大きさのまま24下げたら、名乗りの札と新しい称号が両方あるとき、下の札が金の線にかかった。30回目）
  const ghost = ghostFeat(t);
  if (ghost) outline(`${ghost}！`, 280, 347, fit(`${ghost}！`, 26, 820 - 280), '#ffe9a8');
  const nameY = ghost ? 394 : 374;
  outline(playerName(), LEFT, nameY, fit(playerName(), ghost ? 40 : 46, TEXT_W), '#fff');
  /** 称号の札を絵で描き、名前を札の中に収める */
  const drawPlate = (id: TitleId, x: number, y: number, w: number, h: number, px: number) => {
    const img = plateOf(id);
    if (img) g.drawImage(img, x, y, w, h);
    outline(TITLES[id].name, x + w / 2, y + h / 2 + px * 0.36, fit(TITLES[id].name, px, w * 0.7, 14), '#fff', 'center');
  };
  const worn = rec().wearing;
  const wornY = ghost ? 404 : 388, wornH = ghost ? 48 : 58;
  if (worn) drawPlate(worn, LEFT, wornY, wornH * 360 / 58, wornH, ghost ? 25 : 30);
  // 新しい称号：珍しい札から3枚まで横に並べ、それより多ければ「ほか N個」。同じ組の精鋭・双璧・覇者はいちばん上の1つだけ
  // （一覧の順で並べていたころは、虹の【最終防衛線】【神速】が「ほか N個」に隠れた。名乗っている札の下で、内枠の金の線にかからない高さに置く。26回目）
  // 名乗っている札と同じ称号は、新しい称号の列に重ねて出さない（同じ札が2回並んだ。32回目のプレイテスト）
  const fresh = showcase(notable(r.earned)).filter(id => id !== worn);
  if (fresh.length) {
    const y = worn ? wornY + wornH + 12 : ghost ? 410 : 396;
    outline('新しい称号', LEFT, y + 6, 22, '#ffe9a8');
    const shown = fresh.slice(0, 3);
    shown.forEach((id, i) => drawPlate(id, LEFT + i * 232, y + 14, 222, 38, 21));
    if (fresh.length > shown.length) outline(`ほか${fresh.length - shown.length}個`, LEFT + 3 * 232 - 8, y + 6, 22, '#ffe9a8', 'right');
  }
  return new Promise(resolve => c.toBlob(b => resolve(b), 'image/png'));
}

/** 共有の窓：結果の絵を見せ、端末の共有（絵つき）・X に投稿・絵を保存を選べる */
async function openShare(t: Tournament, r: Settled) {
  const blob = await shareImage(t, r);
  const text = shareText(t, r);
  const url = new URL(import.meta.env.BASE_URL, location.origin).href;
  const file = blob ? new File([blob], 'arena-result.png', { type: 'image/png' }) : null;
  const canFiles = !!file && !!navigator.canShare?.({ files: [file] });
  const src = blob ? URL.createObjectURL(blob) : '';
  const intent = `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
  const box = document.createElement('div');
  box.className = 'a-share';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', '結果を共有');
  box.innerHTML = `<div class="window m-card a-share-card">
    <div class="m-accept-head">結果を共有</div>
    ${src ? `<button class="a-share-zoom-btn" data-share="zoom" aria-label="結果の絵を大きく見る"><img class="a-share-img" src="${src}" alt="結果の絵"></button><p class="m-note a-share-hint">絵を押すと大きく見られるよ</p>` : ''}
    <p class="a-share-text">${esc(text)}</p>
    <div class="m-accept-buttons">
      ${canFiles ? '<button class="big-button" data-share="native">絵つきで共有</button>' : ''}
      <a class="big-button ${canFiles ? 'sub' : ''}" href="${intent}" target="_blank" rel="noopener noreferrer" data-share="x">Xに投稿</a>
      ${src ? `<a class="big-button sub" href="${src}" download="arena-result.png" data-share="save">絵を保存</a>` : ''}
      <button class="big-button sub" data-share="close">閉じる</button>
    </div>
    ${canFiles ? '' : '<p class="m-note">Xに投稿するときは、保存した絵を添えると結果が伝わりやすいよ</p>'}
  </div>`;
  const close = openModal(box, () => {
    if (src) setTimeout(() => URL.revokeObjectURL(src), 1000);
  });
  box.addEventListener('click', e => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-share]');
    if (!el && e.target === box) close();
    if (!el) return;
    playSe('select');
    if (el.dataset.share === 'close') close();
    if (el.dataset.share === 'zoom') zoomShare(src);
    if (el.dataset.share === 'native' && file) void navigator.share({ files: [file], text, url }).catch(() => {});
  });
  box.querySelector<HTMLElement>('[data-share]')?.focus();
}

/**
 * 共有の絵を大きく見る：スマホでは共有の窓の中の絵が幅 230px ほどで、称号の札の字が読めず、投稿する前に確かめられなかった（UI/UX の見直し、2026-12-08）。
 * 画面の幅の2倍（元の 1200px まで）で出し、左右に動かして見る。押すと戻る
 */
function zoomShare(src: string) {
  const box = document.createElement('div');
  box.className = 'a-zoom';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', '結果の絵');
  box.innerHTML = `<img src="${src}" alt="結果の絵"><p class="a-zoom-hint">押すと戻る</p>`;
  const close = openModal(box);
  box.addEventListener('click', close);
}

/** 開いている重ねた窓の閉じ方（あとに開いたものほど後ろ）。Esc は、いちばん上の窓だけを閉じる */
const modals: (() => void)[] = [];
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !modals.length) return;
  // ギルドへ戻る Esc（main.ts）まで届かないようにする（闘技場の確かめの窓で Esc を押すと、ギルドまで戻った。33回目）
  e.stopImmediatePropagation();
  e.preventDefault();
  modals.at(-1)!();
}, true);
/**
 * 窓を画面に重ねる。開いているあいだは後ろの画面を inert にして、押せず、Tab の焦点も入らないようにする（32・33回目のプレイテスト）。
 * 閉じる関数を返す（Esc でも閉じる）
 */
function openModal(box: HTMLElement, onClose?: () => void): () => void {
  const behind = [...screen.children].filter((el): el is HTMLElement => el instanceof HTMLElement && !el.inert);
  for (const el of behind) el.inert = true;
  screen.appendChild(box);
  const close = () => {
    const i = modals.indexOf(close);
    if (i < 0) return;
    modals.splice(i, 1);
    box.remove();
    for (const el of behind) el.inert = false;
    // 閉じた二度目の押しが、後ろの同じ場所のボタン（「闘技場へ」など）に当たらないようにする（44回目のプレイテスト）
    holdClicks();
    onClose?.();
  };
  modals.push(close);
  return close;
}

// ===== 確認用（開発中だけ、main.ts の #arena-… から呼ぶ） =====
export const arenaDebug = {
  lobby: () => lobby(),
  intro: () => tutorial(0),
  records: () => records(),
  ranking: (league: LeagueId = rec().league) => ranking(league),
  /** 大会を組んで、入場から。URL に ?q=問題のID を付けると、その問題を1問目に出す（画面の崩れの確認用） */
  match: (league: LeagueId = rec().league) => {
    const t = startTournament(league, 1234, {}, allow);
    const q = QUERY.get('q');
    if (q && questionOf(q)) t.questions = [q, ...t.questions.filter(id => id !== q)].slice(0, t.questions.length);
    entrance(t, 0);
  },
  /** 予選を答えたことにして、予選の結果から（pass：通過する答え方） */
  prelim: (pass = true) => {
    const t = startTournament(rec().league, 77, {}, allow);
    t.player = Array.from({ length: PRELIM_QUESTIONS }, () => (pass ? { correct: true, elapsed: 1 } : { correct: false, elapsed: 9 }));
    storeMatch(t);
    prelimResult(t);
  },
  /** 全部答えたことにして、結果から（優勝）。URL に ?ghosts=N を付けると、試しのゴーストを N人座らせる（共有の絵の確認用） */
  win: (league: LeagueId = rec().league) => {
    const n = Number(QUERY.get('ghosts') ?? 0);
    const ghost = (i: number): GhostData => ({ name: `試しの転生者${i + 1}`, rank: 'S', wearing: 'first-win', known: Array(PRELIM_QUESTIONS + FINAL_QUESTIONS).fill(0), stats: Object.fromEntries(Object.keys(GENRE_LABEL).map(g => [g, [0, 0]])) as GhostData['stats'], pace: {} });
    const t = seatGhosts(startTournament(league, 55, {}, allow), Array.from({ length: n }, (_, i) => ghost(i)));
    t.player = Array.from({ length: PRELIM_QUESTIONS + FINAL_QUESTIONS }, () => ({ correct: true, elapsed: 0.8 }));
    finish(t);
  },
};
