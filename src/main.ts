// 画面の流れ：タイトル → オープニング → チュートリアル → ギルドを中心にクエスト・昇格試験・ボス → エンディング
// 見出し・ボタン・数字の書体（M PLUS Rounded 1c の ExtraBold）。日本語は文字の範囲ごとに分かれていて、画面で使う字のぶんだけ読み込まれる
import '@fontsource/m-plus-rounded-1c/800.css';
import { BOSS_RULES, DEFAULT_CONFIG, VOWS, VOW_IDS, isExhausted, type VowId } from './battle';
import { runBattle, asset, esc, figureHtml, BATTLE_IMAGES, type BattleOptions, type BattleOutcome } from './battleView';
import { enemyArt, wantedArtId } from './enemyArt';
import { audioOn, audioPrefs, audioPrefsForQuery, battleMusic, cardSound, installAudioUnlock, playMusic, playSe, screenMusic, setAudioPrefs, stopMusic, toggleAudio } from './audio';
import { REGIONS, FINAL_BOSS, FINAL_PHASE2, DUNGEON_BG, DUNGEON_PLACE_BG, FINAL_BG, battleConfigFor, regionOf, type Quest, type Region } from './content';
import { ALL_QUESTIONS, askedLast, examLevelOk, finalOrder, freshOrder, mastery, pickQuestions, questPool, questionsFor, recentAnswered, shelfMastery } from './pool';
import { GLOSSARY } from './glossary';
import { withTerms } from './termTip';
import { syllabusPdf } from './syllabusPdf';
import { openToPlayer, runQuestions, unseenForms } from './forms';
import { FL_QUESTIONS } from './questions-fl';
import type { GenreId, QuizQuestion, ShelfId } from './questions';
import {
  RANKS,
  EXAM,
  runStages,
  routeMarks,
  EXAM_MIX,
  EXAM_POINTS,
  EXAM_BOSSES,
  examNeeds,
  examBossMarks,
  newSave,
  nextRank,
  canTakeExam,
  examUnlocked,
  applyBattle,
  applyFinal,
  MAX_HP,
  recordAnswers,
  countAnswers,
  applyExam,
  startRun,
  defeatEnemy,
  DROP_PITY,
  bankRun,
  healRun,
  snapshotRun,
  resumeRun,
  clearResume,
  type Run,
  finalUnlocked,
  tallyBattle,
  MAIN_REGIONS,
  examGenres,
  isCleared,
  regionCards,
  loadSave,
  storeSave,
  type KeyId,
  type Rank,
  type Save,
} from './progress';
import { CARDS, CARD_TOTAL, vowCard, collectionRate, earnCards, gotLine, gotMood, keptLine, lostLine, newCards, noteNewCards, ownedCards, type Card } from './cards';
import { regionOpen, regionHint, openShelves, shelfQuestions, specialsOpen, specialQuestions, winSpecial, MAP_PRICE, buyMap, dungeonOpen, INVITE_PRICE, buyInvite, arenaOpen, takeNews, type Special } from './unlock';
import {
  DUNGEON_FLOORS, DUNGEON_LORD, HEAL_REWARD, floorMoney, startDelve, winFloor, rewardOptions, takeReward, noteDepth, bankDelve,
  ROOMS, ROOM_IDS, RELICS, DEBT_HP, REST_HEAL, RETRY_HEAL, REGRESSION_HEAL, REGRESSION_DAMAGE, SHOP_ITEM_PRICE, SHOP_RELIC_PRICE, HAMMER_HP, LORD_REST,
  enterRoom, roomConfig, restBeforeLord, dungeonVowsOpen, lordMoney, relicChoices, gainRelic, noteAnswers, delveMaxHp, restHeal, retryResult, borrowDebt, debtMoney, delvePayout,
  ELITE_RELICS, chestRelic, keyQuestion, retryQuestion, PREPS, PREP_IDS, VOW_STAKE, gateCost, prepareDelve, doorsFor, noteClear, sellShopItem, SHOP_SELL_PRICE, RETRY_MISS_HEAL,
  enterTrap, hirePair, acceptReview, REVIEW_HP, outageResult, outageMoney, OUTAGE_HP, quarantine, FLAKY_SECONDS, chestTrap, regressionResult, buyShopItem, buyShopRelic, genreChoices, rewardMoney,
  type Delve, type Reward, type Room, type RelicId, type DungeonEvent, type PrepId,
} from './dungeon';
import { storeJourney, loadJourney, clearJourney, type Journey, type BattleSave } from './journey';
import { createTransition, fadeFor, fxSetting } from './transition';
import {
  ITEMS, ITEM_IDS, PACK, FIRST_AID_HP, SLOTS, SELL_PRICE, buyPack, buySlot, sellItems, slotPrice, useItem, fallWithInsurance,
  startArrange, autoArrange, moveCard, leftInTray, toSell, finishArrange, fillEmpty, type Arrange, type Spot, type Zone, type ItemId, type ItemTiming,
} from './items';
import { cluePrice, buyClue, clueText, clueProgress, cluePosted, onOwnBoard, postOwnClue, settleClues, clueLine, clueHuntLine, crowCard, buyCrowCard, offerOf } from './clues';
import { BOUNTY, VOW_BOUNTY, defeatBounty, ownWanted, payBounties, refillGuildWanted, type Hunt } from './wanted';
import { difficulty } from './difficulty';
import { BASICS_LINE, ROUTE_LINES, examClerkLine, tutorialPending, firstQuestConfig, heardRouteTalk, routeStand, routeTalkDue, seeNotes, unseenNotes } from './lessons';
import { COACH, HOWTO, coachDue, coachLearn, howtoOpen, type CoachId } from './coach';
import { CLERK_FACES, CLERK_STANDS, FACE_ICONS, GODDESS_STANDS, MARKS, MENU_ICONS, RANK_EMBLEMS, STAT_ICONS, UI_ART, type ClerkLine, type ClerkMood, type StatIcon } from './uiArt';
import { VOID_TALK, type GoddessLine, type Mood } from './goddess';
import { pickLine } from './lines';
import * as DL from './dungeonLines';
import * as QL from './questLines';
import { chooseGuildLine, RANK_UP, SPECIAL_ACCEPT } from './guildLines';
import { debugBosses, normalEnding, staffRoll, trueEnding, type EndingStep, type Picture, type Prevention } from './ending';
import { countAt, splitCount } from './countUp';
import { gold } from './gold';
import { DIGITS, DIGIT_COLORS, WORD_ART, digitArt } from './wordArt';
import { OTHERS, rosterRows, rosterTop, type Member, type RosterTab } from './roster';
import { boardOthers, defaultNet, fetchGhosts, meState, refreshBoard, setShare, syncRecord } from './online';
import { nameAllowed } from './shared/names';
import { HIDDEN_NAME } from './shared/record';
import { installArena, arenaEntry, arenaDebug, clearArenaMatch } from './arenaView';
import { arenaOf, LEAGUES } from './arena';
import { correctAnswer, isReportOpen, reportButton, wireReport } from './reportView';

// 枠の素材（角の飾りは左上の絵を反転して4隅に使う）
const UI_IMAGES = {
  '--img-parchment': 'ui_parchment.png',
  '--img-corner-tl': 'ui_corner.png',
  '--img-corner-tr': 'ui_corner_tr.png',
  '--img-corner-bl': 'ui_corner_bl.png',
  '--img-corner-br': 'ui_corner_br.png',
  '--img-wanted': 'wanted_paper.webp',
  '--img-ribbon-win': UI_ART.ribbonWin,
  '--img-ribbon-lose': UI_ART.ribbonLose,
  '--img-label-once': UI_ART.labelOnce,
  '--img-plank': UI_ART.plank,
  '--img-map-paper': UI_ART.mapPaper,
  '--img-quest-paper': UI_ART.questPaper,
};
// 変数の url() は、使う側の CSS ファイル（ビルド後は static/ の中）からの相対で読まれるので、ページを基準にした絶対の URL にして渡す
for (const [name, file] of Object.entries(UI_IMAGES)) document.documentElement.style.setProperty(name, `url("${new URL(asset(file), document.baseURI).href}")`);

const game = document.getElementById('game')!;
const screen = document.getElementById('screen')!;
/**
 * 戦闘の画面を出す・下げる。下げているあいだは戦場と下の窓を inert にする（ギルドや闘技場の下に見えないまま残り、
 * Tab と Enter で前の問題の「まちがいを報告」や出典の PDF が開いた。33回目のプレイテスト）
 */
function setInBattle(on: boolean) {
  game.classList.toggle('in-battle', on);
  for (const id of ['field', 'hud']) document.getElementById(id)!.inert = !on;
}

// ===== 状態 =====
let save: Save = loadSave() ?? newSave('');
/** 画面の上に出すお知らせ（道が開いた など）。次に画面を描いたときに出す */
const toasts: string[] = [];
/** カードのポップアップ：手に入れた・失った・保険で守った。次に画面を描いたあと、1枚ずつ順に出す */
/**
 * カードのポップアップ。picked は、連戦の途中で敵が落としたカード（持ち帰るまで自分のものではなく、倒れると失う）。
 * 結果画面の「拾ったカード N枚」と言葉をそろえて「拾った」と出す。正解・条件つきのカードは、その場で自分のものになるので「手に入れた」。
 * say は女神の台詞（無ければ、そのカードを手に入れた理由の台詞）。敵が落としたカードは何十回も拾うので、questLines.ts の QUEST_PICKED から選ぶ
 */
type CardPop = { card: Card; mode: 'got' | 'lost' | 'kept'; picked?: boolean; say?: GoddessLine };
/** 地域のバグが止まった・道が開いた などの大きな出来事。カードと同じ並びで、絵と見出しだけを出す */
type NewsPop = { news: string; image: string };
/** 昇格試験を受けられるようになった（とてもめでたいので、次のランクの紋章を大きく出して祝う）。points：届いた貢献度 */
/** bosses：条件にした本筋のボスの数。final：最後のルートコーズも条件（A→S） */
type ExamPop = { exam: Rank; points: number; bosses?: number; final?: boolean };
/** 地下迷宮で拾った道具のカード・手に入れた遺物。絵と名前と効き目を出す（拾ったことが台詞1行だけで、気づきにくかった） */
type ThingPop = { got: 'item'; id: ItemId; title: string } | { got: 'relic'; id: RelicId; title: string };
/** 踏破者の石碑の記録が塗りかわった（stone は新しい順位、was は前の順位。はじめて刻まれたなら無い） */
type StonePop = { stone: number; was?: number; record: string };
const cardPops: (CardPop | NewsPop | ExamPop | ThingPop | StonePop)[] = [];
/** 記録を書きかえて保存する。正解・条件つきのカードの条件を満たしていたら、ここでもらう */
const persist = (s: Save) => {
  const e = earnCards(s);
  for (const no of e.cards.filter(n => !s.cards.includes(n))) cardPops.push({ card: CARDS[no - 1], mode: 'got' });
  // 初めて手に入れたカードには、図鑑で見るまで NEW の印を付ける
  save = noteNewCards(save, e);
  storeSave(save);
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
  playMusic(screenMusic(id));
  void transition.run(fade, () => {
    setInBattle(false);
    screen.dataset.screen = id;
    screen.innerHTML = html;
    measureTalk();
    screen.querySelectorAll<HTMLElement>('[data-act]').forEach(el =>
      el.addEventListener('click', () => {
        const fn = handlers[el.dataset.act!];
        if (fn && !(el as HTMLButtonElement).disabled && !transition.busy) {
          playSe('select');
          fn(el);
        }
      }),
    );
    screen.querySelector<HTMLElement>('[data-focus]')?.focus({ preventScroll: true });
    onShown?.();
    showToasts();
  }).then(() => {
    if (!cardPops.length) return;
    // 出すまでの間に、後ろの画面のボタンを押して先へ進めないようにする
    screen.inert = true;
    setTimeout(() => void showCardPops(), CARD_POP_DELAY_MS);
  });
}

/**
 * 下の会話の窓の高さを測って --talk-h に入れる。縦に長い窓（.m-tall）は、会話の窓の上までに収め、入りきらなければ中を流す。
 * 会話の窓の高さは台詞の行数で変わるので、画面を出すたびに測る
 */
function measureTalk() {
  const talk = screen.querySelector<HTMLElement>(':scope > .m-bottom');
  const h = talk ? screen.getBoundingClientRect().bottom - talk.getBoundingClientRect().top : 0;
  screen.style.setProperty('--talk-h', `${Math.ceil(h)}px`);
}
addEventListener('resize', measureTalk);

/** たまったお知らせを、画面の上に順に出して消す */
function showToasts() {
  if (!toasts.length) return;
  let box = document.querySelector<HTMLElement>('.m-toasts');
  if (!box) {
    box = document.createElement('div');
    box.className = 'm-toasts';
    document.body.append(box);
  }
  for (const [i, html] of toasts.splice(0).entries()) {
    const t = document.createElement('div');
    t.className = 'm-toast';
    t.style.animationDelay = `${i * 0.35}s, ${4 + i * 0.35}s`;
    t.innerHTML = html;
    box.append(t);
    setTimeout(() => t.remove(), 4800 + i * 350);
  }
}

/** 戦いの結果と、その戦いで討伐した手配書 */
type Fought = BattleOutcome & { hunted: Hunt[] };

/** いちばん最後に戦った場所の背景（結果画面の後ろに出す） */
let lastBg = 'bg_field.png';

async function fight(o: BattleOptions): Promise<Fought> {
  let battle!: Promise<BattleOutcome>;
  lastBg = o.kind === 'exam' || o.kind === 'check' ? 'bg_guild.png' : o.bg ?? 'bg_field.png';
  const fade = fadeFor(currentScreen, 'battle');
  currentScreen = 'battle';
  playMusic(o.music ?? battleMusic(o.kind));
  // 持ち枠の道具のカードが手札になる（試験と適性検査では使えない）
  const hand = o.kind === 'exam' || o.kind === 'check' ? undefined : save.items;
  await transition.run(fade, () => {
    screen.innerHTML = '';
    setInBattle(true);
    // まだ出せない答え方の問題（ほかの地域の「2つ選べ」、草原の1周目の計算）は、どの戦いにも出さない
    const open = o.kind === 'check' ? o.questions : o.questions.filter(q => openToPlayer(save, q));
    battle = runBattle({
      ...o, questions: open.length ? open : o.questions, fx: FX, hand,
      // その場の案内：講座の窓の代わりに、仕組みが初めて出た場面で女神が指して教える（docs/teach_in_place.md）
      coach: { due: scene => coachDue(save, scene), learn: ids => persist(coachLearn(save, ids)) },
      formHints: unseenForms(save.seen, ALL_QUESTIONS), solved: id => !!save.seen[id]?.ok, missed: id => save.seen[id]?.ok === false, onUseItem: id => persist(useItem(save, id)),
    });
  });
  const out = await battle;
  if (o.kind === 'check') return { ...out, hunted: [] };
  // 手配書の問題に正解していたら賞金を払う（前にまちがえたかを見るので、答えを記録する前に）
  const paid = payBounties(save, out.answers);
  // 答えた問題を覚えておき、次からはまだ答えていない問題を先に出す。条件つきのカードのために戦いの記録も足す
  // 手がかりの手配書の問題に答えていたら外す（正解なら正解したことに、まちがえたら、はがされる）
  const s = recordAnswers(settleClues(paid.save, out.answers), out.answers);
  persist(tallyBattle(s, {
    kind: o.kind, won: out.won, hpLeft: out.state.playerHp, maxCombo: out.state.maxCombo,
    perfect: out.state.correctCount === out.state.answeredCount,
    hunts: paid.hunted.length, guildHunts: paid.hunted.filter(h => h.kind === 'guild').length,
  }));
  return { ...out, hunted: paid.hunted };
}

/** 賞金を受け取る */
const earn = (n: number) => persist({ ...save, money: save.money + n });

/** 戦闘に渡す問題：まだ答えていない問題 → 前回まちがえた問題 → 正解した問題の順 */
const fresh = (questions: QuizQuestion[]) => freshOrder(questions, save.seen);

// ===== 部品 =====
const btn = (act: string, label: string, cls = 'big-button', extra = '') => `<button class="${cls}" data-act="${act}" ${extra}>${label}</button>`;
/** ランクの紋章の絵（英字も絵の中に描いてある） */
const rankEmblem = (r: Rank, cls = '') => `<img class="m-rank-emblem ${cls}" src="${asset(RANK_EMBLEMS[r])}" alt="${r}">`;
/** ランクの札：紋章の横に「ランク」の字を添える */
const rankBadge = (r: Rank, size = '') => `<span class="m-rank ${size}">${rankEmblem(r)}<span class="m-rank-word">ランク</span></span>`;
/** 会話の窓の顔のアイコン。受付は、枠の中に敷く色を女神と変える */
const face = (who: keyof typeof FACE_ICONS) =>
  `<img class="m-goddess${who === 'clerk' ? ' is-clerk' : who === 'merchant' ? ' is-merchant' : ''}" src="${asset(FACE_ICONS[who])}" alt="${who === 'clerk' ? '受付' : who === 'merchant' ? '行商人' : '女神'}">`;
/** 女神：話の節目（転生・ボス・エンディング・戦いの感想）。台詞ごとに表情（顔のアイコン）を変える */
const talk = (text: string, mood: Mood = 'smile') => `
  <div class="m-bottom"><div class="window m-talk">${face(mood)}<div class="m-talk-body"><b>女神</b><p>${text}</p></div></div></div>`;
/**
 * 女神の全身の立ち絵（白い空間・はじめての連戦の決まり）。表情（ポーズごと描き分けた絵）が変わるときは、
 * 前の絵（prev）を消しながら新しい絵を重ねて出す（クロスフェード）。mood が無いときは、前の絵を消すだけ。
 * enter：はじめて出すときの動き（rush：飛び込んでくる・fade-in：ふわっと出る）
 */
const goddessStand = (mood: Mood | undefined, prev?: Mood, enter = '') => {
  const fade = FX && prev && prev !== mood;
  return (fade ? `<img class="m-goddess-big fade-out" src="${asset(GODDESS_STANDS[prev])}" alt="">` : '')
    + (mood ? `<img class="m-goddess-big${enter ? ` ${enter}` : fade ? ' fade-in' : ''}" src="${asset(GODDESS_STANDS[mood])}" alt="女神">` : '');
};
/** 受付：ギルドの仕組み（登録・ランク・依頼・昇格試験）。台詞ごとに表情（顔のアイコン）を変える */
const clerk = (text: string, extra = '', mood: ClerkMood = 'smile') => `
  <div class="m-bottom">${extra}<div class="window m-talk"><img class="m-goddess is-clerk" src="${asset(CLERK_FACES[mood])}" alt="受付"><div class="m-talk-body"><b class="m-clerk">受付 ミーナ</b><p>${text}</p></div></div></div>`;
/** 受付の台詞：文字だけの台詞は、ふだんの笑顔 */
const clerkSay = (line: string | ClerkLine): ClerkLine => (typeof line === 'string' ? [line, 'smile'] : line);
/** 地下迷宮の行商人：横持ちでは立ち絵（merchant_stand.webp）を出し、縦持ちでは立ち絵をやめて会話の窓の顔のアイコンで出す */
const merchant = (text: string) => `
  <div class="m-bottom"><div class="window m-talk">${face('merchant')}<div class="m-talk-body"><b class="m-merchant">行商人 ベンダ</b><p>${esc(text)}</p></div></div></div>`;
/** 情報屋：お金を受け取って、カードの手がかりを教える。立ち絵（informant_stand.webp）と一緒に出すので、会話の窓に顔は入れない */
const informant = (text: string) => `
  <div class="m-bottom"><div class="window m-talk"><div class="m-talk-body"><b class="m-informant">情報屋 クロウ</b><p>${esc(text)}</p></div></div></div>`;
/** 受付の全身の立ち絵。足元は会話ウィンドウの裏に隠す（背景のすぐ後に置き、手前の窓より奥に描く） */
const clerkStand = (cls = '', mood: ClerkMood = 'smile') => `<img class="m-clerk-stand ${cls}" src="${asset(CLERK_STANDS[mood])}" alt="">`;
/** メッセージだけの画面：画面のどこを押しても次へ進む（全体を覆う透明なボタン。右下の ▼ が合図） */
const tapNext = () => `<button class="m-tap-next" data-act="next" data-focus aria-label="次へ"><span class="m-next-mark" aria-hidden="true">▼</span></button>`;
/** 左上の戻るボタン。スマホの縦持ちでは ◀ だけの四角いボタンにする（行き先は aria-label で読み上げる） */
const backBtn = (act: string, label: string) => `<button class="m-back" data-act="${act}" aria-label="${label}"><span aria-hidden="true">◀</span><span class="m-back-label">${label}</span></button>`;
const stars = (n: number) => '★'.repeat(n) + '<span class="off">' + '☆'.repeat(4 - n) + '</span>';
const dimBg = (img = 'bg_field.png') => `<img class="m-bg dim" src="${asset(img)}" alt=""><div class="m-shade"></div>`;
/** 真ん中に置く窓。with-clerk は受付の立ち絵の分だけ右に寄せる */
const center = (html: string, cls = '') => `<div class="m-center ${cls}">${html}</div>`;
/** HPの棒。3割を切ると赤くする */
const hpGauge = (hp: number) =>
  `<div class="m-hp${hp <= MAX_HP * 0.3 ? ' low' : ''}"><span>HP</span><div class="bar"><div class="bar-fill" style="width:${(hp / MAX_HP) * 100}%"></div></div><b>${hp} / ${MAX_HP}</b></div>`;
const pick = <T>(items: T[]) => items[Math.floor(Math.random() * items.length)];
const playerName = () => save.name || '名無しの転生者';
const nameOf = () => esc(playerName());
/** 名札・ギルドカードの名前。--n は字数（長い名前を1行に収めるよう、CSS で字を縮めるのに使う） */
const nameplate = () => `<div class="m-plate-name" style="--n: ${[...playerName()].length}">${nameOf()}</div>`;

/** 昇格試験まで足りないものを短く：「あと 660・ボス あと1体」（HTML）。1つずつは途中で折らず、狭いときは「・」のあとで折る。そろっていれば空 */
function examShort(s: Save): string {
  const n = examNeeds(s);
  if (!n) return '';
  const parts = [
    ...(n.points ? [`あと ${n.points.toLocaleString()}`] : []),
    ...(n.bosses ? [`ボス あと${n.bosses}体`] : []),
    ...(n.final ? ['最後のルートコーズ'] : []),
  ];
  return parts.map((p, i) => `<span class="m-need">${p}${i < parts.length - 1 ? '・' : ''}</span>`).join('');
}

/** まだボスを倒していない、開いている本筋の地域のボス（「火の山の鍛冶場と歯車の町のボス」。残りの数より地域が多ければ「…のうち、1か所のボス」） */
function bossesToBeat(s: Save): string {
  const n = examNeeds(s);
  if (!n?.bosses) return '';
  const left = REGIONS.filter(r => MAIN_REGIONS.includes(r.genre) && !s.bosses.includes(r.genre) && regionOpen(s, r.genre)).map(r => r.place);
  // 残りのボスの数より行ける地域が多いときは「AとBとCのうち、2か所のボス」。「AかBかC」だと1体で済むように読めた（28回目）
  if (!left.length) return 'ボス';
  return n.bosses < left.length ? `${left.join('と')}のうち、${n.bosses}か所のボス` : `${left.join('と')}のボス`;
}

/**
 * 名札のバーの右に並べる、昇格試験の条件のボスの王冠。倒したぶんは金、残りは灰色。A→S は最後のルートコーズの印を足す。
 * バーは貢献度だけで伸びるので、ボスが足りないのにバーが満タンで「届いた」ように見えないよう、ボスの条件を横に並べる（20回目のプレイテスト）
 */
function bossCrowns(s: Save): string {
  const m = examBossMarks(s);
  if (!m) return '';
  const crowns = Array.from({ length: m.total }, (_, i) => `<span class="m-crown${i < m.beaten ? ' got' : ''}">${mark('crown')}</span>`).join('');
  const final = m.final === undefined ? '' : `<span class="m-crown final${m.final ? ' got' : ''}">${mark('crown')}</span>`;
  return `<span class="m-crowns" role="img" aria-label="条件のボス ${m.total}体のうち ${m.beaten}体を倒した${m.final === undefined ? '' : m.final ? '・最後のルートコーズを倒した' : '・最後のルートコーズはまだ'}">${crowns}${final}</span>`;
}

function playerPlate(s: Save) {
  const next = nextRank(s.rank);
  const need = EXAM_POINTS[s.rank];
  const note = !next || need === null
    ? '最高ランクに到達！'
    : canTakeExam(s)
    ? `${next}ランクの昇格試験を受けられる！`
    : `${next}ランクの昇格試験まで ${examShort(s)}`;
  return `
  <div class="window m-plate">
    ${soundBtn()}
    ${nameplate()}
    <div class="m-plate-rank">${rankBadge(s.rank)}<button class="m-plate-open" data-act="card"><img src="${asset(MENU_ICONS.card)}" alt="">ギルドカード<span aria-hidden="true">›</span></button></div>
    <div class="m-points">貢献度 <b>${s.points.toLocaleString()}</b><span class="m-money">${coin()}<b>${gold(s.money)}</b></span></div>
    <div class="m-next"><div class="m-next-row"><div class="bar"><div class="bar-fill m-next-fill" style="width:${need ? Math.min(s.points / need, 1) * 100 : 100}%"></div></div>${bossCrowns(s)}</div>
    <small>${note}</small></div>
  </div>`;
}

/** 賞金の額の前に置く金貨 */
const coin = () => `<img class="m-coin" src="${asset(UI_ART.coin)}" alt="">`;
/** 文の横に置く小さな記号（鍵・王冠など）。字だけで意味が通らない所には alt で読み上げる言葉を付ける */
const mark = (name: keyof typeof MARKS, alt = '') => `<img class="m-mark" src="${asset(MARKS[name])}" alt="${alt}">`;

