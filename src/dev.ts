// 開発中の確認用：URL の #guild などでその画面から始める（DEV_JUMP）・?seed で途中まで進めた記録を入れる（devSeed）
import { DEFAULT_CONFIG } from './battle';
import { RETORTS, withRetort } from './retorts';
import { wantedArtId } from './enemyArt';
import { REGIONS, FINAL_BOSS, FINAL_PHASE2, FINAL_BG, battleConfigFor, regionOf } from './content';
import { ALL_QUESTIONS, questionOf, questionsFor } from './pool';
import type { GenreId } from './questions';
import { EXAM, runStages, newSave, applyBattle, MAX_HP, recordAnswers, countAnswers, applyExam, startRun, bankRun, MAIN_REGIONS, type KeyId } from './progress';
import { CARDS, earnCards, type Card } from './cards';
import { specialsOpen, takeNews } from './unlock';
import { startDelve, startAbyss, pauseAbyss, winFloor, ROOM_IDS, RELIC_IDS, RELIC_SLOTS, relicChoices, ELITE_RELICS, type Delve, type DungeonEvent } from './dungeon';
import { ITEMS, FIRST_AID_HP } from './items';
import { refillGuildWanted } from './wanted';
import { dayOf } from './review';
import { heardRouteTalk, seeNotes } from './lessons';
import { COACH, coachLearn, type CoachId } from './coach';
import { VOID_TALK } from './goddess';
import { arenaEntry, arenaDebug } from './arenaView';
import { save, cardPops, persist, QUERY } from './app';
import { fight, type Fought } from './screen';
import { voidTalk, basics, license } from './openingView';
import { guild, howtoBook } from './guildView';
import { worldMap, LIBRARY } from './mapView';
import { route, nextStage, bossIntro } from './questView';
import { result, routePath } from './resultView';
import { examConfirm, rankUp } from './examView';
import { showEnding, showTrueEnding } from './endingView';
import { shop, itemsView } from './shopView';
import { wantedBoard, specialAccept, regionPop } from './wantedView';
import { floorBattle, delveBetween, relicPick, dungeonGate, abyssGate, abyssLordWon, abyssCleared } from './dungeonView';
import { goRoom, openRoom, roomQuiz } from './dungeonRoomsView';
import { roster } from './rosterView';
import { card, book } from './bookView';

