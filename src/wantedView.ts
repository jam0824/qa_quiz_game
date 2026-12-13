// 掲示板：手配書（指名手配バグ）の討伐と、特別依頼
import { DEFAULT_CONFIG } from './battle';
import { asset, esc } from './html';
import { enemyArt, wantedArtId } from './enemyArt';
import { regionOf } from './content';
import { questionOf } from './pool';
import type { GenreId } from './questions';
import { applyBattle } from './progress';
import { CARDS } from './cards';
import { regionOpen, specialsOpen, specialQuestions, winSpecial, type Special } from './unlock';
import { storeJourney, clearJourney, type BattleSave } from './journey';
import { clueHuntLine } from './clues';
import { BOUNTY, lastOne, ownWanted, refillGuildWanted, waitingWanted } from './wanted';
import { difficulty } from './difficulty';
import { pickLine, qline } from './lines';
import * as QL from './questLines';
import { SPECIAL_ACCEPT } from './guildLines';
import { gold } from './gold';
import { save, persist, screen, type NewsPop, fresh, cardPops } from './app';
import { render, fight } from './screen';
import { NO, LEVEL_CLASS, btn, dimBg, backBtn, coin, clerkStand, center, clerk } from './parts';
import { guild } from './guildView';
import { worldMap } from './mapView';
import { battleResult, popExamReady, result } from './resultView';

// ===== 手配書（指名手配バグ） =====
/** ギルドの手配書の危険度：問題の難しさ（「難しい」は★3つ、「ふつう」は★2つ） */
const danger = (id: string) => (difficulty(id) === 'hard' ? '★★★' : '★★');
const OWN_SHOWN = 30;
/** 見出しの横の札。ギルドの手配書・手がかりの手配書は、まちがえると、はがされる（自分の手配書は何度でも挑める）。特別依頼の「負けても何も失わない」は、受ける画面と二重なので札にしない */
const ONCE_LABEL = '<span class="m-board-tag once">挑戦は一度きり</span>';
/** 掲示板の区切りの見出し：木の板に名前を書き、決まりの札があれば板の右端に打ちつける */
const boardHead = (title: string, tag = '', attrs = '') => `<div class="m-board-head" ${attrs}><span class="m-board-plank">${title}</span>${tag}</div>`;
/** 自分の手配書。ギルドの手配書・手がかりの手配書にもなっている問題は、そちらにだけ出す */
export const ownPosters = () => ownWanted(save).filter(id => !save.guildWanted.includes(id) && !save.clueWanted.includes(id) && questionOf(id));
/** 手がかりの手配書の問題が、どの正解のカードの問題か */
const clueCardOf = (id: string) => CARDS.find(c => c.kind === 'answer' && c.questions!.includes(id));

