// ギルドの画面：名札・メニュー・受付のひと言・遊び方の本
import { asset } from './html';
import { playSe } from './audio';
import { REGIONS } from './content';
import { recentAnswered } from './pool';
import { EXAM_POINTS, examNeeds, examBossMarks, nextRank, canTakeExam, finalUnlocked, MAIN_REGIONS, type Save } from './progress';
import { CARD_TOTAL, collectionRate } from './cards';
import { regionOpen, specialsOpen, arenaOpen, takeNews } from './unlock';
import { refillGuildWanted } from './wanted';
import { seeNotes, unseenNotes } from './lessons';
import { HOWTO, howtoOpen } from './coach';
import { MENU_ICONS, type ClerkLine } from './uiArt';
import { pickLine } from './lines';
import { chooseGuildLine, SS_REVEAL_LINE } from './guildLines';
import { gold } from './gold';
import { refreshBoard, syncRecord } from './online';
import { arenaEntry } from './arenaView';
import { arenaOf, LEAGUES } from './arena';
import { save, persist, toasts, screen, cardPops } from './app';
import { render, inertBehind } from './screen';
import { mark, soundBtn, nameplate, rankBadge, coin, clerkSay, clerkStand, clerk, dimBg, backBtn } from './parts';
import { openReview } from './reviewView';
import { worldMap, guildMapPin } from './mapView';
import { examConfirm } from './examView';
import { showTrueEnding } from './endingView';
import { shop, itemsView } from './shopView';
import { ownPosters, wantedBoard } from './wantedView';
import { roster } from './rosterView';
import { book, card } from './bookView';
import { installEnv, installHint, installSteps, installStepsBody } from './install';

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
  // 真のエンディングの前の S も「最高ランク」と出す（SS は隠しランク）
  const note = !next || !examNeeds(s)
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

// ===== 8 ギルド =====
function guildLine(): ClerkLine {
  const next = nextRank(save.rank);
  const needs = examNeeds(save);
  // いまの知らせ：昇格の条件がそろった・貢献度は届いてボスが残っている・最後のボスが現れた。key が変われば新しい知らせ
  const state: { key: string; line: ClerkLine } | undefined =
    canTakeExam(save) && next ? { key: `exam:${next}`, line: next === 'SS' ? SS_REVEAL_LINE : [`昇格の条件がそろいましたね。${next}ランクの昇格試験を受けられますよ。`, 'joy'] }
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
    hint: save.rank === 'S',
    pick: list => pickLine(save.trueEnding ? 'guild.complete' : save.finalDefeated ? 'guild.hero' : 'guild.idle', list),
  });
  if (tell) persist(seeNotes(save, [`guild:${tell}`]));
  return line;
}

/** ギルドのメニューのボタン：行き先の絵・名前・いまの数（あるものだけ） */
const menuBtn = (act: keyof typeof MENU_ICONS, label: string, info = '', cls = '', attrs = '') =>
  `<button class="m-menu-btn${cls ? ` ${cls}` : ''}" data-act="${act}"${attrs ? ` ${attrs}` : ''}><img class="m-menu-icon" src="${asset(MENU_ICONS[act])}" alt=""><span>${label}</span>${info ? `<small>${info}</small>` : ''}</button>`;

/** calm：メニューに先にフォーカスを当てない（エンディングのあと。会話を送る勢いの Enter で「クエストへ」から地図の「挑む」まで進んでいた。36回目のプレイテスト） */
export function guild(said?: string | ClerkLine, calm = false) {
  // 全部そろったら、真のエンディングへ（一度だけ）
  if (!save.trueEnding && collectionRate(save).owned >= CARD_TOTAL) return showTrueEnding();
  // 真のエンディングのあと初めてギルドに来たら、隠しの SS の試験が開いたことを大きなポップアップで明かす（一度だけ）
  if (save.rank === 'S' && canTakeExam(save) && unseenNotes(save, ['exam-ss']).length) {
    cardPops.push({ exam: 'SS', points: save.points, complete: true });
    persist(seeNotes(save, ['exam-ss']));
  }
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
    map: () => worldMap(guildMapPin()),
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
 * 遊び方の本の最後に、ホーム画面に追加する手順を絵なしの1ページで足す。スマホのブラウザで開いているときだけ（PC・ホーム画面から開いているときは要らない）。
 * タイトルを見ずに遊び始めた人や、あとで全画面にしたくなった人が見つけられるように
 */
function installPage(): string {
  const env = installEnv();
  if (!installHint(env)) return '';
  return `<section class="m-howto-page plain"><h3>${installSteps(env.ios).head}</h3>${installStepsBody(env.ios)}</section>`;
}

/**
 * 遊び方の本：その場の案内で教えたことを、画面の絵（案内の画面をそのまま撮ったもの）＋2行で見返す。
 * 案内を済ませたページから開く（docs/teach_in_place.md。絵は scripts/capture-howto.mjs で撮る）
 */
export function howtoBook() {
  const open = howtoOpen(save);
  const page = (p: (typeof HOWTO)[number]) => open.includes(p.id)
    ? `<section class="m-howto-page"><h3>${p.title}</h3><button class="m-howto-shot" data-act="zoom" data-src="${asset(p.image)}" aria-label="${p.title}の画面を大きく見る"><img src="${asset(p.image)}" alt="" loading="lazy"></button><ul>${p.lines.map(l => `<li>${l}</li>`).join('')}</ul></section>`
    : '<section class="m-howto-page locked"><h3>？？？</h3></section>';
  render('howto', `
    ${dimBg('bg_guild.png')}
    <div class="m-topbar">${backBtn('back', 'ギルドへ戻る')}<div class="m-heading">遊び方</div></div>
    <div class="window m-list m-howto-book">${HOWTO.map(page).join('')}${installPage()}</div>`, {
    back: () => guild(),
    // 絵は小さく並べ、押すと画面いっぱいに大きく見る（押すと戻る）
    zoom: el => {
      const z = document.createElement('div');
      z.className = 'm-howto-zoom';
      z.innerHTML = `<img src="${el.dataset.src}" alt="">`;
      // 開いているあいだは後ろを押せないようにし、Esc は拡大だけを閉じる（Esc でギルドまで戻った。54回目のプレイテスト）
      const restore = inertBehind();
      const close = () => {
        z.remove();
        restore();
        removeEventListener('keydown', onKey, true);
      };
      const onKey = (e: KeyboardEvent) => {
        if (e.key !== 'Escape') return;
        e.stopImmediatePropagation();
        close();
      };
      addEventListener('keydown', onKey, true);
      z.addEventListener('click', close);
      screen.appendChild(z);
    },
  });
}

/** ギルドの見直しで並べる数。全部の問題を並べると答えの一覧を読むだけになり、クイズで思い出す手間が無くなるので、最近の分だけにする */
const REVIEW_COUNT = 30;

/** 負けてギルドへ運ばれたときの受付の台詞 */
export const BACK_HURT: ClerkLine = ['おかえりなさい……！ 倒れて運ばれてきたんですよ。手当てをしたので、HPは満タンです。', 'worry'];
