// 地域の連戦：出発の画面（誓約・書庫の棚）→ クエストの敵 → ルートコーズ。最後のルートコーズとの戦いもここ
import { BOSS_RULES, VOW_IDS, isExhausted, bitingVows, type VowId } from './battle';
import { asset, esc } from './html';
import { enemyArt } from './enemyArt';
import { FINAL_BOSS, FINAL_PHASE2, FINAL_BG, battleConfigFor, regionOf, difficultyStars, type Region } from './content';
import { finalOrder, questPool, questionsFor, shelfMastery } from './pool';
import { runQuestions } from './forms';
import type { ShelfId } from './questions';
import { runStages, applyBattle, applyFinal, MAX_HP, startRun, defeatEnemy, DROP_PITY, bankRun, healRun, snapshotRun, resumeRun, clearResume, type Run, finalUnlocked, isCleared, type Save } from './progress';
import { vowCard, newCards, ownedCards } from './cards';
import { openShelves, shelfQuestions } from './unlock';
import { storeJourney, clearJourney, type BattleSave } from './journey';
import { ITEMS, FIRST_AID_HP, useItem, fallWithInsurance } from './items';
import { VOW_BOUNTY, defeatBounty } from './wanted';
import { ROUTE_LINES, firstQuestConfig, heardRouteTalk, routeStand, routeTalkDue, seeNotes, unseenNotes } from './lessons';
import type { GoddessLine } from './goddess';
import { qline } from './lines';
import * as QL from './questLines';
import { gold } from './gold';
import { save, FX, persist, cardPops, earn } from './app';
import { render, fight, type Fought } from './screen';
import { mark, dimBg, backBtn, LEVEL_CLASS, stars, handStrip, btn, goddessStand, talk, tapNext, hpGauge, toggled, vowList } from './parts';
import { healPop } from './pops';
import { guild, BACK_HURT } from './guildView';
import { SHELF_IDS, worldMap, mapArt } from './mapView';
import { battleResult, popExamReady, result, routePath, type Tool, type Choice } from './resultView';
import { firstEnding } from './endingView';
import { toSaved } from './popStore';
import { RETORTS, withRetort, deferNear, pendingNear } from './retorts';
import { logNow } from './playlog';

// ===== 10 地域（連戦の道のり） =====
// 地域の連戦：クエスト1→2→3→4→ルートコーズの順に戦う。倒すたびに、持ち帰るか進むかを選ぶ
/** 選んでいる誓約（地域の連戦の出発前に選ぶ。選んだものは、次に出発するときも残る） */
let vowPick: VowId[] = [];

/**
 * 誓約の見出しの説明：選んだ数での賞金の倍率と、ルートコーズを倒すと届くカード。
 * boss はルートコーズに効く誓約の数（ルートコーズと同じルールの誓約は数えない。battle.ts の bitingVows）
 */