/** @param toClue 手がかりの手配書のところまで流して見せる（ブックで手がかりを買って来たとき） */
export function wantedBoard(toClue = false) {
  persist(refillGuildWanted(save));
  const guildIds = save.guildWanted.filter(id => questionOf(id));
  const clueIds = save.clueWanted.filter(id => questionOf(id) && !save.guildWanted.includes(id));
  const own = ownPosters();
  const waiting = waitingWanted(save);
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
    // 自分の手配書は別の日に2回続けて正解して討伐。1回正解したものには「あと1回」の札を付ける
    const reward = save.clueWanted.includes(id) ? `${NO(clueCardOf(id)!.no)} の手がかり` : `${lastOne(save, id) ? '<small class="m-own-last">あと1回</small>' : ''}${gold(BOUNTY.own)}`;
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
        : waiting ? '' : '<p class="m-note">まちがえた問題が、次の日にここに貼られる</p>'}
      ${waiting ? `<p class="m-note">あした貼る手配書：${waiting}枚</p>` : ''}
    </div></div>`, {
    back: () => guild(),
    hunt: el => void hunt(el.dataset.id!),
    special: el => specialAccept(specials.find(x => x.key === el.dataset.key)!),
  }, () => toClue && screen.querySelector('#clueBoard')?.scrollIntoView({ block: 'start' }));
}

// ===== 特別依頼（特殊クエスト） =====
export function specialAccept(x: Special) {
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
export const regionPop = (genre: GenreId): NewsPop => ({ news: `${regionOf(genre).place}への道が開いた！`, image: `pop_${genre}.webp` });

/** 特別依頼の戦い。resume は読み込み直す前の戦いの途中（タイトルの「つづきから」で続きから戦う） */
export async function specialBattle(x: Special, resume?: BattleSave) {
  const r = regionOf(x.genre);
  const before = save;
  const out = await fight({
    resume, onCheckpoint: battle => storeJourney({ kind: 'special', key: x.key, battle }),
    kind: 'quest', questions: fresh(specialQuestions(x.genre)), inOrder: true,
    config: { ...DEFAULT_CONFIG, intents: true, enemyMaxHp: 40, enemyAttack: 20, clearBonus: 50 },
    enemy: x.enemy, art: `special-${x.key}`, taunts: x.taunts, bg: r.bg,
  });
  clearJourney();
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

/**
 * 手配書の討伐：その問題1問だけの勝負。まちがえても何も失わない（自分の手配書は翌日に貼り直す。ギルドの手配書ははがされ、翌日から自分の手配書に貼られる）。
 * 自分の手配書は、別の日に2回続けて正解して討伐（1回目は「あと1回」）。
 * resume は読み込み直す前の戦いの途中（タイトルの「つづきから」で続きから戦う）
 */
export async function hunt(id: string, resume?: BattleSave) {
  const q = questionOf(id);
  if (!q) return;
  const r = regionOf(q.genre);
  const fromGuild = save.guildWanted.includes(id);
  const fromClue = !fromGuild && save.clueWanted.includes(id);
  // 自分の手配書で、まだ1回も正解していなければ、正解しても倒しきらない（別の日にもう1回で討伐）
  const half = !fromGuild && !fromClue && !lastOne(save, id);
  const before = save;
  const out = await fight({
    resume, onCheckpoint: battle => storeJourney({ kind: 'wanted', id, battle }),
    kind: 'wanted', questions: [q], inOrder: true,
    config: { ...DEFAULT_CONFIG, oneShot: true, enemyMaxHp: 1, enemyAttack: 0, clearBonus: 0 },
    enemy: fromGuild ? 'ギルド手配のバグ' : fromClue ? '手がかりのバグ' : '手配中のバグ', fleeOnWin: half, art: wantedArtId(id, q.genre), taunts: [], bg: r.bg,
  });
  clearJourney();
  persist(applyBattle(save, battleResult(out, q.genre)));
  popExamReady(before);
  result(out, {
    head: out.won && half ? '討伐まであと1回！' : out.won ? '討伐成功！' : '取り逃がした……',
    stats: [['手配書', fromGuild ? 'ギルド' : fromClue ? '手がかり' : '自分'], ['ジャンル', r.label], ['獲得した貢献度', `+ ${out.points}`, 'merit']],
    notes: [],
    noHuntNote: true,
    line: out.won && half
      ? ['いいね！ 別の日にもう一度正解したら討伐だよ。', 'point']
      : out.won
      ? fromClue
        ? [clueHuntLine(save, id, true), 'joy']
        : fromGuild ? qline('wantedGuild', QL.WANTED_WON_GUILD) : qline('wantedOwn', QL.WANTED_WON_OWN)
      // 逃げられたときは、はじめの一言だけ変え、手配書がどうなったかの説明は決まった文で出す
      : [qline('wantedLost', QL.WANTED_LOST_LEAD) + (fromClue
        ? clueHuntLine(save, id, false)
        : fromGuild
        ? 'ギルドの手配書ははがされて、あしたから自分の手配書に貼られるよ。解説を読んで、取り返そう！'
        : 'この手配書は、あした貼り直すね。解説を読んで、取り返そう！'), 'worry'],
    buttons: [['guild', 'ギルドへ', 'sub', () => guild()], ['board', '手配書へ戻る', '', () => wantedBoard()]],
  });
}