// 開発中の確認用：URL に #guild などを付けると、その画面から始める（記録が無ければタイトル）。
// ?seed を付けると、途中まで進めた記録を入れてから始める（撮影用。本番のビルドには入らない）
export const DEV_JUMP: Record<string, () => void> = {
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
  agileboss: () => bossIntro(REGIONS.find(r => r.genre === 'agile')!, { ...startRun('agile'), stage: 4, hp: 60 }),
  // ふつうの戦いで、決まった問題を出す（?q=問題のID。図が戦場に収まるかの確認用。記録は変えない）
  figq: () => void fight({
    kind: 'quest', questions: [questionOf(QUERY.get('q') ?? '') ?? ALL_QUESTIONS.find(q => q.figure)!], config: { ...DEFAULT_CONFIG, enemyMaxHp: 1 }, enemy: '確認用', taunts: [],
  }).then(() => guild()),
  // 最後のルートコーズ：図のある問題ばかり出て、1問正解すると第2形態になる（図の窓と、技の札・予告・HPの棒の重なりの確認用）
  final2: () => void fight({
    kind: 'final', questions: ALL_QUESTIONS.filter(q => q.figure), inOrder: true,
    config: { ...battleConfigFor('final'), rule: FINAL_BOSS.rule, enemyMaxHp: 1 },
    enemy: FINAL_BOSS.name, art: FINAL_BOSS.id, phase2: { art: FINAL_PHASE2.art, from: FINAL_PHASE2.from, music: 'finalBoss2' }, taunts: FINAL_BOSS.taunts, bg: FINAL_BG, bgFilter: 'brightness(.6)',
  }).then(() => guild()),
  // 最後のルートコーズ：1問正解で第2形態、もう1問正解で言い張り、次が言い負かす一問（外したときの言い張りの確認用。記録は変えない）
  'final-retort': () => void fight({
    kind: 'final', questions: questionsFor('basic'),
    config: withRetort(FINAL_BOSS.id, { ...battleConfigFor('final'), rule: FINAL_BOSS.rule, enemyMaxHp: 1, phase2: { ...battleConfigFor('final').phase2!, hp: 1 } }, {}),
    retort: RETORTS[FINAL_BOSS.id],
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
    const q = questionOf(QUERY.get('q') ?? '') ?? ALL_QUESTIONS[0];
    void roomQuiz(debugDelve(), q, { enemy: 'テスト環境の故障', art: wantedArtId(q.id, q.genre), found: '確認用', won: '確認用', miss: '確認用' });
  },
  ...Object.fromEntries((['debt', 'trap', 'pair', 'regression', 'review', 'outage', 'flaky'] as DungeonEvent[]).map(e => [`event-${e}`, () => goRoom({ ...debugDelve(), room: 'event', event: e })])),
  relic: () => relicPick(debugDelve(), relicChoices(debugDelve(), Math.random, ELITE_RELICS), 'reward'),
  // 遺物の組（D19）：取ると組「障害対応」がそろう札・伝説の札・呪いの札が並ぶ。#relic-swap はリファクタリング計画の選び直し（ログを手放す）
  'relic-set': () => relicPick({ ...debugDelve(), relics: ['log', 'harness'] }, ['rca', 'gate', 'deathmarch'], 'reward'),
  'relic-swap': () => relicPick({ ...debugDelve(), relics: ['log', 'harness', 'assertion'] }, ['rca', 'pyramid', 'canary'], 'swap', 'log'),
  // 迷宮だけの道具を持った階のあいだ（組が2つそろい、品質ゲートを持っている）と、伝説の遺物と道具が並んだ行商人
  'delve-tools': () => delveBetween({ ...debugDelve(), relics: ['harness', 'assertion', 'log', 'rca', 'gate'], tools: ['reestimate', 'stub'] }, ['（確認用）', 'joy']),
  'shop-legend': () => goRoom({ ...debugDelve(), room: 'shop', shop: { items: ['cut', 'retry', 'debugger'], relic: 'gate', tool: 'refactor', sold: [] } }),
  // 地下迷宮の入口（一度踏破したあと、誓約を選ぶ画面）
  gate: () => dungeonGate(),
  // 奈落の大迷宮（?seed=end で10階の迷宮を踏破した記録を入れてから）：入口・1階・20階の主の手前・主を倒したあと（中断できる）・50階の手前・中断した潜りのある入口
  'abyss-gate': () => abyssGate(), abyss: () => void floorBattle(startAbyss()),
  'abyss-lord': () => delveBetween(winFloor({ ...debugDelve(), abyss: true, floor: 19, hp: 50 }, 50), ['（確認用）', 'explain']),
  'abyss-after': () => delveBetween({ ...debugDelve(), abyss: true, floor: 21, hp: 100 }, ['（確認用）', 'joy']),
  // 縦持ちでいちばん詰まる階のあいだ：遺物が枠いっぱい・応急手当あり・中断できる階
  // いちばん重い階のあいだ：遺物8つ（槌・ゲートあり）・道具2つ・効き目4行（レビュー・ゲート・槌・技術的負債）・応急手当・中断（54回目でボタンが窓の外に出た形）
  'abyss-heavy': () => (persist({ ...save, items: [...save.items, 'firstaid'] }), delveBetween({ ...debugDelve(), abyss: true, floor: 21, hp: 80, relics: ['hammer', 'gate', 'harness', 'assertion', 'log', 'rca', 'mock', 'smoke'], hammered: 20, maxHp: 120, tools: ['reestimate', 'stub'], next: { review: true }, debt: 1, borrowed: 130 }, ['（確認用）', 'joy'])),
  'abyss-full': () => (persist({ ...save, items: [...save.items, 'firstaid'] }), delveBetween({ ...debugDelve(), abyss: true, floor: 21, hp: 80, relics: RELIC_IDS.slice(0, RELIC_SLOTS) }, ['（確認用）', 'joy'])),
  // 遺物の持ち枠がいっぱいで、強敵の3択を選ぶところ（取ると手放す遺物を選ぶ画面へ）
  'relic-full': () => relicPick({ ...debugDelve(), relics: ['harness', 'assertion', 'log', 'mock', 'smoke', 'budget', 'hammer', 'toggle'] }, ['rca', 'gate', 'canary'], 'reward'),
  'abyss-final': () => delveBetween(winFloor({ ...debugDelve(), abyss: true, floor: 49, hp: 90 }, 90), ['（確認用）', 'explain']),
  // 主を倒した結果（30階の主）と、50階の奈落の王を倒した踏破の結果（そこから奈落の底のイベントへ）
  'abyss-won': () => abyssLordWon(fakeWin(5), { ...debugDelve(), abyss: true, floor: 31, hp: 130, maxHp: 130 }, save),
  'abyss-clear': () => abyssCleared(fakeWin(7), { ...debugDelve(), abyss: true, floor: 51, hp: 90, hits: 120, answered: 131, earned: 2400, from: 34 }, save),
  'abyss-paused': () => (persist(pauseAbyss(save, { ...debugDelve(), abyss: true, floor: 31, hp: 120, maxHp: 130, money: 460 })), abyssGate()),
  // 20階の主を倒して中断したところ（闘技場だけの問題が混ざる21階から試す。プレイテスト用）
  'abyss-paused21': () => (persist(pauseAbyss(save, { floor: 21, hp: 100, money: 420, abyss: true, relics: ['harness', 'assertion', 'log'], assertionFrom: 40, hits: 58, answered: 64, earned: 1150 })), abyssGate()),
  // 迷宮の主の手前（9階を突破して、休憩所で回復したところ）
  lord: () => delveBetween(winFloor({ ...debugDelve(), floor: 9, hp: 50 }, 50), ['次はいよいよ迷宮の主だよ！', 'explain']),
  special: () => specialAccept(specialsOpen(save)[0] ?? SPECIALS_FALLBACK()), trueending: () => showTrueEnding(true), license: () => license(),
  // 闘技場（?seed=clear で、最後のルートコーズを倒した記録を入れてから開く）。#arena-system は総合組の大会、#arena-win は優勝した結果から
  arena: () => arenaEntry(), 'arena-intro': () => arenaDebug.intro(), 'arena-lobby': () => arenaDebug.lobby(), 'arena-records': () => arenaDebug.records(), 'arena-ranking': () => arenaDebug.ranking(),
  'arena-match': () => arenaDebug.match(), 'arena-system': () => arenaDebug.match('system'), 'arena-prelim': () => arenaDebug.prelim(), 'arena-out': () => arenaDebug.prelim(false),
  'arena-win': () => arenaDebug.win(), 'arena-win-system': () => arenaDebug.win('system'),
  // 札がたくさん出たボス撃破の結果（画面に収まるかの確認用）
  clear: () => (cardPops.push({ card: CARDS[5], mode: 'got' }, { news: 'はじまりの草原のバグが止まった！', image: 'bg_field.png' }, { news: '世界の中心への道が開いた！', image: 'pop_world_center.webp' }, { card: CARDS.find(c => c.kind === 'cond')!, mode: 'got' }, { exam: 'E', points: 100 }), result({ won: true, points: 150, answers: [], hunted: [{ id: 'x', bounty: 5 }], nearly: [], state: { correctCount: 5, answeredCount: 5, maxCombo: 5, maxStreak: 5, playerHp: 100, config: DEFAULT_CONFIG } } as unknown as Fought, {
    head: 'ルートコーズ撃破！', bounty: 120,
    notes: [],
    line: ['はじまりの草原、静かになったね……。ほかの地域にも、ワタシの「やらかし」が眠ってるの。', 'teehee'],
    buttons: [['guild', 'ギルドへ', 'sub', () => guild()], ['map', '世界地図へ', '', () => worldMap()]],
  })),
  // 特別依頼を達成して、港町が開いた結果
  wonspecial: () => (cardPops.push(regionPop('domain')), result({ won: true, points: 50, answers: [], hunted: [], nearly: [], state: { correctCount: 3, answeredCount: 3, maxCombo: 3, maxStreak: 3, playerHp: 80, config: DEFAULT_CONFIG } } as unknown as Fought, {
    head: '依頼達成！', notes: ['<b>船の切符</b>を手に入れた！'], line: ['船の切符……！ これで港町に行けるね。', 'joy'],
    buttons: [['guild', 'ギルドへ', 'sub', () => guild()], ['map', '港町を見に行く', '', () => worldMap('domain')]],
  })),
  // 連戦で敵を倒した結果（道のりの図と、画面に収まるかの確認用）。wonboss は次がボス
  won: () => wonCheck(2), wonboss: () => wonCheck(4),
  // 手配書を討伐し、あと1回の手配書もある結果（数字の欄とお知らせの欄が両方出る。53回目のプレイテストで欄が約90pxに縮んだ形）
  'won-hunt': () => wonCheck(2, true),
  // いちばん重い結果：手配書の知らせ2つ＋カードの知らせ・応急手当のボタン・女神の台詞2行（54回目のプレイテストで欄が流れた形）
  'won-heavy': () => wonCheck(2, true, true),
  // 倒れて、保険で1枚守り、ほかを失ったときのポップアップの確認用
  lost: () => (cardPops.push({ card: CARDS[24], mode: 'kept' }, { card: CARDS[3], mode: 'lost' }), result({ won: false, points: 20, answers: [], hunted: [], nearly: [], state: { correctCount: 2, answeredCount: 5, maxCombo: 1, maxStreak: 1, playerHp: 0, config: DEFAULT_CONFIG } } as unknown as Fought, {
    head: '討伐失敗……', notes: ['預かりの賞金 30G を<br>落としてしまった……'], line: ['ドンマイ！', 'teehee'], buttons: [['guild', 'ギルドへ戻る', '', () => guild()]],
  })),
};
/** 部屋の確認用の潜り：地下4階・HP70・預かり200G・遺物1つ・この潜りでまちがえた問題2つ */
const debugDelve = (): Delve => ({ floor: 4, hp: 70, money: 200, relics: ['harness'], missed: questionsFor('basic').slice(0, 2).map(q => q.id) });
/** 勝った戦いの結果（確認用。answers は問題数だけ数える） */
const fakeWin = (n: number) => ({ won: true, points: 60, answers: Array.from({ length: n }, (_, i) => ({ id: `x${i}`, correct: true })), hunted: [], nearly: [], state: { correctCount: n, answeredCount: n, maxCombo: n, maxStreak: n, playerHp: 90, config: DEFAULT_CONFIG } }) as unknown as Fought;
const wonCheck = (next: number, hunt = false, heavy = false) => {
  // ボスの手前は、いちばん重い形にする（手札のボタン2つ・「最大連続正解（前の戦いから）」・初めての案内つきの台詞。317×625 で表が流れた。57回目）
  const boss = next >= REGIONS[0].quests.length;
  const r = REGIONS[0];
  result({ won: true, points: 60, answers: heavy ? [{ id: 'fl-1', correct: true }, { id: 'fl-2', correct: false }] : [], hunted: hunt ? [{ id: 'basic-1', bounty: 30, kind: 'own' }] : [], nearly: hunt ? ['basic-2'] : [], state: { correctCount: 4, answeredCount: 5, maxCombo: 3, maxStreak: boss ? 8 : 3, playerHp: 70, config: DEFAULT_CONFIG } } as unknown as Fought, {
    head: '討伐成功！', notes: heavy ? ['次にまぼろし「完了の定義？」を倒せば、<br>カードを必ず落とす！'] : [], hp: 70,
    more: [['拾ったカード', `${next - 1}枚`, 'cards'], ['預かりの賞金', '120G<small class="m-stat-sub">（+45G）</small>', 'coin']],
    path: routePath(next, runStages(r.genre).length, next >= r.quests.length ? `【ボス】${r.boss.name}` : r.quests[next].name),
    line: heavy ? ['やった！ 手配書のバグも片づいたね。この調子で、次の相手もどんどん倒して、草原を静かにしていこうね〜。', 'point'] : boss ? ['次はボスのルートコーズだよ！<br>帰ると次は1体目から。スナップショットを残して帰れば、ボスの前から出発できるよ。', 'explain'] : ['やった！ この調子で、ほかのバグもよろしくね〜。', 'point'],
    tools: [['aid', `${ITEMS.firstaid.name}を使う<span class="m-nowrap">（HP +${FIRST_AID_HP}）</span>`, () => {}], ...(boss ? [['snap', `${ITEMS.snapshot.name}を残して帰る`, () => {}] as const] : [])],
    buttons: [['home', 'ギルドへ帰る', 'sub', () => guild()], ['next', '次へ進む', '', () => guild()]],
  });
};
const SPECIALS_FALLBACK = () => specialsOpen({ ...save, keys: [], clearedQuests: REGIONS[0].quests.map(q => q.id) })[0];
/** ?seed：途中まで進めた記録を入れる（撮影・プレイテスト用） */
export function devSeed() {
  let s = newSave('テスト太郎');
  for (let i = 0; i < REGIONS[0].quests.length; i++) s = applyBattle(s, { genre: 'basic', won: true, points: 60, answered: 5, correct: 4 });
  s = bankRun(s, { genre: 'basic', stage: 4, loot: REGIONS[0].quests.map(q => q.id), hp: MAX_HP, money: 0, fromStart: false });
  for (const g of ['ai', 'mgmt'] as GenreId[]) {
    s = applyBattle(s, { genre: g, won: true, points: 50, answered: 5, correct: 3 });
    s = bankRun(s, { genre: g, stage: 1, loot: [`${g}-1`], hp: MAX_HP, money: 0, fromStart: false });
  }
  s = { ...s, clearedQuests: [...s.huntCards] };
  // 途中まで遊んだ記録なので、答えたのは前の日にする（まちがえた問題が自分の手配書に貼られた状態で始める）
  s = recordAnswers(s, questionsFor('basic').slice(0, 8).map((q, i) => ({ id: q.id, correct: i % 2 === 0 })), dayOf() - 1);
  s = refillGuildWanted({ ...s, money: 480, items: ['cut', 'debugger', 'retry', 'firstaid', 'insurance'] }, () => 0.5);
  persist(applyExam(s, true));
  // ?seed=clear：最後のルートコーズまで倒した記録（闘技場の確認用）。賞金はクリアのころの残りに近い 600G
  // （3回目のプレイテストで、地図と持ち枠を買ったあと 765〜1000 残った。そこからクロウのカード 800 を買うと減る）
  if (QUERY.get('seed') === 'clear') {
    persist({ ...save, rank: 'S', points: 5000, bosses: [...MAIN_REGIONS, 'domain', 'design'] as GenreId[], finalDefeated: true, money: 600, keys: [...save.keys, 'arena'] });
  }
  // ?seed=end：コンプリートの手前（真のエンディングまでの確認用）。8地域を倒し、問題はほぼ全部正解した A ランクの記録。
  // 残すカードは4枚：最後のルートコーズ（No.047）・Sランクの虹の冠章（A→S の試験は最後のルートコーズのあと）・
  // 賢者の塔の正解のカード「対の組み札」（2問とも前回まちがえた）・自動化の工房の2番目の敵のカード（倒したが落ちていない）
  if (QUERY.get('seed') === 'end') {
    const missQs = CARDS.find(c => c.name === '対の組み札')!.questions!;
    const missHunt = 'auto-2';
    const all = ALL_QUESTIONS.filter(q => q.genre !== 'terms');
    let e = recordAnswers(save, all.map(q => ({ id: q.id, correct: !missQs.includes(q.id) })), dayOf() - 1);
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
  // 本筋のボスは、上がるのに要る数（EXAM_BOSSES の1つ下のランクの数）ちょうどにする。次の試験には、もう1体の上級が要る。
  // c：草原・風車・城塞・港町のボスを倒し（本筋3体）、水晶の森は鍵だけある。残りは賢者の塔・火の山・歯車の町（C で開く）・水晶の森と、古い地図（未購入）。
  // b：さらに賢者の塔・水晶の森を倒し（本筋4体）、古い地図で迷宮の6階まで。残りは火の山・歯車の町（どちらかで A の試験、両方で最後のルートコーズ）。
  // 倒した地域は、連戦を1回通したくらい（約24問）に答えて8割強が正解。敵のカードは半分ほど落ち、残りは1回外れたことにする
  const midSeed = ({ c: { rank: 'C', points: 2560, money: 420, extra: [] as GenreId[], keys: [] as KeyId[], dungeon: 0 }, b: { rank: 'B', points: 3260, money: 360, extra: ['design', 'ai'] as GenreId[], keys: ['map'] as KeyId[], dungeon: 6 } } as const)[QUERY.get('seed') as 'c' | 'b'];
  if (midSeed) {
    const beaten: GenreId[] = ['basic', 'agile', 'mgmt', 'domain', ...midSeed.extra];
    const asked = (g: GenreId) => {
      const qs = questionsFor(g);
      return qs.filter((_, i) => i % Math.max(1, Math.floor(qs.length / 24)) === 0).slice(0, 24);
    };
    const answers = [...beaten, 'terms' as GenreId].flatMap(g => asked(g).slice(0, g === 'terms' ? 10 : 24)).map((q, i) => ({ id: q.id, genre: q.genre, correct: i % 6 !== 5 }));
    let m = recordAnswers(newSave('テスト太郎'), answers, dayOf() - 1);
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
