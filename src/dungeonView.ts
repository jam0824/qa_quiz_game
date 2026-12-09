// 地下迷宮：入口（準備・誓約・石碑）・階の戦い・階のあいだ・ごほうびと遺物選び。部屋の中は dungeonRoomsView.ts
import { VOWS, VOW_IDS, isExhausted, type VowId } from './battle';
import { asset, esc } from './battleView';
import { battleMusic, playSe } from './audio';
import { REGIONS, DUNGEON_BG, DUNGEON_PLACE_BG } from './content';
import { ALL_QUESTIONS, askedLast } from './pool';
import { MAX_HP, countAnswers } from './progress';
import { DUNGEON_FLOORS, DUNGEON_LORD, HEAL_REWARD, winFloor, rewardOptions, takeReward, noteDepth, bankDelve, ROOMS, RELICS, DEBT_HP, HAMMER_HP, LORD_REST, roomConfig, restBeforeLord, dungeonVowsOpen, lordMoney, relicChoices, gainRelic, noteAnswers, delveMaxHp, delvePayout, ELITE_RELICS, PREPS, PREP_IDS, VOW_STAKE, gateCost, prepareDelve, doorsFor, noteClear, FLAKY_SECONDS, rewardMoney, type Delve, type Reward, type Room, type RelicId, type PrepId } from './dungeon';
import { storeJourney, clearJourney, type BattleSave } from './journey';
import { ITEMS, FIRST_AID_HP, useItem } from './items';
import { seeNotes, unseenNotes } from './lessons';
import type { GoddessLine } from './goddess';
import { dline, pick } from './lines';
import * as DL from './dungeonLines';
import { gold } from './gold';
import { rosterTop, type Member } from './roster';
import { save, fresh, persist, cardPops, FX, screen, game } from './app';
import { fight, render, type Handlers } from './screen';
import { dimBg, center, btn, talk, nameOf } from './parts';
import { healPop } from './pops';
import { guild, BACK_HURT } from './guildView';
import { worldMap } from './mapView';
import { BOSS_GLOW } from './questView';
import { popExamReady, result, type Choice, routePath, statList, pauseScreen } from './resultView';
import { goRoom, openRoom } from './dungeonRoomsView';
import { stoneRows, dungeonRecord } from './rosterView';

// ===== 地下迷宮 =====
const ALL_ENEMIES = REGIONS.flatMap(r => r.quests.map(q => ({ q, r })));
export const hasRelic = (d: Delve, r: RelicId) => !!d.relics?.includes(r);

/** n階の敵と戦う（ふつうの敵・強敵・分野の扉の敵）。10階は迷宮の主 */
export async function floorBattle(d: Delve, resume?: { enemy: string; battle: BattleSave }) {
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

/**
 * 地下迷宮の入口：踏破者の石碑を見て、準備を買い、誓約を立てて（一度踏破してから）潜る。
 * - 準備は任意で、ギルドの所持金で買う（お金の使い道を作る。迷宮だけの物を売る）
 * - 誓約は1つにつき賭け金を払い、踏破したら倍で返る（慣れた人の緊張感。誓約なしならタダで練習できる）
 * - 石碑には、ギルド名簿の転生者と自分の踏破の記録を並べる（踏破の価値を見せる。2026-12-08）
 */
export function dungeonGate(said?: GoddessLine) {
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
export function delveBetween(d: Delve, line: GoddessLine) {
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

/**
 * 遺物を1つ選ぶ。then は選んだあとの行き先：'reward'（強敵のあと。ふつうのごほうびも選ぶ）・'start'（入口の準備。そのまま1階へ）・'between'（階のあいだへ）
 */
export function relicPick(d: Delve, offers: RelicId[], then: 'between' | 'reward' | 'start' = 'between') {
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
export function rewardScreen(d: Delve, line: GoddessLine) {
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
