// 地下迷宮：入口（準備・誓約・石碑）・階の戦い・階のあいだ・ごほうびと遺物選び。部屋の中は dungeonRoomsView.ts
import { VOWS, VOW_IDS, BOSS_RULES, isExhausted, type VowId } from './battle';
import { asset, esc } from './html';
import { battleMusic, playSe } from './audio';
import { REGIONS, DUNGEON_PLACE, ABYSS_PLACE, delvePlace } from './content';
import { ALL_QUESTIONS } from './pool';
import { ARENA_ONLY_QUESTIONS } from './variants';
import { countAnswers } from './progress';
import { delveQuestions, SPACE_GAP, eliteSpare, ELITE_SPARE_HP, abyssOpen, isLordFloor, lordOf, lastFloor, LORD_EVERY, ABYSS_FLOORS, pauseAbyss, resumeAbyss, leavePause, clearTitles, depthTitles, HEAL_REWARD, winFloor, rewardOptions, takeReward, noteDepth, bankDelve, ROOMS, RELICS, DEBT_HP, HAMMER_HP, HAMMER_MAX_HP, LORD_REST, roomConfig, restBeforeLord, dungeonVowsOpen, lordMoney, relicChoices, gainRelic, noteAnswers, delveMaxHp, hammerFrom, delvePayout, ELITE_RELICS, PREPS, PREP_IDS, VOW_STAKE, gateCost, prepareDelve, doorsFor, noteClear, FLAKY_SECONDS, rewardMoney, dropRelic, RELIC_SLOTS, REFACTOR_HAMMER_HP, relicsFull, spendTool, useStub, rerollDoors, DELVE_TOOLS, STUB_CUT, type Delve, type Reward, type Room, type RelicId, type PrepId, type ToolId, hasRelic } from './dungeon';
import { storeJourney, clearJourney, type BattleSave } from './journey';
import { ITEMS, FIRST_AID_HP, useItem } from './items';
import { seeNotes, unseenNotes } from './lessons';
import type { GoddessLine } from './goddess';
import { dline, pick } from './lines';
import * as DL from './dungeonLines';
import { gold } from './gold';
import { rosterTop, type Member } from './roster';
import { save, fresh, persist, cardPops, FX, screen, game } from './app';
import { fight, render, holdClicks, type Handlers, type Fought } from './screen';
import { dimBg, center, btn, talk, nameOf, toggled, vowList, curseNote, rarityTag, setNote, setRows } from './parts';
import { RELIC_SETS, setsOf, completesSet } from './relicSets';
import { guild, BACK_HURT } from './guildView';
import { worldMap } from './mapView';
import { BOSS_GLOW } from './questView';
import { popExamReady, result, type Choice, type Stat, routePath, statList, pauseScreen } from './resultView';
import { goRoom, openRoom } from './dungeonRoomsView';
import { delveFx, markDelveSeen } from './delveFx';
import { stoneRows, dungeonRecord, abyssStoneRows, abyssRecord } from './rosterView';
import { grantTitles } from './arena';
import type { TitleId } from './arenaTitles';
import * as AL from './abyssLines';
import { showAbyssEvent } from './endingView';

// ===== 地下迷宮 =====
const ALL_ENEMIES = REGIONS.flatMap(r => r.quests.map(q => ({ q, r })));

/** 潜っている場所の通路の暗さ：降りるほど暗くする（奈落は50階あるので、ゆっくり暗くする） */
const darkness = (d: Delve) => (1 - d.floor * (d.abyss ? 0.008 : 0.04)).toFixed(2);
/** 道のりの図：10階ごとの区切りの中で、次の主までの階を並べる（10階の迷宮は1つの区切り） */
const sectionPath = (d: Delve, label?: string) =>
  routePath((d.floor - 1) % LORD_EVERY, LORD_EVERY, `【ボス】${lordOf(d).name}`, label ?? `地下${Math.ceil(d.floor / LORD_EVERY) * LORD_EVERY}階`);