function vowSummary(n: number, boss = n): string {
  if (!n) return `1つにつき、敵を倒した賞金 +${Math.round(VOW_BOUNTY * 100)}%`;
  const card = boss ? vowCard(boss) : undefined;
  const owned = card && ownedCards(save).includes(card.no);
  return `${n}つ：賞金 ×${(1 + VOW_BOUNTY * n).toFixed(1)}${card ? `。ルートコーズを倒すと「${card.name}」${owned ? '（持っている）' : ''}` : ''}`;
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
export function route(r: Region, talkAt = 0) {
  const beaten = save.bosses.includes(r.genre);
  const library = r.genre === 'terms';
  const shelves = library ? SHELF_IDS.filter(g => shelfPick.includes(g) && openShelves(save).includes(g)) : [];
  // 誓約は、その地域のルートコーズを一度倒してから選べる（はじめての人の連戦は今までどおり）
  const vows = beaten ? VOW_IDS.filter(v => vowPick.includes(v)) : [];
  const vowPanel = beaten
    ? `<div class="m-vows">
        <div class="m-vows-head">誓約<small>${vowSummary(vows.length, bitingVows(vows, r.boss.rule).length)}</small></div>
        ${vowList(vows, r.boss.rule)}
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
          <span class="m-stars">${stars(difficultyStars(r.level, i, r.quests.length + 1))}</span>
        </div>`).join('')}
      <div class="m-row boss open${beaten ? ' done' : ''}">
        <span class="m-row-mark">${beaten ? '✔' : mark('crown', 'ボス')}</span>
        <span class="m-row-name">${r.boss.name}${beaten ? '<small>撃破ずみ</small>' : ''}</span>
        <span class="m-stars">${stars(difficultyStars(r.level, r.quests.length, r.quests.length + 1))}</span>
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
      vowPick = toggled(vowPick, v);
      route(r);
    },
    shelf: el => {
      const g = el.dataset.shelf as ShelfId;
      shelfPick = toggled(shelves, g);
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

// ===== 12 連戦の戦い =====
/**
 * 連戦の次の相手と戦う。4体目まではクエストの敵、5体目はルートコーズ（登場の前振りを挟む）。
 * resume は読み込み直す前の戦いの途中（ルートコーズでも前振りを挟まず、その続きから戦う）
 */
export function nextStage(r: Region, run: Run, first = false, resume?: BattleSave) {
  // 戦いの前の連戦を残しておく（スナップショットの「続きから（5体目）」で出たボス登場の画面で読み込み直すと、
  // 連戦が残っておらず、使ったスナップショットごと消えていた。40回目のプレイテスト）。戦いの途中から続けるときは、残した戦いを消さない
  if (!resume) keepRun(run, first);
  if (run.stage < r.quests.length) void questBattle(r, run, first, resume);
  else if (resume) void bossBattle(r, run, resume);
  else bossIntro(r, run);
}

/** 地域の連戦の途中を残す（ページを読み込み直したり閉じたりしても、続きから再開できるように）。ギルドへ戻ると消す */
export const keepRun = (run: Run, first = false, battle?: BattleSave) =>
  storeJourney({ kind: 'region', run, ...(first ? { first } : {}), ...(battle ? { battle } : {}) });

/** 拾ったけれど、まだ持ち帰っていない新しいカード */
export const pendingCards = (run: Run) => newCards(save, bankRun(save, run));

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
    // 言い負かす問題が残っていれば、その答えを先に教えてしまう問題を後ろへ回す
    kind: 'quest', questions: deferNear(order.questions, q.id, save.seen, order.fixedFirst), fixedFirst: order.fixedFirst, inOrder: true,
    // 最初の依頼は、予告も作戦も反撃もない基本だけの戦い
    // まだ言い負かしていない問題のある敵は、HPが0になる一撃を受けても言い張り、言い負かす問題に正解すると倒れる
    config: withRetort(q.id, first ? firstQuestConfig(battleConfigFor('quest', q.stars, r.level)) : { ...battleConfigFor('quest', q.stars, r.level), vows: run.vows }, save.seen),
    retort: RETORTS[q.id],
    enemy: q.enemy, art: q.id, taunts: q.taunts, bg: r.bg, hints: first, startHp: run.hp, streak: run.streak,
    // 言い負かす問題の答えを先に教える問題は、連続正解の難問としても前へ出さない
    asked: [...(run.asked ?? []), ...pendingNear(q.id, save.seen)],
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
  // 帰るか進むかを選ぶ画面。応急手当を使うと、HPを回復して同じ画面を出し直す。
  // 最初の依頼は1体だけでギルドへ戻る（地域を選ぶ画面とボスまでの道のりは、そのあと「クエストへ」から見せる）
  const choose = (next: Run) => {
    keepRun(next, first);
    const pending = pendingCards(next);
    const bossNext = next.stage >= r.quests.length;
    result(out, {
      head: '討伐成功！',
      notes: pity,
      hp: next.hp,
      more: [
        ['拾ったカード', `${pending.length}枚`, 'cards'],
        // 増えた額は小さい字にして、317 幅でも見出しを1行に収める（「120G（+45G）」で「預かりの賞金」が2行に折れ、表が流れた。61回目のプレイテスト）
        ['預かりの賞金', `${gold(next.money)}<small class="m-stat-sub">（+${gold(bounty)}）</small>`, 'coin'],
      ],
      ...(first ? {} : { path: routePath(next.stage, runStages(r.genre).length, bossNext ? `【ボス】${r.boss.name}` : r.quests[next.stage].name) }),
      line: bossNext ? bossNextLine(next.hp) : line,
      tools: stopTools(next, first, choose),
      buttons: stopButtons(r, next, first),
    });
  };
  choose(won);
}
/** 敵と敵のあいだで使える道具：応急手当（HPを回復して reshow で画面を出し直す）・スナップショット。最初の依頼では使わない */
export function stopTools(run: Run, first: boolean, reshow: (healed: Run) => void): Tool[] {
  if (first) return [];
  return [
    ...(save.items.includes('firstaid') && run.hp < MAX_HP ? [['aid', `${ITEMS.firstaid.name}を使う<span class="m-nowrap">（HP +${FIRST_AID_HP}）</span>`, () => {
      persist(useItem(save, 'firstaid'));
      const healed = healRun(run, FIRST_AID_HP);
      reshow(healed);
      void healPop(run.hp, healed.hp);
    }] as const] : []),
    ...(save.items.includes('snapshot') ? [['snap', `${ITEMS.snapshot.name}を残して帰る`, () => snapHome(run)] as const] : []),
  ];
}
/** 敵と敵のあいだのボタン：帰る・次へ進む。最初の依頼は1体だけでギルドへ戻る */
export function stopButtons(r: Region, run: Run, first: boolean): Choice[] {
  return first
    ? [['home', 'ギルドへ帰る', '', () => goHome(run, FIRST_HOME_LINE)]]
    : [['home', 'ギルドへ帰る', 'sub', () => goHome(run)], ['next', '次へ進む', '', () => nextStage(r, run)]];
}