// ===== 1 タイトル =====
function title() {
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
    </div>
    ${soundBtn()}
    ${DEBUG ? `<div class="m-debug"><b>デバッグ</b>${btn('dbgEnding', 'エンディング', 'm-debug-btn')}${btn('dbgTrue', '真のエンディング', 'm-debug-btn')}</div>` : ''}`, {
    // 確かめるために見る（記録は変えず、終わったらタイトルへ戻る）
    dbgEnding: () => showEnding(true),
    dbgTrue: () => showTrueEnding(true),
    // 連戦の途中で読み込み直したり閉じたりしていたら、ギルドではなく、その連戦の続きへ
    cont: () => {
      const j = loadJourney();
      if (j) resumeJourney(j);
      else if (tutorialPending(save)) license();
      else guild();
    },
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
      clearJourney();
      clearArenaMatch();
      prologue();
    },
  });
}

// ===== 2〜4 オープニング（不幸な死 → 白い空間で女神が謝り、世界とお願いを話す → 到着） =====
/** オープニングの話を飛ばして、町に着いたところへ進むボタン（右上） */
const skipBtn = () => `<button class="m-skip" data-act="skip">スキップ</button>`;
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

function voidTalk(i = 0) {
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
function license(i = 0) {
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
function basics() {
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

// ===== 8 ギルド =====
function guildLine(): ClerkLine {
  const next = nextRank(save.rank);
  const needs = examNeeds(save);
  // いまの知らせ：昇格の条件がそろった・貢献度は届いてボスが残っている・最後のボスが現れた。key が変われば新しい知らせ
  const state: { key: string; line: ClerkLine } | undefined =
    canTakeExam(save) && next ? { key: `exam:${next}`, line: [`昇格の条件がそろいましたね。${next}ランクの昇格試験を受けられますよ。`, 'joy'] }
    : next && needs && !needs.points && needs.bosses ? { key: `bosses:${next}:${needs.bosses}`, line: [`貢献度は届いていますね。あとは${bossesToBeat(save)}を倒せば、${next}ランクの昇格試験を受けられますよ。`, 'smile'] }
    : next && needs && !needs.points && needs.final ? { key: `final-need:${next}`, line: [`貢献度は届いていますね。あとは最後のルートコーズを倒せば、${next}ランクの昇格試験を受けられますよ。`, 'smile'] }
    : !save.finalDefeated && finalUnlocked(save) ? { key: 'final-open', line: ['世界の中心に、最後のルートコーズが現れました。地図から向かえます。どうか、ご無事で。', 'worry'] }
    : undefined;
  const told = save.notified.filter(n => n.startsWith('note:guild:')).map(n => n.slice('note:guild:'.length));
  const { line, tell } = chooseGuildLine({
    state, told, rng: Math.random,
    library: !save.stats.terms.answered && save.clearedQuests.length > 0,
    hero: save.finalDefeated,
    complete: save.trueEnding,
    pick: list => pickLine(save.trueEnding ? 'guild.complete' : save.finalDefeated ? 'guild.hero' : 'guild.idle', list),
  });
  if (tell) persist(seeNotes(save, [`guild:${tell}`]));
  return line;
}

/** ギルドのメニューのボタン：行き先の絵・名前・いまの数（あるものだけ） */
const menuBtn = (act: keyof typeof MENU_ICONS, label: string, info = '', cls = '', attrs = '') =>
  `<button class="m-menu-btn${cls ? ` ${cls}` : ''}" data-act="${act}"${attrs ? ` ${attrs}` : ''}><img class="m-menu-icon" src="${asset(MENU_ICONS[act])}" alt=""><span>${label}</span>${info ? `<small>${info}</small>` : ''}</button>`;

/** calm：メニューに先にフォーカスを当てない（エンディングのあと。会話を送る勢いの Enter で「クエストへ」から地図の「挑む」まで進んでいた。36回目のプレイテスト） */
function guild(said?: string | ClerkLine, calm = false) {
  // 全部そろったら、真のエンディングへ（一度だけ）
  if (!save.trueEnding && collectionRate(save).owned >= CARD_TOTAL) return showTrueEnding();
  // ギルドの手配書は、討伐されて減った分をギルドに来るたびに貼り直す
  persist(refillGuildWanted(save));
  // 新しく開いた地域・特別依頼・地下迷宮を知らせる（受付のひと言と、画面の上のお知らせ）
  const { save: told, news } = takeNews(save);
  persist(told);
  // 記録の置き場へ：名簿・石碑・闘技場に出る値が変わっていれば送り、名簿の一覧が古ければ取り直す（どちらも待たない）
  void syncRecord(save);
  void refreshBoard();
  for (const n of news) toasts.push(`<b>${n.text}</b>`);
  const special = specialsOpen(save).find(x => news.some(n => n.id === `special:${x.key}`));
  const [text, mood] = clerkSay(said ?? (special ? special.line : news.length ? [`${news[0].text.replace(/が開いた！$/, 'が開きました').replace(/が増えた！$/, 'が増えました')}よ。地図で確かめてみてくださいね。`, 'joy'] : guildLine()));
  const next = nextRank(save.rank);
  const specials = specialsOpen(save).length;
  render('guild', `
    <img class="m-bg" src="${asset('bg_guild.png')}" alt="">
    ${clerkStand('at-guild', mood)}
    <div class="m-guild">
      ${playerPlate(save)}
      <div class="m-menu">
        ${canTakeExam(save) && next ? menuBtn('exam', `${next}ランク昇格試験`, '', 'exam') : ''}
        ${menuBtn('map', 'クエストへ', '', 'main', calm ? '' : 'data-focus')}
        ${menuBtn('book', 'コレクションブック', `集めたカード ${collectionRate(save).owned} / ${CARD_TOTAL}`, save.unseenCards.length ? 'book has-new' : 'book')}
        ${menuBtn('wanted', '掲示板', specials ? `特別依頼 ${specials}件` : `指名手配 ${save.guildWanted.length + ownPosters().length}件`, specials ? 'hot' : '')}
        ${menuBtn('review', '見直し', `最近の${REVIEW_COUNT}問`)}
        ${menuBtn('shop', '交換所')}
        ${menuBtn('items', '持ち物', `カード ${save.items.length} / ${save.slots}`)}
        ${menuBtn('roster', 'ギルド名簿', '', arenaOpen(save) ? '' : 'wide')}
        ${/* 闘技場は、交換所で招待状を買うと出る（2026-12-08。最後のルートコーズを倒したあとだけだった） */ ''}
        ${arenaOpen(save) ? menuBtn('arena', 'ギルド闘技場', arenaOf(save).entries ? LEAGUES[arenaOf(save).league].name : 'NEW!', 'arena') : ''}
      </div>
    </div>
    ${/* 遊び方の本は何度も見返すものではないので、メニューには並べず、受付の会話の窓の右上の隅に小さく置く */ ''}
    ${clerk(text, howtoOpen(save).length ? `<button class="m-howto-open" data-act="howto"><img src="${asset(MENU_ICONS.howto)}" alt="">遊び方</button>` : '', mood)}`, {
    exam: examConfirm,
    map: () => worldMap(),
    roster: () => roster(),
    book: () => {
      playSe('book');
      book();
    },
    card: () => card(),
    wanted: () => wantedBoard(),
    review: () => openReview(recentAnswered(save.seen, REVIEW_COUNT), `最近答えた問題（${REVIEW_COUNT}問まで）`),
    shop: () => shop(),
    items: () => itemsView(),
    arena: () => arenaEntry(),
    howto: () => howtoBook(),
  });
}

/**
 * 遊び方の本：その場の案内で教えたことを、画面の絵（案内の画面をそのまま撮ったもの）＋2行で見返す。
 * 案内を済ませたページから開く（docs/teach_in_place.md。絵は scripts/capture-howto.mjs で撮る）
 */
function howtoBook() {
  const open = howtoOpen(save);
  const page = (p: (typeof HOWTO)[number]) => open.includes(p.id)
    ? `<section class="m-howto-page"><h3>${p.title}</h3><button class="m-howto-shot" data-act="zoom" data-src="${asset(p.image)}" aria-label="${p.title}の画面を大きく見る"><img src="${asset(p.image)}" alt="" loading="lazy"></button><ul>${p.lines.map(l => `<li>${l}</li>`).join('')}</ul></section>`
    : '<section class="m-howto-page locked"><h3>？？？</h3></section>';
  render('howto', `
    ${dimBg('bg_guild.png')}
    <div class="m-topbar">${backBtn('back', 'ギルドへ戻る')}<div class="m-heading">遊び方</div></div>
    <div class="window m-list m-howto-book">${HOWTO.map(page).join('')}</div>`, {
    back: () => guild(),
    // 絵は小さく並べ、押すと画面いっぱいに大きく見る（押すと戻る）
    zoom: el => {
      const z = document.createElement('div');
      z.className = 'm-howto-zoom';
      z.innerHTML = `<img src="${el.dataset.src}" alt="">`;
      z.addEventListener('click', () => z.remove());
      screen.appendChild(z);
    },
  });
}

// ===== 闘技場（src/arenaView.ts）。大会の問題は戦闘の画面で出し、答えは記録に残す（習得率・まだ答えていない問題を先に出す順に使う） =====
installArena({
  render: (id, html, handlers = {}, onShown) => render(id, html, handlers, onShown),
  save: () => save,
  persist: s => persist(s),
  toGuild: () => guild(),
  fx: () => FX,
  allow: q => openToPlayer(save, q),
  ghosts: (league, questions, seed) => fetchGhosts(league, questions, seed),
  sync: () => void syncRecord(save),
  online: () => !!defaultNet().api,
  screen: () => currentScreen,
  fight: async o => {
    let battle!: Promise<BattleOutcome>;
    const fade = fadeFor(currentScreen, 'battle');
    currentScreen = 'battle';
    playMusic(o.music ?? battleMusic(o.kind));
    await transition.run(fade, () => {
      screen.innerHTML = '';
      setInBattle(true);
      battle = runBattle({ ...o, fx: FX, formHints: unseenForms(save.seen, ALL_QUESTIONS) });
    });
    const out = await battle;
    persist(countAnswers(recordAnswers(save, out.answers), out.answers));
    return out;
  },
});

// ===== 見直し（答えた問題と解説を読み返す窓） =====
/** ギルドの見直しで並べる数。全部の問題を並べると答えの一覧を読むだけになり、クイズで思い出す手間が無くなるので、最近の分だけにする */
const REVIEW_COUNT = 30;

/**
 * 答えた問題と解説を、いまの画面の上に重ねて読み返す（ギルド・結果の画面から開く。閉じると元の画面に戻る）。
 * 問題文と解説の用語には点線を引く（答えたあとなので、どの用語の意味も出してよい）。
 * 答えたときの正誤は ✓／✗ で出す（○×の問題の正解の ○・× と取りちがえないように）
 */
function openReview(items: { question: QuizQuestion; ok: boolean }[], heading: string) {
  const rows = items.map(({ question: q, ok }) => {
    const url = syllabusPdf(q.source);
    const source = url ? `<a href="${url}" target="_blank" rel="noopener noreferrer">${esc(q.source)}</a>` : esc(q.source);
    return `<details class="m-review-item ${ok ? 'ok' : 'ng'}">
      <summary><span class="m-review-mark" role="img" aria-label="${ok ? '正解' : '不正解'}">${ok ? '✓' : '✗'}</span><span class="m-review-q">${withTerms(q.text, GLOSSARY)}</span></summary>
      <div class="m-review-body">
        ${q.figure ? figureHtml(q.figure) : ''}
        <div class="m-review-answer"><b>正解</b>${correctAnswer(q)}</div>
        <p class="m-review-explain">${withTerms(q.explain, GLOSSARY)}</p>
        <p class="m-review-source">出典：${source}${reportButton(q.id)}</p>
      </div>
    </details>`;
  });
  const back = document.activeElement as HTMLElement | null;
  const wrap = document.createElement('div');
  wrap.className = 'm-confirm m-review-wrap';
  wrap.innerHTML = `<div class="window m-card m-review" role="dialog" aria-modal="true" aria-label="見直し">
    <h2>見直し</h2>
    <p class="m-note">${esc(heading)}</p>
    <div class="m-review-list">${rows.length ? rows.join('') : '<p class="m-note">まだ答えた問題が無い。</p>'}</div>
    <div class="m-accept-buttons">${btn('close', '閉じる', 'big-button sub')}</div>
  </div>`;
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && !document.querySelector('.term.open') && !isReportOpen()) close();
  };
  const close = () => {
    wrap.remove();
    removeEventListener('keydown', onKey, true);
    back?.focus({ preventScroll: true });
  };
  wrap.querySelector('[data-act="close"]')!.addEventListener('click', () => {
    playSe('select');
    close();
  });
  // 吹き出しが開いていたら、Esc は吹き出しだけ閉じる（termTip.ts が吹き出しを閉じるより先に見るよう、捕捉の段で聞く）
  addEventListener('keydown', onKey, true);
  wireReport(wrap, id => items.find(i => i.question.id === id)?.question);
  screen.appendChild(wrap);
  wrap.querySelector<HTMLElement>('[data-act="close"]')!.focus({ preventScroll: true });
}

// ===== 9 世界地図 =====
type MapPin = GenreId | 'final' | 'dungeon';
let mapSelected: MapPin = 'basic';
/** 地下迷宮の、世界地図の上の位置（%） */
const DUNGEON_PIN = { x: 36, y: 47 };
/** 言の葉の書庫（地図の絵に描いていないので、建物の絵を重ねる） */
const LIBRARY = regionOf('terms');
/** 書庫の棚（世界地図の並び） */
const SHELF_IDS: ShelfId[] = ['basic', 'mgmt', 'design', 'tech', 'auto', 'agile', 'ai', 'domain'];
const LEVEL_CLASS: Record<Region['level'], string> = { 入門: 'easy', 中級: 'mid', 上級: 'hard', 用語: 'word' };
const LEVEL_NOTE: Record<Region['level'], string> = {
  入門: '入門（まずはここ）',
  中級: '中級（専門分野）',
  上級: '上級（応用編）',
  用語: '用語（入門と同じ強さ。いつでも挑める）',
};

function worldMap(selected: MapPin = mapSelected) {
  mapSelected = selected;
  const bossState = (r: Region) => (save.bosses.includes(r.genre) ? 'cleared' : 'locked');
  const finalOpen = finalUnlocked(save);
  const mainBeaten = MAIN_REGIONS.filter(g => save.bosses.includes(g)).length;
  // 最後のルートコーズを開くのに、まだボスを倒していない地域（地図の札と下の窓で、どこを倒せばいいか名前で出す。
  // 「6地域のボスを倒すと開く」だけでは、上の「ボス撃破 7 / 9」と数が合わず、どの6地域か分からなかった。36回目のプレイテスト）
  const finalLeft = REGIONS.filter(r => MAIN_REGIONS.includes(r.genre) && !save.bosses.includes(r.genre)).map(r => r.place);
  const r = selected === 'final' || selected === 'dungeon' ? undefined : regionOf(selected);
  const open = r ? regionOpen(save, r.genre) : true;
  const cards = (reg: Region) => regionCards(save, reg.genre);
  const dOpen = dungeonOpen(save);
  // 閉じた地域も霧をかけて見せ、開き方の手がかりを出す
  // 最後のルートコーズを倒したあとは、まだボスを倒していない地域（たいていは言の葉の書庫）の札を光らせて「ボスまだ」と出す。
  // 上の「ボス撃破 8 / 9」の残り1体がどこか、地図で分からなかったため（36・37回目のプレイテスト）
  const remain = (g: Region) => save.finalDefeated && bossState(g) !== 'cleared';
  const pin = (g: Region) => regionOpen(save, g.genre)
    ? `<button class="m-pin ${bossState(g)}${remain(g) ? ' remain' : ''}${g.genre === selected ? ' selected' : ''}" style="left:${g.x}%;top:${g.y}%" data-act="pin" data-genre="${g.genre}">
        <span class="m-pin-genre"><i class="m-lv lv-${LEVEL_CLASS[g.level]}">${g.level}</i>${g.genre === 'terms' ? g.place : g.label}</span>
        <span class="m-pin-state">${g.genre === 'terms' ? `棚 ${openShelves(save).length} / ${SHELF_IDS.length}・` : ''}${bossState(g) === 'cleared' ? '✔ ボス撃破' : remain(g) ? 'ボスまだ' : `カード ${cards(g)} / 4`}</span>
      </button>`
    : `<i class="m-fog" style="left:${g.x}%;top:${g.y}%"></i><button class="m-pin fog${g.genre === selected ? ' selected' : ''}" style="left:${g.x}%;top:${g.y}%" data-act="pin" data-genre="${g.genre}">
        <span class="m-pin-genre">${mark('lock')}${g.place}</span><span class="m-pin-state">霧に包まれている</span>
      </button>`;
  const side = () => {
    if (r && !open) return `
      <div class="m-side-label">霧に包まれた地域</div>
      <h3>${r.place}</h3>
      <div class="m-side-place">${r.label}（${r.level}）</div>
      <p class="m-maphint">${regionHint(r.genre)}</p>`;
    if (r?.genre === 'terms') return `
      <div class="m-side-label">選んでいる場所</div>
      <h3>${r.place}</h3>
      <div class="m-side-place">シラバスの用語が集まる書庫</div>
      <dl class="m-dl"><dt>難しさ</dt><dd>${LEVEL_NOTE[r.level]}</dd><dt>出題</dt><dd>${r.src}</dd><dt>棚</dt><dd>${openShelves(save).length} / ${SHELF_IDS.length}（地域が開くと増える）</dd><dt>カード</dt><dd>クエストの敵 ${cards(r)} / 4</dd><dt>ボス</dt><dd>${bossState(r) === 'cleared' ? '撃破' : 'まだ'}</dd></dl>
      ${btn('go', 'この書庫へ', 'big-button', 'data-focus')}`;
    if (r) return `
      <div class="m-side-label">選んでいる地域</div>
      <h3>${r.label}</h3>
      <div class="m-side-place">${r.place}</div>
      <dl class="m-dl"><dt>難しさ</dt><dd>${LEVEL_NOTE[r.level]}</dd><dt>出題</dt><dd>${r.src}</dd><dt>カード</dt><dd>クエストの敵 ${cards(r)} / 4</dd><dt>ボス</dt><dd>${bossState(r) === 'cleared' ? '撃破' : 'まだ'}</dd></dl>
      ${r.level !== '入門' && !save.bosses.includes('basic') ? '<p class="m-note">はじめてなら、まずは「テストの基礎」がおすすめ</p>' : ''}
      ${btn('go', 'この地域へ', 'big-button', 'data-focus')}`;
    if (selected === 'dungeon') return `
      <div class="m-side-label">ノンジャンル</div>
      <h3>地下迷宮</h3>
      <div class="m-side-place">忘れられた地下迷宮（10階）</div>
      ${dOpen ? `<dl class="m-dl"><dt>出題</dt><dd>全部のジャンル</dd><dt>最深</dt><dd>${save.tally.dungeonBest ? `地下${save.tally.dungeonBest}階まで突破${save.tally.dungeonVows ? `（誓約${save.tally.dungeonVows}つで踏破）` : ''}` : 'まだ'}</dd></dl>
      ${/* 細かい決まり（扉・遺物・預かりの賞金）は、入口と各部屋で、初めてのときに出す（地図では長文を読ませていた。docs/usability.md、2026-12-08） */ ''}
      <p class="m-note">10階の迷宮の主を目指す。HPは階をまたいで持ち越し</p>
      ${btn('dungeon', '迷宮の入口へ', 'big-button', 'data-focus')}`
      : `<p class="m-maphint">入口の場所は、古い地図に描かれているらしい。ギルドの交換所で売られているとか……</p>`}`;
    return `
      <div class="m-side-label">世界の中心</div>
      <h3>最後のルートコーズ</h3>
      <div class="m-side-place">バグの大元</div>
      <dl class="m-dl"><dt>出題</dt><dd>8つの分野の全部（書庫の用語は出ない）</dd><dt>開く条件</dt><dd>ランクで開く6地域のボスを倒す（${mainBeaten} / 6）</dd></dl>
      ${/* 残りの地域は、縦持ちでも出る1行で名前を並べる（縦持ちでは上の表を出さない） */ ''}
      ${finalLeft.length ? `<p class="m-maphint">残りは${finalLeft.join('・')}のボス</p>` : ''}
      ${finalOpen ? btn('final', '挑む', 'big-button', 'data-focus') : ''}`;
  };
  render('map', `
    <div class="m-mapscroll"><div class="m-map">
    <img class="m-bg" src="${asset(mapArt())}" alt="">
    <img class="m-landmark" src="${asset('landmark_library.webp')}" style="left:${LIBRARY.x}%;top:${LIBRARY.y}%" alt="">
    ${REGIONS.map(pin).join('')}
    ${dOpen ? '' : `<i class="m-fog" style="left:${DUNGEON_PIN.x}%;top:${DUNGEON_PIN.y}%"></i>`}<button class="m-pin dungeon${dOpen ? '' : ' fog'}${selected === 'dungeon' ? ' selected' : ''}" style="left:${DUNGEON_PIN.x}%;top:${DUNGEON_PIN.y}%" data-act="pin" data-genre="dungeon"><span class="m-pin-genre">${dOpen ? '<i class="m-lv lv-hard">全</i>地下迷宮' : `${mark('lock')}地下への入口？`}</span><span class="m-pin-state">${dOpen ? (save.tally.dungeonBest ? `最深 地下${save.tally.dungeonBest}階` : 'まだもぐっていない') : '霧に包まれている'}</span></button>
    <button class="m-pin final${finalOpen ? ' open' : ''}${selected === 'final' ? ' selected' : ''}" style="left:50%;top:30%" data-act="pin" data-genre="final"><span class="m-pin-genre">最後のルートコーズ</span><span class="m-pin-state">${save.finalDefeated ? '✔ 撃破' : finalOpen ? '挑める！' : `${mark('lock')}${finalLeft.length === 1 ? `${finalLeft[0]}のボスを倒すと開く` : `あと${finalLeft.length}地域のボスを倒すと開く`}`}</span></button>
    </div></div>
    <button class="m-map-more left" type="button" hidden></button><button class="m-map-more right" type="button" hidden></button>
    <div class="m-topbar">${backBtn('back', 'ギルドへ戻る')}<div class="m-heading">世界地図</div><div class="m-progress">ボス撃破 ${save.bosses.length} / ${REGIONS.length}</div></div>
    <div class="window m-side">${side()}</div>`, {
    back: () => guild(),
    pin: el => worldMap(el.dataset.genre as MapPin),
    go: () => r && open && route(r),
    final: () => bossIntro(null),
    // 一度踏破したら、誓約を選ぶ入口の画面を挟む
    // 入口の画面で、準備を買い、誓約を立て（一度踏破してから）、踏破者の石碑を見てから潜る
    dungeon: () => dungeonGate(),
  }, () => {
    // スマホの地図は横に流すので、選んでいる地域が見える位置にしておく
    const scroller = screen.querySelector<HTMLElement>('.m-mapscroll');
    const pin = screen.querySelector<HTMLElement>('.m-pin.selected');
    if (scroller && pin) scroller.scrollLeft = pin.offsetLeft - scroller.clientWidth / 2;
    if (scroller) mapMore(scroller);
  });
}

/**
 * スマホの地図の左右の端に、画面の外にある場所の数を出す（「◀ 2か所」）。押すとその向きへ流す。
 * 地図が画面に収まっている（PC）か、その向きに場所が無ければ出さない
 */
function mapMore(scroller: HTMLElement) {
  const arrows = { left: screen.querySelector<HTMLButtonElement>('.m-map-more.left')!, right: screen.querySelector<HTMLButtonElement>('.m-map-more.right')! };
  const update = () => {
    const view = scroller.getBoundingClientRect();
    const xs = [...scroller.querySelectorAll<HTMLElement>('.m-pin')].map(p => {
      const r = p.getBoundingClientRect();
      return r.left + r.width / 2;
    });
    const left = xs.filter(x => x < view.left).length;
    const right = xs.filter(x => x > view.right).length;
    arrows.left.hidden = !left;
    arrows.right.hidden = !right;
    arrows.left.textContent = `◀ ${left}か所`;
    arrows.right.textContent = `${right}か所 ▶`;
  };
  arrows.left.onclick = () => scroller.scrollBy({ left: -scroller.clientWidth * 0.8, behavior: 'smooth' });
  arrows.right.onclick = () => scroller.scrollBy({ left: scroller.clientWidth * 0.8, behavior: 'smooth' });
  scroller.addEventListener('scroll', update, { passive: true });
  update();
}

// ===== 10 地域（連戦の道のり） =====
/** 地域の連戦：クエスト1→2→3→4→ルートコーズの順に戦う。倒すたびに、持ち帰るか進むかを選ぶ */
/** 選んでいる誓約（地域の連戦の出発前に選ぶ。選んだものは、次に出発するときも残る） */
let vowPick: VowId[] = [];

/** 誓約の見出しの説明：選んだ数での賞金の倍率と、ルートコーズを倒すと届くカード */
function vowSummary(n: number): string {
  if (!n) return `1つにつき、敵を倒した賞金 +${Math.round(VOW_BOUNTY * 100)}%`;
  const card = vowCard(n)!;
  const owned = ownedCards(save).includes(card.no);
  return `${n}つ：賞金 ×${(1 + VOW_BOUNTY * n).toFixed(1)}。ルートコーズを倒すと「${card.name}」${owned ? '（持っている）' : ''}`;
}

/** 言の葉の書庫で選んでいる棚（空なら開いている棚の全部。選んだものは、次に来たときも残る） */
let shelfPick: ShelfId[] = [];

/** 書庫の棚を選ぶ欄：開いている棚は押して選び、棚ごとの習得率を出す。栞を持っている棚には印を付ける。閉じた棚は、開き方の手がかりを出す */
function shelfPanel(chosen: ShelfId[]): string {
  const open = openShelves(save);
  const row = (g: ShelfId) => {
    const m = shelfMastery(save.seen, g);
    const label = regionOf(g).label;
    if (!open.includes(g)) return `<button class="m-shelf locked" disabled><b>${mark('lock')}${label}</b><small>${regionOf(g).place}が開くと開く</small></button>`;
    const on = chosen.includes(g);
    const bookmarkTag = save.shelfBosses.includes(g) ? `<i class="m-shelf-mark" title="栞を持っている">${mark('bookmark', '栞')}</i>` : '';
    return `<button class="m-shelf${on ? ' on' : ''}" data-act="shelf" data-shelf="${g}" aria-pressed="${on}">${bookmarkTag}<b>${label}</b><small>${m.mastered}/${m.total}</small><i class="m-shelf-bar"><i style="width:${m.total ? (m.mastered / m.total) * 100 : 0}%"></i></i></button>`;
  };
  return `<div class="m-shelves">
    <div class="m-vows-head">棚を選ぶ</div>
    <div class="m-shelf-list">${SHELF_IDS.map(row).join('')}</div>
  </div>`;
}

/** 連戦の画面。talkAt は、はじめての連戦で女神が話している台詞の番号（最後の台詞まで進むと、画面を押せるようになる） */
function route(r: Region, talkAt = 0) {
  const beaten = save.bosses.includes(r.genre);
  const library = r.genre === 'terms';
  const shelves = library ? SHELF_IDS.filter(g => shelfPick.includes(g) && openShelves(save).includes(g)) : [];
  // 誓約は、その地域のルートコーズを一度倒してから選べる（はじめての人の連戦は今までどおり）
  const vows = beaten ? VOW_IDS.filter(v => vowPick.includes(v)) : [];
  const vowPanel = beaten
    ? `<div class="m-vows">
        <div class="m-vows-head">誓約<small>${vowSummary(vows.length)}</small></div>
        <div class="m-vow-list">${VOW_IDS.map(v => `<button class="m-vow${vows.includes(v) ? ' on' : ''}" data-act="vow" data-vow="${v}" aria-pressed="${vows.includes(v)}"><b>${VOWS[v].name}</b>${VOWS[v].note ? `<small>${VOWS[v].note}</small>` : ''}</button>`).join('')}</div>
      </div>`
    : '';
  const resumeAt = save.resume[r.genre];
  // 連戦の決まりは、はじめて出発するまで女神が話す（書庫はほかの地域のあとに開くので話さない）
  const tell = !library && routeTalkDue(save);
  // 話している間は、女神の立ち絵を表の手前に出し、表は女神の後ろに隠す（暗くして、押せないことを見せる）。
  // 話し終わるまでは出発のボタンを出さない。最後の台詞でボタンが出たら、立ち絵を消して会話の窓の顔にもどす
  const stand = tell ? routeStand(talkAt) : undefined;
  const talking = stand !== undefined;
  render('quests', `
    ${dimBg(r.bg)}
    <div class="m-topbar">${backBtn('back', '世界地図へ')}<div class="m-heading"><i class="m-lv lv-${LEVEL_CLASS[r.level]}">${r.level}</i>${library ? r.place : `${r.label} ― ${r.place}`}</div></div>
    <div class="window m-list m-route${beaten ? ' vowed' : ''}${library ? ' library' : ''}${tell ? ' with-talk' : ''}${talking ? ' behind' : tell && talkAt && FX ? ' reveal' : ''}">
      ${library ? shelfPanel(shelves) : ''}
      ${r.quests.map((q, i) => `
        <div class="m-row${isCleared(save, q.id) ? ' done' : ''}">
          <span class="m-row-mark">${isCleared(save, q.id) ? '✔' : i + 1}</span>
          <span class="m-row-name">${q.name}${isCleared(save, q.id) && !save.huntCards.includes(q.id) ? '<small class="m-nocard">カード未入手</small>' : ''}</span>
          <span class="m-stars">${stars(q.stars)}</span>
        </div>`).join('')}
      <div class="m-row boss open${beaten ? ' done' : ''}">
        <span class="m-row-mark">${beaten ? '✔' : mark('crown', 'ボス')}</span>
        <span class="m-row-name">${r.boss.name}${beaten ? '<small>撃破ずみ</small>' : ''}</span>
        <span class="m-stars">${stars(4)}</span>
      </div>
      ${vowPanel}
      ${handStrip()}
      ${talking ? '' : `<div class="m-accept-buttons">${resumeAt
        ? btn('go', '最初から', 'big-button sub') + btn('resume', `続きから（${resumeAt + 1}体目）`, 'big-button', 'data-focus')
        : btn('go', '出発する', 'big-button', 'data-focus')}</div>`}
    </div>
    ${tell ? goddessStand(stand, talkAt ? routeStand(talkAt - 1) : undefined, talkAt === 0 && FX ? 'fade-in' : '') : ''}
    ${tell ? talk(...ROUTE_LINES[talkAt]) : ''}
    ${talking ? tapNext() : ''}`, {
    next: () => route(r, talkAt + 1),
    back: () => worldMap(r.genre),
    vow: el => {
      const v = el.dataset.vow as VowId;
      vowPick = vowPick.includes(v) ? vowPick.filter(x => x !== v) : [...vowPick, v];
      route(r);
    },
    shelf: el => {
      const g = el.dataset.shelf as ShelfId;
      shelfPick = shelves.includes(g) ? shelves.filter(x => x !== g) : [...shelves, g];
      route(r);
    },
    go: () => {
      persist(heardRouteTalk(save));
      nextStage(r, startRun(r.genre, 0, vows, library ? shelves : undefined));
    },
    resume: () => {
      // スナップショットは1回きり。続きから出発したら消える
      const run = resumeRun(save, r.genre, vows, library ? shelves : undefined);
      persist(heardRouteTalk(clearResume(save, r.genre)));
      nextStage(r, run);
    },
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
          <dl class="m-dl"><dt>ジャンル</dt><dd>${r.label}（${r.src}）</dd><dt>難しさ</dt><dd class="m-stars">${stars(q.stars)}</dd><dt>報酬</dt><dd>正解1問につき貢献度 ${c.pointsPerCorrect}、討伐で +${c.clearBonus}</dd></dl>
          <p class="m-note">${q.note}</p>
        </div>
      </div>
      <div class="m-accept-buttons">${btn('go', '挑む', 'big-button', 'data-focus')}</div>
    </div>`, 'with-clerk')}
    ${clerk('さっそくですが、初心者向けの依頼があります。草原に出る小さなバグの退治です。')}`, {
    go: () => nextStage(r, startRun(r.genre), true),
  });
}

// ===== 12 連戦の戦い =====
/**
 * 連戦の次の相手と戦う。4体目まではクエストの敵、5体目はルートコーズ（登場の前振りを挟む）。
 * resume は読み込み直す前の戦いの途中（ルートコーズでも前振りを挟まず、その続きから戦う）
 */
function nextStage(r: Region, run: Run, first = false, resume?: BattleSave) {
  if (run.stage < r.quests.length) void questBattle(r, run, first, resume);
  else if (resume) void bossBattle(r, run, resume);
  else bossIntro(r, run);
}

/** 地域の連戦の途中を残す（ページを読み込み直したり閉じたりしても、続きから再開できるように）。ギルドへ戻ると消す */
const keepRun = (run: Run, first = false, battle?: BattleSave) =>
  storeJourney({ kind: 'region', run, ...(first ? { first } : {}), ...(battle ? { battle } : {}) });

/** 拾ったけれど、まだ持ち帰っていない新しいカード */
const pendingCards = (run: Run) => newCards(save, bankRun(save, run));

/** 戦いの前と比べて、昇格試験を受けられるようになったら、大きなポップアップで祝う（次に画面を描いたあと、カードのポップアップの後ろに出す） */
function popExamReady(before: Save) {
  const exam = examUnlocked(before, save);
  if (!exam) return;
  cardPops.push({ exam, points: EXAM_POINTS[save.rank]!, bosses: EXAM_BOSSES[save.rank], final: save.rank === 'A' });
  // ポップアップで知らせたので、ギルドの受付は「受けられますよ」をすぐにはくり返さない（知らせずみにする）
  persist(seeNotes(save, [`guild:exam:${exam}`]));
}

const battleResult = (out: BattleOutcome, genre: GenreId) => ({
  genre, won: out.won, points: out.points, answered: out.state.answeredCount, correct: out.state.correctCount,
});

/** 連戦の出題：地域のジャンルの問題。言の葉の書庫は、出発のときに選んだ棚（開いている棚だけ）の用語の問題 */
const stageQuestions = (r: Region, run: Run) => (r.genre === 'terms' ? shelfQuestions(save, run.shelves) : questionsFor(r.genre));

/**
 * 連戦の今の敵に出す問題（草原の1周目は、その敵で出せる答え方に絞り、新しい答え方を1問目に出す）。
 * sources がある敵（風車の村の★1〜2など）は、そのシラバスの問題だけから出す
 */
const runOrder = (r: Region, run: Run, focus: string[], sources?: string[]) =>
  runQuestions(save, r.genre, questPool(stageQuestions(r, run), sources), focus, run.stage, runStages(r.genre).length, run.asked ?? []);

async function questBattle(r: Region, run: Run, first = false, resume?: BattleSave) {
  const q = r.quests[run.stage];
  const before = save;
  const order = runOrder(r, run, q.focus, q.sources);
  const out = await fight({
    resume, onCheckpoint: b => keepRun(run, first, b),
    kind: 'quest', questions: order.questions, fixedFirst: order.fixedFirst, inOrder: true,
    // 最初の依頼は、予告も作戦も反撃もない基本だけの戦い
    config: first ? firstQuestConfig(battleConfigFor('quest', q.stars, r.level)) : { ...battleConfigFor('quest', q.stars, r.level), vows: run.vows },
    enemy: q.enemy, art: q.id, taunts: q.taunts, bg: r.bg, hints: first, startHp: run.hp, streak: run.streak, asked: run.asked,
  });
  persist(applyBattle(save, battleResult(out, r.genre)));
  if (!out.won && isExhausted(out.state)) {
    exhaustedHome(out, run, before);
    return;
  }
  if (!out.won) {
    fallen(out, run, before, qline('fallen', QL.QUEST_FALLEN));
    return;
  }
  // 敵を倒した賞金は、持ち帰るまで預かり（倒れるとなくなる）
  const bounty = defeatBounty('quest', q.stars, run.vows?.length);
  // 倒した記録はここでつく（倒れても消えない）。カードは落ちたときだけ拾う
  const d = defeatEnemy(save, run, { hp: out.state.playerHp, bounty, asked: out.answers.map(a => a.id), streak: out.state.streak, sure: first });
  persist(d.save);
  const won = d.run;
  // 女神のひと言は、残りのHPと正解の数に合わせる（HPが少ないのに「この調子で」と言わない）
  const hurt = won.hp <= MAX_HP * 0.3;
  const shaky = out.state.correctCount * 2 <= out.state.answeredCount;
  const line: GoddessLine = first
    ? ['はじめての討伐、おみごと！ まずはギルドへ帰って、報告しよう。', 'joy']
    : hurt
      ? qline('wonHurt', QL.QUEST_WON_HURT)
      : shaky
        ? qline('wonShaky', QL.QUEST_WON_SHAKY)
        : qline('won', QL.QUEST_WON);
  const got = d.drop ? pendingCards(won).find(c => c.source === q.id) : undefined;
  if (got) cardPops.push({ card: got, mode: 'got', picked: true, say: qline('picked', QL.QUEST_PICKED)(q.name, got.name) });
  // カードが落ちなかったことは書かない（ポップアップが出ないので分かる）。次に倒せば必ず落ちることだけ知らせる
  const pity = !d.drop && !save.huntCards.includes(q.id) && (save.huntMiss[q.id] ?? 0) >= DROP_PITY ? [`次に${esc(q.name)}を倒せば、カードを必ず落とす！`] : [];
  popExamReady(before);
  const notes = pity;
  // 帰るか進むかを選ぶ画面。応急手当を使うと、HPを回復して同じ画面を出し直す。
  // 最初の依頼は1体だけでギルドへ戻る（地域を選ぶ画面とボスまでの道のりは、そのあと「クエストへ」から見せる）
  const choose = (next: Run) => {
    keepRun(next, first);
    const pending = pendingCards(next);
    const bossNext = next.stage >= r.quests.length;
    result(out, {
      head: '討伐成功！',
      notes,
      hp: next.hp,
      more: [
        ['拾ったカード', `${pending.length}枚`, 'cards'], ['預かりの賞金', `${gold(next.money)}（+${gold(bounty)}）`, 'coin'],
      ],
      ...(first ? {} : { path: routePath(next.stage, runStages(r.genre).length, bossNext ? `【ボス】${r.boss.name}` : r.quests[next.stage].name) }),
      line: bossNext
          ? withNote(next.hp <= MAX_HP / 2 ? qline('bossNextHurt', QL.BOSS_NEXT_HURT)(next.hp) : qline('bossNext', QL.BOSS_NEXT), bossFrontNote())
          : line,
      tools: stopTools(next, first, choose),
      buttons: stopButtons(r, next, first),
    });
  };
  choose(won);
}

type Tool = readonly [string, string, () => void];
type Choice = readonly [string, string, string, () => void];
/** 敵と敵のあいだで使える道具：応急手当（HPを回復して reshow で画面を出し直す）・スナップショット。最初の依頼では使わない */
function stopTools(run: Run, first: boolean, reshow: (healed: Run) => void): Tool[] {
  if (first) return [];
  return [
    ...(save.items.includes('firstaid') && run.hp < MAX_HP ? [['aid', `${ITEMS.firstaid.name}を使う（HP +${FIRST_AID_HP}）`, () => {
      persist(useItem(save, 'firstaid'));
      const healed = healRun(run, FIRST_AID_HP);
      reshow(healed);
      void healPop(run.hp, healed.hp);
    }] as const] : []),
    ...(save.items.includes('snapshot') ? [['snap', `${ITEMS.snapshot.name}を残して帰る`, () => snapHome(run)] as const] : []),
  ];
}
/** 敵と敵のあいだのボタン：帰る・次へ進む。最初の依頼は1体だけでギルドへ戻る */
function stopButtons(r: Region, run: Run, first: boolean): Choice[] {
  return first
    ? [['home', 'ギルドへ帰る', '', () => goHome(run, FIRST_HOME_LINE)]]
    : [['home', 'ギルドへ帰る', 'sub', () => goHome(run)], ['next', '次へ進む', '', () => nextStage(r, run)]];
}

// ===== 連戦の途中から再開 =====
/**
 * 連戦の途中で読み込み直したり閉じたりしたあと、タイトルの「つづきから」で出す画面。
 * 戦いの途中なら「続きから戦う」だけ（帰れると、まちがえそうなときに読み込み直して、拾ったものを持って逃げられるため）。
 * 敵と敵のあいだ・ごほうび選び・階のあいだなら、止まっていたときと同じことを選べる
 */
function resumeJourney(j: Journey) {
  if (j.kind === 'dungeon') {
    resumeDelve(j);
    return;
  }
  const r = regionOf(j.run.genre);
  const first = !!j.first;
  const battle = j.battle;
  const bossAt = j.run.stage >= r.quests.length;
  const name = bossAt ? `【ボス】${r.boss.name}` : r.quests[j.run.stage].name;
  const show = (run: Run) => {
    if (!battle) keepRun(run, first);
    const line: GoddessLine = battle
      ? fightLine(battle)
      : first
        ? ['おかえり！ はじめての討伐のあとだったよ。ギルドへ帰って、報告しよう。', 'smile']
        : [`おかえり！ 連戦の途中だったよ。拾ったものは預かったまま。帰る？ 進む？${bossAt ? `<br>${bossFrontNote()}` : ''}`, 'smile'];
    pauseScreen('resume', {
      bg: r.bg,
      head: `${r.place} ― 連戦の途中`,
      stats: [['HP', `${battle ? battle.state.playerHp : run.hp} / ${MAX_HP}`, 'heart'], ['拾ったカード', `${pendingCards(run).length}枚`, 'cards'], ['預かりの賞金', gold(run.money), 'coin']],
      path: first ? undefined : routePath(run.stage, runStages(r.genre).length, name, battle ? 'いまの相手' : undefined),
      note: battle
        ? fightNote(battle, bossAt ? 'ルートコーズ' : `${run.stage + 1}体目`)
        : '帰れば、拾ったカードと預かりの賞金を持ち帰れる。倒れると全部なくなる',
      line,
      tools: battle ? [] : stopTools(run, first, show),
      buttons: battle ? [['go', fightButton(battle), '', () => nextStage(r, run, first, battle)]] : stopButtons(r, run, first),
    });
  };
  show(j.run);
}

/** 地下迷宮の途中から：階のあいだ・部屋の中・遺物選び・ごほうび選び・戦いの途中 */
function resumeDelve(j: Extract<Journey, { kind: 'dungeon' }>) {
  const d = j.delve;
  if (j.step === 'between') {
    delveBetween(d, ['おかえり！ 地下迷宮の途中だったよ。預かりの賞金はそのまま。帰る？ 進む？', 'smile']);
    return;
  }
  if (j.step === 'room') {
    goRoom(d);
    return;
  }
  if (j.step === 'relic') {
    relicPick(d, j.offers, j.reward ? 'reward' : j.start ? 'start' : 'between');
    return;
  }
  if (j.step !== 'battle') {
    rewardScreen(d, ['おかえり！ ごほうびを選ぶところだったよ。1つだけ持っていけそう。どれにする？', 'smile']);
    return;
  }
  const stats: Stat[] = [['HP', `${j.battle.state.playerHp} / ${delveMaxHp(d)}`, 'heart'], ['預かりの賞金', gold(d.money), 'coin']];
  const lord = d.floor >= DUNGEON_FLOORS;
  const resume = { enemy: j.enemy, battle: j.battle };
  pauseScreen('delve', {
    bg: lord ? DUNGEON_PLACE_BG.lord : DUNGEON_BG,
    head: `地下迷宮 ― 地下${d.floor}階の途中`,
    stats,
    path: routePath(d.floor - 1, DUNGEON_FLOORS, lord ? `【ボス】${DUNGEON_LORD.name}` : `地下${d.floor}階のバグ`, 'いまの相手'),
    note: fightNote(j.battle, `地下${d.floor}階のバグ`),
    line: fightLine(j.battle),
    buttons: [['go', fightButton(j.battle), '', () => void floorBattle(d, resume)]],
  });
}

/** 戦いの途中で止まっていたとき：決着がもうついていたか（答えた直後に止まると、勝ち負けが決まったまま残る） */
const settled = (b: BattleSave) => b.state.phase === 'won' || b.state.phase === 'lost';
const fightNote = (b: BattleSave, who: string) =>
  settled(b) ? `${who}との戦いは、決着がついたところ。続きから結果を見る` : `${who}との戦いの途中。出ていた問題から続ける`;
const fightLine = (b: BattleSave): GoddessLine =>
  settled(b) ? ['おかえり！ 戦いの決着がついたところで止まってたよ。続きを見よう。', 'smile'] : ['おかえり！ 戦いの途中で止まってたよ。さっきの問題から、続きをいこう！', 'explain'];
const fightButton = (b: BattleSave) => (settled(b) ? '続きを見る' : '続きから戦う');

/** 連戦の途中で止まっていたところを見せる画面：見出し・HPと預かり・道のり・決まり・ボタン */
function pauseScreen(id: string, o: { bg: string; head: string; stats: Stat[]; path?: string; note: string; line: GoddessLine; tools?: Tool[]; buttons: Choice[] }) {
  const handlers: Handlers = {};
  for (const [act, , , fn] of o.buttons) handlers[act] = fn;
  for (const [act, , fn] of o.tools ?? []) handlers[act] = fn;
  render(id, `
    ${dimBg(o.bg)}
    ${center(`<div class="window m-card m-result-card">
      <h2>${o.head}</h2>
      <div class="m-result">${statList(o.stats, true)}</div>
      ${o.path ?? ''}
      <p class="m-note">${o.note}</p>
      ${o.tools?.length ? `<div class="m-tools">${o.tools.map(([act, label]) => btn(act, label, 'm-tool-btn')).join('')}</div>` : ''}
      <div class="m-accept-buttons">${o.buttons.map(([act, label, cls], i) => btn(act, label, `big-button ${cls}`, i === o.buttons.length - 1 ? 'data-focus' : '')).join('')}</div>
    </div>`)}
    ${talk(...o.line)}`, handlers);
}

/** 最初の依頼から帰ったときの受付のひと言：次は地域を選んで、ボスまでの道のりへ */
const FIRST_HOME_LINE = '初依頼の達成、おつかれさまでした！ 次は「クエストへ」で地域を選ぶと、ボスまでの道のりが見られますよ。持ち帰ったカードは、コレクションブックで見られます。';

/**
 * 連戦の道のり：倒した敵・次の敵・まだ先の敵・ボスを印で並べ、次の相手の名前を添える。
 * 帰るか進むかを選ぶとき、次の相手しか出ず、ボスまであと何体か分からなかったため
 */
function routePath(next: number, total: number, nextName: string, label = '次の相手'): string {
  const img = (m: ReturnType<typeof routeMarks>[number]) =>
    `<img class="m-path-mark ${m.state}${m.boss ? ' boss' : ''}" src="${asset(`ui_route_${m.boss ? 'boss' : m.state}.png`)}" alt="">`;
  return `<div class="m-path" role="img" aria-label="道のり ${total}体中 ${next + 1}体目">
    <div class="m-path-marks">${routeMarks(next, total).map(img).join('<i class="m-path-link"></i>')}</div>
    <div class="m-path-text">${label} <b>${nextName}</b></div>
  </div>`;
}

/**
 * ボスの手前で、帰ると1体目からになることと、スナップショットのこと。初めての1回だけ言う
 * （毎回つけると、ボスの前の台詞が7行になり、317×625 では帰る・進むのボタンを隠した。28回目のプレイテスト）
 */
function bossFrontNote(): string {
  const fresh = unseenNotes(save, ['boss-front']).length > 0;
  persist(seeNotes(save, ['boss-front']));
  if (!fresh) return '';
  return save.items.includes('snapshot')
    ? `ふつうに帰ると、次はまた1体目から。${ITEMS.snapshot.name}を残して帰れば、ルートコーズの前から出発できるよ。`
    : `ふつうに帰ると、次はまた1体目から。ルートコーズの前から出直したいなら、交換所の${ITEMS.snapshot.name}を持っておこう。`;
}

/** スナップショットを1枚使い、次の出発をこの続きの敵から始められるようにして帰る */
function snapHome(run: Run) {
  persist(snapshotRun(useItem(save, 'snapshot'), run));
  goHome(run, `おかえりなさい！ スナップショットを残しておきました。次はこの続きから出発できますよ。${carried(run)}`);
}

/** 持ち帰ったものの報告（カードの枚数と賞金） */
function carried(run: Run): string {
  const got = pendingCards(run).length;
  const parts = [...(got ? [`カードを ${got}枚`] : []), ...(run.money ? [gold(run.money)] : [])];
  return parts.length ? `${parts.join('と')}、たしかに持ち帰りましたね。` : '';
}

/** ギルドへ帰る：拾ったカードと賞金を持ち帰る（HPはギルドで満タンに戻る） */
function goHome(run: Run, line?: string) {
  const note = carried(run);
  persist(bankRun(save, run));
  clearJourney();
  guild(line ?? (note ? `おかえりなさい！ ${note}` : undefined));
}

/** 倒れた：拾ったカードはなくなり、ギルドへ運ばれる（HPは満タンに戻る） */
function fallen(out: Fought, run: Run, before: Save, line: GoddessLine) {
  const pending = pendingCards(run);
  // 保険を持っていれば、拾ったカードのうち1枚だけ守って持ち帰る
  const ins = fallWithInsurance(save, run);
  persist(ins.save);
  clearJourney();
  if (ins.kept) cardPops.push({ card: ins.kept, mode: 'kept' });
  for (const c of pending) if (c !== ins.kept) cardPops.push({ card: c, mode: 'lost' });
  popExamReady(before);
  result(out, {
    head: '討伐失敗……',
    notes: run.money ? [`預かりの賞金 ${gold(run.money)} を<br>落としてしまった……`] : [],
    line,
    buttons: [['guild', 'ギルドへ戻る', '', () => guild(BACK_HURT)]],
  });
}

/** 正解したターンの反撃で力尽きた：まちがえて倒れたのではないので、拾ったカードと賞金は持ち帰る。連戦はここで終わり */
function exhaustedHome(out: Fought, run: Run, before: Save) {
  const got = pendingCards(run).length;
  persist(bankRun(save, run));
  clearJourney();
  popExamReady(before);
  result(out, {
    head: '力尽きて帰還',
    notes: got || run.money ? [`${[...(got ? [`拾ったカード ${got}枚`] : []), ...(run.money ? [gold(run.money)] : [])].join('と')}を<br>持ち帰った`] : [],
    line: qline('exhausted', QL.QUEST_EXHAUSTED),
    buttons: [['guild', 'ギルドへ戻る', '', () => guild(['おかえりなさい！ 力尽きて戻ってきたんですね。拾ったものはお預かりしました。HPは満タンにしておきましたよ。', 'worry'])]],
  });
}

/** 負けてギルドへ運ばれたときの受付の台詞 */
const BACK_HURT: ClerkLine = ['おかえりなさい……！ 倒れて運ばれてきたんですよ。手当てをしたので、HPは満タンです。', 'worry'];

// ===== 13 結果 =====
/** 結果の表の1行：項目の名前・値・行の頭の記号（省くと記号を置かない） */
type Stat = readonly [string, string, StatIcon?];
/**
 * 結果の表。行の頭に記号を置き、値は右にそろえる。行は上から順に出てくる（still のときは出し直しなので動かさない）。
 * 「+ 60」のように増えた分の値は、出たあとに 0 から数え上げる（countUpStats）
 */
const statList = (stats: readonly Stat[], still = false) => `<dl class="m-dl big m-stats${still ? ' still' : ''}">${stats.map(([k, v, icon], i) => `
  <div class="m-stat" style="--i:${i}"><dt>${icon ? `<img class="m-stat-icon" src="${asset(STAT_ICONS[icon])}" alt="">` : '<span class="m-stat-icon"></span>'}${k}</dt><dd${v.startsWith('+') ? ` data-count="${i}"` : ''}>${v}</dd></div>`).join('')}</dl>`;
/** 結果の表の増えた分の値を 0 から数え上げる。行が出てくるのに合わせて、行ごとに少しずつ遅らせて始める */
function countUpStats() {
  if (!FX || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const dd of screen.querySelectorAll<HTMLElement>('.m-stats:not(.still) dd[data-count]')) {
    const text = dd.textContent ?? '';
    const parts = splitCount(text);
    if (!parts) continue;
    // 数えているあいだに字の幅が変わって、表の列が動かないように
    dd.style.minWidth = `${dd.getBoundingClientRect().width}px`;
    const shown = (k: number) => parts.before + (text.includes(',') ? k.toLocaleString() : String(k)) + parts.after;
    const start = performance.now() + 250 + Number(dd.dataset.count) * 70;
    dd.textContent = shown(0);
    const step = (now: number) => {
      if (!dd.isConnected) return;
      const t = (now - start) / 700;
      dd.textContent = t >= 1 ? text : shown(countAt(parts.n, t));
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}
/** いま出している結果の戦い（応急手当で出し直すときは、表を動かさない） */
let shownResult: Fought | undefined;
type ResultOpts = {
  head: string;
  notes: string[];
  /** 女神のひと言と、そのときの表情 */
  line: GoddessLine;
  stats?: Stat[];
  /** いつもの項目のあとに足す行 */
  more?: Stat[];
  /** 表の下に出す、連戦の道のり（routePath で作る） */
  path?: string;
  /** 残りHP（応急手当で回復したときに差し替える）。省略すると戦い終わったときのHP */
  /** 最大HP（地下迷宮のリファクタリングの槌でふえる）。省略すると、その戦いの最大HP */
  maxHp?: number;
  hp?: number;
  /** 敵を倒して入った賞金（手配書の賞金は out.hunted から足す） */
  bounty?: number;
  /** 手配書の討伐のお知らせを出さない（手配書の1問勝負では、表の賞金の行と同じことになるので） */
  noHuntNote?: boolean;
  /** 道具のカードを使うボタン（いつものボタンの上に小さく並べる） */
  tools?: (readonly [string, string, () => void])[];
  buttons: (readonly [string, string, string, () => void])[];
};
function result(out: Fought, o: ResultOpts) {
  const hunt = out.hunted.reduce((n, h) => n + h.bounty, 0);
  const money = (o.bounty ?? 0) + hunt;
  const stats: Stat[] = [
    ...(o.stats ?? [
      ['正解数', `${out.state.correctCount} / ${out.state.answeredCount}`, 'check'],
      ['最大連続正解', String(out.state.maxStreak), 'flame'],
      ['獲得した貢献度', `+ ${out.points}`, 'merit'],
      ...(out.won && !out.state.config.exam ? [['残りHP', `${o.hp ?? out.state.playerHp} / ${o.maxHp ?? out.state.config.playerMaxHp}`, 'heart'] as const] : []),
      ...(o.more ?? []),
    ] satisfies Stat[]),
    ...(money ? [['獲得した賞金', `+ ${gold(money)}`, 'coin'] as const] : []),
  ];
  const still = shownResult === out;
  shownResult = out;
  const notes = [...(out.hunted.length && !o.noHuntNote ? [`手配書の問題に正解！<br>指名手配バグ ${out.hunted.length}体 討伐<br>+${gold(hunt)}`] : []), ...o.notes];
  // 勝てば勝利の曲（1回だけ）。負けたら曲を止めて、倒れた音
  if (out.won) playMusic('victory');
  else {
    stopMusic();
    playSe('lose');
  }
  if (money) setTimeout(() => playSe('coin'), 600);
  const handlers: Handlers = {};
  // この戦いで出た問題を、出た順に（聞き返すボスで同じ問題が2回出たときは、あとの正誤で1つにまとめる）
  const reviewable = [...new Map(out.answers.map(a => [a.id, a])).values()].flatMap(a => {
    const q = ALL_QUESTIONS.find(x => x.id === a.id);
    return q ? [{ question: q, ok: a.correct }] : [];
  });
  handlers.review = () => openReview(reviewable, 'この戦いで出た問題');
  for (const [act, , , fn] of o.buttons) handlers[act] = fn;
  for (const [act, , fn] of o.tools ?? []) handlers[act] = fn;
  render('result', `
    ${dimBg(lastBg)}
    ${center(`<div class="window m-card m-result-card">
      <h2 class="m-ribbon${out.won ? '' : ' lose'}">${o.head}</h2>
      <div class="m-result">
        ${statList(stats, still)}
        ${notes.length ? `<div class="m-extra">${notes.map(n => `<div class="m-rankup">${n}</div>`).join('')}</div>` : ''}
      </div>
      ${o.path ?? ''}
      ${o.tools?.length ? `<div class="m-tools">${o.tools.map(([act, label]) => btn(act, label, 'm-tool-btn')).join('')}</div>` : ''}
      ${reviewable.length ? btn('review', '出た問題を見直す', 'm-review-open') : ''}
      <div class="m-accept-buttons">${o.buttons.map(([act, label, cls], i) => btn(act, label, `big-button ${cls}`, i === o.buttons.length - 1 ? 'data-focus' : '')).join('')}</div>
    </div>`, 'm-result-wrap')}
    ${talk(...o.line)}`, handlers, countUpStats);
}

// ===== 14 昇格試験・15 昇格 =====
function examConfirm() {
  const next = nextRank(save.rank)!;
  const genres = examGenres(save).map(g => regionOf(g).label).join('、');
  // 台詞を出し切るまで同じものを出さない数え方は、ランクごとに分ける（同じランクで何度か落ちても、続けてかぶらない）
  const say = examClerkLine(save, next as Exclude<Rank, 'F'>, list => pickLine(`guild.examCheer.${next}`, list));
  persist(seeNotes(save, ['exam']));
  render('exam', `
    ${dimBg('bg_guild.png')}
    ${clerkStand('', say[1])}
    ${center(`<div class="window m-card m-accept">
      <div class="m-accept-head">昇格試験</div>
      <div class="m-accept-body">
        ${rankEmblem(next, 'm-exam-emblem')}
        <div>
          <h2>${next}ランク昇格試験</h2>
          <dl class="m-dl"><dt>出題</dt><dd>${genres}</dd><dt>問題数</dt><dd>最大${EXAM.questions}問</dd><dt>合格</dt><dd>${EXAM.pass}問正解</dd></dl>
        </div>
      </div>
      <div class="m-accept-buttons">${btn('back', 'あとで', 'big-button sub')}${btn('go', '受ける', 'big-button', 'data-focus')}</div>
    </div>`, 'with-clerk')}
    ${clerk(say[0], '', say[1])}`, {
    back: () => guild(),
    go: examBattle,
  });
}

async function examBattle() {
  const next = nextRank(save.rank)!;
  const out = await fight({
    // 並べた順のとおりに出す（難しさを決めた枠の問題が先。混ぜて出していたので、7問で合格が決まると後ろの易しい問題や同じ分野が出ていた。37回目）
    kind: 'exam', questions: pickQuestions(examGenres(save), EXAM.questions, Math.random, save.seen, EXAM_MIX[next], q => openToPlayer(save, q) && examLevelOk(next)(q)), inOrder: true, enemy: '', taunts: [],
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
    stats: [['正解数', `${out.state.correctCount} / ${out.state.answeredCount}`, 'check'], ['合格ライン', `${EXAM.pass}問`]],
    notes: [],
    line: EXAM.pass - out.state.correctCount === 1 ? qline('examClose', QL.EXAM_FAILED_CLOSE) : qline('exam', QL.EXAM_FAILED),
    buttons: [['retry', 'もう一度受ける', 'sub', examBattle], ['guild', 'ギルドへ戻る', '', () => guild()]],
  });
}

function rankUp() {
  const now = RANKS.indexOf(save.rank);
  playSe('rankup');
  render('rankup', `
    ${dimBg('bg_guild.png')}
    <div class="m-rays"></div>
    ${center(`<div class="m-rankup-big">
      <div class="m-pass">昇格試験 合格！</div>
      <div class="m-rankup-label">ランクアップ</div>
      ${rankEmblem(save.rank, `m-rankup-emblem r-${save.rank}`)}
      <div class="m-rank-steps">${RANKS.map((r, i) => `<span class="${i < now ? 'past' : i === now ? 'now' : 'next'}">${rankEmblem(r)}</span>`).join('<i>›</i>')}</div>
      ${btn('next', 'つづける', 'big-button', 'data-focus')}
    </div>`)}`, {
    next: () => guild(save.rank === 'S' ? ['Sランク……！ ギルドの歴史に名前が残りますよ。', 'surprise'] : pickLine('guild.rankUp', RANK_UP)(save.rank)),
  });
}

// ===== 18 ボス登場・ボス戦 =====
/** r が null なら最後のルートコーズ。地域のルートコーズは連戦の5体目（帰ればここまでのカードを持ち帰る） */
function bossIntro(r: Region | null, run?: Run) {
  const final = r === null;
  const boss = r ? r.boss : FINAL_BOSS;
  const short = boss.name.replace(/^ルートコーズの/, '');
  // 最後のルートコーズの前は、画面の名前を分けて専用の曲を流す
  render(final ? 'boss-final' : 'boss', `
    <img class="m-bg boss${final ? ' final' : ''}" src="${asset(r?.bg ?? FINAL_BG)}" alt="">
    <div class="m-boss-glitch${final ? ' final' : ''}"></div>
    <div class="m-boss-stage">
    <img class="m-boss${final ? ' final' : ''}" src="${asset(enemyArt(boss.id, 'attack'))}" alt="">
    <div class="m-boss-name${short.length > 9 ? ' long' : ''}"><small>ルートコーズ</small>${short}</div>
    <div class="m-boss-dock">
      <div class="m-boss-go">${run ? `<div class="window m-boss-hp">${hpGauge(run.hp)}</div>` : ''}${btn('back', run ? 'ギルドへ帰る' : 'にげる', 'big-button sub')} ${/* 「戦う」には先にフォーカスを当てない（エンディングのあと会話を送る Enter のまま、ギルド→地図→「挑む」→「戦う」と進み、最後のルートコーズとの戦いが始まっていた。35回目のプレイテスト） */ btn('go', '戦う', 'big-button')}${run && save.items.includes('snapshot') ? `<div class="m-tools">${btn('snap', `${ITEMS.snapshot.name}を残して帰る`, 'm-tool-btn')}</div>` : ''}</div>
      ${talk(`${boss.line}<br><b class="m-rule">${BOSS_RULES[boss.rule].line}</b>${final && save.items.includes('firstaid') ? `持っている${ITEMS.firstaid.name}は、この戦いの中で使えるよ！` : ''}`, boss.mood)}
    </div>
    </div>`, {
    snap: () => run && snapHome(run),
    back: () => (r && run ? goHome(run) : worldMap('final')),
    go: () => (r && run ? bossBattle(r, run) : finalBattle()),
  });
}

const BOSS_GLOW = 'drop-shadow(0 0 18px rgba(224, 79, 208, .9))';

async function bossBattle(r: Region, run: Run, resume?: BattleSave) {
  const before = save;
  const order = runOrder(r, run, r.boss.focus);
  const out = await fight({
    resume, onCheckpoint: b => keepRun(run, false, b),
    kind: 'boss', questions: order.questions, fixedFirst: order.fixedFirst, inOrder: true, config: { ...battleConfigFor('boss', 4, r.level), rule: r.boss.rule, vows: run.vows },
    enemy: r.boss.name, art: r.boss.id, taunts: r.boss.taunts, bgFilter: 'brightness(.4) saturate(1.2)', bg: r.bg, tint: BOSS_GLOW,
    startHp: run.hp, streak: run.streak, asked: run.asked,
  });
  persist(applyBattle(save, battleResult(out, r.genre)));
  if (!out.won && isExhausted(out.state)) {
    exhaustedHome(out, run, before);
    return;
  }
  if (!out.won) {
    fallen(out, run, before, qline('bossFallen', QL.BOSS_FALLEN));
    return;
  }
  // ルートコーズを倒したら、そこまでのカードと賞金を全部持ち帰る
  const bounty = defeatBounty('boss', 4, run.vows?.length);
  const d = defeatEnemy(save, run, { hp: out.state.playerHp, bounty });
  const done = d.run;
  persist(bankRun(d.save, done));
  clearJourney();
  // 道中で拾ったカードは、拾ったときにポップアップで見せているので、ここではボスのカードだけ出す
  const bossCard = newCards(before, save).find(c => c.kind === 'hunt' && c.source === r.boss.id);
  const notes: string[] = [];
  if (bossCard) cardPops.push({ card: bossCard, mode: 'got', say: qline('bossCard', QL.BOSS_CARD)(r.boss.name, bossCard.name) });
  // 最後の道が開いたことは、結果画面の札ではなくポップアップで大きく出す。
  // 地域のバグが止まったことは、見出し（ルートコーズ撃破！）と女神の台詞で言うので、ポップアップにしない（ボスのあとにポップアップが4枚続いていた。28回目）
  if (!finalUnlocked(before) && finalUnlocked(save)) cardPops.push({ news: '世界の中心への道が開いた！', image: 'pop_world_center.webp' });
  popExamReady(before);
  result(out, {
    head: 'ルートコーズ撃破！',
    notes,
    // 賞金は、道中の預かりとボスの分を合わせた1つの数で出す
    bounty: done.money,
    line: finalUnlocked(save) && !save.finalDefeated
      ? ['これで全部の地域……！ あとは世界の中心。ワタシの、いちばん古いやらかしが待ってる。', 'dodge']
      : qline('regionClear', QL.REGION_CLEAR)(r.place),
    buttons: [
      ['guild', 'ギルドへ', 'sub', () => guild()],
      ['map', '世界地図へ', '', () => worldMap(finalUnlocked(save) && !save.finalDefeated ? 'final' : r.genre)],
    ],
  });
}

async function finalBattle() {
  const out = await fight({
    // 言の葉の書庫の用語は、最後のルートコーズには出さない（シラバスの章の問題で戦う）
    kind: 'final', questions: finalOrder(save.seen), inOrder: true, config: { ...battleConfigFor('final'), rule: FINAL_BOSS.rule },
    enemy: FINAL_BOSS.name, art: FINAL_BOSS.id, phase2: { art: FINAL_PHASE2.art, from: FINAL_PHASE2.from, music: 'finalBoss2' }, taunts: FINAL_BOSS.taunts, bg: FINAL_BG, bgFilter: 'brightness(.6)', tint: 'drop-shadow(0 0 26px rgba(255, 60, 200, 1))',
  });
  const before = save;
  persist(applyFinal(save, out.won, out.points, out.answers));
  if (out.won) {
    for (const c of newCards(before, save).filter(c => c.kind === 'hunt')) cardPops.push({ card: c, mode: 'got' });
    const bounty = defeatBounty('final');
    earn(bounty);
    // エンディングのあとに開く地図（まん中のバグが消えた絵）を読んでおく
    new Image().src = asset(mapArt());
    // 2回目からは、エンディングを流さずに結果の画面にする（もう一度見たいときはギルドカードから見られる。
    // 34回目のプレイテストで、再戦に勝つと約35枚の会話を飛ばせずにもう一度見ることになった）
    if (before.finalDefeated) {
      result(out, {
        head: 'ルートコーズ撃破！',
        notes: [],
        bounty,
        // 何も変えずに同じ相手へまた勝つことはリグレッションテストではないので、用語は使わない（35回目のプレイテスト、テストのプロ）
        line: ['また倒しちゃった！ キミの腕、ぜんぜん落ちてないね。', 'joy'],
        buttons: [['guild', 'ギルドへ', 'sub', () => guild()], ['map', '世界地図へ', '', () => worldMap('final')]],
      });
      return;
    }
    // 手に入れたカード（最後のルートコーズのカードなど）は、話の途中で出さず、見終えてギルドに戻ったときに出す
    const pops = cardPops.splice(0);
    // 初めて倒したときも、結果の画面（正解数・貢献度・「出た問題を見直す」）を出してから、エンディングへ進む。
    // 36回目のプレイテストで、すぐエンディングに入るので、獲得した貢献度もとどめの問題の解説も見られなかった
    result(out, {
      head: '最後のルートコーズ撃破！',
      notes: [],
      bounty,
      line: ['やったぁ！ ……あれ？ ルートコーズのようすが、なにか変……。', 'joy'],
      buttons: [['ending', 'つづきを見る', '', () => showEnding(false, () => {
        cardPops.push(...pops);
        guild(AFTER_ENDING_LINE, true);
      })]],
    });
    return;
  }
  result(out, {
    head: '討伐失敗……',
    notes: [],
    line: qline('finalFallen', QL.FINAL_FALLEN),
    buttons: [['guild', 'ギルドへ戻る', '', () => guild(BACK_HURT)]],
  });
}

// ===== 19・22 エンディング（src/ending.ts の台本を、押すたびに1つずつ進める） =====
/** 確かめるために ?debug で開くと、タイトルにエンディングを見るボタンを出す（記録は変えない） */
const DEBUG = new URLSearchParams(location.search).has('debug');
/** 縦持ちのスマホ。イベント絵を縦長の絵に替える（CSS の縦持ちの決まりと同じ境目） */
const PORTRAIT = '(max-aspect-ratio: 4/5)';
const cgFile = (image: string, tall = matchMedia(PORTRAIT).matches) => `${image}_${tall ? 'tall' : 'wide'}.webp`;
/** エンディングの後ろの絵。イベント絵は横長と縦長の2枚あり、画面の形で選ぶ */
const endingPic = (p: Picture) => p.kind === 'cg'
  ? `<picture class="m-cg"><source media="${PORTRAIT}" srcset="${asset(cgFile(p.image, true))}"><img class="m-bg" src="${asset(cgFile(p.image, false))}" alt=""></picture>`
  : p.image === 'bg_guild.png' ? `${dimBg(p.image)}${clerkStand()}` : `<img class="m-bg" src="${asset(p.image)}" alt="">`;

/** 台詞の窓：地の文・女神（表情の顔）・受付・町の人 */
function endingWindow(s: Extract<EndingStep, { kind: 'say' }>) {
  const text = esc(s.text);
  if (s.who === 'narration') return `<div class="m-bottom"><div class="window m-narration"><p>${text}</p></div></div>`;
  if (s.who === 'clerk') return clerk(text);
  if (s.who === 'town') return `<div class="m-bottom"><div class="window m-talk"><div class="m-talk-body"><b class="m-town">町の人</b><p>${text}</p></div></div></div>`;
  return talk(text, s.mood);
}

/** 女神が書いた再発防止策の紙。behind：台詞の窓の後ろに出したまま（少し上に寄せ、左に立つ女神のぶん右へ寄せる） */
const preventionDoc = (lines: Prevention[], behind = false) => center(`<div class="window m-card m-ending m-prevention">
  <h2>再発防止策</h2>
  <ol>${lines.map(l => `<li>${l.struck ? `<s>${esc(l.struck)}</s> ` : ''}${esc(l.text)}${l.cause ? `<small>（${esc(l.cause)}）</small>` : ''}</li>`).join('')}</ol>
  <p class="m-sign">― 世界の開発者　女神（反省中）</p>