/** 扉の絵（奈落は奈落の扉の絵） */
const doorArt = (d: Delve, r: Room) => ROOMS[r].door.replace(/^dungeon\//, `${delvePlace(d).doors}/`);

/** n階の敵と戦う（ふつうの敵・強敵・分野の扉の敵）。主の階（10階の迷宮は10階、奈落は10階ごと）は主 */
export async function floorBattle(d: Delve, resume?: { enemy: string; battle: BattleSave }) {
  const lord = isLordFloor(d);
  const boss = lordOf(d);
  const place = delvePlace(d);
  const elite = !lord && d.room === 'elite';
  // 続きから戦うときは、読み込み直す前と同じ敵
  const { q } = (resume && ALL_ENEMIES.find(e => e.q.id === resume.enemy)) || pick(ALL_ENEMIES);
  // 分野の扉を通ったら、その分野の問題だけ。奈落の21階からは、闘技場だけの問題も3割混ぜる（delveQuestions）
  const pool = d.genre ? ALL_QUESTIONS.filter(x => x.genre === d.genre) : ALL_QUESTIONS;
  const arenaOnly = d.genre ? ARENA_ONLY_QUESTIONS.filter(x => x.genre === d.genre) : ARENA_ONLY_QUESTIONS;
  const before = save;
  const out = await fight({
    resume: resume?.battle, onCheckpoint: battle => storeJourney({ kind: 'dungeon', step: 'battle', delve: d, enemy: q.id, battle }),
    kind: lord ? 'boss' : 'quest', questions: delveQuestions(d, fresh(pool), fresh(arenaOnly)), inOrder: true, rampWindow: SPACE_GAP, config: roomConfig(d),
    enemy: lord ? boss.name : elite ? `強敵 ${q.enemy}` : q.enemy, taunts: lord ? boss.taunts : q.taunts,
    art: lord ? boss.art : q.id, tint: lord || elite ? BOSS_GLOW : undefined, music: battleMusic(lord || elite ? 'boss' : 'quest', true),
    // 降りるほど暗くする
    // 迷宮の主は、いちばん奥の広間で戦う
    bg: lord ? place.at.lord : place.bg, bgFilter: `brightness(${darkness(d)})`, startHp: d.hp, streak: d.streak, asked: d.asked,
    toggle: hasRelic(d, 'toggle'), ally: !!d.next?.pair, review: !!d.next?.review, relics: d.relics, place: `地下${d.floor}階 / ${lastFloor(d)}`,
  });
  persist({ ...countAnswers(save, out.answers), points: save.points + out.points });
  const noted = noteAnswers(d, out.answers, out.points);
  // 倒れた・力尽きたときの結果の表（どこまで降りたかを出す）
  const lostStats = (): Stat[] => [['正解数', `${out.state.correctCount} / ${out.state.answeredCount}`, 'check'], ['獲得した貢献度', `+ ${out.points}`, 'merit'], ['いちばん深く', `地下${d.abyss ? save.tally.abyssBest : save.tally.dungeonBest}階まで突破`]];
  if (!out.won && isExhausted(out.state)) {
    // 正解したターンの反撃で力尽きたときは、預かりの賞金を持ち帰る
    persist(bankDelve(save, d));
    abyssStonePop(d);
    clearJourney();
    popExamReady(before);
    result(out, {
      head: `地下${d.floor}階で力尽きて帰還`,
      notes: [...(delvePayout(d) ? [`預かりの賞金 ${gold(delvePayout(d))} を<br>持ち帰った`] : []), ...repaidNote(d)],
      stats: lostStats(),
      line: dline('exhausted', DL.DELVE_EXHAUSTED),
      buttons: [['guild', 'ギルドへ戻る', '', () => guild(BACK_HURT)]],
    });
    return;
  }
  if (!out.won) {
    abyssStonePop(d);
    clearJourney();
    popExamReady(before);
    result(out, {
      head: `地下${d.floor}階で力尽きた……`,
      notes: d.money ? [`預かりの賞金 ${gold(d.money)} を<br>落としてしまった……`] : [],
      stats: lostStats(),
      line: dline('fallen', DL.DELVE_FALLEN),
      buttons: [['guild', 'ギルドへ戻る', '', () => guild(BACK_HURT)]],
    });
    return;
  }
  // 品質ゲートを使ったら、この潜りではもう効かない
  const next = winFloor(out.state.gated ? { ...noted, gateUsed: true } : noted, out.state.playerHp, out.answers.map(a => a.id), out.state.streak);
  // 結果の画面で見せる潜り（槌・回帰テストスイートの分を足したあと）を「見せた値」にする。次の迷宮の画面では、そこからの差だけを知らせる
  markDelveSeen(next);
  persist(noteDepth(save, next));
  // 奈落の大迷宮で地下25階まで突破したら、闘技場の称号「ストレステスト」
  giveTitles(depthTitles(save));
  // 奈落の10〜40階の主：HPは全回復し（winFloor）、主の賞金を預かりに足して先へ。ここで中断もできる
  if (lord && d.abyss && d.floor < ABYSS_FLOORS) {
    abyssLordWon(out, next, before);
    return;
  }
  if (lord && d.abyss) {
    abyssCleared(out, next, before);
    return;
  }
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
    // 踏破したら闘技場の称号「探索的テスト」、誓約を5つ全部立てていれば「誓約の覇者」も
    giveTitles(clearTitles(cleared));
    // 初めての踏破で、奈落の大迷宮が地図に出る（ピンが増えるだけでは気づけないので知らせる）
    if (!abyssOpen(before) && abyssOpen(save)) cardPops.push({ news: '奈落の大迷宮への道が開いた！', image: ABYSS_PLACE.at.gate });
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
  // 遺物を全部持っていたら、強敵は遺物のかわりに HP を回復して、そう知らせる（何ももらえず、理由も出なかった。46回目のプレイテスト）
  const spare = elite ? eliteSpare(next) : next;
  markDelveSeen(spare);
  // ごほうびを1つ選ぶ
  storeJourney({ kind: 'dungeon', step: 'reward', delve: spare });
  result(out, {
    head: elite ? '強敵を倒した！' : `地下${d.floor}階 突破！`,
    notes: [...(elite ? [`遺物はもう全部持っているので、<br>かわりに HP +${ELITE_SPARE_HP}`] : []), ...(rewardOptions(save).includes('item') ? [] : [FULL_SLOTS])],
    hp: spare.hp,
    maxHp: delveMaxHp(spare),
    more: [['預かりの賞金', gold(spare.money), 'coin']],
    // 罠とフレーキーなテストが重なったら、2倍と半分で打ち消し合うので、ふつうの台詞
    line: next.doubled && !next.halved ? dline('reward2', DL.REWARD_INTRO_DOUBLED) : next.halved && !next.doubled ? dline('rewardHalf', DL.REWARD_INTRO_HALVED) : dline('reward', DL.REWARD_INTRO),
    buttons: rewardButtons(spare),
  });
}

/** 迷宮でもらった称号を記録に入れ、知らせを出す（探索的テスト・誓約の覇者・ストレステスト・五十階の覇者）。もう持っている称号は知らせない */
function giveTitles(ids: TitleId[]) {
  const got = grantTitles(save, ids);
  if (!got.got.length) return;
  persist(got.save);
  for (const id of got.got) cardPops.push({ badge: id });
}

/** 奈落の石碑の記録が、この潜りを始めたときより深くなっていたら、新しい順位を知らせる（倒れた・帰った・中断した・踏破したとき） */
function abyssStonePop(d: Delve) {
  if (!d.abyss || save.tally.abyssBest <= (d.from ?? 0)) return;
  const mine = abyssStoneRows().find(x => x.member.me);
  if (!mine) return;
  const was = d.from ? abyssStoneRows({ best: d.from, at: d.fromAt ?? 0 }).find(x => x.member.me)?.no : undefined;
  cardPops.push({ stone: mine.no, ...(was !== undefined ? { was } : {}), record: abyssRecord(mine.member), abyss: true });
}

/** 奈落の潜りを中断してギルドへ。続きは地図の入口から。石碑の記録が塗りかわっていたらここで知らせ、次の知らせはここからの差で出す */
function pauseDelve(d: Delve) {
  abyssStonePop(d);
  persist(pauseAbyss(save, { ...d, from: save.tally.abyssBest, fromAt: save.tally.abyssAt }));
  clearJourney();
  guild(AL.PAUSED_GUILD(d.floor));
}

/** 奈落の10〜40階の主を倒したとき：HPは全回復（winFloor）。主の賞金を預かりに足し、次の区切りへ（階のあいだで中断もできる） */
export function abyssLordWon(out: Fought, next: Delve, before: typeof save) {
  const after = { ...next, money: next.money + lordMoney(next) };
  // 全回復と主の賞金は、この結果の画面で見せる（次の階のあいだで、もう一度浮かべない）
  markDelveSeen(after);
  storeJourney({ kind: 'dungeon', step: 'between', delve: after });
  popExamReady(before);
  const floor = next.floor - 1;
  result(out, {
    head: `地下${floor}階の主を倒した！`,
    // 表は6行までに収める（7行にすると、PCでも下の行が枠からはみ出してスクロールになった）。主の賞金は知らせの欄に書く
    notes: ['HPが全回復した', `主の賞金 ${gold(lordMoney(next))} を<br>預かりに足した`],
    hp: after.hp,
    maxHp: delveMaxHp(after),
    more: [['預かりの賞金', gold(after.money), 'coin']],
    line: dline('abyssLordWon', AL.LORD_WON)(floor),
    // 女神が「先へ進むか、いったん帰るか」と言うので、中断もこの画面で選べるようにする（「先へ」の次の画面にしか無かった。46回目のプレイテスト）
    buttons: [
      ['pause', '中断してギルドへ', 'pause', () => pauseDelve(after)],
      ['next', '先へ', '', () => delveBetween(after, dline('abyssLordWon', AL.LORD_WON)(floor))],
    ],
  });
}

/** 奈落の大迷宮の踏破（50階の奈落の王を倒した） */
export function abyssCleared(out: Fought, next: Delve, before: typeof save) {
  const cleared = { ...next, money: next.money + lordMoney(next) };
  const total = delvePayout(cleared);
  persist(bankDelve(save, cleared, true));
  abyssStonePop(cleared);
  giveTitles(clearTitles(cleared));
  clearJourney();
  popExamReady(before);
  result(out, {
    head: '奈落の大迷宮 踏破！',
    stats: [
      ['この潜りの正解数', `${next.hits ?? 0} / ${next.answered ?? 0}`, 'check'],
      ['奈落の王', `${out.answers.length}問で撃破`, 'flame'],
      ['この潜りの貢献度', `+ ${next.earned ?? 0}`, 'merit'],
      ['残りHP', `${next.hp} / ${delveMaxHp(next)}`, 'heart'],
    ],
    notes: [clearedMoneyNote(next.money, lordMoney(next), cleared.money - total, 0, '奈落の王')],
    bounty: total,
    hp: next.hp,
    maxHp: delveMaxHp(next),
    line: dline('abyssCleared', AL.CLEARED),
    // 先に結果（賞金・称号・石碑の知らせ）を見せ、そのあとで奈落の底のイベントへ（最後のルートコーズのあとのエンディングと同じ順）
    buttons: [['event', 'つづきを見る', '', () => showAbyssEvent(() => guild('奈落の大迷宮を踏破したんですね……！ ギルドじゅう、その話でもちきりですよ。'))]],
  });
}

const FULL_SLOTS = 'カードの持ち枠が埋まっているので、<br>道具のカードは拾えない';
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
    if (got.item) cardPops.push({ got: 'item', id: got.item, title: `「${ITEMS[got.item].name}」を拾った！` });
    delveBetween(got.delve, got.item
      ? dline('rewardItem', DL.REWARD_ITEM)(ITEMS[got.item].name)
      : k === 'heal' ? dline('rewardHeal', DL.REWARD_HEALED)(got.delve.hp) : dline('rewardMoney', DL.REWARD_MONEY)(gold(got.delve.money - next.money)));
  }] as const);
}