/** 最初の依頼から帰ったときの受付のひと言：次は地域を選んで、ボスまでの道のりへ */
const FIRST_HOME_LINE = '初依頼の達成、おつかれさまでした！ 次は「クエストへ」で地域を選ぶと、ボスまでの道のりが見られますよ。持ち帰ったカードは、コレクションブックで見られます。';

/**
 * ボスの手前で、帰ると1体目からになることと、スナップショットのこと。初めての1回だけ言う
 * （毎回つけると、ボスの前の台詞が7行になり、317×625 では帰る・進むのボタンを隠した。28回目のプレイテスト）
 */
export function bossFrontNote(): string {
  const fresh = unseenNotes(save, ['boss-front']).length > 0;
  persist(seeNotes(save, ['boss-front']));
  if (!fresh) return '';
  return save.items.includes('snapshot')
    ? `帰ると次は1体目から。${ITEMS.snapshot.name}を残して帰れば、ボスの前から出発できるよ。`
    : `帰ると次は1体目から。交換所の${ITEMS.snapshot.name}があれば、ボスの前から出直せるよ。`;
}

/**
 * ボスの手前の結果画面の台詞。初めての案内（帰ると1体目から）が付くときは、前の台詞を短い一言にする
 * （ふつうの台詞に案内を足すと7行になり、317×625 では結果の表が押しつぶされて、残りHPが見えなかった。56回目のプレイテスト）
 */