</div>`, behind ? 'm-doc-behind' : '');
/** 横に立たせる女神の立ち絵（紙を出しているときは左、ギルドで受付と並ぶときは右） */
const goddessSide = (mood: Mood, side: 'left' | 'right') => `<img class="m-goddess-side ${side}" src="${asset(GODDESS_STANDS[mood])}" alt="女神">`;

/** quit：見返しているときの「見るのをやめる」（左上。Esc でも押せる）。初めて見るときは出さない */
type EndingRun = { steps: EndingStep[]; done: () => void; quit?: () => void };
/** いま出しているエンディングの「見るのをやめる」（endingStep が台本の1つごとに入れる） */
let endingQuit: (() => void) | undefined;
/** エンディングの画面を描く。見返しているときは、左上に「見るのをやめる」を足す */
function endingRender(id: string, html: string, handlers: Handlers, onShown?: () => void) {
  const quit = endingQuit;
  if (!quit) return render(id, html, handlers, onShown);
  render(id, `${html}<div class="m-topbar m-ending-quit">${backBtn('quit', '見るのをやめる')}</div>`, { ...handlers, quit }, onShown);
}
/** エンディングを見終えて、ギルドに戻ったときの受付のひと言 */
const AFTER_ENDING_LINE = 'これからも依頼は届きます。デグレ退治も、よろしくお願いしますね。';

/** 台本の i 番目を出す。standMood：前の画面で出していた女神の立ち絵の表情（表情が替わるとき重ねて切り替える） */
function endingStep(run: EndingRun, i = 0, standMood?: Mood) {
  const step = run.steps[i];
  const next = (mood?: Mood) => endingStep(run, i + 1, mood);
  endingQuit = run.quit;
  if (!step) return run.done();
  if (step.kind === 'credits') return staffRollView(() => next());
  if (step.kind === 'fin') return endingFin(lastPic(run.steps, i), run.done);
  if (step.kind === 'doc') {
    endingRender(`ending:${step.pic.image}`, `${endingPic(step.pic)}${preventionDoc(step.lines)}${tapNext()}`, { next: () => next() });
    return;
  }
  if (step.kind === 'choice') {
    // 選ぶあいだは、直前の女神のお願いを会話の窓に出しておく
    const asked = run.steps.slice(0, i).reverse().find(s => s.kind === 'say');
    endingRender(`ending:${step.pic.image}`, `${endingPic(step.pic)}
      ${/* 選択肢には先にフォーカスを当てない（会話を送る Enter で「もちろん」に決まっていた。35回目のプレイテスト） */ ''}
      ${center(`<div class="m-ending-choices">${step.options.map((o, k) => btn(`c${k}`, esc(o.label), 'big-button')).join('')}</div>`, 'm-choice-wrap')}
      ${asked?.kind === 'say' ? endingWindow(asked) : ''}`,
    Object.fromEntries(step.options.map((o, k) => [`c${k}`, () => endingLine(
      { kind: 'say', who: 'goddess', text: o.reply[0], mood: o.reply[1], pic: step.pic }, undefined, () => next(),
    )])));
    return;
  }
  const doc = step.doc ? run.steps.slice(0, i).reverse().find(s => s.kind === 'doc') : undefined;
  // 真ん中の立ち絵を出した台詞のあとだけ、次の台詞で表情を重ねて切り替える
  const centered = step.stand && !doc && step.pic.image !== 'bg_guild.png';
  endingLine(step, standMood, () => next(centered ? step.mood : undefined), doc?.kind === 'doc' ? doc.lines : undefined);
}

/**
 * 台詞1つの画面。イベント絵ではない場面では女神を全身の立ち絵で出す：ふだんは真ん中（表情が替わるときは重ねて切り替える）、
 * 再発防止策の紙を出しているときは左、ギルドでは受付と並んで右。doc：再発防止策の紙を後ろに出したまま
 */
function endingLine(s: Extract<EndingStep, { kind: 'say' }>, standMood: Mood | undefined, onNext: () => void, doc?: Prevention[]) {
  const stand = !s.stand || !s.mood ? ''
    : doc ? goddessSide(s.mood, 'left')
    : s.pic.image === 'bg_guild.png' ? goddessSide(s.mood, 'right')
    : goddessStand(s.mood, standMood, standMood ? '' : 'fade-in');
  endingRender(`ending:${s.pic.image}`, `${endingPic(s.pic)}
    ${stand}
    ${doc ? preventionDoc(doc, true) : ''}
    ${endingWindow(s)}
    ${tapNext()}`, { next: onNext });
}

/** i 番目より前で、最後に出していた絵 */
function lastPic(steps: EndingStep[], i: number): Picture {
  const s = steps.slice(0, i).reverse().find(x => 'pic' in x);
  return s && 'pic' in s ? s.pic : { kind: 'bg', image: 'bg_void.png' };
}

/** 「おわり」：最後の絵の上に出す。押すと終わる */
function endingFin(pic: Picture, done: () => void) {
  endingRender('ending:fin', `${endingPic(pic)}<div class="m-shade"></div><div class="m-fin">おわり</div>${tapNext()}`, { next: done });
}

/** スタッフロールが流れる速さ（1秒に何文字ぶんの高さか） */
const ROLL_EM_PER_SEC = 2.6;
/**
 * スタッフロール：白い空間で、名前を下から上へ流す。左右には集めたカードがゆっくり昇っていく（縦持ちでは出さない）。
 * 流れ終わるか、右上の「スキップ」を押すと、最後の「テスト」の欄（プレイヤーの名前）を大きく出して止める。そこで画面のどこかを押すと先へ。
 * 流れているあいだは、画面を押しても Enter でも飛ばない（前の会話を送る勢いで押して、流れ始めてすぐ飛んでいたため）
 */
function staffRollView(done: () => void) {
  const roll = staffRoll(playerName());
  const [test, thanks] = roll.slice(-2);
  const images = CARDS.flatMap(c => (c.image ? [c.image] : []));
  const column = (list: string[]) => `<div class="m-roll-cards"><div>${[...list, ...list].map(src => `<img src="${asset(src)}" alt="">`).join('')}</div></div>`;
  let anim: Animation | undefined;
  const showLast = () => {
    anim?.cancel();
    screen.querySelector<HTMLElement>('.m-roll')!.hidden = true;
    screen.querySelector<HTMLElement>('.m-roll-last')!.hidden = false;
    screen.querySelector<HTMLElement>('.m-skip')!.hidden = true;
    const next = screen.querySelector<HTMLElement>('.m-tap-next')!;
    next.hidden = false;
    next.focus({ preventScroll: true });
  };
  endingRender('ending:credits', `
    <img class="m-bg" src="${asset('bg_void.png')}" alt="">
    <div class="m-roll-side left">${column(images.filter((_, k) => k % 2 === 0))}</div>
    <div class="m-roll-side right">${column(images.filter((_, k) => k % 2 === 1))}</div>
    <div class="m-roll"><div class="m-roll-body">
      <img class="m-roll-logo" src="${asset(UI_ART.logo)}" alt="クイズ異世界テスト無双">
      ${roll.slice(0, -2).map(sec => `<section>${sec.head ? `<h3>― ${esc(sec.head)} ―</h3>` : ''}${sec.lines.map(l => `<p>${esc(l)}</p>`).join('')}</section>`).join('')}
    </div></div>
    <div class="m-roll-last" hidden><h3>― ${esc(test.head ?? '')} ―</h3><p class="m-roll-name">${esc(test.lines[0])}</p><p class="m-roll-thanks">${esc(thanks.lines[0])}</p><span class="m-next-mark" aria-hidden="true">▼</span></div>
    <button class="m-tap-next" data-act="next" aria-label="次へ" hidden></button>${skipBtn()}`, {
    skip: showLast,
    next: done,
  }, () => {
    const box = screen.querySelector<HTMLElement>('.m-roll')!;
    const body = box.querySelector<HTMLElement>('.m-roll-body')!;
    const em = parseFloat(getComputedStyle(body).fontSize);
    const distance = box.clientHeight + body.scrollHeight;
    anim = body.animate([{ transform: `translateY(${box.clientHeight}px)` }, { transform: `translateY(${-body.scrollHeight}px)` }], {
      duration: (distance / (em * ROLL_EM_PER_SEC)) * 1000, easing: 'linear', fill: 'forwards',
    });
    anim.onfinish = showLast;
  });
}

/** 台本に出てくるイベント絵を、いまの画面の形のぶんだけ先に読んでおく */
const preloadCgs = (steps: EndingStep[]) => {
  for (const s of steps) if ('pic' in s && s.pic.kind === 'cg') new Image().src = asset(cgFile(s.pic.image));
};

/**
 * エンディング「再発防止策」（最後のルートコーズを倒したあと）。終わるとギルドへ。
 * watch：記録を変えずに見る（?debug のボタンと、ギルドカードの「思い出」から。再発防止策は挑むのに要る6地域を倒したことにする）。
 * 見終えたら done へ（watch の既定はタイトル）
 */
function showEnding(watch = false, done = watch ? title : () => guild(AFTER_ENDING_LINE, true)) {
  const steps = normalEnding(playerName(), watch ? debugBosses(save.bosses) : save.bosses);
  preloadCgs(steps);
  endingStep({ steps, done, quit: watch ? done : undefined });
}

/** 真のエンディング「次の世界の設計書」（カードを全部そろえて、次にギルドへ戻ったとき）。見終えたら記録に残し、done（既定はタイトル）へ */
function showTrueEnding(watch = false, done = title) {
  const steps = trueEnding(playerName());
  preloadCgs(steps);
  endingStep({ steps, quit: watch ? done : undefined, done: () => {
    if (!watch) persist({ ...save, trueEnding: true });
    done();
  } });
}

// ===== 道具のカード（交換所・持ち物） =====
const TIMING_LABEL: Record<ItemTiming, string> = { battle: '戦闘中に使う', between: '敵を倒したあと', home: '帰るときに使う', passive: '持つだけで効く' };
/** カードの札に書く使う場面。札は小さいので4文字までにする（くわしくは押したときの TIMING_LABEL） */
const TIMING_TAG: Record<ItemTiming, string> = { battle: '戦闘中', between: '倒した後', home: '帰るとき', passive: '持つだけ' };
/** 道具のカード1枚の見た目。長い名前（スナップショット）は字を詰めて枠に収める */
const itemCard = (id: ItemId, attrs = '', tag: 'div' | 'button' = 'div', cls = '') =>
  `<${tag} class="m-item t-${ITEMS[id].timing} ${cls}" title="${esc(ITEMS[id].effect)}" ${attrs}><img src="${asset(ITEMS[id].image)}" alt=""><b${ITEMS[id].name.length > 5 ? ' class="long"' : ''}>${ITEMS[id].name}</b><small>${TIMING_TAG[ITEMS[id].timing]}</small></${tag}>`;

/** 連戦の前に見せる持ち物（持ち枠のカード）。呼び方はギルドのメニューの「持ち物」にそろえる */
const handStrip = () => `
  <div class="m-hand"><span class="m-hand-label">持ち物 ${save.items.length} / ${save.slots}</span>${save.items.map(id => `<img src="${asset(ITEMS[id].image)}" alt="${ITEMS[id].name}" title="${ITEMS[id].name}">`).join('')}</div>`;

const SHOP_LINES = [
  '交換所へようこそ。賞金を道具のカードに換えられますよ。',
  '束の中身は開けるまでわかりません。持ち枠があふれたら、どれかを手放してくださいね。',
  '持ち枠を広げると、連戦に持っていけるカードが増えますよ。少しお高いですけど。',
];

function shop(line = pick(SHOP_LINES)) {
  const price = slotPrice(save.slots);
  render('shop', `
    ${dimBg('bg_guild.png')}
    <div class="m-topbar">${backBtn('back', 'ギルドへ戻る')}<div class="m-heading">交換所</div><span class="m-progress">${coin()}${gold(save.money)}</span></div>
    ${center(`<div class="window m-card m-shop"><div class="m-shop-scroll">
      <div class="m-shop-row">
        <img class="m-shop-icon" src="${asset(UI_ART.pack)}" alt="">
        <div class="m-shop-text"><h3>道具のカードの束</h3><p class="m-note">${PACK.size}枚入り</p></div>
        ${btn('pack', `買う<small>${coin()}${gold(PACK.price)}</small>`, 'big-button', save.money < PACK.price ? 'disabled' : 'data-focus')}
      </div>
      <details class="m-shop-peek">
        <summary>束から出るカード（${ITEM_IDS.length}種）</summary>
        <div class="m-shop-list">${ITEM_IDS.map(id => `<div class="m-shop-item">${itemCard(id)}<p>${esc(ITEMS[id].effect)}</p></div>`).join('')}</div>
      </details>
      <div class="m-shop-row">
        <div class="m-shop-icon"><img src="${asset(UI_ART.slots)}" alt=""><span class="m-shop-count">${save.slots}<small>/${SLOTS.max}</small></span></div>
        <div class="m-shop-text"><h3>持ち枠を広げる</h3></div>
        ${price === null ? '<button class="big-button sub" disabled>最大まで広げた</button>' : btn('slot', `広げる<small>${coin()}${gold(price)}</small>`, 'big-button sub', save.money < price ? 'disabled' : '')}
      </div>
      ${arenaOpen(save) ? '' : `<div class="m-shop-row">
        <img class="m-shop-icon" src="${asset(UI_ART.invite)}" alt="">
        <div class="m-shop-text"><h3>闘技場の招待状</h3><p class="m-note">ギルド闘技場で、ほかの転生者と腕くらべができる。<span class="m-keep">一度きりの品</span></p></div>
        ${btn('invite', `買う<small>${coin()}${gold(INVITE_PRICE)}</small>`, 'big-button sub', save.money < INVITE_PRICE ? 'disabled' : '')}
      </div>`}
      ${dungeonOpen(save) ? '' : `<div class="m-shop-row">
        <img class="m-shop-icon" src="${asset(UI_ART.oldmap)}" alt="">
        <div class="m-shop-text"><h3>古い地図</h3><p class="m-note">地下迷宮の入口が描かれているという地図。<span class="m-keep">一度きりの品</span></p></div>
        ${btn('map', `買う<small>${coin()}${gold(MAP_PRICE)}</small>`, 'big-button sub', save.money < MAP_PRICE ? 'disabled' : '')}
      </div>`}
    </div></div>`, 'm-shop-wrap')}
    ${clerk(line)}`, {
    back: () => guild(),
    pack: () => {
      const r = buyPack(save);
      if (!r) return;
      playSe('buy');
      persist(r.save);
      // 空き枠に全部入るなら、はじめから枠へ入れておく（入った枠のカードがめくれて出る）
      const start = startArrange(save, r.drawn.length);
      const a = autoArrange(start);
      packOpen(a, { fresh: a.slots.flatMap((c, i) => (c && !start.slots[i] ? [i] : [])) });
    },
    // 一度きりの、いちばん高い品なので、買う前に確かめる（押しまちがいで 500G が消えた。31回目のプレイテスト）。はじめは「やめる」を選んでおく
    invite: () => overlay(`
      <div class="window m-hintview m-sell-left">
        <h2>闘技場の招待状を買う？</h2>
        <p class="m-note">賞金 ${coin()}${gold(save.money)} → ${coin()}${gold(save.money - INVITE_PRICE)}</p>
        <div class="m-accept-buttons"><button class="big-button sub" data-pop="close" data-focus>やめる</button><button class="big-button" data-pop="ok">買う（${coin()}${gold(INVITE_PRICE)}）</button></div>
      </div>`, '', {
      ok: () => {
        const s = buyInvite(save);
        if (!s) return;
        playSe('buy');
        persist(s);
        shop('闘技場の招待状、お買い上げありがとうございます。ギルドのメニューに「ギルド闘技場」が出ていますよ。');
      },
    }),
    map: () => {
      const s = buyMap(save);
      if (!s) return;
      playSe('buy');
      persist(s);
      shop('古い地図、お買い上げありがとうございます。世界地図に、地下迷宮の入口を書きこんでおきますね。');
    },
    slot: () => {
      const s = buySlot(save);
      if (!s) return;
      playSe('buy');
      persist(s);
      shop(`持ち枠が ${save.slots}枠 になりました。持っていけるカードが1枚増えますね。`);
    },
  });
}

/**
 * 束を開けたあと：出たカード（置き場）を、持ち枠か捨てる枠へドラッグして入れる。
 * 埋まっている枠へ入れると入れ替わる。いつでも決められ、捨てる枠と置き場に残ったカードは売る（置き場に残っていれば確かめてから）。
 * 空き枠に全部入ったときは置き場を出さない。カードを押すと効き目が出る
 * @param fresh 開けた直後だけ渡す。置き場があれば置き場の全部を、無ければ持ち枠のこの番号の枠のカードを、めくって出す
 * @param sel 押して効き目を見ているカードの場所
 */
function packOpen(a: Arrange, { fresh, sel: picked0 }: { fresh?: number[]; sel?: Spot } = {}) {
  const left = leftInTray(a);
  // 何も押していないときは、置き場の1枚目を選んだ形にして効き目を出す。押すと効き目が出ることに気づかれず、
  // 新しいカードの効き目を読めないまま決めていた（18・36・39回目のプレイテスト）。全部を並べると文ばかりの画面になる
  const firstNew = a.tray.findIndex(c => c !== null);
  const sel: Spot | undefined = picked0 ?? (firstNew >= 0 ? { zone: 'tray', index: firstNew } : undefined);
  const sold = toSell(a).length;
  const picked = (zone: Zone, i: number) => (sel?.zone === zone && sel.index === i ? 'picked' : '');
  const spot = (zone: 'slot' | 'tray', i: number, id: ItemId | null, flip: number | null) =>
    `<div class="m-spot ${zone}${flip === null ? '' : ' fresh'}" data-drop="${zone}" data-index="${i}" ${flip === null ? '' : `style="--i:${flip}"`}>${
      id ? itemCard(id, `data-drag="${zone}" data-index="${i}"`, 'div', picked(zone, i)) : ''}</div>`;
  const selId = sel && (sel.zone === 'trash' ? a.trash[sel.index] : (sel.zone === 'slot' ? a.slots : a.tray)[sel.index]);
  render('pack', `
    ${dimBg('bg_guild.png')}
    ${center(`<div class="window m-card m-arrange">
      <h2>束を開けた！</h2>
      ${selId
        ? `<p class="m-arr-detail"><b>${ITEMS[selId].name}</b><span class="m-item-when">${TIMING_LABEL[ITEMS[selId].timing]}</span>${esc(ITEMS[selId].effect)}</p>`
        : `<p class="m-note">${a.tray.length
          ? '新しいカードを<b>持ち枠</b>へドラッグ'
          : 'いらないカードは<b>捨てる枠</b>へドラッグ'}</p>`}
      ${a.tray.length ? `<div class="m-arr-label">新しいカード<span>（<b>持ち枠</b>へドラッグ）</span></div>
      <div class="m-arr-row m-arr-tray">${a.tray.map((id, i) => spot('tray', i, id, fresh ? i : null)).join('')}</div>` : ''}
      <div class="m-arr-label">持ち枠 ${a.slots.filter(Boolean).length} / ${a.slots.length}</div>
      <div class="m-arr-row m-arr-slots">${a.slots.map((id, i) => spot('slot', i, id, a.tray.length || !fresh?.includes(i) ? null : fresh.indexOf(i))).join('')}${
        Array.from({ length: SLOTS.max - a.slots.length }, () => `<div class="m-spot locked">${mark('lock', '開いていない枠')}</div>`).join('')}</div>
      <div class="m-arr-trash" data-drop="trash" data-index="0">
        <span class="m-arr-trash-label"><span>${mark('trash')}捨てる枠</span><small>1枚につき ${coin()}+${gold(SELL_PRICE)}</small></span>
        <div class="m-arr-trash-cards">${a.trash.map((id, i) => itemCard(id, `data-drag="trash" data-index="${i}"`, 'div', picked('trash', i))).join('') || '<small>ここへ入れたカードは売る</small>'}</div>
      </div>
      <div class="m-accept-buttons">${left.length && a.slots.includes(null) ? btn('fill', '空き枠に全部入れる', 'big-button sub') : ''}${btn('ok', `これで決める${sold ? `（${coin()}+${gold(sold * SELL_PRICE)}）` : ''}`, 'big-button', 'data-focus')}</div>
    </div>`)}`, {
    fill: () => packOpen(fillEmpty(a)),
    ok: () => (left.length ? confirmSellLeft(a) : finishPack(a)),
  }, () => {
    enableDrag((from, to) => packOpen(moveCard(a, from, to)), at => packOpen(a, { sel: at }));
    // めくれる1枚ごとに鳴らす（CSS の m-flip と同じ 0.22秒おき）
    if (fresh) for (let i = 0; i < (a.tray.length || fresh.length); i++) setTimeout(() => playSe('flip'), i * 220);
  });
}

/** 並びを決めて交換所へ戻る。売ったカードがあれば、店の人が引き取ってお金を渡す */
function finishPack(a: Arrange) {
  const sold = toSell(a).length;
  persist(finishArrange(save, a));
  shop(sold ? `${sold}枚、引き取りました。${gold(sold * SELL_PRICE)} をどうぞ。` : 'いいカードは出ましたか？ 持ち物から、いつでも効き目を見られますよ。');
}

/** 新しいカードを置き場に残したまま決めようとしたとき：残ったカードを見せ、売っていいか確かめる。持ち枠が空いていれば、入れ忘れかもしれないので添える */
function confirmSellLeft(a: Arrange) {
  const left = leftInTray(a);
  const empty = a.slots.filter(c => c === null).length;
  overlay(`
    <div class="window m-hintview m-sell-left">
      <h2>残ったカードを売る？</h2>
      <p class="m-note">新しいカードのうち、置いたままの${left.length}枚は売るよ。</p>
      <div class="m-sell-left-cards">${left.map(id => itemCard(id)).join('')}</div>
      ${empty ? `<p class="m-sell-left-warn">持ち枠が${empty}枠、空いているよ</p>` : ''}
      <div class="m-accept-buttons"><button class="big-button sub" data-pop="close" data-focus>やめる</button><button class="big-button" data-pop="ok">売って決める（${coin()}+${gold(toSell(a).length * SELL_PRICE)}）</button></div>
    </div>`, '', { ok: () => finishPack(a) });
}

/**
 * 画面の [data-drag] のカードをつかんで、[data-drop] の場所へ落とせるようにする（マウスでも指でも）。
 * 落としたら onDrop(どこから, どこへ) を、動かさずに離したら onTap(押したカードの場所) を呼ぶ
 */
function enableDrag(onDrop: (from: Spot, to: Spot) => void, onTap: (at: Spot) => void) {
  const spotOf = (el: HTMLElement, attr: 'drag' | 'drop'): Spot => ({ zone: el.dataset[attr] as Zone, index: Number(el.dataset.index) });
  screen.querySelectorAll<HTMLElement>('[data-drag]').forEach(card =>
    card.addEventListener('pointerdown', down => {
      if (down.button !== 0 || transition.busy) return;
      down.preventDefault();
      const box = card.getBoundingClientRect();
      const dx = down.clientX - box.left, dy = down.clientY - box.top;
      // 少し動かしてから、つかんだカードの写しを指の下に出して動かす（元のカードは薄くしておく）。動かさずに離せば押しただけ
      let ghost: HTMLElement | null = null;
      let over: HTMLElement | null = null;
      const move = (e: PointerEvent) => {
        if (!ghost) {
          if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 6) return;
          ghost = card.cloneNode(true) as HTMLElement;
          ghost.classList.add('m-ghost');
          Object.assign(ghost.style, { width: `${box.width}px`, height: `${box.height}px`, fontSize: getComputedStyle(card).fontSize });
          document.body.append(ghost);
          card.classList.add('dragging');
        }
        ghost.style.transform = `translate(${e.clientX - dx}px, ${e.clientY - dy}px) rotate(-4deg)`;
        const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-drop]') ?? null;
        if (target !== over) {
          over?.classList.remove('over');
          target?.classList.add('over');
          over = target;
        }
      };
      const up = (e: PointerEvent) => {
        removeEventListener('pointermove', move);
        removeEventListener('pointerup', up);
        removeEventListener('pointercancel', up);
        if (!ghost) {
          if (e.type === 'pointerup') onTap(spotOf(card, 'drag'));
          return;
        }
        ghost.remove();
        card.classList.remove('dragging');
        over?.classList.remove('over');
        if (over) onDrop(spotOf(card, 'drag'), spotOf(over, 'drop'));
      };
      addEventListener('pointermove', move);
      addEventListener('pointerup', up);
      addEventListener('pointercancel', up);
    }),
  );
}

/** 持ち物：持ち枠に入っている道具のカード。押すと効き目を見て、売ることもできる。はじめは1枚目を選んでおく（効き目の欄を空けない） */
function itemsView(sel: number | undefined = save.items.length ? 0 : undefined) {
  const id = sel === undefined ? undefined : save.items[sel];
  const cell = (i: number) =>
    i < save.items.length
      ? itemCard(save.items[i], `data-act="sel" data-i="${i}"`, 'button', i === sel ? 'picked' : '')
      : `<div class="m-item ${i < save.slots ? 'empty' : 'locked'}"><span>${i < save.slots ? '空き' : mark('lock', '開いていない枠')}</span></div>`;
  render('items', `
    ${dimBg('bg_guild.png')}
    <div class="m-topbar">${backBtn('back', 'ギルドへ戻る')}<div class="m-heading">持ち物</div><span class="m-progress">持ち枠 ${save.items.length} / ${save.slots}　${coin()}${gold(save.money)}</span></div>
    ${center(`<div class="window m-card m-items">
      <div class="m-item-grid slots">${Array.from({ length: SLOTS.max }, (_, i) => cell(i)).join('')}</div>
      <div class="m-item-detail">${id
        ? `<h3>${ITEMS[id].name}</h3><div class="m-item-when">${TIMING_LABEL[ITEMS[id].timing]}</div><p>${esc(ITEMS[id].effect)}</p>
           <div class="m-accept-buttons">${btn('sell', `売る（${coin()}+${gold(SELL_PRICE)}）`, 'big-button sub')}</div>`
        : ''}</div>
    </div>`)}`, {
    back: () => guild(),
    sel: el => itemsView(Number(el.dataset.i)),
    sell: () => {
      if (sel === undefined) return;
      persist(sellItems(save, [sel]));
      itemsView(save.items.length ? Math.min(sel, save.items.length - 1) : undefined);
    },
  });
}

// ===== 手配書（指名手配バグ） =====
const questionOf = (id: string) => ALL_QUESTIONS.find(q => q.id === id);
/** ギルドの手配書の危険度：問題の難しさ（「難しい」は★3つ、「ふつう」は★2つ） */
const danger = (id: string) => (difficulty(id) === 'hard' ? '★★★' : '★★');
const OWN_SHOWN = 30;
/** 見出しの横の札。ギルドの手配書・手がかりの手配書は、まちがえると、はがされる（自分の手配書は何度でも挑める）。特別依頼の「負けても何も失わない」は、受ける画面と二重なので札にしない */
const ONCE_LABEL = '<span class="m-board-tag once">挑戦は一度きり</span>';
/** 掲示板の区切りの見出し：木の板に名前を書き、決まりの札があれば板の右端に打ちつける */
const boardHead = (title: string, tag = '', attrs = '') => `<div class="m-board-head" ${attrs}><span class="m-board-plank">${title}</span>${tag}</div>`;
/** 自分の手配書。ギルドの手配書・手がかりの手配書にもなっている問題は、そちらにだけ出す */
const ownPosters = () => ownWanted(save).filter(id => !save.guildWanted.includes(id) && !save.clueWanted.includes(id) && questionOf(id));
/** 手がかりの手配書の問題が、どの正解のカードの問題か */
const clueCardOf = (id: string) => CARDS.find(c => c.kind === 'answer' && c.questions!.includes(id));

/** @param toClue 手がかりの手配書のところまで流して見せる（ブックで手がかりを買って来たとき） */
function wantedBoard(toClue = false) {
  persist(refillGuildWanted(save));
  const guildIds = save.guildWanted.filter(id => questionOf(id));
  const clueIds = save.clueWanted.filter(id => questionOf(id) && !save.guildWanted.includes(id));
  const own = ownPosters();
  // 西部劇の手配書のつくり：大きな WANTED、真ん中に似顔絵、罪状、いちばん下に大きく賞金、発行元の印。紙ごと押すと討伐に行く
  const poster = (id: string) => {
    const r = regionOf(questionOf(id)!.genre);
    return `<button class="m-poster" data-act="hunt" data-id="${id}">
      <span class="m-poster-head">WANTED</span>
      <span class="m-poster-sub">― 指名手配 ―</span>
      <span class="m-poster-pic"><img src="${asset(enemyArt(wantedArtId(id, r.genre)))}" alt="" style="filter:sepia(.85) contrast(1.15) brightness(.85)"></span>
      <span class="m-poster-crime">罪状：<b>${r.label}</b>の難問</span>
      <span class="m-poster-k">危険度 ${danger(id)}</span>
      <span class="m-poster-reward"><small>REWARD</small><b>${gold(BOUNTY.guild)}</b></span>
      <span class="m-poster-foot">冒険者ギルド</span>
      <span class="m-poster-stamp">未討伐</span>
      <span class="m-poster-go">討伐に行く ▶</span>
    </button>`;
  };
  const row = (id: string) => {
    const q = questionOf(id)!;
    const r = regionOf(q.genre);
    const text = q.text.length > 40 ? q.text.slice(0, 40) + '…' : q.text;
    const reward = save.clueWanted.includes(id) ? `${NO(clueCardOf(id)!.no)} の手がかり` : gold(BOUNTY.own);
    return `<div class="m-own-row"><i class="m-lv lv-${LEVEL_CLASS[r.level]}">${r.label}</i><span>${esc(text)}</span><b>${reward}</b>${btn('hunt', '討伐', 'm-tool-btn', `data-id="${id}"`)}</div>`;
  };
  // 特別依頼は、掲示板のいちばん上に「特別」の印つきで貼る
  const specials = specialsOpen(save);
  const notice = (x: Special) => `<button class="m-notice" data-act="special" data-key="${x.key}">
      <span class="m-notice-seal">特別</span>
      <span class="m-notice-title">${x.title}</span>
      <span class="m-notice-from">依頼主：${x.giver}</span>
      <span class="m-notice-body">${x.note}</span>
      <span class="m-notice-reward">お礼：<b>${x.item}</b>（${regionOf(x.genre).place}へ行けるようになる）</span>
    </button>`;
  render('wanted', `
    ${dimBg('bg_guild.png')}
    <div class="m-topbar">${backBtn('back', 'ギルドへ戻る')}<div class="m-heading">掲示板</div><span class="m-progress">${coin()}${gold(save.money)}</span></div>
    <div class="window m-wanted"><div class="m-wanted-body">
      ${specials.length ? `${boardHead('特別依頼', '')}
      <div class="m-notices">${specials.map(notice).join('')}</div>` : ''}
      ${boardHead('ギルドの手配書', ONCE_LABEL)}
      <div class="m-posters">${guildIds.map(poster).join('') || '<p class="m-note">いまは貼られていない</p>'}</div>
      ${clueIds.length ? `${boardHead('手がかりの手配書', ONCE_LABEL, 'id="clueBoard"')}
      <div class="m-own">${clueIds.map(row).join('')}</div>` : ''}
      ${boardHead('自分の手配書')}
      ${own.length
        ? `<div class="m-own">${own.slice(0, OWN_SHOWN).map(row).join('')}</div>${own.length > OWN_SHOWN ? `<p class="m-note">ほか ${own.length - OWN_SHOWN}件（新しくまちがえた順に ${OWN_SHOWN}件まで出す）</p>` : ''}`
        : '<p class="m-note">まちがえた問題が、ここに貼られる</p>'}
    </div></div>`, {
    back: () => guild(),
    hunt: el => void hunt(el.dataset.id!),
    special: el => specialAccept(specials.find(x => x.key === el.dataset.key)!),
  }, () => toClue && screen.querySelector('#clueBoard')?.scrollIntoView({ block: 'start' }));
}

// ===== 特別依頼（特殊クエスト） =====
function specialAccept(x: Special) {
  const r = regionOf(x.genre);
  const [say, mood] = pickLine('guild.special', SPECIAL_ACCEPT)(r.place);
  render('special', `
    ${dimBg('bg_guild.png')}
    ${clerkStand('', mood)}
    ${center(`<div class="window m-card m-accept">
      <div class="m-accept-head">特別依頼</div>
      <div class="m-accept-body">
        <img class="m-accept-enemy" src="${asset(enemyArt(`special-${x.key}`))}" alt="">
        <div>
          <h2>${x.title}</h2>
          <dl class="m-dl"><dt>依頼主</dt><dd>${x.giver}</dd><dt>相手</dt><dd>${x.enemy}</dd><dt>出題</dt><dd>${r.label}のやさしい問題</dd><dt>お礼</dt><dd>${x.item}（${r.place}へ行ける）</dd><dt>負けたら</dt><dd>何も失わない。また受けられる</dd></dl>
          <p class="m-note">${x.note}</p>
        </div>
      </div>
      <div class="m-accept-buttons">${btn('back', 'あとで', 'big-button sub')}${btn('go', '受ける', 'big-button', 'data-focus')}</div>
    </div>`, 'with-clerk')}
    ${clerk(say, '', mood)}`, {
    back: () => wantedBoard(),
    go: () => void specialBattle(x),
  });
}

/** 特別依頼で開いた地域のポップアップ。絵は世界地図からその地域のあたりを切り出したもの */
const regionPop = (genre: GenreId): NewsPop => ({ news: `${regionOf(genre).place}への道が開いた！`, image: `pop_${genre}.webp` });

async function specialBattle(x: Special) {
  const r = regionOf(x.genre);
  const before = save;
  const out = await fight({
    kind: 'quest', questions: fresh(specialQuestions(x.genre)), inOrder: true,
    config: { ...DEFAULT_CONFIG, intents: true, enemyMaxHp: 40, enemyAttack: 20, clearBonus: 50 },
    enemy: x.enemy, art: `special-${x.key}`, taunts: x.taunts, bg: r.bg,
  });
  persist(applyBattle(save, battleResult(out, x.genre)));
  if (out.won) persist(winSpecial(save, x.key));
  // 開いた地域は大きく知らせる（ギルドで同じ知らせをもう一度出さないよう、知らせずみにする）
  if (!regionOpen(before, x.genre) && regionOpen(save, x.genre)) {
    cardPops.push(regionPop(x.genre));
    if (!save.notified.includes(x.genre)) persist({ ...save, notified: [...save.notified, x.genre] });
  }
  popExamReady(before);
  result(out, {
    head: out.won ? '依頼達成！' : '依頼失敗……',
    notes: [],
    line: out.won ? qline('specialWon', QL.SPECIAL_WON)(x.item, r.place) : ['あとちょっと！ 解説を読んだら、もう一回いってみよう。', 'explain'],
    buttons: out.won
      ? [['guild', 'ギルドへ', 'sub', () => guild()], ['map', `${r.place}を見に行く`, '', () => worldMap(x.genre)]]
      : [['guild', 'ギルドへ', 'sub', () => guild()], ['retry', 'もう一度受ける', '', () => void specialBattle(x)]],
  });
}

// ===== 地下迷宮 =====
/** 地下迷宮の女神の台詞を、場面ごとに「全部を一度ずつ出すまで同じものを出さない」で選ぶ（dungeonLines.ts）。連戦・手配書・試験は qline（questLines.ts） */
const dline = <T>(key: string, list: readonly T[]): T => pickLine(`dungeon.${key}`, list);
const qline = <T>(key: string, list: readonly T[]): T => pickLine(`quest.${key}`, list);
/** 台詞の後ろに、改行して決まった知らせ（ボスのルールなど）を足す */
const withNote = ([text, mood]: GoddessLine, note: string): GoddessLine => [note ? `${text}<br>${note}` : text, mood];
const ALL_ENEMIES = REGIONS.flatMap(r => r.quests.map(q => ({ q, r })));
const hasRelic = (d: Delve, r: RelicId) => !!d.relics?.includes(r);

/** n階の敵と戦う（ふつうの敵・強敵・分野の扉の敵）。10階は迷宮の主 */
async function floorBattle(d: Delve, resume?: { enemy: string; battle: BattleSave }) {
  const lord = d.floor >= DUNGEON_FLOORS;
  const elite = !lord && d.room === 'elite';
  // 続きから戦うときは、読み込み直す前と同じ敵
  const { q } = (resume && ALL_ENEMIES.find(e => e.q.id === resume.enemy)) || pick(ALL_ENEMIES);
  // 分野の扉を通ったら、その分野の問題だけ
  const pool = d.genre ? ALL_QUESTIONS.filter(x => x.genre === d.genre) : ALL_QUESTIONS;
  const before = save;
  const out = await fight({
    resume: resume?.battle, onCheckpoint: battle => storeJourney({ kind: 'dungeon', step: 'battle', delve: d, enemy: q.id, battle }),
    kind: lord ? 'boss' : 'quest', questions: askedLast(fresh(pool), d.asked ?? []), inOrder: true, config: roomConfig(d),
    enemy: lord ? DUNGEON_LORD.name : elite ? `強敵 ${q.enemy}` : q.enemy, taunts: lord ? DUNGEON_LORD.taunts : q.taunts,
    art: lord ? 'dungeon-lord' : q.id, tint: lord || elite ? BOSS_GLOW : undefined, music: battleMusic(lord || elite ? 'boss' : 'quest', true),
    // 降りるほど暗くする
    // 迷宮の主は、いちばん奥の広間で戦う
    bg: lord ? DUNGEON_PLACE_BG.lord : DUNGEON_BG, bgFilter: `brightness(${(1 - d.floor * 0.04).toFixed(2)})`, startHp: d.hp, streak: d.streak, asked: d.asked,
    toggle: hasRelic(d, 'toggle'), ally: !!d.next?.pair, review: !!d.next?.review, relics: d.relics, place: `地下${d.floor}階 / ${DUNGEON_FLOORS}`,
  });
  persist({ ...countAnswers(save, out.answers), points: save.points + out.points });
  const noted = noteAnswers(d, out.answers, out.points);
  if (!out.won && isExhausted(out.state)) {
    // 正解したターンの反撃で力尽きたときは、預かりの賞金を持ち帰る
    persist(bankDelve(save, d));
    clearJourney();
    popExamReady(before);
    result(out, {
      head: `地下${d.floor}階で力尽きて帰還`,
      notes: [...(delvePayout(d) ? [`預かりの賞金 ${gold(delvePayout(d))} を<br>持ち帰った`] : []), ...repaidNote(d)],
      stats: [['正解数', `${out.state.correctCount} / ${out.state.answeredCount}`, 'check'], ['獲得した貢献度', `+ ${out.points}`, 'merit'], ['いちばん深く', `地下${save.tally.dungeonBest}階まで突破`]],
      line: dline('exhausted', DL.DELVE_EXHAUSTED),
      buttons: [['guild', 'ギルドへ戻る', '', () => guild(BACK_HURT)]],
    });
    return;
  }
  if (!out.won) {
    clearJourney();
    popExamReady(before);
    result(out, {
      head: `地下${d.floor}階で力尽きた……`,
      notes: d.money ? [`預かりの賞金 ${gold(d.money)} を<br>落としてしまった……`] : [],
      stats: [['正解数', `${out.state.correctCount} / ${out.state.answeredCount}`, 'check'], ['獲得した貢献度', `+ ${out.points}`, 'merit'], ['いちばん深く', `地下${save.tally.dungeonBest}階まで突破`]],
      line: dline('fallen', DL.DELVE_FALLEN),
      buttons: [['guild', 'ギルドへ戻る', '', () => guild(BACK_HURT)]],
    });
    return;
  }
  const next = winFloor(noted, out.state.playerHp, out.answers.map(a => a.id), out.state.streak);
  persist(noteDepth(save, next));
  if (lord) {
    const cleared = { ...next, money: next.money + lordMoney(next) };
    const stakeBack = (cleared.stake ?? 0) * 2;
    const total = delvePayout(cleared) + stakeBack;
    const was = save.tally.dungeonLordQ ? stoneRows().find(x => x.member.me)?.no : undefined;
    const record = [save.tally.dungeonVows, save.tally.dungeonLordQ].join();
    persist(bankDelve(noteClear(save, cleared, out.answers.length), cleared, true));
    // 石碑の記録が塗りかわったら（はじめての踏破・誓約が増えた・主を早く倒した）、新しい順位を出す
    const mine = stoneRows().find(x => x.member.me);
    if (mine && [save.tally.dungeonVows, save.tally.dungeonLordQ].join() !== record) cardPops.push({ stone: mine.no, ...(was !== undefined ? { was } : {}), record: dungeonRecord(mine.member) });
    clearJourney();
    popExamReady(before);
    result(out, {
      head: '地下迷宮 踏破！',
      // 数字は潜り全体のもの（主の1戦ぶんだけ出していたころは、正解数は主戦・最大連続正解は潜り全体と範囲がそろわず、賞金の内訳も無かった。22・23回目のプレイテスト）
      stats: [
        ['この潜りの正解数', `${next.hits ?? 0} / ${next.answered ?? 0}`, 'check'],
        ['迷宮の主', `${out.answers.length}問で撃破`, 'flame'],
        ['この潜りの貢献度', `+ ${next.earned ?? 0}`, 'merit'],
        ['残りHP', `${next.hp} / ${delveMaxHp(next)}`, 'heart'],
      ],
      notes: [
        ...(next.vows?.length ? [`誓約${next.vows.length}つで踏破！`] : []),
        clearedMoneyNote(next.money, lordMoney(next), cleared.money - delvePayout(cleared), stakeBack),
      ],
      bounty: total,
      hp: next.hp,
      maxHp: delveMaxHp(next),
      line: next.vows?.length ? dline('clearedVowed', DL.DELVE_CLEARED.filter(l => !l[0].includes('誓約'))) : dline('cleared', DL.DELVE_CLEARED),
      buttons: [['guild', 'ギルドへ', '', () => guild()]],
    });
    return;
  }
  popExamReady(before);
  // 強敵を倒したら、遺物を3つから選び、そのあとふつうのごほうびも選ぶ（もう全部持っていれば、ふつうのごほうびだけ）
  const offers = elite ? relicChoices(next, Math.random, ELITE_RELICS) : [];
  if (offers.length) {
    storeJourney({ kind: 'dungeon', step: 'relic', delve: next, offers, reward: true });
    result(out, {
      head: `強敵を倒した！`,
      notes: [],
      hp: next.hp,
      maxHp: delveMaxHp(next),
      more: [['預かりの賞金', gold(next.money), 'coin']],
      line: dline('elite', DL.ELITE_WON),
      buttons: [['relic', '遺物を選ぶ', '', () => relicPick(next, offers, 'reward')]],
    });
    return;
  }
  // ごほうびを1つ選ぶ
  storeJourney({ kind: 'dungeon', step: 'reward', delve: next });
  result(out, {
    head: `地下${d.floor}階 突破！`,
    notes: rewardOptions(save).includes('item') ? [] : [FULL_SLOTS],
    hp: next.hp,
    maxHp: delveMaxHp(next),
    more: [['預かりの賞金', gold(next.money), 'coin']],
    // 罠とフレーキーなテストが重なったら、2倍と半分で打ち消し合うので、ふつうの台詞
    line: next.doubled && !next.halved ? dline('reward2', DL.REWARD_INTRO_DOUBLED) : next.halved && !next.doubled ? dline('rewardHalf', DL.REWARD_INTRO_HALVED) : dline('reward', DL.REWARD_INTRO),
    buttons: rewardButtons(next),
  });
}

const FULL_SLOTS = '持ち枠が埋まっているので、<br>道具のカードは拾えない';
/** 階を倒したあとのごほうびのボタン。next は次の階へ進んだあと（倒した階は next.floor - 1） */
function rewardButtons(next: Delve): Choice[] {
  const label: Record<Reward, string> = {
    heal: `HPを${HEAL_REWARD}回復`,
    money: `+${gold(rewardMoney(next))}（預かり）`,
    item: '道具のカードを1枚',
  };
  return rewardOptions(save).map(k => [k, label[k], '', () => {
    const got = takeReward(save, next, k);
    persist(got.save);
    if (k === 'heal') playSe('heal');
    if (got.item) cardPops.push({ got: 'item', id: got.item, title: `「${ITEMS[got.item].name}」を拾った！` });
    delveBetween(got.delve, got.item
      ? dline('rewardItem', DL.REWARD_ITEM)(ITEMS[got.item].name)
      : k === 'heal' ? dline('rewardHeal', DL.REWARD_HEALED)(got.delve.hp) : dline('rewardMoney', DL.REWARD_MONEY)(gold(got.delve.money - next.money)));
  }] as const);
}

/** 入口で選んでいる準備と誓約（ページを開いているあいだ、次に潜るときも残る）。誓約は地域の連戦とは別に覚える（迷宮で立てた誓約が、地域の出発画面でも選ばれたままだった。23回目のプレイテスト） */
let prepPick: PrepId[] = [];
let delveVowPick: VowId[] = [];

/** 自分の踏破の記録（名簿・石碑の行）。踏破していなければ dungeon は無い */
const meWithDungeon = (): Member => {
  const { owned } = collectionRate(save);
  const t = save.tally;
  return { name: playerName(), rank: save.rank, points: save.points, cards: owned, me: true, ...(t.dungeonLordQ > 0 ? { dungeon: { vows: t.dungeonVows, lordQ: t.dungeonLordQ } } : {}) };
};
const dungeonRecord = (m: Member) => (m.dungeon ? `${m.dungeon.vows ? `誓約${m.dungeon.vows}つ` : '誓約なし'}・主を${m.dungeon.lordQ}問` : '');

/**
 * 地下迷宮の入口：踏破者の石碑を見て、準備を買い、誓約を立てて（一度踏破してから）潜る。
 * - 準備は任意で、ギルドの所持金で買う（お金の使い道を作る。迷宮だけの物を売る）
 * - 誓約は1つにつき賭け金を払い、踏破したら倍で返る（慣れた人の緊張感。誓約なしならタダで練習できる）
 * - 石碑には、ギルド名簿の転生者と自分の踏破の記録を並べる（踏破の価値を見せる。2026-12-08）
 */
function dungeonGate(said?: GoddessLine) {
  const open = dungeonVowsOpen(save);
  const vows = open ? VOW_IDS.filter(v => delveVowPick.includes(v)) : [];
  const preps = PREP_IDS.filter(p => prepPick.includes(p));
  const cost = gateCost(vows, preps);
  const short = cost > save.money;
  // 石碑は押すと開く（入口の窓の中に並べていたころは、準備・誓約と詰めこまれて見にくかった）。ここには自分の順位だけ。
  // まだ刻まれていないときは何も書かない（「キミの名前はまだ刻まれていない」と、分かっていることを突きつけていた。2026-12-08）
  const mine = stoneRows().find(x => x.member.me);
  const stone = `<button class="m-stone-open" data-act="stone"><img src="${asset('dungeon/stone_tablet.webp')}" alt=""><span><b>踏破者の石碑</b>${
    mine?.member.dungeon ? `<small>キミは ${mine.no}位（${dungeonRecord(mine.member)}）</small>` : ''}</span><i>見る ▶</i></button>`;
  const prepList = `<div class="m-vows m-preps">
      <div class="m-vows-head">準備</div>
      <div class="m-vow-list">${PREP_IDS.map(p => `<button class="m-vow${preps.includes(p) ? ' on' : ''}" data-act="prep" data-prep="${p}" aria-pressed="${preps.includes(p)}"><b>${PREPS[p].name}</b><small>${PREPS[p].note}（${gold(PREPS[p].price)}）</small></button>`).join('')}</div>
    </div>`;
  const vowList = open
    ? `<div class="m-vows">
        <div class="m-vows-head">誓約<small>${vows.length ? `${vows.length}つ：賭け金 ${gold(VOW_STAKE * vows.length)}。踏破すれば倍で返り、記録に残る` : `1つにつき ${gold(VOW_STAKE)} を賭け、踏破すれば倍で返る`}</small></div>
        <div class="m-vow-list">${VOW_IDS.map(v => `<button class="m-vow${vows.includes(v) ? ' on' : ''}" data-act="vow" data-vow="${v}" aria-pressed="${vows.includes(v)}"><b>${VOWS[v].name}</b>${VOWS[v].note ? `<small>${VOWS[v].note}</small>` : ''}</button>`).join('')}</div>
      </div>`
    : '<p class="m-note">一度踏破すると、誓約を立てて潜れるようになる</p>';
  // 「もどる」と「もぐる」は字面が似ていて押しまちがえやすいので、行き先の分かる言葉にする
  const goLabel = vows.length ? `誓約${vows.length}つで出発` : '出発する';
  // 台詞は入口に来たときに1回だけ選ぶ（押すたびに選び直すと、携帯食を押したのに誓約の話になっていた。24回目のプレイテスト）
  const base = said ?? (open ? dline('gate', DL.GATE_OPEN) : dline('gateFirst', DL.GATE_FIRST));
  const line: GoddessLine = short ? ['お金が足りないみたい……。準備か誓約を減らそう。', 'worry'] : base;
  render('delve', `
    ${dimBg(DUNGEON_PLACE_BG.gate)}
    ${center(`<div class="window m-card m-result-card m-delve m-gate">
      <h2>忘れられた地下迷宮</h2>
      ${stone}
      ${prepList}
      ${vowList}
      <div class="m-gate-foot">
        <p class="m-gate-cost${short ? ' short' : ''}">支払い ${gold(cost)}<span>所持金 ${gold(save.money)}</span></p>
        <div class="m-accept-buttons">${btn('back', '地図へ戻る', 'big-button sub')}${btn('go', goLabel, 'big-button', short ? 'disabled' : 'data-focus')}</div>
      </div>
    </div>`, 'm-tall')}
    ${talk(...line)}`, {
    prep: el => {
      const p = el.dataset.prep as PrepId;
      prepPick = prepPick.includes(p) ? prepPick.filter(x => x !== p) : [...prepPick, p];
      dungeonGate(base);
    },
    vow: el => {
      const v = el.dataset.vow as VowId;
      delveVowPick = delveVowPick.includes(v) ? delveVowPick.filter(x => x !== v) : [...delveVowPick, v];
      dungeonGate(base);
    },
    stone: () => openStone(),
    back: () => worldMap('dungeon'),
    go: () => {
      const got = prepareDelve(save, vows, preps);
      if (!got) return;
      persist(got.save);
      // 準備はその潜りだけの物なので、次の入口では選び直す（前の選択が残っていて、気づかずに払いそうになった。24回目のプレイテスト）
      prepPick = [];
      // 遺物の準備：出発のときに3つから1つ選んでから、1階へ
      if (preps.includes('relic')) return relicPick(got.delve, relicChoices(got.delve, Math.random, ELITE_RELICS), 'start');
      void floorBattle(got.delve);
    },
  });
}

/** 石碑の並び：踏破した転生者と自分（誓約が多いほど上、同じなら迷宮の主を早く倒したほど上） */
/**
 * 名簿と石碑に並べるほかの転生者：決まった顔ぶれ（NPC）に、置き場から取った本物の転生者を混ぜる。
 * NPC は消さない（遊ぶ人が少ないうちに名簿がほぼ空になり、自分がすぐ1位になるため。docs/backend.md）
 */
const others = (): Member[] => [...OTHERS, ...boardOthers()];
const stoneRows = () => rosterRows('dungeon', others(), meWithDungeon(), collectionRate(save).total).map((member, i) => ({ no: i + 1, member }));
/** 石碑に刻む人数（その外なら、区切りの下に自分） */
const STONE_LIMIT = 10;

/** 踏破者の石碑を、石の板の窓で開く。閉じるボタン・Esc・外側を押すと閉じる */
function openStone() {
  const rows = stoneRows();
  const view = rosterTop(rows.map(x => x.member), STONE_LIMIT);
  const row = ({ no, member: x }: { no: number; member: Member }) =>
    `<li class="${x.me ? 'me' : ''}"><span>${no}</span><b>${x.me ? `${nameOf()}（キミ）` : esc(x.name)}</b><small>${dungeonRecord(x)}</small></li>`;
  const pop = document.createElement('div');
  pop.className = `m-stonepop${FX ? '' : ' still'}`;
  // 石の板の絵は CSS の変数で渡すので、絶対の URL にする（相対のままだと、ビルドした版では CSS ファイルの場所から数えられて、絵が出なかった）
  pop.innerHTML = `
    <div class="m-stonepop-shade" data-stone="close"></div>
    <div class="m-stonepop-tablet" role="dialog" aria-label="踏破者の石碑" style="--stone: url('${new URL(asset('dungeon/stone_tablet.webp'), document.baseURI).href}')">
      <h2>踏破者の石碑</h2>
      <p class="m-stonepop-rule">誓約が多いほど上。同じなら、迷宮の主を早く倒した人が上</p>
      <ol>${view.top.map(row).join('')}${view.me ? `${view.gap ? '<li class="gap" aria-hidden="true">⋮</li>' : ''}${row(view.me)}` : ''}</ol>
      ${save.tally.dungeonLordQ ? '' : '<p class="m-stonepop-note">踏破すると、ここにキミの名前が刻まれる</p>'}
      <button class="big-button" data-stone="close">閉じる</button>
    </div>`;
  const back = document.activeElement as HTMLElement | null;
  screen.inert = true;
  game.append(pop);
  const close = () => {
    removeEventListener('keydown', onKey);
    screen.inert = false;
    pop.remove();
    back?.focus({ preventScroll: true });
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close();
  };
  addEventListener('keydown', onKey);
  pop.querySelectorAll<HTMLElement>('[data-stone="close"]').forEach(el => el.addEventListener('click', () => {
    playSe('select');
    close();
  }));
  pop.querySelector<HTMLButtonElement>('button[data-stone]')?.focus({ preventScroll: true });
}

/** 持っている遺物の並び（名前と効き目）。無ければ空 */
function relicList(d: Delve): string {
  if (!d.relics?.length) return '';
  // 名前は閉じたままでも並べる（開かないと何を持っているか分からなかったため。21回目のプレイテスト）。効き目は開いて読む
  const chips = d.relics.map(r => `<span class="m-relic-chip"><img src="${asset(RELICS[r].image)}" alt="">${RELICS[r].name}</span>`).join('');
  return `<details class="m-relics"><summary><b>遺物</b>${chips}<small>効き目</small></summary>${d.relics.map(r =>
    `<div class="m-relic"><img src="${asset(RELICS[r].image)}" alt=""><span><b>${RELICS[r].name}</b><small>${RELICS[r].effect}</small></span></div>`).join('')}</details>`;
}

/** 次に戦う階だけの効き目と、技術的負債（階のあいだに出す） */
function delveNotes(d: Delve): string {
  const vowed = (d.vows ?? []).filter(v => v in VOWS);
  const notes = [
    ...(d.next?.trap ? [hasRelic(d, 'lamp') ? '次に戦う階は本番環境：モニタリングの灯で予告は見える（賞金2倍）' : '次に戦う階は本番環境：敵の予告が見えない（賞金2倍）'] : []),
    ...(d.next?.pair ? ['ペアテストの仲間：次に戦う階で、選択肢を1つ消してくれる'] : []),
    ...(d.next?.review ? ['レビューのお礼：次に戦う階で、最初のまちがいを1回だけダメージなしで答え直せる'] : []),
    ...(d.next?.flaky ? [`フレーキーなテストを隔離：次に戦う階は、どの問題も制限時間+${FLAKY_SECONDS}秒（その階の賞金は半分）`] : []),
    ...(d.relics?.includes('hammer') ? [`リファクタリングの槌：最大HP ${MAX_HP} → ${delveMaxHp(d)}（階を突破するたびに+${HAMMER_HP}）`] : []),
    ...(vowed.length ? [`誓約 ${vowed.map(v => VOWS[v].short).join('・')}：どの階にも効く。賭け金 ${gold(d.stake ?? 0)} は、踏破すれば倍で返る`] : []),
    ...(d.debt ? [`技術的負債 ${d.debt}：この先の敵のHPが${Math.round(DEBT_HP * d.debt * 100)}%多い。借りた ${gold(d.borrowed ?? 0)} は、帰るときに預かりの賞金から返す`] : []),
  ];
  return notes.length ? `<ul class="m-delve-notes">${notes.map(n => `<li>${n}</li>`).join('')}</ul>` : '';
}

/** 踏破したときの賞金の内訳：預かりの賞金＋迷宮の主の賞金−技術的負債の返済＋誓約の賭け金 */
const clearedMoneyNote = (kept: number, lord: number, repaid: number, stake: number) =>
  `賞金の内訳<br>預かり ${gold(kept)} ＋ 迷宮の主 ${gold(lord)}${repaid ? `<br>− 技術的負債の返済 ${gold(repaid)}` : ''}${stake ? `<br>＋ 賭け金が倍で ${gold(stake)}` : ''}`;

/** 技術的負債で借りた分を返したことの知らせ（結果の画面）。借りていなければ空 */
const repaidNote = (d: Delve): string[] => {
  const repaid = d.money - delvePayout(d);
  return repaid ? [`技術的負債の ${gold(repaid)} を<br>返した`] : [];
};

/** 階のあいだ：地上へ帰るか、次の部屋を2つの扉から選ぶ（次が10階なら迷宮の主へ）。応急手当も使える */
function delveBetween(d: Delve, line: GoddessLine) {
  const lordNext = d.floor >= DUNGEON_FLOORS;
  // 迷宮の主の手前では、休憩所で1回だけ回復する（読み込み直しや応急手当で描き直しても、2回は効かない）
  const here: Delve = lordNext ? restBeforeLord(d) : { ...d, ...doorsFor(d) };
  // 迷宮の主の手前に着いたときは、休憩所で回復したあとのHPを言う台詞にする（前の階の台詞のままだと、回復前の数字やお金の話になっていた）
  if (lordNext && !d.lordRested) {
    line = dline('lordFront', DL.LORD_FRONT)(here.hp);
    playSe('heal');
  }
  storeJourney({ kind: 'dungeon', step: 'between', delve: here });
  const max = delveMaxHp(here);
  const canAid = save.items.includes('firstaid') && here.hp < max;
  const doors = here.doors ?? [];
  // 部屋の説明と、倒れたときに失うものの説明は、初めてのときだけ出す（毎階出していて、同じ説明を何十回も読ませていた。2026-12-08）。
  // 扉の絵と部屋の名前で、何の部屋かは分かる
  const fresh = unseenNotes(save, [...doors.map(r => `room:${r}`), 'delve-risk']);
  persist(seeNotes(save, fresh));
  // 扉は、開いた扉の向こうに部屋の中身が見える絵のカードにする（小さな印と文字だけでは、選ぶ楽しさが無かった）
  const door = (r: Room, i: number) => `<button class="m-door" data-act="door${i}" data-room="${r}"><img class="m-door-art" src="${asset(ROOMS[r].door)}" alt=""><span><b>${ROOMS[r].name}</b>${fresh.includes(`room:${r}`) ? `<small>${ROOMS[r].note}</small>` : ''}</span></button>`;
  render('delve', `
    ${dimBg(lordNext ? DUNGEON_PLACE_BG.rest : DUNGEON_BG)}
    ${center(`<div class="window m-card m-result-card m-delve">
      <h2>地下${here.floor - 1}階 → 地下${here.floor}階</h2>
      <div class="m-delve-cols${lordNext ? ' lord' : ''}">
        <div class="m-delve-info">
          ${lordNext ? '' : routePath(here.floor - 1, DUNGEON_FLOORS, `【ボス】${DUNGEON_LORD.name}`, `地下${DUNGEON_FLOORS}階`)}
          <div class="m-result">${statList([['HP', `${here.hp} / ${max}`, 'heart'], ['預かりの賞金', gold(here.money), 'coin']])}</div>
          ${relicList(here)}
          ${delveNotes(here)}
        </div>
        ${lordNext
          ? `<div class="m-delve-pick"><p class="m-note m-lord-rest">迷宮の主の手前の休憩所で、ひと息ついた（HP +${LORD_REST}。最大HPまで）</p>${routePath(here.floor - 1, DUNGEON_FLOORS, `【ボス】${DUNGEON_LORD.name}`)}</div>`
          : `<div class="m-delve-pick"><p class="m-door-head">地下${here.floor}階：進む扉を選ぶ</p><div class="m-doors">${doors.map(door).join('')}</div>${here.ahead ? `<p class="m-ahead">迷宮の地図：地下${here.floor + 1}階の扉は ${here.ahead.map(r => `<b>${ROOMS[r].name}</b>`).join('・')}</p>` : ''}</div>`}
        <div class="m-delve-act">
          <p class="m-note m-delve-note">${fresh.includes('delve-risk') ? '倒れると預かりの賞金はなくなる。帰れば受け取れる（次はまた地下1階から）' : '倒れると預かりの賞金を失う'}</p>
          <div class="m-accept-buttons">${canAid ? btn('aid', `${ITEMS.firstaid.name}を使う（HP +${FIRST_AID_HP}）`, 'm-tool-btn') : ''}${btn('home', '地上へ帰る', 'big-button sub')}${lordNext ? btn('down', '迷宮の主に挑む', 'big-button', 'data-focus') : ''}</div>
        </div>
      </div>
    </div>`, 'm-tall')}
    ${talk(...line)}`, {
    aid: () => {
      persist(useItem(save, 'firstaid'));
      const hp = Math.min(max, here.hp + FIRST_AID_HP);
      delveBetween({ ...here, hp }, line);
      void healPop(here.hp, hp);
    },
    home: () => {
      persist(bankDelve(save, here));
      clearJourney();
      const paid = delvePayout(here);
      const repaid = here.money - paid;
      guild(`おかえりなさい！ 地下${here.floor - 1}階まで降りたんですね。${repaid ? `借りていた ${gold(repaid)} はお返ししておきました。` : ''}${paid ? `${gold(paid)}、たしかに受け取りました。` : ''}`);
    },
    down: () => void floorBattle(here),
    door0: () => goRoom(openRoom(here, doors[0])),
    door1: () => goRoom(openRoom(here, doors[1])),
  });
}

/** 扉を開けて部屋に入る。分野の扉なら、選べる分野をここで決めて残す（書庫の用語は除く） */
function openRoom(d: Delve, room: Room): Delve {
  const e = enterRoom(d, room);
  if (room !== 'genre') return e;
  const open = REGIONS.filter(r => r.genre !== 'terms' && regionOpen(save, r.genre)).map(r => r.genre);
  return { ...e, genres: genreChoices(open) };
}

/** 部屋へ：戦う部屋はそのまま戦いへ、ほかは部屋の画面へ（読み込み直したら、この部屋から） */
function goRoom(d: Delve) {
  if (d.room === 'enemy' || d.room === 'elite' || (d.room === 'genre' && d.genre)) return void floorBattle(d);
  storeJourney({ kind: 'dungeon', step: 'room', delve: d });
  if (d.room === 'genre') return genreRoom(d);
  if (d.room === 'rest') return restRoom(d);
  if (d.room === 'shop') return shopRoom(d);
  if (d.room === 'chest') return chestRoom(d);
  return eventRoom(d);
}

/**
 * 部屋を出て、次の階のあいだへ（戦わない部屋も1階に数える）。HPを言う台詞は、階を進めたあと（リファクタリングの槌でふえたあと）のHPで作る
 */
const leaveRoom = (d: Delve, line: GoddessLine | ((next: Delve) => GoddessLine), asked: string[] = []) => {
  // 9階の部屋を出たら、主の手前の休憩を先に済ませ、休んだあとのHPで部屋の結果を言う
  // （主の手前の台詞に差し替えていたころは、9階で確かめた結果が画面のどこにも出なかった。24回目のプレイテスト）
  const next = restBeforeLord(winFloor(d, d.hp, asked));
  persist(noteDepth(save, next));
  delveBetween(next, typeof line === 'function' ? line(next) : line);
};

/** いる部屋の背景（休憩所・行商人・宝箱・イベント・分野の扉）。ほかは迷宮の通路 */
const placeBg = (d: Delve): string => (d.room && d.room in DUNGEON_PLACE_BG ? DUNGEON_PLACE_BG[d.room as keyof typeof DUNGEON_PLACE_BG] : DUNGEON_BG);

/** 部屋の画面：迷宮の背景に窓を1つ。下に女神のひとこと */
function roomScreen(d: Delve, o: { head: string; body: string; line: GoddessLine; buttons: Choice[]; auto?: string }) {
  const handlers: Handlers = {};
  for (const [act, , , fn] of o.buttons) handlers[act] = fn;
  render('room', `
    ${dimBg(placeBg(d))}
    ${center(`<div class="window m-card m-result-card m-room">
      <h2>${o.head}</h2>
      <div class="m-result">${statList([['HP', `${d.hp} / ${delveMaxHp(d)}`, 'heart'], ['預かりの賞金', gold(d.money), 'coin']])}</div>
      ${o.body}
      <div class="m-accept-buttons m-room-buttons">${o.buttons.map(([act, label, cls], i) => btn(act, label, `big-button ${cls}`, i === o.buttons.length - 1 ? 'data-focus' : '')).join('')}</div>
    </div>`, 'm-tall')}
    ${talk(...o.line)}`, handlers);
  // 1問勝負の途中で読み込み直したなら、選ぶ画面で止めずに、その続きへ（auto はそのボタン）
  if (o.auto) void (handlers[o.auto] as () => unknown)();
}

/** 1問勝負の部屋（宝箱・回帰の部屋・休憩所の解き直し）：その問題に答え、記録と迷宮の状態（まちがえた問題・正解した数）に足す */
async function roomQuiz(d: Delve, q: QuizQuestion, o: { enemy: string; art: string; found: string; won: string; miss: string }) {
  // 出した問題を残す。読み込み直したら、部屋の選ぶ画面ではなく、この問題の続きから戦う
  const { quiz, ...plain } = d;
  const resume = quiz?.id === q.id ? quiz.battle : undefined;
  const keep = (battle?: BattleSave) => storeJourney({ kind: 'dungeon', step: 'room', delve: { ...plain, quiz: { id: q.id, ...(battle ? { battle } : {}) } } });
  if (!resume) keep();
  const out = await fight({
    resume, onCheckpoint: keep,
    kind: 'wanted', questions: [q], inOrder: true,
    config: { ...DEFAULT_CONFIG, oneShot: true, enemyMaxHp: 1, enemyAttack: 0, clearBonus: 0 },
    enemy: o.enemy, art: o.art, taunts: [], bg: placeBg(d), bgFilter: `brightness(${(1 - d.floor * 0.04).toFixed(2)})`,
    roomQuiz: { found: o.found, won: o.won, miss: o.miss },
  });
  persist({ ...countAnswers(save, out.answers), points: save.points + out.points });
  return { won: out.won, delve: noteAnswers(plain, out.answers, out.points) };
}
/** 部屋の1問勝負の問題：途中で読み込み直したなら残した問題、そうでなければ pick で選ぶ */
const quizQuestion = (d: Delve, pick: () => QuizQuestion) => (d.quiz && questionOf(d.quiz.id)) || pick();

/** この潜りでまちがえた問題のうち、いちばん最近の1問 */
const lastMissed = (d: Delve) => {
  const id = d.missed?.[d.missed.length - 1];
  return id ? questionOf(id) : undefined;
};

/** 分野の扉：次の敵の問題の分野を選ぶ */
function genreRoom(d: Delve) {
  const genres = d.genres ?? [];
  roomScreen(d, {
    head: `地下${d.floor}階 分野の扉`,
    body: '<p class="m-note">選んだ分野の問題だけが出る</p>',
    line: dline('genre', DL.GENRE_INTRO),
    buttons: genres.map((g, i) => [`g${i}`, regionOf(g).label, i === genres.length - 1 ? '' : 'sub', () => void floorBattle({ ...d, genre: g })] as const),
  });
}

/** 休憩所：休んで回復するか、まちがえた問題を1問解き直すか */
function restRoom(d: Delve) {
  const q = lastMissed(d);
  roomScreen(d, {
    head: `地下${d.floor}階 休憩所`,
    body: `<p class="m-note">たき火のそばで、ひと休みできる。${q ? 'この潜りでまちがえた問題と同じところの問題を解いて、身についたか確かめることもできる。' : ''}</p>`,
    line: q ? dline('restRetry', DL.REST_INTRO_RETRY) : dline('rest', DL.REST_INTRO),
    ...(d.quiz && q ? { auto: 'retry' } : {}),
    buttons: [
      ...(q ? [['retry', `確かめる（正解で HP +${RETRY_HEAL}・まちがいでも +${RETRY_MISS_HEAL}）`, 'sub', async () => {
        // まちがえた問題そのものではなく、同じ節の別の問題を出す（さっき読んだ解説が身についたかを確かめる）
        const rq = quizQuestion(d, () => retryQuestion(q, fresh(ALL_QUESTIONS), d.asked ?? []));
        const got = await roomQuiz(d, rq, { enemy: 'まちがえたところのバグ', art: wantedArtId(rq.id, rq.genre), found: 'まちがえたところのバグが、たき火のそばに出てきた！', won: '正解！ ちゃんと身についてたね。', miss: 'まだ手強い……。解説を読んで、次に生かそう。' });
        const after = retryResult(got.delve, q.id, got.won);
        leaveRoom(after, n => (got.won ? dline('retryWon', DL.RETRY_WON)(n.hp) : dline('retryLost', DL.RETRY_LOST)(n.hp)), [rq.id]);
      }] as const] : []),
      ['rest', `休む（HP +${REST_HEAL}）`, '', () => {
        const after = restHeal(d);
        playSe('heal');
        leaveRoom(after, n => dline('rested', DL.RESTED)(n.hp));
      }],
    ],
  });
}

/**
 * 遺物を1つ選ぶ。then は選んだあとの行き先：'reward'（強敵のあと。ふつうのごほうびも選ぶ）・'start'（入口の準備。そのまま1階へ）・'between'（階のあいだへ）
 */
function relicPick(d: Delve, offers: RelicId[], then: 'between' | 'reward' | 'start' = 'between') {
  const reward = then === 'reward';
  storeJourney({ kind: 'dungeon', step: 'relic', delve: d, offers, ...(reward ? { reward } : {}), ...(then === 'start' ? { start: true } : {}) });
  const handlers: Handlers = {};
  offers.forEach((r, i) => {
    handlers[`relic${i}`] = () => {
      const got = gainRelic(d, r);
      const line = dline('relic', DL.RELIC_GOT)(RELICS[r].name);
      // 強敵のあと・階のあいだで選んだ遺物も、手に入れたことを光の中から出す（出発のときは、すぐ戦いが始まるので出さない）
      if (then !== 'start') cardPops.push({ got: 'relic', id: r, title: `「${RELICS[r].name}」を手に入れた！` });
      // ごほうびの画面が続いて出るので、「ごほうびも1つ持っていける」とは言わない（毎回同じ文末だった。28回目）
      if (reward) rewardScreen(got, [line, 'joy']);
      else if (then === 'start') void floorBattle(got);
      else delveBetween(restBeforeLord(got), [line, 'joy']);
    };
  });
  // 遺物の決まり（この潜りのあいだだけ効く）は、初めて選ぶときだけ言う（選ぶたびに出していた。2026-12-08）
  const first = unseenNotes(save, ['relic']).length > 0;
  persist(seeNotes(save, ['relic']));
  // 女神は、並んだ遺物・持っている遺物との組み合わせ・HP・主までの近さに反応しておしゃべりする（「どれにする？」だけでは面白みがなかった）
  const said = DL.relicTalk({ offers, held: d.relics ?? [], hp: d.hp, maxHp: delveMaxHp(d), floor: d.floor, first, dark: !!d.vows?.includes('dark') });
  const chat: GoddessLine = said.kind === 'first' ? DL.RELIC_FIRST[0]
    : said.kind === 'pair' ? dline(`relicPair.${said.pair.join('-')}`, DL.RELIC_PAIRS.find(p => p.pair === said.pair)!.lines)
    : said.kind === 'low' ? dline('relicLow', DL.RELIC_LOW_HP)
    : said.kind === 'deep' ? dline('relicDeep', DL.RELIC_DEEP)
    : said.kind === 'relic' ? dline(`relicTalk.${said.relic}`, DL.RELIC_TALK[said.relic])
    : dline('relicChat', DL.RELIC_CHAT);
  render('relic', `
    ${dimBg(DUNGEON_BG)}
    ${center(`<div class="window m-card m-result-card m-relic-pick">
      <h2>遺物を1つ選ぶ</h2>
      ${first ? '<p class="m-note">遺物は、この潜りのあいだだけ効く</p>' : ''}
      <div class="m-relic-choices">${offers.map((r, i) => `<button class="m-relic-choice" data-act="relic${i}"${i === 0 ? ' data-focus' : ''}><img src="${asset(RELICS[r].image)}" alt=""><b>${RELICS[r].name}</b><small>${RELICS[r].effect}</small></button>`).join('')}</div>
      ${relicList(d)}
    </div>`, 'm-tall')}
    ${talk(...chat)}`, handlers);
}

/** 倒した階のごほうびを1つ選ぶ画面（強敵の遺物を選んだあと・読み込み直したとき）。d は次の階へ進んだあと */
function rewardScreen(d: Delve, line: GoddessLine) {
  storeJourney({ kind: 'dungeon', step: 'reward', delve: d });
  pauseScreen('delve', {
    bg: DUNGEON_BG,
    head: `地下${d.floor - 1}階 突破！`,
    stats: [['HP', `${d.hp} / ${delveMaxHp(d)}`, 'heart'], ['預かりの賞金', gold(d.money), 'coin']],
    note: rewardOptions(save).includes('item') ? '倒した階のごほうびを1つ選ぶ' : FULL_SLOTS.replace('<br>', ''),
    line,
    buttons: rewardButtons(d),
  });
}

/** 宝箱：鍵の問題に答える。正解で遺物（全部持っていれば賞金）、まちがえると罠 */
function chestRoom(d: Delve) {
  roomScreen(d, {
    head: `地下${d.floor}階 宝箱`,
    // 正解で遺物・まちがいで罠は、扉の説明で読んでいる（同じ文が2回出ていた。28回目）
    body: '',
    line: dline('chest', DL.CHEST_INTRO),
    ...(d.quiz ? { auto: 'open' } : {}),
    buttons: [
      ['skip', '開けずに先へ', 'sub', () => leaveRoom(d, dline('chestSkip', DL.CHEST_SKIP))],
      ['open', '鍵の問題に答える', '', async () => {
        const q = quizQuestion(d, () => keyQuestion(fresh(ALL_QUESTIONS), d.asked ?? [])!);
        const got = await roomQuiz(d, q, { enemy: '鍵のかかった宝箱', art: 'dungeon-chest', found: '鍵のかかった宝箱。鍵の問題に答えよう！', won: 'カチッ。宝箱が開いた！', miss: '罠だ！ 針が飛び出した……！' });
        if (!got.won) {
          const hurt = chestTrap(got.delve);
          leaveRoom(hurt, n => dline('chestTrap', DL.CHEST_TRAP)(n.hp), [q.id]);
          return;
        }
        // 9階の宝箱なら、主の手前の休憩を先に済ませる（主の手前の台詞に差し替えると、何を拾ったかの台詞が消えるため）
        const next = restBeforeLord(winFloor(got.delve, got.delve.hp, [q.id]));
        persist(noteDepth(save, next));
        // 宝箱の遺物は1つで、選べない（強敵は3つから選べる）
        const relic = chestRelic(next);
        if (relic) {
          cardPops.push({ got: 'relic', id: relic, title: `「${RELICS[relic].name}」を手に入れた！` });
          return delveBetween(gainRelic(next, relic), dline('chestRelic', DL.CHEST_RELIC)(RELICS[relic].name));
        }
        const money = floorMoney(d.floor) * 2;
        delveBetween({ ...next, money: next.money + money }, [`遺物はもう全部持ってるね。かわりに ${gold(money)} 入ってたよ（預かり）。`, 'joy']);
      }],
    ],
  });
}

/**
 * 行商人ベンダ：預かりの賞金で、道具のカードと遺物を売る。
 * 話し方はドワーフらしく、一人称「わし」・語尾「〜じゃ」「〜のう」「〜わい」・二人称「おぬし」。頑固な職人気質で酒好き、少し欲張り
 */
const MERCHANT_HELLO = [
  'おう、よう来たのう！ わしはベンダじゃ。お代は、おぬしの預かりの賞金からもらうぞ。',
  'がっはっは、客とは珍しい！ 稼ぎは酒代じゃ、たんと買っていってくれい。',
];
function shopRoom(d: Delve, said = pick(MERCHANT_HELLO)) {
  const shop = d.shop ?? { items: [], sold: [] };
  const full = save.items.length >= save.slots;
  const handlers: Handlers = {
    // 買うか売るかしたかで、店を出るときの台詞を分ける
    leave: () => leaveRoom(d, d.shop?.traded ? dline('shopLeaveT', [...DL.SHOP_LEAVE, ...DL.SHOP_LEAVE_TRADED]) : dline('shopLeaveB', [...DL.SHOP_LEAVE, ...DL.SHOP_LEAVE_BROWSED])),
  };
  const rows = shop.items.map((id, i) => {
    const sold = shop.sold.includes(i);
    const off = sold || full || d.money < SHOP_ITEM_PRICE;
    handlers[`item${i}`] = () => {
      const got = buyShopItem(save, d, i);
      if (!got) return;
      playSe('buy');
      persist(got.save);
      storeJourney({ kind: 'dungeon', step: 'room', delve: got.delve });
      shopRoom(got.delve, `${ITEMS[id].name}じゃな、毎度あり！ 大事に使うんじゃぞ。`);
    };
    return `<div class="m-shop-row${sold ? ' sold' : ''}"><img src="${asset(ITEMS[id].image)}" alt=""><span><b>${ITEMS[id].name}</b><small>${ITEMS[id].effect}</small></span>${btn(`item${i}`, sold ? '売り切れ' : `${gold(SHOP_ITEM_PRICE)}`, 'm-tool-btn', off ? 'disabled' : '')}</div>`;
  });
  if (shop.relic) {
    const r = shop.relic;
    const sold = hasRelic(d, r);
    handlers.relic = () => {
      const got = buyShopRelic(d);
      if (!got) return;
      playSe('buy');
      storeJourney({ kind: 'dungeon', step: 'room', delve: got });
      shopRoom(got, `${RELICS[r].name}に目をつけるとは、おぬし、なかなか分かっとるのう！ 毎度あり！`);
    };
    rows.push(`<div class="m-shop-row relic${sold ? ' sold' : ''}"><img src="${asset(RELICS[r].image)}" alt=""><span><b>遺物：${RELICS[r].name}</b><small>${RELICS[r].effect}</small></span>${btn('relic', sold ? '売り切れ' : `${gold(SHOP_RELIC_PRICE)}`, 'm-tool-btn', sold || d.money < SHOP_RELIC_PRICE ? 'disabled' : '')}</div>`);
  }
  // 持っている道具のカードを売れる（預かりの賞金に入るので、倒れるとなくなる）。持ち枠が埋まって買えないときも、売れば空く
  save.items.forEach((id, i) => {
    handlers[`sell${i}`] = () => {
      const got = sellShopItem(save, d, i);
      if (!got) return;
      persist(got.save);
      storeJourney({ kind: 'dungeon', step: 'room', delve: got.delve });
      shopRoom(got.delve, `${ITEMS[id].name}か、${gold(SHOP_SELL_PRICE)}で引き取ろう。がっはっは、ええ品じゃわい！`);
    };
  });
  const sells = save.items.length
    ? `<div class="m-shop-sell"><div class="m-shop-sell-list"><span class="m-shop-sell-head">カードを売る<small>1枚 ${gold(SHOP_SELL_PRICE)}・預かりの賞金に入る${full ? '。持ち枠が埋まっていて買えないので、売ると空く' : ''}</small></span>${save.items.map((id, i) => `<button class="m-sell-card" data-act="sell${i}" title="${ITEMS[id].effect}"><img src="${asset(ITEMS[id].image)}" alt=""><span>${ITEMS[id].name}</span><b>+${gold(SHOP_SELL_PRICE)}</b></button>`).join('')}</div></div>`
    : '';
  render('shop-dungeon', `
    ${dimBg(placeBg(d))}
    <img class="m-clerk-stand m-merchant-stand" src="${asset('merchant_stand.webp')}" alt="">
    ${center(`<div class="window m-card m-result-card m-dshop">
      <h2>行商人の店</h2>
      <p class="m-dshop-purse">${coin()}預かりの賞金 <b>${gold(d.money)}</b><span>持ち枠 <b>${save.items.length} / ${save.slots}</b></span></p>
      <div class="m-shop-rows">${rows.join('')}</div>
      ${sells}
      <div class="m-accept-buttons">${btn('leave', '店を出る', 'big-button', 'data-focus')}</div>
    </div>`, 'with-clerk m-tall')}
    ${merchant(said)}`, handlers);
}

/** イベント：女神の立ち絵で事情を話し、2つから選ぶ */
function eventRoom(d: Delve) {
  const e = d.event ?? 'debt';
  const q = e === 'regression' ? lastMissed(d) : undefined;
  const lamp = hasRelic(d, 'lamp');
  const ev: Record<DungeonEvent, { title: string; text: () => string; mood: Mood; yes: string; no: string; take: () => void | Promise<void> }> = {
    debt: {
      title: '技術的負債', mood: 'teehee',
      text: () => dline('debt', DL.EVENT_TEXT.debt)(gold(debtMoney(d.floor))),
      yes: `借りる（+${gold(debtMoney(d.floor))}・帰るときに返す・この先の敵のHP +${Math.round(DEBT_HP * 100)}%）`, no: '借りない',
      take: () => leaveRoom(borrowDebt(d), dline('debtTaken', DL.EVENT_TAKEN.debt)),
    },
    trap: {
      title: '本番環境の罠', mood: lamp ? 'sly' : 'panic',
      // モニタリングの灯を持っていれば予告は見える（「何をしてくるか分からない」と言うと、画面と食い違う。24回目のプレイテスト）
      text: () => (lamp ? dline('trapLamp', DL.TRAP_LAMP_TEXT)[0] : dline('trap', DL.EVENT_TEXT.trap)()),
      yes: lamp ? '入る（次に戦う階：灯で予告は見える・賞金2倍）' : '入る（次に戦う階：予告が見えない・賞金2倍）', no: '避ける',
      take: () => leaveRoom(enterTrap(d), lamp ? dline('trapLampTaken', DL.TRAP_LAMP_TAKEN) : dline('trapTaken', DL.EVENT_TAKEN.trap)),
    },
    pair: {
      title: 'ペアテストの仲間', mood: 'joy',
      text: () => dline('pair', DL.EVENT_TEXT.pair)(gold(d.money - Math.floor(d.money * 0.8))),
      yes: '一緒に行く', no: 'ひとりで行く',
      // 預かりが無く分け前が0Gなら、「分け前を払った」と言わない
      take: () => leaveRoom(hirePair(d), d.money - Math.floor(d.money * 0.8) ? dline('pairTaken', DL.EVENT_TAKEN.pair) : dline('pairTakenFree', DL.EVENT_TAKEN.pair.filter(l => !l[0].includes('分け前')))),
    },
    regression: {
      title: '回帰の部屋', mood: 'worry',
      text: () => dline('regression', DL.EVENT_TEXT.regression)(REGRESSION_HEAL, REGRESSION_DAMAGE),
      yes: '挑む', no: '通り過ぎる',
      take: async () => {
        if (!q) return leaveRoom(d, ['……あれ、もう何も出てこないみたい。先へ進もう。', 'smile']);
        const got = await roomQuiz(d, q, { enemy: 'ぶり返したバグ', art: wantedArtId(q.id, q.genre), found: '直したはずのバグが、ぶり返してきた！', won: '今度こそ直した！ もうぶり返さない。', miss: 'またぶり返した……！' });
        const after = regressionResult(got.delve, q.id, got.won);
        leaveRoom(after, n => (got.won ? dline('regressionWon', DL.REGRESSION_WON)(n.hp) : dline('regressionLost', DL.REGRESSION_LOST)), [q.id]);
      },
    },
    review: {
      title: 'レビューの誘い', mood: 'smile',
      text: () => dline('review', DL.EVENT_TEXT.review)(REVIEW_HP),
      yes: `付き合う（HP -${REVIEW_HP}・次に戦う階で、最初のまちがいを1回答え直せる）`, no: '断る',
      take: () => leaveRoom(acceptReview(d), dline('reviewTaken', DL.EVENT_TAKEN.review)),
    },
    outage: {
      title: 'テスト環境の故障', mood: 'panic',
      text: () => dline('outage', DL.EVENT_TEXT.outage)(gold(outageMoney(d.floor)), OUTAGE_HP),
      yes: '直すのを手伝う（1問）', no: '通り過ぎる',
      take: async () => {
        const q = quizQuestion(d, () => keyQuestion(fresh(ALL_QUESTIONS), d.asked ?? [])!);
        const got = await roomQuiz(d, q, { enemy: 'テスト環境の故障', art: wantedArtId(q.id, q.genre), found: 'テスト環境を直そう！ この問題に正解すれば動くはず。', won: '直った！ テスト環境、復旧！', miss: '直らない……！ サーバーがまた煙を……！' });
        const after = outageResult(got.delve, got.won);
        leaveRoom(after, n => (got.won ? dline('outageWon', DL.OUTAGE_WON)(gold(outageMoney(d.floor))) : dline('outageLost', DL.OUTAGE_LOST)(n.hp)), [q.id]);
      },
    },
    flaky: {
      title: 'フレーキーなテスト', mood: 'worry',
      text: () => dline('flaky', DL.EVENT_TEXT.flaky)(FLAKY_SECONDS),
      yes: `隔離する（次に戦う階：どの問題も+${FLAKY_SECONDS}秒・賞金半分）`, no: 'そのままにする',
      take: () => leaveRoom(quarantine(d), dline('flakyTaken', DL.EVENT_TAKEN.flaky)),
    },
  };
  const x = ev[e];
  render('event', `
    ${dimBg(placeBg(d))}
    ${goddessStand(x.mood, undefined, 'fade-in')}
    <div class="window m-card m-event">
      <h2>${x.title}</h2>
      <div class="m-accept-buttons m-room-buttons">${btn('no', x.no, 'big-button sub')}${btn('yes', x.yes, 'big-button', 'data-focus')}</div>
    </div>
    ${talk(x.text(), x.mood)}`, {
    yes: () => void x.take(),
    // フレーキーなテストをそのままにしたときは、断ったことをほめる台詞（「手堅くいこう！」）が合わないので、別の台詞
    no: () => leaveRoom(d, e === 'flaky' ? dline('flakyLeft', DL.FLAKY_LEFT) : dline('declined', DL.EVENT_DECLINED)),
  });
  // 1問勝負（テスト環境の故障・回帰の部屋）の途中で読み込み直したなら、選ぶ画面で止めずに続きへ
  if (d.quiz && (e === 'outage' || e === 'regression')) void x.take();
}

/** 手配書の討伐：その問題1問だけの勝負。まちがえても何も失わない（自分の手配書は貼られたまま。ギルドの手配書ははがされ、自分の手配書に移る） */
async function hunt(id: string) {
  const q = questionOf(id);
  if (!q) return;
  const r = regionOf(q.genre);
  const fromGuild = save.guildWanted.includes(id);
  const fromClue = !fromGuild && save.clueWanted.includes(id);
  const before = save;
  const out = await fight({
    kind: 'wanted', questions: [q], inOrder: true,
    config: { ...DEFAULT_CONFIG, oneShot: true, enemyMaxHp: 1, enemyAttack: 0, clearBonus: 0 },
    enemy: fromGuild ? 'ギルド手配のバグ' : fromClue ? '手がかりのバグ' : '手配中のバグ', art: wantedArtId(id, q.genre), taunts: [], bg: r.bg,
  });
  persist(applyBattle(save, battleResult(out, q.genre)));
  popExamReady(before);
  result(out, {
    head: out.won ? '討伐成功！' : '取り逃がした……',
    stats: [['手配書', fromGuild ? 'ギルド' : fromClue ? '手がかり' : '自分'], ['ジャンル', r.label], ['獲得した貢献度', `+ ${out.points}`, 'merit']],
    notes: [],
    noHuntNote: true,
    line: out.won
      ? fromClue
        ? [clueHuntLine(save, id, true), 'joy']
        : fromGuild ? qline('wantedGuild', QL.WANTED_WON_GUILD) : qline('wantedOwn', QL.WANTED_WON_OWN)
      // 逃げられたときは、はじめの一言だけ変え、手配書がどうなったかの説明は決まった文で出す
      : [qline('wantedLost', QL.WANTED_LOST_LEAD) + (fromClue
        ? clueHuntLine(save, id, false)
        : fromGuild
        ? 'ギルドの手配書ははがされて、自分の手配書に移ったよ。解説を読んだら、取り返しに行こう！'
        : '解説を読んだら、また挑もう！ 手配書は貼られたままだよ。'), 'worry'],
    buttons: [['guild', 'ギルドへ', 'sub', () => guild()], ['board', '手配書へ戻る', '', () => wantedBoard()]],
  });
}

// ===== 16 ギルド名簿 =====
// 貢献度・収集率・殿堂入りのタブで切り替える。並べ方は roster.ts
const ROSTER_TABS: [RosterTab, string][] = [['points', '貢献度'], ['cards', '収集率'], ['fame', '殿堂入り'], ['dungeon', '迷宮']];
/** 名簿に出すのは上位10人まで。自分がその外なら、区切りの下に自分の行を本当の順位で足す */
const ROSTER_LIMIT = 10;
/** いま開いている名簿のタブ（一覧を取り直して描き直すとき、押したタブに戻さないように） */
let rosterTab: RosterTab = 'points';
function roster(tab: RosterTab = 'points') {
  rosterTab = tab;
  const { owned, total } = collectionRate(save);
  const me: Member = meWithDungeon();
  const rows = rosterRows(tab, others(), me, total);
  const view = rosterTop(rows, ROSTER_LIMIT);
  const nameCell = (x: Member) => (x.me ? `${nameOf()}（あなた）` : esc(x.name));
  const table = (valueHead: string, value: (x: Member) => string) => {
    const row = ({ no, member: x }: { no: number; member: Member }) =>
      `<div class="m-roster-row${x.me ? ' me' : ''}"><span>${no}</span><span>${nameCell(x)}</span><span>${rankBadge(x.rank, 'sm')}</span><span>${value(x)}</span><span>${x.cards}</span></div>`;
    return `
      <div class="m-roster-head"><span>#</span><span>名前</span><span>ランク</span><span>${valueHead}</span><span>カード</span></div>
      ${view.top.map(row).join('')}
      ${view.me ? `${view.gap ? '<div class="m-roster-gap" aria-hidden="true">⋮</div>' : ''}${row(view.me)}` : ''}`;
  };
  // 殿堂入りは、まだ誰もいないときも表の形のまま、空いていることと載る条件を出す
  const fameEmpty = `<div class="m-roster-empty">カードを ${total} 枚すべて集めると載る（いま ${owned} / ${total} 枚）</div>`;
  // 迷宮：踏破した人だけ。自分がまだなら、載る条件を下に出す
  const dungeonNote = me.dungeon ? '' : '<div class="m-roster-empty">地下迷宮を踏破すると載る。誓約が多いほど、迷宮の主を早く倒すほど上</div>';
  // 列が狭いので、誓約の数と迷宮の主を倒した問題数を「4／5問」と短く出す（石碑では長く書く）
  const body = tab === 'dungeon' ? table('誓約／主', x => (x.dungeon ? `${x.dungeon.vows}／${x.dungeon.lordQ}問` : '')) + dungeonNote
    : tab === 'fame' ? table('貢献度', x => x.points.toLocaleString()) + (rows.length ? '' : fameEmpty)
    : tab === 'cards' ? table('収集率', x => `${Math.floor((x.cards / total) * 100)}%`)
    : table('貢献度', x => x.points.toLocaleString());
  render('roster', `
    ${dimBg('bg_guild.png')}
    <div class="m-topbar">${backBtn('back', 'ギルドへ戻る')}<div class="m-heading">ギルド名簿</div></div>
    <div class="window m-list m-roster">
      <div class="m-roster-tabs" role="tablist">${ROSTER_TABS.map(([t, label]) => `<button role="tab" data-act="tab" data-tab="${t}" aria-selected="${t === tab}"${t === tab ? ' class="on"' : ''}>${label}</button>`).join('')}</div>
      <div class="m-roster-body">${body}</div>
      ${shareRow()}
    </div>`, {
    back: () => guild(), tab: el => roster(el.dataset.tab as RosterTab),
    share: () => {
      const on = !meState(localStorage).share;
      // 置き場とのやりとりを待たずに、スイッチだけ先に動かす（押した手応え）
      const row = document.querySelector<HTMLElement>('[data-act="share"]');
      row?.setAttribute('aria-checked', String(on));
      const state = row?.querySelector('.m-switch-state');
      if (state) state.textContent = on ? '見せる' : '見せない';
      void setShare(on).then(() => currentScreen === 'roster' && roster(rosterTab));
    },
  });
  // 一覧が古ければ取り直し、変わったら描き直す（取れなければ、残っている一覧のまま）
  void refreshBoard().then(changed => changed && currentScreen === 'roster' && roster(rosterTab));
}

/** 名簿の下に置く「ほかの転生者に記録を見せる」の切りかえ（置き場が無い版では出さない） */
function shareRow(): string {
  if (!defaultNet().api) return '';
  const me = meState(localStorage);
  const hidden = me.share && !me.nameShown ? `<p>名前は「${HIDDEN_NAME}」で出ているよ</p>` : '';
  // スイッチの形にする（「記録を見せる：見せる」と同じ言葉が並び、どちらが今の状態か分かりにくかった）。言葉ごと行全体を押せる
  return `<div class="m-roster-share">${hidden}<button type="button" class="m-switch-row" data-act="share" role="switch" aria-checked="${me.share}">`
    + '<span class="m-switch-label">ほかの転生者に記録を見せる</span><span class="m-switch" aria-hidden="true"><span class="m-switch-knob"></span></span>'
    + `<b class="m-switch-state">${me.share ? '見せる' : '見せない'}</b></button></div>`;
}

// ===== 17 ギルドカード（コレクションの No.001 を開いた画面） =====
function card(back: () => void = () => guild()) {
  // 習得率：最後に答えたとき正解だった問題の割合（まちがえても、正解し直せば戻る）
  const pct = (m: { mastered: number; total: number }) => Math.floor((m.mastered / m.total) * 100);
  const all = mastery(save.seen);
  render('card', `
    ${dimBg('bg_guild.png')}
    <div class="m-topbar">${backBtn('back', back === bookBack ? 'ブックへ戻る' : 'ギルドへ戻る')}<div class="m-heading">ギルドカード <small class="m-card-no">No.001</small></div></div>
    <div class="window m-license rank-${save.rank}">
      <div class="m-license-left">
        <div class="m-license-head">
          <div><div class="m-license-label">GUILD LICENSE</div>${nameplate()}</div>
          ${rankBadge(save.rank)}
        </div>
        <dl class="m-dl"><dt>貢献度</dt><dd>${save.points.toLocaleString()}</dd><dt>クエスト</dt><dd>${save.clearedQuests.filter(id => !id.endsWith('-boss')).length} 達成</dd><dt>習得率</dt><dd>${pct(all)}%（${all.mastered.toLocaleString()} / ${all.total.toLocaleString()}問）</dd></dl>
        <div class="m-license-label">倒したルートコーズ</div>
        <div class="m-bosses">${REGIONS.map(r => `<span class="${save.bosses.includes(r.genre) ? 'got' : ''}" title="${r.label}">${save.bosses.includes(r.genre) ? mark('crown', '撃破') : '？'}</span>`).join('')}<span class="final${save.finalDefeated ? ' got' : ''}">${save.finalDefeated ? mark('crown', '撃破') : '？'}</span></div>
        ${/* 見たエンディングを見返す（34回目のプレイテストで、見返す場所が無かった） */ save.finalDefeated ? `<div class="m-license-label">思い出</div>
        <div class="m-memories">${btn('ending', 'エンディング', 'm-memory')}${save.trueEnding ? btn('trueending', `${mark('trophy')}真のエンディング`, 'm-memory') : ''}</div>` : ''}
      </div>
      <div class="m-license-right">
        <div class="m-license-label">ジャンルごとの習得率</div>
        ${REGIONS.map(r => {
          const m = mastery(save.seen, r.genre);
          return `<div class="m-acc"><span>${r.label}</span><div class="bar"><div class="bar-fill m-acc-fill" style="width:${(m.mastered / m.total) * 100}%"></div></div><b>${pct(m)}%<small>${m.mastered} / ${m.total}</small></b></div>`;
        }).join('')}
      </div>
    </div>`, {
    back,
    ending: () => showEnding(true, () => card(back)),
    trueending: () => showTrueEnding(true, () => card(back)),
  });
}

// ===== 21 コレクションブック =====
const NO = (no: number) => `No.${String(no).padStart(3, '0')}`;
const bookBack = () => book();
/**
 * 図鑑で NEW の印を付けるカード。ギルドから開いたときに、まだ見ていなかったカードをここへ移して記録からは消す
 * （図鑑の中でギルドカードを見て戻ったり、クロウから買って開き直したりしても、ギルドへ戻るまで印は残る）
 */
const bookFresh = new Set<number>();
function book() {
  if (save.unseenCards.length) {
    for (const no of save.unseenCards) bookFresh.add(no);
    persist({ ...save, unseenCards: [] });
  }
  const owned = new Set(ownedCards(save));
  const { owned: n, total } = collectionRate(save);
  const slot = (no: number) => {
    const c = CARDS[no - 1];
    if (!c || !owned.has(no)) return `<button class="m-slot empty" data-act="hint" data-no="${no}"><b>${NO(no)}</b><span>???</span></button>`;
    const pic = c.kind === 'guild'
      ? `<span class="m-slot-guild">${rankEmblem(save.rank)}<small>ランク</small></span>`
      : `<img src="${asset(c.image!)}" alt="" loading="lazy">`;
    return `<button class="m-slot r${c.rarity}${bookFresh.has(no) ? ' new' : ''}" data-act="open" data-no="${no}">${pic}<b>${NO(no)}</b><span>${esc(c.name)}</span></button>`;
  };
  render('book', `
    ${dimBg('bg_guild.png')}
    <div class="m-topbar">${backBtn('back', 'ギルドへ戻る')}<div class="m-heading">コレクションブック</div><span class="m-progress">${n >= total ? `${mark('trophy')}<span class="m-pill-word">コンプリート！ </span>` : ''}<span class="m-pill-word">収集率 </span>${n} / ${total}<span class="m-pct">（${Math.round((n / total) * 100)}%）</span></span></div>
    <div class="window m-book"><div class="m-book-grid">${Array.from({ length: total }, (_, i) => slot(i + 1)).join('')}</div></div>`, {
    back: () => {
      bookFresh.clear();
      guild();
    },
    open: el => {
      const no = Number(el.dataset.no);
      if (no === 1) card(bookBack);
      else openCard(CARDS[no - 1]);
    },
    hint: el => showHint(CARDS[Number(el.dataset.no) - 1]),
  });
}

/** ブックの上に重ねる窓を出す。外側を押すか Esc で閉じる。data-pop の付いたボタンを押すと、窓を閉じてから handlers の同じ名前の関数を呼ぶ */
/** 開いている重ねる窓を閉じる（後ろの画面の inert を戻す）。窓を開いたまま次の窓を開くときにも使う */
let closeOverlay: (() => void) | null = null;
function overlay(html: string, cls: string, handlers: Record<string, () => void> = {}) {
  closeOverlay?.();
  screen.querySelector('.m-cardpop')?.remove();
  const pop = document.createElement('div');
  pop.className = `m-cardpop ${cls}`;
  pop.innerHTML = `<div class="m-cardpop-shade" data-pop="close"></div>${html}`;
  // 開いているあいだは、後ろの画面を押せず、Tab の焦点も入らないようにする
  // （交換所の招待状の窓を開いたまま、後ろの「束を買う」が押せ、Tab で焦点が窓の外へ出た。32回目のプレイテスト）
  const behind = [...screen.children].filter((el): el is HTMLElement => el instanceof HTMLElement && !el.inert);
  for (const el of behind) el.inert = true;
  screen.append(pop);
  const close = () => {
    pop.remove();
    for (const el of behind) el.inert = false;
    removeEventListener('keydown', onKey);
    if (closeOverlay === close) closeOverlay = null;
  };
  closeOverlay = close;
  const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
  addEventListener('keydown', onKey);
  pop.querySelectorAll<HTMLElement>('[data-pop]').forEach(el => el.addEventListener('click', () => {
    close();
    handlers[el.dataset.pop!]?.();
  }));
  (pop.querySelector<HTMLElement>('[data-focus]:not(:disabled)') ?? pop.querySelector<HTMLElement>('button[data-pop]'))?.focus({ preventScroll: true });
}

/** 持っていないカードの窓の頭：番号・レア度・？？？・種類 */
const unknownHead = (c: Card) => `
  <div class="m-cardview-no">${NO(c.no)} <span class="m-stars">${'★'.repeat(c.rarity)}</span></div>
  <h2>？？？</h2>
  <div class="m-license-label">${c.kind === 'hunt' ? '討伐のカード' : c.kind === 'answer' ? '正解のカード' : '条件つきのカード'}</div>`;

/** 情報屋の立ち絵と、下の会話の窓 */
const informantTalk = (text: string) => `<img class="m-clerk-stand m-informant-stand" src="${asset('informant_stand.webp')}" alt="">${informant(text)}`;

/**
 * 持っていない枠を押したとき：入手の手がかりを、ブックの上に出す。
 * 討伐のカードと正解のカードは「情報屋に聞く」から、クロウとの取引の窓（offerView）へ進める。
 * クロウが売っているカード（No.090）は、はじめから取引の窓を出す
 * @param said 情報屋に聞いた直後：情報屋が下の会話の窓で言うこと。変わった手がかりを光らせる
 */
function showHint(c: Card, said?: string) {
  if (c.no === crowCard.no) return offerView(c);
  const bought = save.clues.includes(c.no);
  const posted = cluePosted(save, c);
  // まだ正解していない問題がどれも自分の手配書にあれば、情報屋には聞かず、ただで手がかりの手配書に移して掲示板へ行く
  const own = onOwnBoard(save, c);
  const progress = c.kind === 'answer' && (bought || own) ? clueProgress(save, c) : null;
  const canAsk = cluePrice(c) !== null && !posted && !own && !(c.kind === 'hunt' && bought);
  const action = canAsk
    ? `<button class="big-button" data-pop="ask" data-focus>${bought ? 'もう一度聞く' : '情報屋に聞く'}</button>`
    : posted || own ? `<button class="big-button" data-pop="${own ? 'own' : 'board'}" data-focus>掲示板へ</button>` : '';
  overlay(`
    <div class="window m-hintview${said ? ' told' : ''}">
      ${unknownHead(c)}
      <p class="m-lesson">手がかり：${esc(clueText(save, c))}</p>
      ${progress ? `<p class="m-clue-progress">正解ずみ <b>${progress.ok} / ${progress.total}</b> 問${posted ? '。残りは掲示板の「手がかりの手配書」にある' : own ? '。残りは、まちがえたことのある問題' : ''}</p>` : ''}
      <div class="m-accept-buttons"><button class="big-button${action ? ' sub' : ''}" data-pop="close">閉じる</button>${action}</div>
    </div>
    ${said ? informantTalk(said) : ''}`, said ? 'with-talk' : '', {
    ask: () => offerView(c),
    board: () => wantedBoard(true),
    own: () => {
      persist(postOwnClue(save, c)!);
      wantedBoard(true);
    },
  });
}

/**
 * 情報屋クロウとの取引の窓：何が手に入るか・値段・持っている賞金を大きく出し、クロウが下の会話の窓で売りこむ。
 * 手がかりを買うと手がかりの窓に戻ってクロウが教え、クロウが売っているカードを買うとブックに戻ってカードのポップアップを出す
 */
function offerView(c: Card) {
  const o = offerOf(save, c)!;
  const crow = c.no === crowCard.no;
  overlay(`
    <div class="window m-hintview m-offer">
      ${unknownHead(c)}
      <p class="m-offer-what">${o.what}</p>
      <dl class="m-offer-price">
        <dt>値段</dt><dd>${coin()}<b>${gold(o.price)}</b></dd>
        <dt>持っている賞金</dt><dd${o.short ? ' class="short"' : ''}>${coin()}<b>${gold(save.money)}</b></dd>
        ${o.short ? '' : `<dt class="after">買ったあと</dt><dd class="after">${coin()}${gold(save.money - o.price)}</dd>`}
      </dl>
      <div class="m-accept-buttons"><button class="big-button sub" data-pop="back">${crow ? '閉じる' : 'やめる'}</button><button class="big-button" data-pop="buy" data-focus${o.short ? ' disabled' : ''}>買う</button></div>
    </div>
    ${informantTalk(o.line)}`, 'with-talk', {
    back: () => (crow ? undefined : showHint(c)),
    buy: () => {
      const s = crow ? buyCrowCard(save) : buyClue(save, c);
      if (!s) return;
      playSe('buy');
      persist(s);
      if (!crow) return showHint(c, clueLine(save, c));
      cardPops.push({ card: c, mode: 'got' });
      book();
    },
  });
}

// ===== カードのポップアップ =====
// 1枚ずつ、画面の上にキラーンと出す。女神がひとこと、なぜ手に入ったか（なくしたか）を話す。
// 出ているあいだは後ろの画面をさわれない（Enter で後ろのボタンが押されないように）
/** 画面が出てから、カードのポップアップを出すまでの間（先に結果を見せる） */
const CARD_POP_DELAY_MS = 450;
let popping = false;

/** たまったカードのポップアップを、1枚ずつ順に出す */
async function showCardPops() {
  if (popping) return;
  popping = true;
  const back = document.activeElement as HTMLElement | null;
  screen.inert = true;
  try {
    while (cardPops.length) {
      const p = cardPops.shift()!;
      const more = cardPops.length > 0;
      await ('news' in p ? newsPop(p, more) : 'exam' in p ? examPop(p, more) : 'got' in p ? thingPop(p, more) : 'stone' in p ? stonePop(p, more) : cardPop(p, more));
    }
  } finally {
    screen.inert = false;
    popping = false;
    (back && screen.contains(back) ? back : screen.querySelector<HTMLElement>('[data-focus]'))?.focus({ preventScroll: true });
  }
}

const POP_TITLE: Record<CardPop['mode'], (name: string) => string> = {
  got: name => `「${name}」を手に入れた！`,
  kept: name => `「${name}」は失わずにすんだ！`,
  lost: name => `「${name}」を失った…`,
};

const popSparkles = () => Array.from({ length: 6 }, (_, i) => `<i class="m-gotpop-spark s${i}">✦</i>`).join('');

/** ポップアップを開き、OK（つぎへ）を押したら閉じる */
function openPop(pop: HTMLElement): Promise<void> {
  return new Promise(done => {
    game.append(pop);
    const close = () => {
      pop.remove();
      done();
    };
    const ok = pop.querySelector<HTMLButtonElement>('[data-pop="ok"]')!;
    ok.addEventListener('click', () => {
      ok.disabled = true;
      if (!FX) return close();
      pop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).finished.then(close);
    }, { once: true });
    ok.focus({ preventScroll: true });
  });
}

/** 大きな出来事のポップアップ：横長の絵と見出しだけ（女神の台詞は結果画面のほうで言う） */
function newsPop({ news, image }: NewsPop, more: boolean): Promise<void> {
  const pop = document.createElement('div');
  pop.className = `m-gotpop news${FX ? '' : ' still'}`;
  playSe('card');
  pop.innerHTML = `
    <div class="m-gotpop-shade"></div>
    <div class="m-gotpop-body" role="dialog" aria-label="${esc(news)}">
      <div class="m-gotpop-card">
        <div class="m-gotpop-rays"></div>
        <div class="m-gotpop-pic"><img src="${asset(image)}" alt=""></div>
        ${popSparkles()}
      </div>
      <h2>${esc(news)}</h2>
      <button class="big-button" data-pop="ok">${more ? 'つぎへ' : 'OK'}</button>
    </div>`;
  return openPop(pop);
}

/** 倒したあとに応急手当を使ったとき：回復したことを知らせる */
function healPop(before: number, after: number): Promise<void> {
  const pop = document.createElement('div');
  pop.className = `m-gotpop thing item heal${FX ? '' : ' still'}`;
  playSe('heal');
  pop.innerHTML = `
    <div class="m-gotpop-shade"></div>
    <div class="m-gotpop-body" role="dialog" aria-label="HPが回復した">
      <div class="m-gotpop-card">
        <div class="m-gotpop-rays"></div>
        <div class="m-gotpop-pic"><img src="${asset(ITEMS.firstaid.image)}" alt=""></div>
        ${popSparkles()}
      </div>
      <h2>HPが ${after - before} 回復した！</h2>
      <p class="m-gotpop-effect">HP ${before} → ${after}</p>
      <button class="big-button" data-pop="ok">OK</button>
    </div>`;
  return openPop(pop);
}

/** 地下迷宮で拾った道具のカード・手に入れた遺物：絵を光の中から出し、名前と効き目を書く */
function thingPop(p: ThingPop, more: boolean): Promise<void> {
  const pop = document.createElement('div');
  pop.className = `m-gotpop thing ${p.got}${FX ? '' : ' still'}`;
  playSe('card');
  const item = p.got === 'item' ? ITEMS[p.id] : null;
  const it = p.got === 'item' ? ITEMS[p.id] : RELICS[p.id];
  const kind = item ? `道具のカード・${TIMING_LABEL[item.timing]}` : '遺物・この潜りのあいだだけ効く';
  pop.innerHTML = `
    <div class="m-gotpop-shade"></div>
    <div class="m-gotpop-body" role="dialog" aria-label="${esc(p.title)}">
      <div class="m-gotpop-card">
        <div class="m-gotpop-rays"></div>
        <div class="m-gotpop-pic"><img src="${asset(it.image)}" alt=""></div>
        ${popSparkles()}
      </div>
      <div class="m-gotpop-no">${kind}</div>
      <h2>${esc(p.title)}</h2>
      <p class="m-gotpop-effect">${esc(it.effect)}</p>
      <button class="big-button" data-pop="ok">${more ? 'つぎへ' : 'OK'}</button>
    </div>`;
  return openPop(pop);
}

/** 踏破者の石碑の記録が塗りかわった：石碑の絵と、新しい順位・記録（踏破の画面に記録の更新が出ず、石碑を見に行くまで分からなかった） */
function stonePop({ stone, was, record }: StonePop, more: boolean): Promise<void> {
  const pop = document.createElement('div');
  pop.className = `m-gotpop stone${FX ? '' : ' still'}`;
  playSe('card');
  const title = was === undefined ? '踏破者の石碑に、名前が刻まれた！' : '石碑の記録が塗りかわった！';
  pop.innerHTML = `
    <div class="m-gotpop-shade"></div>
    <div class="m-gotpop-body" role="dialog" aria-label="${title}">
      <div class="m-gotpop-card">
        <div class="m-gotpop-rays"></div>
        <div class="m-gotpop-pic"><img src="${asset('dungeon/stone_tablet.webp')}" alt=""></div>
        ${popSparkles()}
      </div>
      <div class="m-gotpop-no">${stone}位${was !== undefined && was !== stone ? `（${was}位から）` : ''}・${esc(record)}</div>
      <h2>${title}</h2>
      <button class="big-button" data-pop="ok">${more ? 'つぎへ' : 'OK'}</button>
    </div>`;
  return openPop(pop);
}

/** 昇格試験を受けられるようになったポップアップ。次のランクの紋章を光の中から大きく打ち出し、ファンファーレで祝う */
function examPop({ exam, points, bosses, final }: ExamPop, more: boolean): Promise<void> {
  const pop = document.createElement('div');
  pop.className = `m-gotpop exam${FX ? '' : ' still'}`;
  playSe('examReady');
  pop.innerHTML = `
    <div class="m-gotpop-shade"></div>
    <div class="m-gotpop-body" role="dialog" aria-label="${exam}ランクの昇格試験を受けられるようになった！">
      <div class="m-gotpop-card">
        <div class="m-gotpop-rays"></div>
        <div class="m-gotpop-pic">${rankEmblem(exam)}</div>
        ${popSparkles()}
      </div>
      <div class="m-gotpop-no">${final ? `貢献度 ${points.toLocaleString()}・最後のルートコーズの条件がそろった！` : bosses ? `貢献度 ${points.toLocaleString()}・ボス ${bosses}体の条件がそろった！` : `貢献度が ${points.toLocaleString()} に届いた！`}</div>
      <h2>${exam}ランクの昇格試験を<br>受けられるようになった！</h2>
      <div class="window m-talk">${face('joy')}<div class="m-talk-body"><b>女神</b><p>${pickLine('quest.examReady', QL.EXAM_READY)(exam)}</p></div></div>
      <button class="big-button" data-pop="ok">${more ? 'つぎへ' : 'OK'}</button>
    </div>`;
  return openPop(pop);
}

/** カード1枚のポップアップ。閉じたら終わる */
function cardPop({ card: c, mode, picked, say: said }: CardPop, more: boolean): Promise<void> {
  // つながった問題のカードは、どの分野でも同じ文だったので、何本かから選ぶ（28回目）
  const say = said ?? (mode === 'got' && c.kind === 'answer' ? qline('answerCard', QL.ANSWER_CARD)(regionOf(c.genre!).label, c.name) : undefined);
  const pop = document.createElement('div');
  pop.className = `m-gotpop ${mode} r${c.rarity}${FX ? '' : ' still'}`;
  if (mode !== 'lost') playSe(cardSound(c.rarity, mode));
  const line = say?.[0] ?? (mode === 'got' ? gotLine(c) : mode === 'kept' ? keptLine(c) : lostLine(c));
  const title = picked ? `「${c.name}」を拾った！` : POP_TITLE[mode](c.name);
  const sparkles = mode === 'lost' ? '' : popSparkles();
  pop.innerHTML = `
    <div class="m-gotpop-shade"></div>
    <div class="m-gotpop-body" role="dialog" aria-label="${esc(title)}">
      <div class="m-gotpop-card">
        <div class="m-gotpop-rays"></div>
        <div class="m-gotpop-pic"><img src="${asset(c.image!)}" alt=""></div>
        ${sparkles}
      </div>
      <div class="m-gotpop-no">${NO(c.no)} <span class="m-stars">${'★'.repeat(c.rarity)}</span></div>
      <h2>${esc(title)}</h2>
      <div class="window m-talk">${face(say?.[1] ?? (mode === 'got' ? gotMood(c) : mode === 'kept' ? 'smile' : 'worry'))}<div class="m-talk-body"><b>女神</b><p>${esc(line)}</p></div></div>
      <button class="big-button" data-pop="ok">${more ? 'つぎへ' : 'OK'}</button>
    </div>`;
  return openPop(pop);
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
  closeOverlay?.();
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
    // 手に入れたカードだけを、左右の矢印（← → のキー・横へのスワイプ）で続けて見られる。何枚目かも出す
    pop.innerHTML = `
      <div class="m-cardpop-shade" data-pop="close"></div>
      <div class="m-cardview-row">
        <button class="m-cardview-arrow prev" data-pop="prev" aria-label="前のカード" ${prev ? '' : 'disabled'}>◀</button>
        <div class="window m-cardview r${c.rarity}">
          <div class="m-cardview-pic"><img src="${asset(c.image!)}" alt=""></div>
          <div class="m-cardview-text">
            <div class="m-cardview-no">${NO(c.no)} <span class="m-stars">${'★'.repeat(c.rarity)}</span><span class="m-cardview-count">${i + 1} / ${owned.length}枚</span></div>
            <h2>${esc(c.name)}</h2>
            <p class="m-lore">${esc(c.lore)}</p>
            <div class="m-license-label">教え</div>
            <p class="m-lesson">${esc(c.lesson)}</p>
            <div class="m-accept-buttons">
              <button class="big-button" data-pop="close">閉じる</button>
            </div>
          </div>
        </div>
        <button class="m-cardview-arrow next" data-pop="next" aria-label="次のカード" ${next ? '' : 'disabled'}>▶</button>
      </div>`;
    // 横にスワイプしたら前後のカードへ（スマホで矢印まで指を伸ばさなくていいように）
    const card = pop.querySelector<HTMLElement>('.m-cardview')!;
    let from: number | null = null;
    card.addEventListener('pointerdown', e => (from = e.clientX));
    card.addEventListener('pointerup', e => {
      if (from === null) return;
      const dx = e.clientX - from;
      from = null;
      if (dx > 60 && prev) show(CARDS[prev - 1]);
      if (dx < -60 && next) show(CARDS[next - 1]);
    });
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
/** 世界地図の絵。最後のルートコーズを倒したら、まん中のバグが消えた地図にする（34回目のプレイテストで、倒したあとも紫のままだった） */
function mapArt() {
  return save.finalDefeated ? 'map_world_healed.webp' : 'map_world.png';
}
// 画像を読み込んでから始める
function preload() {
  const names = [
    ...BATTLE_IMAGES, ...Object.values(UI_IMAGES), ...Object.values(UI_ART), ...Object.values(MENU_ICONS), ...Object.values(MARKS), ...Object.values(STAT_ICONS), ...Object.values(FACE_ICONS), GODDESS_STANDS[VOID_TALK[0][1]], 'receptionist_stand.webp', 'informant_stand.webp', 'merchant_stand.webp',
    'bg_office_night.png', 'bg_void.png', 'bg_town.png', mapArt(),
    'ui_route_done.png', 'ui_route_next.png', 'ui_route_todo.png', 'ui_route_boss.png', 'pop_world_center.webp', 'pop_domain.webp', 'pop_ai.webp',
  ];
  // タイトルの字は書体を読んでから出す（あとから書体が差し替わって字が動かないように）
  const font = document.fonts.load('800 1em "M PLUS Rounded 1c"', 'つづきからはじめからテストせずにリリースされた異世界で、バグを退治せよ').catch(() => {});
  return Promise.all([
    ...names.map(name => new Promise<void>(resolve => {
      const img = new Image();
      img.onload = img.onerror = () => resolve();
      img.src = asset(name);
    })),
    font,
  ]);
}

// 開発中の確認用：URL に #guild などを付けると、その画面から始める（記録が無ければタイトル）。
// ?seed を付けると、途中まで進めた記録を入れてから始める（撮影用。本番のビルドには入らない）
const DEV_JUMP: Record<string, () => void> = {
  guild: () => guild(), map: () => worldMap(), card: () => card(), book, roster, ending: () => showEnding(true), exam: examConfirm, rankup: rankUp,
  // 白い空間の女神（#void は1つめ、#void3 のように番号で途中から）
  ...Object.fromEntries(VOID_TALK.map((_, i) => [i ? `void${i}` : 'void', () => voidTalk(i)])),
  quests: () => route(REGIONS[0]), quest: () => nextStage(REGIONS[0], startRun('basic')),
  // 水晶のあとの、最初の依頼書
  basics: () => basics(),
  // 3問続けて正解したあとの戦い（1問目が難問）。遊び方の本の絵を撮るのにも使う
  'quest-ramp': () => nextStage(REGIONS[0], { ...startRun('basic'), stage: 1, streak: 3 }), howto: () => howtoBook(),
  // 草原の3体目・4体目（1周目なら、組み合わせ・並べ替えが1問目に出る）と、マネジメントの1体目（「2つ選べ」が出る）
  quest3: () => nextStage(REGIONS[0], { ...startRun('basic'), stage: 2 }), quest4: () => nextStage(REGIONS[0], { ...startRun('basic'), stage: 3 }),
  mgmt: () => nextStage(regionOf('mgmt'), startRun('mgmt')),
  // 言の葉の書庫：棚を選ぶ画面・1体目・ボスの登場
  library: () => route(LIBRARY), libquest: () => nextStage(LIBRARY, startRun('terms', 0, [], [])),
  libboss: () => bossIntro(LIBRARY, { ...startRun('terms', 0, [], []), stage: 4, hp: 60 }),
  boss: () => bossIntro(REGIONS[0], { ...startRun('basic'), stage: 4, hp: 60 }),
  // 最後のルートコーズ：図のある問題ばかり出て、1問正解すると第2形態になる（図の窓と、技の札・予告・HPの棒の重なりの確認用）
  final2: () => void fight({
    kind: 'final', questions: ALL_QUESTIONS.filter(q => q.figure), inOrder: true,
    config: { ...battleConfigFor('final'), rule: FINAL_BOSS.rule, enemyMaxHp: 1 },
    enemy: FINAL_BOSS.name, art: FINAL_BOSS.id, phase2: { art: FINAL_PHASE2.art, from: FINAL_PHASE2.from, music: 'finalBoss2' }, taunts: FINAL_BOSS.taunts, bg: FINAL_BG, bgFilter: 'brightness(.6)',
  }).then(() => guild()),
  // 図のある問題ばかりの昇格試験（図の窓と「第N問」の紙の重なりの確認用。記録は変えない）
  'exam-fig': () => void fight({
    kind: 'exam', questions: ALL_QUESTIONS.filter(q => q.figure), enemy: '', taunts: [], config: { ...DEFAULT_CONFIG, exam: EXAM }, examTitle: '確認用の試験',
  }).then(() => guild()),
  // HP1で2体目に挑む（正解して反撃を受けると、力尽きて帰還する）
  exhaust: () => nextStage(REGIONS[0], { ...startRun('basic'), stage: 1, hp: 1, loot: ['basic-1'], money: 20 }),
  shop: () => shop(), items: () => itemsView(), wanted: wantedBoard,
  dungeon: () => void floorBattle(startDelve()), delve: () => delveBetween({ floor: 3, hp: 70, money: 50 }, ['（確認用）', 'smile']),
  // 地下迷宮の部屋から始める（#room-shop・#room-chest など。#room-enemy・#room-elite は戦いから）。
  // #event-debt などはイベントを決めて、#relic は遺物を選ぶ画面から。どれも地下4階・HP70・預かり200G・遺物1つ・まちがえた問題2つ
  ...Object.fromEntries(ROOM_IDS.map(r => [`room-${r}`, () => goRoom(openRoom(debugDelve(), r))])),
  // 部屋の1問勝負に、決まった問題を出す（?q=問題のID。画面に収まるかの確認用）
  roomq: () => {
    const q = questionOf(new URLSearchParams(location.search).get('q') ?? '') ?? ALL_QUESTIONS[0];
    void roomQuiz(debugDelve(), q, { enemy: 'テスト環境の故障', art: wantedArtId(q.id, q.genre), found: '確認用', won: '確認用', miss: '確認用' });
  },
  ...Object.fromEntries((['debt', 'trap', 'pair', 'regression', 'review', 'outage', 'flaky'] as DungeonEvent[]).map(e => [`event-${e}`, () => goRoom({ ...debugDelve(), room: 'event', event: e })])),
  relic: () => relicPick(debugDelve(), relicChoices(debugDelve(), Math.random, ELITE_RELICS), 'reward'),
  // 地下迷宮の入口（一度踏破したあと、誓約を選ぶ画面）
  gate: () => dungeonGate(),
  // 迷宮の主の手前（9階を突破して、休憩所で回復したところ）
  lord: () => delveBetween(winFloor({ ...debugDelve(), floor: 9, hp: 50 }, 50), ['次はいよいよ迷宮の主だよ！', 'explain']),
  special: () => specialAccept(specialsOpen(save)[0] ?? SPECIALS_FALLBACK()), trueending: () => showTrueEnding(true), license: () => license(),
  // 闘技場（?seed=clear で、最後のルートコーズを倒した記録を入れてから開く）。#arena-system は総合組の大会、#arena-win は優勝した結果から
  arena: () => arenaEntry(), 'arena-intro': () => arenaDebug.intro(), 'arena-lobby': () => arenaDebug.lobby(), 'arena-records': () => arenaDebug.records(),
  'arena-match': () => arenaDebug.match(), 'arena-system': () => arenaDebug.match('system'), 'arena-prelim': () => arenaDebug.prelim(), 'arena-out': () => arenaDebug.prelim(false),
  'arena-win': () => arenaDebug.win(), 'arena-win-system': () => arenaDebug.win('system'),
  // 札がたくさん出たボス撃破の結果（画面に収まるかの確認用）
  clear: () => (cardPops.push({ card: CARDS[5], mode: 'got' }, { news: 'はじまりの草原のバグが止まった！', image: 'bg_field.png' }, { news: '世界の中心への道が開いた！', image: 'pop_world_center.webp' }, { card: CARDS.find(c => c.kind === 'cond')!, mode: 'got' }, { exam: 'E', points: 100 }), result({ won: true, points: 150, answers: [], hunted: [{ id: 'x', bounty: 5 }], state: { correctCount: 5, answeredCount: 5, maxCombo: 5, maxStreak: 5, playerHp: 100, config: DEFAULT_CONFIG } } as unknown as Fought, {
    head: 'ルートコーズ撃破！', bounty: 120,
    notes: [],
    line: ['はじまりの草原、静かになったね……。ほかの地域にも、ワタシの「やらかし」が眠ってるの。', 'teehee'],
    buttons: [['guild', 'ギルドへ', 'sub', () => guild()], ['map', '世界地図へ', '', () => worldMap()]],
  })),
  // 特別依頼を達成して、港町が開いた結果
  wonspecial: () => (cardPops.push(regionPop('domain')), result({ won: true, points: 50, answers: [], hunted: [], state: { correctCount: 3, answeredCount: 3, maxCombo: 3, maxStreak: 3, playerHp: 80, config: DEFAULT_CONFIG } } as unknown as Fought, {
    head: '依頼達成！', notes: ['<b>船の切符</b>を手に入れた！'], line: ['船の切符……！ これで港町に行けるね。', 'joy'],
    buttons: [['guild', 'ギルドへ', 'sub', () => guild()], ['map', '港町を見に行く', '', () => worldMap('domain')]],
  })),
  // 連戦で敵を倒した結果（道のりの図と、画面に収まるかの確認用）。wonboss は次がボス
  won: () => wonCheck(2), wonboss: () => wonCheck(4),
  // 倒れて、保険で1枚守り、ほかを失ったときのポップアップの確認用
  lost: () => (cardPops.push({ card: CARDS[24], mode: 'kept' }, { card: CARDS[3], mode: 'lost' }), result({ won: false, points: 20, answers: [], hunted: [], state: { correctCount: 2, answeredCount: 5, maxCombo: 1, maxStreak: 1, playerHp: 0, config: DEFAULT_CONFIG } } as unknown as Fought, {
    head: '討伐失敗……', notes: ['預かりの賞金 30G を<br>落としてしまった……'], line: ['ドンマイ！', 'teehee'], buttons: [['guild', 'ギルドへ戻る', '', () => guild()]],
  })),
};
/** 部屋の確認用の潜り：地下4階・HP70・預かり200G・遺物1つ・この潜りでまちがえた問題2つ */
const debugDelve = (): Delve => ({ floor: 4, hp: 70, money: 200, relics: ['harness'], missed: questionsFor('basic').slice(0, 2).map(q => q.id) });
const wonCheck = (next: number) => {
  const r = REGIONS[0];
  result({ won: true, points: 60, answers: [], hunted: [], state: { correctCount: 4, answeredCount: 5, maxCombo: 3, maxStreak: 3, playerHp: 70, config: DEFAULT_CONFIG } } as unknown as Fought, {
    head: '討伐成功！', notes: [], hp: 70,
    more: [['拾ったカード', `${next - 1}枚`, 'cards'], ['預かりの賞金', '40G（+15G）', 'coin']],
    path: routePath(next, runStages(r.genre).length, next >= r.quests.length ? `【ボス】${r.boss.name}` : r.quests[next].name),
    line: next >= r.quests.length ? ['次はこの地域のボス、ルートコーズだよ！', 'explain'] : ['やった！ この調子で、ほかのバグもよろしくね〜。', 'point'],
    tools: [['aid', `${ITEMS.firstaid.name}を使う（HP +${FIRST_AID_HP}）`, () => {}]],
    buttons: [['home', 'ギルドへ帰る', 'sub', () => guild()], ['next', '次へ進む', '', () => guild()]],
  });
};
const SPECIALS_FALLBACK = () => specialsOpen({ ...save, keys: [], clearedQuests: REGIONS[0].quests.map(q => q.id) })[0];
if (import.meta.env.DEV && new URLSearchParams(location.search).has('seed')) {
  let s = newSave('テスト太郎');
  for (let i = 0; i < REGIONS[0].quests.length; i++) s = applyBattle(s, { genre: 'basic', won: true, points: 60, answered: 5, correct: 4 });
  s = bankRun(s, { genre: 'basic', stage: 4, loot: REGIONS[0].quests.map(q => q.id), hp: MAX_HP, money: 0, fromStart: false });
  for (const g of ['ai', 'mgmt'] as GenreId[]) {
    s = applyBattle(s, { genre: g, won: true, points: 50, answered: 5, correct: 3 });
    s = bankRun(s, { genre: g, stage: 1, loot: [`${g}-1`], hp: MAX_HP, money: 0, fromStart: false });
  }
  s = { ...s, clearedQuests: [...s.huntCards] };
  s = recordAnswers(s, questionsFor('basic').slice(0, 8).map((q, i) => ({ id: q.id, correct: i % 2 === 0 })));
  s = refillGuildWanted({ ...s, money: 480, items: ['cut', 'debugger', 'retry', 'firstaid', 'insurance'] }, () => 0.5);
  persist(applyExam(s, true));
  // ?seed=clear：最後のルートコーズまで倒した記録（闘技場の確認用）。賞金はクリアのころの残りに近い 600G
  // （3回目のプレイテストで、地図と持ち枠を買ったあと 765〜1000 残った。そこからクロウのカード 800 を買うと減る）
  if (new URLSearchParams(location.search).get('seed') === 'clear') {
    persist({ ...save, rank: 'S', points: 5000, bosses: [...MAIN_REGIONS, 'domain', 'design'] as GenreId[], finalDefeated: true, money: 600, keys: [...save.keys, 'arena'] });
  }
  // ?seed=end：コンプリートの手前（真のエンディングまでの確認用）。8地域を倒し、問題はほぼ全部正解した A ランクの記録。
  // 残すカードは4枚：最後のルートコーズ（No.047）・Sランクの虹の冠章（A→S の試験は最後のルートコーズのあと）・
  // 賢者の塔の正解のカード「対の組み札」（2問とも前回まちがえた）・自動化の工房の2番目の敵のカード（倒したが落ちていない）
  if (new URLSearchParams(location.search).get('seed') === 'end') {
    const missQs = CARDS.find(c => c.name === '対の組み札')!.questions!;
    const missHunt = 'auto-2';
    const all = ALL_QUESTIONS.filter(q => q.genre !== 'terms');
    let e = recordAnswers(save, all.map(q => ({ id: q.id, correct: !missQs.includes(q.id) })));
    const stats = { ...e.stats };
    for (const q of all) {
      const st = stats[q.genre] ?? { answered: 0, correct: 0 };
      stats[q.genre] = { answered: st.answered + 1, correct: st.correct + (missQs.includes(q.id) ? 0 : 1) };
    }
    const enemies = REGIONS.flatMap(r => [...r.quests.map(q => q.id), `${r.genre}-boss`]);
    const keep = (c: Card) => c.kind !== 'hunt' && c.no !== 1 && c.name !== '対の組み札' && c.name !== '虹の冠章';
    e = {
      ...e, rank: 'A', points: 5200, money: 1500, slots: 8, stats,
      bosses: REGIONS.map(r => r.genre), clearedQuests: enemies, huntCards: enemies.filter(id => id !== missHunt), huntMiss: { [missHunt]: 1 },
      keys: ['ticket', 'crystal', 'map', 'arena'],
      shelfBosses: ['basic', 'mgmt', 'design', 'tech', 'auto', 'agile', 'ai', 'domain'],
      cards: CARDS.filter(keep).map(c => c.no), unseenCards: [], guildWanted: [],
      tally: { ...e.tally, hunts: 14, guildHunts: 6, itemsUsed: 31, maxCombo: 14, perfectBoss: 2, closeWin: 3, fullRuns: 2, dungeonBest: 10, vowBest: 4, dungeonVows: 2, dungeonLordQ: 4 },
    };
    // 開いた場所の知らせと、戦闘のその場の案内は、もう見たことにする（ここまで遊んだ人には出ない）
    persist(coachLearn(takeNews(e).save, Object.keys(COACH) as CoachId[]));
  }
  // ?seed=c・?seed=b：C ランク・B ランクに上がったところ（中盤から最後のルートコーズの初戦までのプレイテスト用）。
  // c：草原・風車・城塞・塔・港町のボスを倒し、水晶の森は鍵だけある。残りは火の山・歯車の町（C で開く）・水晶の森と、古い地図（未購入）。
  // b：さらに火の山・水晶の森を倒し、古い地図で迷宮の6階まで。残りは歯車の町（6地域めで、A の試験と最後のルートコーズの条件）。
  // 倒した地域は、連戦を1回通したくらい（約24問）に答えて8割強が正解。敵のカードは半分ほど落ち、残りは1回外れたことにする
  const midSeed = ({ c: { rank: 'C', points: 2560, money: 420, extra: [] as GenreId[], keys: [] as KeyId[], dungeon: 0 }, b: { rank: 'B', points: 3260, money: 360, extra: ['tech', 'ai'] as GenreId[], keys: ['map'] as KeyId[], dungeon: 6 } } as const)[new URLSearchParams(location.search).get('seed') as 'c' | 'b'];
  if (midSeed) {
    const beaten: GenreId[] = ['basic', 'agile', 'mgmt', 'design', 'domain', ...midSeed.extra];
    const asked = (g: GenreId) => {
      const qs = questionsFor(g);
      return qs.filter((_, i) => i % Math.max(1, Math.floor(qs.length / 24)) === 0).slice(0, 24);
    };
    const answers = [...beaten, 'terms' as GenreId].flatMap(g => asked(g).slice(0, g === 'terms' ? 10 : 24)).map((q, i) => ({ id: q.id, genre: q.genre, correct: i % 6 !== 5 }));
    let m = recordAnswers(newSave('テスト太郎'), answers);
    m = countAnswers(m, answers);
    const regions = REGIONS.filter(r => beaten.includes(r.genre));
    const enemies = regions.flatMap(r => [...r.quests.map(q => q.id), `${r.genre}-boss`]);
    const dropped = regions.flatMap(r => [r.quests[0].id, r.quests[2].id, `${r.genre}-boss`]);
    m = {
      ...m, rank: midSeed.rank, points: midSeed.points, money: midSeed.money, slots: 6,
      items: ['cut', 'debugger', 'retry', 'firstaid', 'insurance', 'cut'],
      bosses: beaten, clearedQuests: enemies, huntCards: dropped,
      huntMiss: Object.fromEntries(enemies.filter(id => !dropped.includes(id)).map(id => [id, 1])),
      keys: ['ticket', 'crystal', ...midSeed.keys],
      tally: { ...m.tally, hunts: 5, guildHunts: 2, itemsUsed: 9, maxCombo: 9, closeWin: 1, fullRuns: 2, dungeonBest: midSeed.dungeon },
    };
    m = earnCards(refillGuildWanted(m, () => 0.5));
    // ここまでで見ているはずの注（ボスの前・昇格試験・迷宮）と、開いた場所の知らせ・戦闘のその場の案内は、見たことにする
    const notes = ['boss-front', 'exam', ...(midSeed.dungeon ? ['delve-risk', 'relic', ...ROOM_IDS.map(r => `room:${r}`)] : [])];
    m = { ...seeNotes(heardRouteTalk(m), notes), unseenCards: [] };
    persist(coachLearn(takeNews(m).save, Object.keys(COACH) as CoachId[]));
  }
}
// プレイテスト（?fx=off で開く）では音を鳴らさない
{
  const prefs = audioPrefs();
  const forced = audioPrefsForQuery(location.search, prefs);
  if (forced !== prefs) setAudioPrefs(forced);
}
installAudioUnlock();
// iPhone の Safari は、touchstart を受ける処理が無いと、押しているあいだの :active が効かない（押した手応えが出ない）
document.addEventListener('touchstart', () => {}, { passive: true });
// 画面や窓が出たときに先に選んでおいたボタン（data-focus など）は、出てすぐの Enter・スペースと、押しっぱなしの連打では押さない。
// 会話を Enter で送る勢いのまま、次の画面のボタンまで押されていた（34回目のプレイテストで、結果の画面の「次へ進む」、
// エンディングのあとの「クエストへ」→「挑む」→「戦う」）。Tab で自分で移ったフォーカスは、すぐ押せる。
// 会話を送る「▼」（画面いっぱいの m-tap-next）は、続けて読み進められるよう、すぐ押せるまま
{
  const GUARD_MS = 600;
  // カードや知らせのポップアップは、ごほうびを読む前に閉じないよう、出てから2秒は Enter・スペースで閉じない（クリック・タップはすぐ閉じる）。
  // 36回目のプレイテストで、エンディングの会話を送る勢いの Enter で、★5のカード「はじまりの一行」と知らせを読まずに閉じていた
  const POP_GUARD_MS = 2000;
  let tabAt = -Infinity;
  let autoAt = -Infinity;
  // 時刻はイベントの timeStamp で測る（プレイテストの道具は performance.now を止めて進めるので、それに左右されないように）
  addEventListener('keydown', e => { if (e.key === 'Tab') tabAt = e.timeStamp; }, true);
  // ほかのウィンドウから戻ったときは、同じボタンにまた focusin が来るので、要素が変わったときだけ数える
  let last: EventTarget | null = null;
  addEventListener('focusin', e => {
    if (e.target !== last && e.timeStamp - tabAt > 100) autoAt = e.timeStamp;
    last = e.target;
  }, true);
  const guard = (e: KeyboardEvent) => {
    if ((e.key !== 'Enter' && e.key !== ' ') || !(e.target instanceof HTMLButtonElement) || e.target.classList.contains('m-tap-next')) return;
    // 自分で使った応急手当の知らせは、読み飛ばして困るごほうびではないので待たせない
    const wait = e.target.closest('.m-gotpop:not(.heal)') ? POP_GUARD_MS : GUARD_MS;
    if (e.repeat || e.timeStamp - autoAt < wait) e.preventDefault();
  };
  addEventListener('keydown', guard, true);
  addEventListener('keyup', guard, true);
}
// Esc で左上の戻るボタンを押す。重ねた窓が開いているときは、窓のほうが Esc で閉じる
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || screen.inert || transition.busy || game.classList.contains('in-battle') || screen.querySelector('.m-cardpop')) return;
  screen.querySelector<HTMLButtonElement>('.m-back')?.click();
});
// 音のオン・オフのボタン（タイトルの隅とギルドの名札にある）。スピーカーの絵だけの丸いボタンで、いまの状態は絵と aria-pressed で示す。
// どの画面でも同じ動きなので、まとめて受ける
const soundIcon = () => mark(audioOn() ? 'soundOn' : 'soundOff');
const soundBtn = () => `<button class="m-sound" type="button" aria-label="音" title="音のオン・オフ" aria-pressed="${audioOn()}">${soundIcon()}</button>`;
screen.addEventListener('click', e => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('.m-sound');
  if (!b) return;
  setAudioPrefs(toggleAudio(audioPrefs()));
  b.innerHTML = soundIcon();
  b.setAttribute('aria-pressed', String(audioOn()));
  playSe('select');
});
preload().then(() => {
  // 地域・地下迷宮・世界の中心の戦闘の背景と、女神の立ち絵（表情ごとに11枚）は、始めるのを待たせないように、始めたあとで読んでおく
  // （白い空間の最初の立ち絵だけは、飛び込んでくるときに欠けないよう、先に読んである）
  // 戦闘の書き文字の絵（正解！・ダメージの数字など）も、最初の戦闘までに読んでおく
  const wordArts = [...Object.values(WORD_ART), ...DIGIT_COLORS.flatMap(c => [...DIGITS].map(ch => digitArt(ch, c)))];
  for (const name of [...Object.values(GODDESS_STANDS), ...REGIONS.map(r => r.bg), DUNGEON_BG, ...Object.values(DUNGEON_PLACE_BG), FINAL_BG, ...wordArts]) new Image().src = asset(name);
  const jump = DEV_JUMP[location.hash.slice(1)];
  if (jump && loadSave()) jump();
  else title();
});