/** 入口で選んでいる準備と誓約（ページを開いているあいだ、次に潜るときも残る）。誓約は地域の連戦とは別に覚える（迷宮で立てた誓約が、地域の出発画面でも選ばれたままだった。23回目のプレイテスト） */
let prepPick: PrepId[] = [];
let delveVowPick: VowId[] = [];

/**
 * 地下迷宮の入口：踏破者の石碑を見て、準備を買い、誓約を立てて（一度踏破してから）潜る。
 * - 準備は任意で、ギルドの所持金で買う（お金の使い道を作る。迷宮だけの物を売る）
 * - 誓約は1つにつき賭け金を払い、踏破したら倍で返る（慣れた人の緊張感。誓約なしならタダで練習できる）
 * - 石碑には、ギルド名簿の転生者と自分の踏破の記録を並べる（踏破の価値を見せる。2026-12-08）
 */
export function dungeonGate(said?: GoddessLine) {
  // 前の潜りで見せた値は忘れる（新しい潜りの最初の画面で、前の潜りとの差を知らせないように）
  markDelveSeen(null);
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
  const prepPanel = `<div class="m-vows m-preps">
      <div class="m-vows-head">準備</div>
      <div class="m-vow-list">${PREP_IDS.map(p => `<button class="m-vow${preps.includes(p) ? ' on' : ''}" data-act="prep" data-prep="${p}" aria-pressed="${preps.includes(p)}"><b>${PREPS[p].name}</b><small>${PREPS[p].note}（${gold(PREPS[p].price)}）</small></button>`).join('')}</div>
    </div>`;
  const vowPanel = open
    ? `<div class="m-vows">
        <div class="m-vows-head">誓約<small>${vows.length ? `${vows.length}つ：賭け金 ${gold(VOW_STAKE * vows.length)}。踏破すれば倍で返り、記録に残る` : `1つにつき ${gold(VOW_STAKE)} を賭け、踏破すれば倍で返る`}</small></div>
        ${vowList(vows)}
      </div>`
    : '<p class="m-note">一度踏破すると、誓約を立てて潜れるようになる</p>';
  // 「もどる」と「もぐる」は字面が似ていて押しまちがえやすいので、行き先の分かる言葉にする
  const goLabel = vows.length ? `誓約${vows.length}つで出発` : '出発する';
  // 台詞は入口に来たときに1回だけ選ぶ（押すたびに選び直すと、携帯食を押したのに誓約の話になっていた。24回目のプレイテスト）
  const base = said ?? (open ? dline('gate', DL.GATE_OPEN) : dline('gateFirst', DL.GATE_FIRST));
  const line: GoddessLine = short ? ['お金が足りないみたい……。準備か誓約を減らそう。', 'worry'] : base;
  render('delve', `
    ${dimBg(DUNGEON_PLACE.at.gate)}
    ${center(`<div class="window m-card m-result-card m-delve m-gate">
      <h2>忘れられた地下迷宮</h2>
      ${stone}
      ${prepPanel}
      ${vowPanel}
      <div class="m-gate-foot">
        <p class="m-gate-cost${short ? ' short' : ''}">支払い ${gold(cost)}<span>所持金 ${gold(save.money)}</span></p>
        <div class="m-accept-buttons">${btn('back', '地図へ戻る', 'big-button sub')}${btn('go', goLabel, 'big-button', short ? 'disabled' : 'data-focus')}</div>
      </div>
    </div>`, 'm-tall')}
    ${talk(...line)}`, {
    prep: el => {
      const p = el.dataset.prep as PrepId;
      prepPick = toggled(prepPick, p);
      dungeonGate(base);
    },
    vow: el => {
      const v = el.dataset.vow as VowId;
      delveVowPick = toggled(delveVowPick, v);
      dungeonGate(base);
    },
    stone: () => openStone(false),
    back: () => worldMap('dungeon'),
    go: () => {
      const got = prepareDelve(save, vows, preps);
      if (!got) return;
      persist(got.save);
      // 準備はその潜りだけの物なので、次の入口では選び直す（前の選択が残っていて、気づかずに払いそうになった。24回目のプレイテスト）
      prepPick = [];
      // 遺物の準備：出発のときに3つから1つ選んでから、1階へ
      if (preps.includes('relic')) return relicPick(got.delve, relicChoices(got.delve, Math.random, ELITE_RELICS, 'start'), 'start');
      void floorBattle(got.delve);
    },
  });
}
/**
 * 奈落の大迷宮の入口：奈落の石碑を見て、準備を買って潜る（誓約は無い）。
 * 主を倒したところで中断した潜りがあれば、続きから潜るか、やめて預かりの賞金を受け取るかを選ぶ（新しく潜るのは、やめてから）
 */