function bossNextLine(hp: number): GoddessLine {
  const note = bossFrontNote();
  const hurt = hp <= MAX_HP / 2;
  if (note) return [`${hurt ? `HP ${hp} で` : '次は'}ボスのルートコーズだよ！<br>${note}`, hurt ? 'worry' : 'explain'];
  return hurt ? qline('bossNextHurt', QL.BOSS_NEXT_HURT)(hp) : qline('bossNext', QL.BOSS_NEXT);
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
  logNow({ t: 'step', at: Date.now(), what: 'home', genre: run.genre, stage: run.stage });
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

// ===== 18 ボス登場・ボス戦 =====
/** r が null なら最後のルートコーズ。地域のルートコーズは連戦の5体目（帰ればここまでのカードを持ち帰る） */
export function bossIntro(r: Region | null, run?: Run) {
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

export const BOSS_GLOW = 'drop-shadow(0 0 18px rgba(224, 79, 208, .9))';

async function bossBattle(r: Region, run: Run, resume?: BattleSave) {
  const before = save;
  const order = runOrder(r, run, r.boss.focus);
  const out = await fight({
    resume, onCheckpoint: b => keepRun(run, false, b),
    // ボスも、技は残したまま、最後の一撃だけ言い負かす問題にする（2026-12-13、ideas.md の B2）
    kind: 'boss', questions: deferNear(order.questions, r.boss.id, save.seen, order.fixedFirst), fixedFirst: order.fixedFirst, inOrder: true,
    config: withRetort(r.boss.id, { ...battleConfigFor('boss', 4, r.level), rule: r.boss.rule, vows: run.vows }, save.seen),
    retort: RETORTS[r.boss.id],
    enemy: r.boss.name, art: r.boss.id, taunts: r.boss.taunts, bgFilter: 'brightness(.4) saturate(1.2)', bg: r.bg, tint: BOSS_GLOW,
    startHp: run.hp, streak: run.streak, asked: [...(run.asked ?? []), ...pendingNear(r.boss.id, save.seen)],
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
  // ルートコーズと同じルールの誓約は、賞金の倍率に数えない（battle.ts の bitingVows）
  const bounty = defeatBounty('boss', 4, bitingVows(run.vows, r.boss.rule).length);
  const d = defeatEnemy(save, run, { hp: out.state.playerHp, bounty });
  const done = d.run;
  persist(bankRun(d.save, done));
  clearJourney();
  // 道中で拾ったカードは、拾ったときにポップアップで見せているので、ここではボスのカードだけ出す
  const bossCard = newCards(before, save).find(c => c.kind === 'hunt' && c.source === r.boss.id);
  if (bossCard) cardPops.push({ card: bossCard, mode: 'got', say: qline('bossCard', QL.BOSS_CARD)(r.boss.name, bossCard.name) });
  // 最後の道が開いたことは、結果画面の札ではなくポップアップで大きく出す。
  // 地域のバグが止まったことは、見出し（ルートコーズ撃破！）と女神の台詞で言うので、ポップアップにしない（ボスのあとにポップアップが4枚続いていた。28回目）
  if (!finalUnlocked(before) && finalUnlocked(save)) cardPops.push({ news: '世界の中心への道が開いた！', image: 'pop_world_center.webp' });
  popExamReady(before);
  result(out, {
    head: 'ルートコーズ撃破！',
    notes: [],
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

/**
 * 最後のルートコーズとの戦い。resume は読み込み直す前の戦いの途中（ボス登場の画面を挟まず、その続きから戦う）。
 * 戦いの途中は残す（残していなかったころは、読み込み直すと戦いごと消え、負けそうなときに逃げられた。使った応急手当は減ったままだった。40回目のプレイテスト）
 */
export async function finalBattle(resume?: BattleSave) {
  const out = await fight({
    resume, onCheckpoint: battle => storeJourney({ kind: 'final', battle }),
    // 言の葉の書庫の用語は、最後のルートコーズには出さない（シラバスの章の問題で戦う）
    // 第2形態を削り切ったところで言い張り、言い負かす問題に正解すると倒れる（2026-12-13、ideas.md の B2）
    kind: 'final', questions: deferNear(finalOrder(save.seen), FINAL_BOSS.id, save.seen), inOrder: true,
    config: withRetort(FINAL_BOSS.id, { ...battleConfigFor('final'), rule: FINAL_BOSS.rule }, save.seen), retort: RETORTS[FINAL_BOSS.id],
    asked: pendingNear(FINAL_BOSS.id, save.seen),
    enemy: FINAL_BOSS.name, art: FINAL_BOSS.id, phase2: { art: FINAL_PHASE2.art, from: FINAL_PHASE2.from, music: 'finalBoss2' }, taunts: FINAL_BOSS.taunts, bg: FINAL_BG, bgFilter: 'brightness(.6)', tint: 'drop-shadow(0 0 26px rgba(255, 60, 200, 1))',
  });
  clearJourney();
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
    // 手に入れたカード（最後のルートコーズのカードなど）は、話の途中で出さず、見終えてギルドに戻ったときに出す。
    // 結果の画面のうちから「エンディングの途中」を残す（ここで閉じても、次の「つづきから」でエンディングから流す）
    const pops = cardPops.splice(0);
    storeJourney({ kind: 'ending', step: 0, pops: pops.map(toSaved) });
    // 初めて倒したときも、結果の画面（正解数・貢献度・「出た問題を見直す」）を出してから、エンディングへ進む。
    // 36回目のプレイテストで、すぐエンディングに入るので、獲得した貢献度もとどめの問題の解説も見られなかった
    result(out, {
      head: '最後のルートコーズ撃破！',
      notes: [],
      bounty,
      line: ['やったぁ！ ……あれ？ ルートコーズのようすが、なにか変……。', 'joy'],
      buttons: [['ending', 'つづきを見る', '', () => firstEnding(pops)]],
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