export function abyssGate(said?: GoddessLine) {
  markDelveSeen(null);
  // 奈落の背景は、入口に来てから読んでおく（開いていない人には要らない）
  for (const name of [ABYSS_PLACE.bg, ...Object.values(ABYSS_PLACE.at)]) new Image().src = asset(name);
  const paused = save.abyssPause;
  const preps = paused ? [] : PREP_IDS.filter(p => prepPick.includes(p));
  const cost = gateCost([], preps);
  const short = cost > save.money;
  const mine = abyssStoneRows().find(x => x.member.me);
  const stone = `<button class="m-stone-open" data-act="stone"><img src="${asset('dungeon/stone_tablet.webp')}" alt=""><span><b>奈落の石碑</b>${
    mine?.member.abyss ? `<small>キミは ${mine.no}位（${abyssRecord(mine.member)}）</small>` : ''}</span><i>見る ▶</i></button>`;
  const firstVisit = save.tally.abyssBest === 0 && !paused;
  const base = said ?? (paused ? dline('abyssGatePaused', AL.GATE_PAUSED)(paused.floor) : firstVisit ? dline('abyssGateFirst', AL.GATE_FIRST) : dline('abyssGate', AL.GATE));
  const line: GoddessLine = short ? ['お金が足りないみたい……。準備を減らそう。', 'worry'] : base;
  const body = paused
    ? `<div class="m-result">${statList([['中断した所', `地下${paused.floor}階の手前`], ['HP', `${paused.hp} / ${delveMaxHp(paused)}`, 'heart'], ['預かりの賞金', gold(paused.money), 'coin']], true)}</div>
      ${relicList(paused)}
      <div class="m-gate-foot m-gate-paused">
        <div class="m-accept-buttons">${btn('back', '地図へ戻る', 'big-button sub')}${btn('quit', 'やめて帰る', 'big-button sub')}${btn('resume', '続きから潜る', 'big-button', 'data-focus')}</div>
      </div>`
    : `<div class="m-vows m-preps">
        <div class="m-vows-head">準備</div>
        <div class="m-vow-list">${PREP_IDS.map(p => `<button class="m-vow${preps.includes(p) ? ' on' : ''}" data-act="prep" data-prep="${p}" aria-pressed="${preps.includes(p)}"><b>${PREPS[p].name}</b><small>${PREPS[p].note}（${gold(PREPS[p].price)}）</small></button>`).join('')}</div>
      </div>
      ${firstVisit ? '<p class="m-note">50階まで。10階ごとの主を倒すとHPが全回復し、そこで中断できる</p>' : ''}
      <div class="m-gate-foot">
        <p class="m-gate-cost${short ? ' short' : ''}">支払い ${gold(cost)}<span>所持金 ${gold(save.money)}</span></p>
        <div class="m-accept-buttons">${btn('back', '地図へ戻る', 'big-button sub')}${btn('go', '出発する', 'big-button', short ? 'disabled' : 'data-focus')}</div>
      </div>`;
  render('delve', `
    ${dimBg(ABYSS_PLACE.at.gate)}
    ${center(`<div class="window m-card m-result-card m-delve m-gate">
      <h2>奈落の大迷宮</h2>
      ${stone}
      ${body}
    </div>`, 'm-tall')}
    ${talk(...line)}`, {
    prep: el => {
      prepPick = toggled(prepPick, el.dataset.prep as PrepId);
      abyssGate(base);
    },
    stone: () => openStone(true),
    back: () => worldMap('abyss'),
    go: () => {
      const got = prepareDelve(save, [], preps, true);
      if (!got) return;
      persist(got.save);
      prepPick = [];
      if (preps.includes('relic')) return relicPick(got.delve, relicChoices(got.delve, Math.random, ELITE_RELICS, 'start'), 'start');
      void floorBattle(got.delve);
    },
    resume: () => {
      const got = resumeAbyss(save);
      if (!got) return;
      persist(got.save);
      delveBetween(got.delve, dline('abyssResumed', AL.GATE_PAUSED)(got.delve.floor));
    },
    quit: () => confirmQuit(),
  });
}

/** 中断した潜りをやめるか確かめる（やめると、次はまた地下1階から） */
function confirmQuit() {
  const paused = save.abyssPause;
  if (!paused) return abyssGate();
  const paid = delvePayout(paused);
  pauseScreen('delve', {
    bg: ABYSS_PLACE.at.gate,
    head: 'この潜りをやめる？',
    stats: [['中断した所', `地下${paused.floor}階の手前`], ['受け取る賞金', gold(paid), 'coin']],
    note: `やめると、次はまた地下1階から${paused.borrowed ? '（技術的負債で借りた分は、預かりの賞金から返す）' : ''}`,
    line: ['やめるの？ ……ここまでの記録は、石碑にちゃんと残るよ。', 'worry'],
    // 取り返しのつかない方を右（押しやすい・はじめに選ばれている位置）に置かない
    buttons: [
      ['quit', 'やめて帰る', 'sub', () => {
        persist(leavePause(save));
        guild(`おかえりなさい！ 奈落の大迷宮は地下${paused.floor - 1}階まで降りたんですね。${paid ? `${gold(paid)}、たしかに受け取りました。` : ''}`);
      }],
      ['keep', 'やめない', '', () => abyssGate()],
    ],
  });
}

/** 石碑に刻む人数（その外なら、区切りの下に自分） */
const STONE_LIMIT = 10;

/** 石碑を、石の板の窓で開く（踏破者の石碑か、奈落の石碑）。閉じるボタン・Esc・外側を押すと閉じる */
function openStone(abyss: boolean) {
  const rows = abyss ? abyssStoneRows() : stoneRows();
  const view = rosterTop(rows.map(x => x.member), STONE_LIMIT);
  const record = abyss ? abyssRecord : dungeonRecord;
  const row = ({ no, member: x }: { no: number; member: Member }) =>
    `<li class="${x.me ? 'me' : ''}"><span>${no}</span><b>${x.me ? `${nameOf()}（キミ）` : esc(x.name)}</b><small>${record(x)}</small></li>`;
  const pop = document.createElement('div');
  pop.className = `m-stonepop${FX ? '' : ' still'}`;
  // 石の板の絵は CSS の変数で渡すので、絶対の URL にする（相対のままだと、ビルドした版では CSS ファイルの場所から数えられて、絵が出なかった）
  pop.innerHTML = `
    <div class="m-stonepop-shade" data-stone="close"></div>
    <div class="m-stonepop-tablet" role="dialog" aria-label="${abyss ? '奈落の石碑' : '踏破者の石碑'}" style="--stone: url('${new URL(asset('dungeon/stone_tablet.webp'), document.baseURI).href}')">
      <h2>${abyss ? '奈落の石碑' : '踏破者の石碑'}</h2>
      <p class="m-stonepop-rule">${abyss ? '深く降りた人ほど上。同じ階なら、先に着いた人が上' : '誓約が多いほど上。同じなら、迷宮の主を早く倒した人が上'}</p>
      <ol>${view.top.map(row).join('')}${view.me ? `${view.gap ? '<li class="gap" aria-hidden="true">⋮</li>' : ''}${row(view.me)}` : ''}</ol>
      ${(abyss ? save.tally.abyssBest : save.tally.dungeonLordQ) ? '' : `<p class="m-stonepop-note">${abyss ? '1階でも突破すると' : '踏破すると'}、ここにキミの名前が刻まれる</p>`}
      <button class="big-button" data-stone="close">閉じる</button>
    </div>`;
  const back = document.activeElement as HTMLElement | null;
  screen.inert = true;
  game.append(pop);
  const close = () => {
    removeEventListener('keydown', onKey);
    screen.inert = false;
    pop.remove();
    // 閉じた二度目の押しが、後ろの同じ場所の「出発する」に当たって潜り始めた（44回目のプレイテスト）
    holdClicks();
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
  const chips = d.relics.map(r => `<span class="m-relic-chip r-${RELICS[r].rarity}"><img src="${asset(RELICS[r].image)}" alt="">${RELICS[r].name}</span>`).join('');
  return `<details class="m-relics${d.relics.length >= 5 ? ' many' : ''}"><summary><b>遺物 ${d.relics.length}/${RELIC_SLOTS}</b>${chips}<small>効き目</small></summary>${d.relics.map(r =>
    `<div class="m-relic"><img src="${asset(RELICS[r].image)}" alt=""><span><b>${RELICS[r].name}${rarityTag(r)}</b><small>${RELICS[r].effect}</small>${curseNote(RELICS[r].curse)}</span></div>`).join('')}${setRows(d.relics)}</details>`;
}

/** 次に戦う階だけの効き目と、技術的負債（階のあいだに出す） */
function delveNotes(d: Delve): string {
  const vowed = (d.vows ?? []).filter(v => v in VOWS);
  const notes = [
    ...(d.next?.trap ? [hasRelic(d, 'lamp') ? '次に戦う階は本番環境：モニタリングの灯で予告は見える（賞金2倍）' : '次に戦う階は本番環境：敵の予告が見えない（賞金2倍）'] : []),
    ...(d.next?.pair ? ['ペアテストの仲間：次に戦う階で、選択肢を1つ消してくれる'] : []),
    ...(d.next?.review ? ['レビューのお礼：次に戦う階で、最初のまちがいを1回だけダメージなしで答え直せる'] : []),
    ...(d.next?.flaky ? [`フレーキーなテストを隔離：次に戦う階は、どの問題も制限時間+${FLAKY_SECONDS}秒（その階の賞金は半分）`] : []),
    ...(d.next?.stub ? [`スタブ：次に戦う階の敵のHPが${STUB_CUT * 10}割へる`] : []),
    ...(hasRelic(d, 'gate') ? [d.gateUsed ? '品質ゲート：この潜りではもう使った' : '品質ゲート：まだ使える'] : []),
    // 手に入れた直後（まだ増えていない）は「100 → 100」と出て効いていないように見えたので、矢印を出さない（48回目のプレイテスト）
    ...(d.relics?.includes('hammer') ? [`リファクタリングの槌：最大HP ${d.hammered ? `${hammerFrom(d)} → ` : ''}${delveMaxHp(d)}（${delveMaxHp(d) >= HAMMER_MAX_HP ? 'ここが上限' : `階を突破するたびに+${setsOf(d.relics).includes('refactor') ? REFACTOR_HAMMER_HP : HAMMER_HP}`}）`] : []),
    ...(vowed.length ? [`誓約 ${vowed.map(v => VOWS[v].short).join('・')}：どの階にも効く。賭け金 ${gold(d.stake ?? 0)} は、踏破すれば倍で返る`] : []),
    ...(d.debt ? [`技術的負債 ${d.debt}：この先の敵のHPが${Math.round(DEBT_HP * d.debt * 100)}%多い。借りた ${gold(d.borrowed ?? 0)} は、帰るときに預かりの賞金から返す`] : []),
  ];
  return notes.length ? `<ul class="m-delve-notes">${notes.map(n => `<li>${n}</li>`).join('')}</ul>` : '';
}

/** 踏破したときの賞金の内訳：預かりの賞金＋迷宮の主の賞金−技術的負債の返済＋誓約の賭け金 */
const clearedMoneyNote = (kept: number, lord: number, repaid: number, stake: number, lordLabel = '迷宮の主') =>
  `賞金の内訳<br>預かり ${gold(kept)} ＋ ${lordLabel} ${gold(lord)}${repaid ? `<br>− 技術的負債の返済 ${gold(repaid)}` : ''}${stake ? `<br>＋ 賭け金が倍で ${gold(stake)}` : ''}`;

/** 技術的負債で借りた分を返したことの知らせ（結果の画面）。借りていなければ空 */
const repaidNote = (d: Delve): string[] => {
  const repaid = d.money - delvePayout(d);
  return repaid ? [`技術的負債の ${gold(repaid)} を<br>返した`] : [];
};

/** 階のあいだで初めての説明を出した階と、出した説明（同じ階を描き直すあいだは出し続ける） */
let freshShown: { floor: number; abyss: boolean; notes: string[] } | null = null;
/** 同じ階のあいだへ、確かめの画面（地上へ帰る？・リファクタリング計画）から戻るところ（説明を出し続ける） */
let backToSameFloor = false;
/** 階のあいだの女神の台詞のうち、道具の1回目の押し（「もう一度押すと使うよ」）ではないもの。確かめの画面から戻るときに使う */
let calmLine: GoddessLine | null = null;

/** 確かめの画面から、同じ階のあいだへ戻る */
function returnToBetween(d: Delve, line: GoddessLine) {
  backToSameFloor = true;
  delveBetween(d, line);
}

/** 階のあいだ：地上へ帰るか、次の部屋を2つの扉から選ぶ（次が10階なら迷宮の主へ）。応急手当も使える */
export function delveBetween(d: Delve, line: GoddessLine, armed?: number) {
  // 出てすぐは押しを止める。ごほうび・部屋の中（休む・店を出る・イベントの2択）と階のあいだは同じ画面か幕が短く、
  // 二度目の押しが同じ場所の扉に当たり、扉を選ぶ画面を見ないまま部屋へ入った（42・43回目のプレイテスト）
  holdClicks();
  const lordNext = isLordFloor(d);
  const place = delvePlace(d);
  // 迷宮の主の手前では、休憩所で1回だけ回復する（読み込み直しや応急手当で描き直しても、2回は効かない）
  const here: Delve = lordNext ? restBeforeLord(d) : { ...d, ...doorsFor(d) };
  // 迷宮の主の手前に着いたときは、休憩所で回復したあとのHPを言う台詞にする（前の階の台詞のままだと、回復前の数字やお金の話になっていた）
  if (lordNext && !d.lordRested) {
    line = d.abyss ? dline('abyssLordFront', AL.LORD_FRONT)(here.hp, here.floor) : dline('lordFront', DL.LORD_FRONT)(here.hp);
  }
  storeJourney({ kind: 'dungeon', step: 'between', delve: here });
  const max = delveMaxHp(here);
  const canAid = save.items.includes('firstaid') && here.hp < max;
  const doors = here.doors ?? [];
  // 部屋の説明と、倒れたときに失うものの説明は、初めてのときだけ出す（毎階出していて、同じ説明を何十回も読ませていた。2026-12-08）。
  // 扉の絵と部屋の名前で、何の部屋かは分かる
  // 道具・応急手当で同じ階を描き直すあいだは、さっき出した説明も出し続ける（描き直すたびに既読にして、読んでいる途中で短い文に変わった。55回目のプレイテスト）
  const noteIds = [...doors.map(r => `room:${r}`), 'delve-risk'];
  // 確かめの画面をはさんで戻ったときも、同じ階なら出し続ける（戻ると説明が消えた。56回目のプレイテスト）
  const again = (backToSameFloor || !!document.querySelector('#screen .m-delve-cols')) && freshShown?.floor === here.floor && freshShown.abyss === !!here.abyss;
  backToSameFloor = false;
  const fresh = [...new Set([...(again ? freshShown!.notes.filter(n => noteIds.includes(n)) : []), ...unseenNotes(save, noteIds)])];
  persist(seeNotes(save, fresh));
  freshShown = { floor: here.floor, abyss: !!here.abyss, notes: fresh };
  // 扉は、開いた扉の向こうに部屋の中身が見える絵のカードにする（小さな印と文字だけでは、選ぶ楽しさが無かった）
  // 奈落は、主を倒したすぐあと（区切りのはじめ）だけ中断できる（1〜2時間の潜りのあいだ、ほかの場所で遊べるように）
  const canPause = !!here.abyss && here.floor > 1 && (here.floor - 1) % LORD_EVERY === 0;
  // 強敵の扉には、その強敵のルールを出す（進む前に相手が見える。2026-12-12、ユーザー）
  const rule = (r: Room) => (r === 'elite' && here.eliteRule ? `<em class="m-door-rule">${BOSS_RULES[here.eliteRule].tag}</em>` : '');
  // 迷宮だけの道具：使えるときだけボタンを出す（再見積りは扉があるとき・リファクタリング計画は遺物があるとき・スタブは重ねない）
  // 道具の1回目の押しの台詞は、確かめの画面から戻ったときに残さない（「もう一度押すと使うよ」と言ったまま、ボタンは戻っていた。56回目のプレイテスト）
  if (armed === undefined) calmLine = line;
  const calm = armed === undefined ? line : calmLine ?? line;
  const usable = (t: ToolId) => (t === 'reestimate' ? !lordNext && doors.length > 0 : t === 'refactor' ? !!here.relics?.length : !here.next?.stub);
  // 1回目の押しで効き目を出し、もう一度押すと使う（1回押すと確かめなしで使い、効き目も title にしか無かった。53回目のプレイテスト）。
  // 効き目は女神が言う（窓の中に行を足すと、流した窓の下に隠れたり、押す場所がずれたりした。55回目のプレイテスト）
  const tools = (here.tools ?? []).map((t, i) => (usable(t) ? btn(`tool${i}`, `<img src="${asset(DELVE_TOOLS[t].image)}" alt="">${armed === i ? 'もう一度押すと使う' : `${DELVE_TOOLS[t].name}を使う`}`, `m-tool-btn m-delve-tool${armed === i ? ' armed' : ''}`) : '')).join('');
  const door = (r: Room, i: number) => `<button class="m-door" data-act="door${i}" data-room="${r}"><img class="m-door-art" src="${asset(doorArt(here, r))}" alt=""><span><b>${ROOMS[r].name}</b>${rule(r)}${fresh.includes(`room:${r}`) ? `<small>${ROOMS[r].note}</small>` : ''}</span></button>`;
  // 道具の1回目の押し・応急手当で同じ画面を描き直しても、窓のスクロールはそのまま（一番上に戻り、2回目に押す場所がずれた。54回目のプレイテスト）
  const keep = [...document.querySelectorAll<HTMLElement>('#screen .m-delve, #screen .m-delve-info')].map(el => el.scrollTop);
  // 遺物の一覧を開いていたら、開いたままにする（閉じて窓が縮み、スクロールが一番上に戻った。55回目のプレイテスト）
  const relicsOpen = !!document.querySelector<HTMLDetailsElement>('#screen .m-delve-cols details.m-relics')?.open;
  render('delve', `
    ${dimBg(lordNext ? place.at.rest : place.bg)}
    ${center(`<div class="window m-card m-result-card m-delve">
      <h2>地下${here.floor - 1}階 → 地下${here.floor}階</h2>
      <div class="m-delve-cols${lordNext ? ' lord' : ''}">
        <div class="m-delve-info">
          ${lordNext ? '' : sectionPath(here)}
          <div class="m-result">${statList([['HP', `${here.hp} / ${max}`, 'heart'], ['預かりの賞金', gold(here.money), 'coin']])}</div>
          ${relicList(here)}
          ${delveNotes(here)}
          ${tools ? `<div class="m-delve-tools">${tools}</div>` : ''}
        </div>
        ${lordNext
          ? `<div class="m-delve-pick"><p class="m-note m-lord-rest">${d.abyss ? '主' : '迷宮の主'}の手前の休憩所で、ひと息ついた（HP +${LORD_REST}。最大HPまで）</p>${sectionPath(here, '次の相手')}</div>`
          : `<div class="m-delve-pick"><p class="m-door-head">地下${here.floor}階：進む扉を選ぶ</p><div class="m-doors">${doors.map(door).join('')}</div>${here.ahead ? `<p class="m-ahead">迷宮の地図：地下${here.floor + 1}階の扉は ${here.ahead.map(r => `<b>${ROOMS[r].name}</b>`).join('・')}</p>` : ''}</div>`}
        <div class="m-delve-act">
          <p class="m-note m-delve-note">${fresh.includes('delve-risk') ? '倒れると預かりの賞金はなくなる（正解して力尽きたときは持ち帰れる）。帰れば受け取れる（次はまた地下1階から）' : '倒れると預かりの賞金を失う（正解して力尽きたら持ち帰れる）'}</p>
          <div class="m-accept-buttons">${canAid ? btn('aid', `${ITEMS.firstaid.name}を使う<span class="m-nowrap">（HP +${FIRST_AID_HP}）</span>`, 'm-tool-btn') : ''}${canPause ? btn('pause', '中断してギルドへ', 'big-button pause') : ''}${btn('home', '地上へ帰る', 'big-button sub')}${lordNext ? btn('down', d.abyss ? '主に挑む' : '迷宮の主に挑む', 'big-button', 'data-focus') : ''}</div>
        </div>
      </div>
    </div>`, 'm-tall')}
    ${talk(...line)}`, {
    aid: () => {
      persist(useItem(save, 'firstaid'));
      const hp = Math.min(max, here.hp + FIRST_AID_HP);
      // 台詞も、使ったあとの HP を言うものにする（前の台詞のまま「HPは 64」と古い数字を言っていた。48回目のプレイテスト）
      // 回復の知らせは、描き直した画面で delveFx が出す（HPの行から +30 を浮かせる）
      delveBetween({ ...here, hp }, dline('aidHeal', DL.REWARD_HEALED)(hp));
    },
    // 中断：続きは地図の入口から。石碑の記録が塗りかわっていたら、ここで知らせ、次の知らせはここからの差で出す
    pause: () => pauseDelve(here),
    home: () => confirmHome(here, calm, canPause),
    down: () => void floorBattle(here),
    door0: () => goRoom(openRoom(here, doors[0])),
    door1: () => goRoom(openRoom(here, doors[1])),
    ...Object.fromEntries((here.tools ?? []).map((t, i) => [`tool${i}`, () => {
      if (armed !== i) return delveBetween(here, [`${DELVE_TOOLS[t].name}：${DELVE_TOOLS[t].effect.replace(/^階のあいだで使う。/, '')}。もう一度押すと使うよ`, 'point'], i);
      if (t === 'refactor') return swapScreen(here, calm);
      playSe('buy');
      if (t === 'reestimate') return delveBetween(rerollDoors(here) ?? here, ['扉を見積もり直したよ。こっちの道はどうかな？', 'point']);
      delveBetween(useStub(here) ?? here, ['スタブを置いたよ。次の敵は、本物より手ごたえが軽いはず！', 'sly']);
    }])),
  });
  const relics = document.querySelector<HTMLDetailsElement>('#screen .m-delve-cols details.m-relics');
  if (relics && relicsOpen) relics.open = true;
  document.querySelectorAll<HTMLElement>('#screen .m-delve, #screen .m-delve-info').forEach((el, i) => {
    if (keep[i]) el.scrollTop = keep[i];
  });
  delveFx(here);
}

/**
 * リファクタリング計画（迷宮だけの道具）：手放す遺物を1つ選ぶ。選ぶと、3つから1つ選ぶ画面へ。
 * 手放す遺物を選んだ時点で計画は使い切る（並んだ遺物を見てからやめて、引き直せないように）
 */
function swapScreen(d: Delve, line: GoddessLine) {
  dropScreen(d, {
    head: '手放す遺物を選ぶ',
    note: '選んだ遺物を手放して、かわりに3つから1つ選ぶ',
    back: 'やめる',
    line: ['リファクタリング計画だね。どの遺物を手放す？ 今の戦い方に合わないものがいいかも。', 'point'],
    onBack: () => returnToBetween(d, line),
    onDrop: r => {
      const spent = spendTool(d, 'refactor') ?? d;
      relicPick(spent, relicChoices(dropRelic(spent, r), Math.random, ELITE_RELICS, 'elite', [r]), 'swap', r);
    },
  });
}

/**
 * 持っている遺物から1つ手放す画面（リファクタリング計画・持ち枠がいっぱいのときに取る）。手放すと組がくずれる遺物には、そう出す。
 * 読み込み直したら、前の画面（遺物を選ぶ・行商人・階のあいだ）に戻る（ここでは何も減らさない）
 */
export function dropScreen(d: Delve, o: { head: string; note: string; back: string; line: GoddessLine; onBack: () => void; onDrop: (r: RelicId) => void; incoming?: RelicId }) {
  holdClicks();
  const relics = d.relics ?? [];
  const sets = setsOf(relics);
  // 取ろうとしている遺物と組になる相方を手放すと、取っても組がそろわない（札は「取ると組がそろう」なのに、何も言われなかった。53回目）
  const coming = o.incoming ? completesSet(relics, o.incoming) : undefined;
  const breaks = (r: RelicId) => [
    ...sets.filter(s => RELIC_SETS[s].pair.includes(r)).map(s => `手放すと組「${RELIC_SETS[s].name}」がくずれる`),
    ...(coming && RELIC_SETS[coming].pair.includes(r) ? [`手放すと、取っても組「${RELIC_SETS[coming].name}」はそろわない`] : []),
    // 使い終えた品質ゲートは、もう効かない（手放す画面だけ「もう使った」が出ず、何が死に枠か分からなかった。53回目）
    ...(r === 'gate' && d.gateUsed ? ['この潜りではもう使った'] : []),
  ].map(t => `<small class="relic-set-break">${t}</small>`).join('');
  const handlers: Handlers = { back: o.onBack };
  relics.forEach((r, i) => (handlers[`drop${i}`] = () => o.onDrop(r)));
  render('relic', `
    ${dimBg(delvePlace(d).bg)}
    ${center(`<div class="window m-card m-result-card m-relic-pick">
      <h2>${o.head}</h2>
      <p class="m-note">${o.note}</p>
      <div class="m-relic-choices">${relics.map((r, i) => `<button class="m-relic-choice r-${RELICS[r].rarity}${RELICS[r].curse ? ' cursed' : ''}" data-act="drop${i}"><img src="${asset(RELICS[r].image)}" alt=""><b>${RELICS[r].name}${rarityTag(r)}</b><small>${RELICS[r].effect}</small>${curseNote(RELICS[r].curse)}${breaks(r)}</button>`).join('')}</div>
      <div class="m-accept-buttons">${btn('back', o.back, 'big-button sub', 'data-focus')}</div>
    </div>`, 'm-tall')}
    ${talk(...o.line)}`, handlers);
}

/** 持ち枠がいっぱいのとき、新しい遺物のかわりに手放すものを選ぶ（done に、手放したあとの潜りを渡す） */
export function makeRoomFor(d: Delve, incoming: RelicId, done: (dropped: Delve) => void, back: () => void) {
  dropScreen(d, {
    head: `遺物は${RELIC_SLOTS}つまで：手放す遺物を選ぶ`,
    note: `「${RELICS[incoming].name}」を取るかわりに、1つ手放す`,
    back: 'やめる',
    line: ['もう持ちきれないね。どれを置いていく？ 組がくずれないかも見てね。', 'point'],
    onBack: back,
    onDrop: r => done(dropRelic(d, r)),
    incoming,
  });
}

/**
 * 「地上へ帰る」の確かめ：潜りが終わり、次はまた地下1階から（押しまちがえて深い潜りを終わらせた。46回目のプレイテスト）。
 * 受け取る賞金・返す借金・返らない誓約の賭け金と、中断できる階なら中断のほうが続きから潜れることを見せる。焦点は「やめない」
 */
function confirmHome(here: Delve, line: GoddessLine, canPause: boolean) {
  const paid = delvePayout(here);
  const repaid = here.money - paid;
  const notes = [
    'この潜りは終わり、次はまた地下1階から',
    ...(repaid ? [`技術的負債で借りた ${gold(repaid)} は、預かりの賞金から返す`] : []),
    ...(here.stake ? [`誓約の賭け金 ${gold(here.stake)} は返らない`] : []),
    ...(canPause ? ['「中断してギルドへ」なら、あとで続きから潜れる'] : []),
  ];
  pauseScreen('delve', {
    bg: delvePlace(here).bg,
    head: '地上へ帰る？',
    stats: [['いまいる所', `地下${here.floor}階の手前`], ['受け取る賞金', gold(paid), 'coin']],
    note: notes.join('<br>'),
    line: ['帰るの？ 預かりの賞金は受け取れるよ。……でも、ここまでの道のりは、また1階から。', 'worry'],
    // 取り返しのつかない方を右（はじめに選ばれている位置）に置かない
    buttons: [
      ['home', '帰る', 'sub', () => {
        persist(bankDelve(save, here));
        abyssStonePop(here);
        clearJourney();
        guild(`おかえりなさい！ ${here.abyss ? '奈落の' : ''}地下${here.floor - 1}階まで降りたんですね。${repaid ? `借りていた ${gold(repaid)} はお返ししておきました。` : ''}${paid ? `${gold(paid)}、たしかに受け取りました。` : ''}`);
      }],
      ['keep', 'やめない', '', () => returnToBetween(here, line)],
    ],
  });
}

/**
 * 遺物を1つ選ぶ。then は選んだあとの行き先：'reward'（強敵のあと。ふつうのごほうびも選ぶ）・'start'（入口の準備。そのまま1階へ）・'between'（階のあいだへ）・
 * 'swap'（リファクタリング計画。drop を手放して、選んだ遺物を持つ。取らなければ drop はそのまま）
 */
export function relicPick(d: Delve, offers: RelicId[], then: 'between' | 'reward' | 'start' | 'swap' = 'between', drop?: RelicId) {
  // 出てすぐは押しを止める（強敵の結果の「遺物を選ぶ」の二度目の押しが、並んだ遺物を見ないまま取った。43回目のプレイテスト）
  holdClicks();
  const reward = then === 'reward';
  const swapping = then === 'swap' && !!drop;
  storeJourney({ kind: 'dungeon', step: 'relic', delve: d, offers, ...(reward ? { reward } : {}), ...(then === 'start' ? { start: true } : {}), ...(swapping ? { drop } : {}) });
  // 選び直しなら、手放す遺物を除いた持ち物で組を見る
  const held = (d.relics ?? []).filter(r => !(swapping && r === drop));
  const handlers: Handlers = {};
  offers.forEach((r, i) => {
    const take = (from: Delve) => {
      const got = gainRelic(from, r);
      const line = dline('relic', DL.RELIC_GOT)(RELICS[r].name);
      // 強敵のあと・階のあいだで選んだ遺物も、手に入れたことを光の中から出す（出発のときは、すぐ戦いが始まるので出さない）
      if (then !== 'start') cardPops.push({ got: 'relic', id: r, title: `「${RELICS[r].name}」を手に入れた！` });
      // ごほうびの画面が続いて出るので、「ごほうびも1つ持っていける」とは言わない（毎回同じ文末だった。28回目）
      if (reward) rewardScreen(got, [line, 'joy']);
      else if (then === 'start') void floorBattle(got);
      else if (swapping) returnToBetween(got, [line, 'joy']);
      else delveBetween(restBeforeLord(got), [line, 'joy']);
    };
    // 持ち枠がいっぱいなら、手放す遺物を選んでから取る（やめたら、この画面に戻る）
    handlers[`relic${i}`] = () => (swapping ? take(dropRelic(d, drop!)) : relicsFull(d) ? makeRoomFor(d, r, take, () => relicPick(d, offers, then, drop)) : take(d));
  });
  // どれも取らずに進める（呪いの遺物しか並ばないと、断れずに拾うしかなかった。49回目のプレイテスト）。
  // 強敵のあとなら、遺物を全部持っているときと同じく、かわりに HP を回復する
  handlers.skip = () => {
    if (reward) rewardScreen(eliteSpare(d), dline('relicSkip', DL.RELIC_SKIP));
    else if (then === 'start') void floorBattle(d);
    else if (swapping) returnToBetween(d, ['今の遺物のまま進むんだね。計画は使っちゃったけど、手持ちも頼りになるよ！', 'smile']);
    else delveBetween(restBeforeLord(d), dline('relicSkip', DL.RELIC_SKIP));
  };
  // 遺物の決まり（この潜りのあいだだけ効く）は、初めて選ぶときだけ言う（選ぶたびに出していた。2026-12-08）
  const first = unseenNotes(save, ['relic']).length > 0;
  persist(seeNotes(save, ['relic']));
  // 女神は、並んだ遺物・持っている遺物との組み合わせ・HP・主までの近さに反応しておしゃべりする（「どれにする？」だけでは面白みがなかった）
  // 「主が近い」の話は、区切りの中の階で決める（奈落は10階ごとに主がいるので、深い階で毎回「主はもうすぐ」と言わないように）
  const said = DL.relicTalk({ offers, held, hp: d.hp, maxHp: delveMaxHp(d), floor: ((d.floor - 1) % LORD_EVERY) + 1, first, dark: !!d.vows?.includes('dark') });
  const chat: GoddessLine = said.kind === 'first' ? DL.RELIC_FIRST[0]
    : said.kind === 'pair' ? dline(`relicPair.${said.pair.join('-')}`, DL.RELIC_PAIRS.find(p => p.pair === said.pair)!.lines)
    : said.kind === 'low' ? dline('relicLow', DL.RELIC_LOW_HP)
    : said.kind === 'deep' ? dline('relicDeep', DL.RELIC_DEEP)
    : said.kind === 'relic' ? dline(`relicTalk.${said.relic}`, DL.RELIC_TALK[said.relic])
    : dline('relicChat', DL.RELIC_CHAT);
  render('relic', `
    ${dimBg(delvePlace(d).bg)}
    ${center(`<div class="window m-card m-result-card m-relic-pick">
      <h2>${swapping ? `「${RELICS[drop!].name}」のかわりに1つ選ぶ` : '遺物を1つ選ぶ'}</h2>
      ${first ? '<p class="m-note">遺物は、この潜りのあいだだけ効く</p>' : ''}
      ${!swapping && relicsFull(d) ? `<p class="m-note">遺物は${RELIC_SLOTS}つまで。取るなら1つ手放す</p>` : ''}
      ${swapping ? '<p class="m-note">リファクタリング計画は使い切った。取らなければ、遺物はそのまま</p>' : ''}
      <div class="m-relic-choices">${offers.map((r, i) => `<button class="m-relic-choice r-${RELICS[r].rarity}${RELICS[r].curse ? ' cursed' : ''}" data-act="relic${i}"${i === 0 ? ' data-focus' : ''}><img src="${asset(RELICS[r].image)}" alt=""><b>${RELICS[r].name}${rarityTag(r)}</b><small>${RELICS[r].effect}</small>${curseNote(RELICS[r].curse)}${setNote(held, r)}</button>`).join('')}</div>
      <div class="m-accept-buttons">${btn('skip', reward ? `取らない（かわりに HP +${ELITE_SPARE_HP}）` : swapping ? '取らない（遺物はそのまま）' : '取らない', 'big-button sub')}</div>
      ${relicList(d)}
    </div>`, 'm-tall')}
    ${talk(...chat)}`, handlers);
}

/** 倒した階のごほうびを1つ選ぶ画面（強敵の遺物を選んだあと・読み込み直したとき）。d は次の階へ進んだあと */
export function rewardScreen(d: Delve, line: GoddessLine) {
  // 出てすぐは押しを止める（遺物を選んだ二度目の押しが、ごほうびを選ばないように）
  holdClicks();
  storeJourney({ kind: 'dungeon', step: 'reward', delve: d });
  pauseScreen('delve', {
    bg: delvePlace(d).bg,
    head: `地下${d.floor - 1}階 突破！`,
    stats: [['HP', `${d.hp} / ${delveMaxHp(d)}`, 'heart'], ['預かりの賞金', gold(d.money), 'coin']],
    note: rewardOptions(save).includes('item') ? '倒した階のごほうびを1つ選ぶ' : FULL_SLOTS.replace('<br>', ''),
    line,
    buttons: rewardButtons(d),
  });
  delveFx(d);
}
