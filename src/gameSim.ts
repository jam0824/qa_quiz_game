// ゲーム全体の試算：決まった腕前の遊び手を、まっさらな記録から、本物の戦闘・進み方・カードの決まりで最後まで遊ばせ、
// ランクが上がるまで・カードがそろうまでに何問答えるかを数える。
// AI のペルソナのプレイテストは正答率が9割5分で、ふつうの遊び手よりずっと速く進む。真のエンディング（カード119枚）までの長さを、
// 正答率7割前後の遊び手で見積もるための道具（2026-12-15、ユーザー）。
// 本物を通すもの：地域の連戦とボス（戦闘・作戦・反撃・言い負かす問題・連続正解の難問）、カードが落ちる確率、問題の出る順、
//   昇格試験、特別依頼、言の葉の書庫の棚、誓約、自分とギルドと手がかりの手配書、情報屋の手がかり、交換所、最後のルートコーズ、条件つきのカードの判定。
// 雑に済ませるもの：地下迷宮（dungeonSim の潜りで数え、答えた問題は記録に入れない）、道具のカードの効き目（使った数だけ数える）、
//   闘技場と奈落（カードが無いので遊ばない。招待状は買う）、時間切れ、地図や画面の案内を読み違えること
import { answerQuestion, chooseTactic, createBattle, proceed, isExhausted, healPlayer, calcRewards, bitingVows, VOW_IDS, DEFAULT_CONFIG, type BattleConfig, type BattleState, type Tactic, type VowId } from './battle';
import { difficulty, type Difficulty } from './difficulty';
import { FINAL_BOSS, REGIONS, battleConfigFor, type Region } from './content';
import { examLevelOk, finalOrder, freshOrder, mastery, pickQuestions, questPool, questionOf, questionsFor } from './pool';
import { openToPlayer, runQuestions } from './forms';
import {
  EXAM_MIX, MAIN_REGIONS, applyBattle, applyExam, applyFinal, bankRun, canTakeExam, countAnswers, defeatEnemy, examGenres, examNeeds, examOf, finalUnlocked,
  clearResume, healRun, newSave, nextRank, recordAnswers, resumeRun, runStages, snapshotRun, startRun, tallyBattle, type Rank, type Run, type Save,
} from './progress';
import { CARDS, CARD_TOTAL, earnCards, ownedCards, vowCard, type Card } from './cards';
import { buyClue, buyCrowCard, cluePrice, postOwnClue, settleClues } from './clues';
import { FIRST_AID_HP, ITEMS, buyPack, buySlot, fallWithInsurance, sellItems, useItem, type ItemId } from './items';
import { buyInvite, buyMap, dungeonOpen, openShelves, regionOpen, shelfQuestions, specialQuestions, specialsOpen, winSpecial } from './unlock';
import { defeatBounty, ownWanted, payBounties, refillGuildWanted } from './wanted';
import { deferNear, pendingNear, withRetort } from './retorts';
import { firstQuestConfig } from './lessons';
import { PLAYERS, correctResponse, simulateDelve, wrongResponse, type Player as DelvePlayer } from './dungeonSim';
import type { GenreId, QuizQuestion, ShelfId } from './questions';

/** 遊び手：難しさごとの正答率と、一度答えた問題の正答率（前に正解した・まちがえて解説を読んだ） */
export type SimPlayer = {
  name: string;
  accuracy: Record<Difficulty, number>;
  /** 前に正解した問題にまた正解する見込み */
  known: number;
  /** 前にまちがえた問題（解説を読んだ）の正答率の上乗せ */
  relearn: number;
  /** 正解のうち、制限時間の4割以内に答える（クリティカル）割合 */
  critical: number;
  tactic: (s: BattleState) => Tactic;
  /** 1日に答える数（自分の手配書は翌日に貼られるので、日を進めるのに使う） */
  perDay: number;
  /** クエストの敵を倒したあと、HPがこれ以下なら持ち帰る */
  homeHp: number;
  /** ボスの手前で、HPがこれより少なければ持ち帰る */
  bossHomeHp: number;
};

const NORMAL_TACTIC = PLAYERS.find(p => p.name === 'ふつう')!.tactic;
export const SIM_PLAYERS: SimPlayer[] = [
  // 本番の記録（まつ・リザベータ）は正答率 72〜74%（2026-12-15）。易しい・ふつう・難しいで分け、平均がそのくらいになるようにする。
  // 人は学ぶので、まちがえて解説を読んだ問題は、次に出たとき正解しやすい（relearn。2026-12-16、ユーザー。+0.05 から上げた）
  { name: '7割', accuracy: { easy: 0.75, normal: 0.65, hard: 0.5 }, known: 0.85, relearn: 0.2, critical: 0.3, tactic: NORMAL_TACTIC, perDay: 60, homeHp: 25, bossHomeHp: 35 },
  { name: '6割', accuracy: { easy: 0.66, normal: 0.56, hard: 0.42 }, known: 0.8, relearn: 0.2, critical: 0.2, tactic: NORMAL_TACTIC, perDay: 60, homeHp: 25, bossHomeHp: 35 },
  { name: '9割', accuracy: { easy: 0.95, normal: 0.9, hard: 0.8 }, known: 0.97, relearn: 0.1, critical: 0.6, tactic: NORMAL_TACTIC, perDay: 60, homeHp: 20, bossHomeHp: 30 },
  { name: '完璧', accuracy: { easy: 1, normal: 1, hard: 1 }, known: 1, relearn: 0, critical: 0.9, tactic: NORMAL_TACTIC, perDay: 60, homeHp: 20, bossHomeHp: 30 },
];

/** 試算の結果 */
export type SimResult = {
  player: string;
  /** 答えた数（地下迷宮も含む）と正解の数（地下迷宮は含まない） */
  answered: number;
  correct: number;
  /** そのランクに上がったときに答えていた数 */
  rankAt: Partial<Record<Rank, number>>;
  /** そのランクに上がったときのカードの枚数 */
  cardsAtRank: Partial<Record<Rank, number>>;
  /** 最後のルートコーズを初めて倒したときに答えていた数 */
  finalAt: number | null;
  /** 正解のカードを全部・知恵の半月・満ちる知恵の泉・119枚がそろったときに答えていた数（そろわなければ null） */
  allAnswerAt: number | null;
  halfMoonAt: number | null;
  fountainAt: number | null;
  completeAt: number | null;
  /** 終わったときのカードの枚数と、持っていないカード */
  cards: number;
  missing: string[];
  /** 最後にそろった5枚（そろった順） */
  lastCards: string[];
  /** 答えた数100問ごとの様子 */
  timeline: { answered: number; cards: number; rank: Rank; mastery: number; money: number; clues: number; points: number; accuracy: number }[];
  /** 地下迷宮で答えた数 */
  dungeonQuestions: number;
  /** 地域ごとの、ボスを初めて倒すまでの道のり（最後のルートコーズは final） */
  regions: Partial<Record<GenreId | 'final', RegionLog>>;
  /** 回復の道具を使った数（応急手当・スナップショット）。firstaidInBattle は応急手当のうち連戦の戦いの中で使った数 */
  tools: { firstaid: number; snapshot: number; firstaidInBattle: number };
};

/** ボスを初めて倒すまでの、その地域での記録（倒したあとは数えない） */
export type RegionLog = {
  /** 出発した回数 */
  runs: number;
  /** クエストの敵（1〜4体目）に負けた回数 */
  questLost: number[];
  /** HPが減って、ボスの前で持ち帰った回数 */
  wentHome: number;
  /** スナップショットで、続きの敵から出発した回数 */
  resumed: number;
  /** ボスに挑んだ回数（勝った1回を含む） */
  bossTries: number;
  /** この地域で答えた数 */
  questions: number;
  /** 初めて倒したときに、全部で答えていた数（倒していなければ null） */
  wonAt: number | null;
};

type Answer = { id: string; genre: GenreId; correct: boolean };
type Battle = { won: boolean; state: BattleState; answers: Answer[]; points: number };
type Kind = 'quest' | 'boss' | 'final' | 'exam' | 'wanted';

const RANK_ORDER: Rank[] = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS'];
const regionOf = (g: GenreId) => REGIONS.find(r => r.genre === g)!;
const answerCards = CARDS.filter(c => c.kind === 'answer');
const halfMoon = CARDS.find(c => c.name === '知恵の半月')!;
const fountain = CARDS.find(c => c.name === '満ちる知恵の泉')!;

/** 地下迷宮の潜りに渡す遊び手（同じ腕前・作戦。賭けには乗らない） */
const delvePlayer = (p: SimPlayer): DelvePlayer => ({ name: p.name, accuracy: p.accuracy, critical: p.critical, tactic: p.tactic, bold: false });

/**
 * 応急手当を使う HP（敵と敵のあいだで、これ以下なら使う。63回目のプレイテストのテスターは HP 28〜38 で使った）。
 * 50 は高すぎるので 30 にした（2026-12-19、ユーザー）
 */
export const FIRST_AID_AT = 30;
/**
 * スナップショットを持っていれば、HP がこれだけ多くても帰る（帰っても進みを失わないので、早めに帰って満タンで出直す。
 * 63回目のプレイテストのテスターは HP 26〜54 で残して帰った）
 */
export const SNAP_HOME_EXTRA = 20;

/**
 * 敵と敵のあいだで使う応急手当の枚数。HP が FIRST_AID_AT 以下のあいだ使うが、使っても帰ることになるなら使わない
 * （ボスの手前で HP 20 → 50 にしてもスナップショットを残して帰るなら、手当は次に取っておく）。goesHome はその HP で帰るか
 */
export function aidsBetween(hp: number, have: number, goesHome: (hp: number) => boolean): number {
  let used = 0;
  while (hp <= FIRST_AID_AT && used < have && !goesHome(hp + FIRST_AID_HP)) {
    hp += FIRST_AID_HP;
    used++;
  }
  return used;
}

/**
 * 1回の試算。weights を渡すと、そのあいだだけ束の出やすさ（ITEMS の weight）を書きかえて試す（終われば元に戻す）。
 * 応急手当は、ゲームと同じく地域の連戦の戦いの中でも、HP が FIRST_AID_AT 以下なら使う。
 * firstAidInBattle: false で、敵と敵のあいだだけ使う 12-19 より前の決まりを試す
 */
export function simulateGame(p: SimPlayer, rng: () => number, o: { maxQuestions: number; weights?: Partial<Record<ItemId, number>>; firstAidInBattle?: boolean }): SimResult {
  const saved = Object.fromEntries((Object.keys(ITEMS) as ItemId[]).map(id => [id, ITEMS[id].weight]));
  for (const [id, w] of Object.entries(o.weights ?? {})) ITEMS[id as ItemId].weight = w!;
  try {
    return playGame(p, rng, o.maxQuestions, o.firstAidInBattle ?? true);
  } finally {
    for (const [id, w] of Object.entries(saved)) ITEMS[id as ItemId].weight = w;
  }
}

function playGame(p: SimPlayer, rng: () => number, maxQuestions: number, firstAidInBattle: boolean): SimResult {
  let s: Save = newSave('試算');
  let answered = 0;
  let correct = 0;
  let dungeonQuestions = 0;
  const startDay = 20000;
  const today = () => startDay + Math.floor(answered / p.perDay);
  const res: SimResult = {
    player: p.name, answered: 0, correct: 0, rankAt: {}, cardsAtRank: {}, finalAt: null, allAnswerAt: null, halfMoonAt: null, fountainAt: null, completeAt: null,
    cards: 0, missing: [], lastCards: [], timeline: [], dungeonQuestions: 0, regions: {}, tools: { firstaid: 0, snapshot: 0, firstaidInBattle: 0 },
  };
  const owned = () => ownedCards(s);
  /** 地域ごとの、倒れた・力尽きた回数（昇格に要るボスの地域が複数あれば、負けの少ない地域から回る） */
  const losses: Partial<Record<GenreId, number>> = {};
  const order: number[] = [];
  let nextMark = 100;

  /** 記録を書きかえたあと（ゲームの persist と同じく、条件を満たしたカードをもらう）。節目を記録する */
  const settle = () => {
    s = earnCards(s);
    const have = owned();
    for (const no of have) if (!order.includes(no)) order.push(no);
    const has = (c: Card) => have.includes(c.no);
    if (res.allAnswerAt === null && answerCards.every(has)) res.allAnswerAt = answered;
    if (res.halfMoonAt === null && has(halfMoon)) res.halfMoonAt = answered;
    if (res.fountainAt === null && has(fountain)) res.fountainAt = answered;
    if (res.completeAt === null && have.length >= CARD_TOTAL) res.completeAt = answered;
    if (res.rankAt[s.rank] === undefined) {
      res.rankAt[s.rank] = answered;
      res.cardsAtRank[s.rank] = have.length;
    }
    if (res.finalAt === null && s.finalDefeated) res.finalAt = answered;
    while (answered >= nextMark) {
      const m = mastery(s.seen);
      res.timeline.push({ answered: nextMark, cards: have.length, rank: s.rank, mastery: m.mastered / m.total, money: s.money, clues: s.clues.length, points: s.points, accuracy: correct / Math.max(1, answered - dungeonQuestions) });
      nextMark += 100;
    }
  };

  /** その問題に正解する見込み（前に答えたことがあれば、そのときの結果で変える） */
  const chance = (q: QuizQuestion) => {
    const seen = s.seen[q.id];
    const base = p.accuracy[difficulty(q.id)];
    if (seen?.ok) return Math.max(base, p.known);
    return seen ? Math.min(1, base + p.relearn) : base;
  };

  /** 1回の戦いを最後まで戦い、ゲームの fight と同じく手配書・答えた記録・戦いの記録を足す */
  const battle = (kind: Kind, questions: QuizQuestion[], config: BattleConfig, opt: { playerHp?: number; streak?: number; ramp?: boolean; asked?: string[]; fixedFirst?: boolean; firstAid?: boolean } = {}): Battle => {
    const open = questions.filter(q => openToPlayer(s, q));
    const pool = open.length ? open : questions;
    let b = createBattle(pool, config, rng, {
      keepOrder: true, playerHp: opt.playerHp, streak: opt.streak, difficultyOf: opt.ramp ? difficulty : undefined,
      solved: id => !!s.seen[id]?.ok, asked: opt.asked, fixedFirst: opt.fixedFirst,
    });
    const answers: Answer[] = [];
    while (b.phase === 'question' && answers.length < 300) {
      // 戦いの中の応急手当：作戦を選ぶ前に、HP が減っていれば使う
      while (opt.firstAid && b.playerHp <= FIRST_AID_AT && s.items.includes('firstaid')) {
        s = useItem(s, 'firstaid');
        b = healPlayer(b, FIRST_AID_HP);
        res.tools.firstaid++;
        res.tools.firstaidInBattle++;
      }
      b = chooseTactic(b, p.tactic(b));
      const q = b.current.question as QuizQuestion;
      const ok = rng() < chance(q);
      const elapsed = b.current.timeLimit * (ok && rng() < p.critical ? 0.3 : 0.6);
      b = answerQuestion(b, ok ? correctResponse(q) : wrongResponse(q), elapsed);
      answers.push({ id: q.id, genre: q.genre, correct: ok });
      b = proceed(b);
    }
    answered += answers.length;
    correct += answers.filter(a => a.correct).length;
    const paid = payBounties(s, answers, rng, today());
    s = recordAnswers(settleClues(paid.save, answers), answers, today());
    s = tallyBattle(s, {
      kind, won: b.phase === 'won', hpLeft: b.playerHp, maxCombo: b.maxCombo, perfect: b.correctCount === b.answeredCount,
      hunts: paid.hunted.length, guildHunts: paid.hunted.filter(h => h.kind === 'guild').length,
    });
    return { won: b.phase === 'won', state: b, answers, points: calcRewards(b).points };
  };
  const applied = (b: Battle, genre: GenreId) =>
    applyBattle(s, { genre, won: b.won, points: b.points, answered: b.state.answeredCount, correct: b.state.correctCount });

  /** 戦いの前に、戦闘の道具のカードを1枚使う（効き目は数えず、使った数だけ数える） */
  const useOne = () => {
    // 保険は倒れたときにひとりでに使われる。応急手当とスナップショットは効き目を数えて、敵と敵のあいだで使う
    const id = s.items.find(i => i !== 'insurance' && i !== 'firstaid' && i !== 'snapshot');
    if (id && rng() < 0.5) s = useItem(s, id);
  };

  /** 地域の連戦：ルートコーズまで進むか、HPが減ったら持ち帰る。first は最初の依頼（1体だけ） */
  /** ボスをまだ倒していない地域の記録（倒したあとは数えないので、undefined を返す） */
  const logOf = (g: GenreId | 'final'): RegionLog | undefined => {
    if (g === 'final' ? s.finalDefeated : s.bosses.includes(g)) return undefined;
    return (res.regions[g] ??= { runs: 0, questLost: [0, 0, 0, 0], wentHome: 0, resumed: 0, bossTries: 0, questions: 0, wonAt: null });
  };
  const regionRun = (r: Region, vows: VowId[] = [], shelves?: ShelfId[], first = false) => {
    // スナップショットを残していれば、その続きの敵から出発する（誓約・棚の連戦と最初の依頼は最初から）
    const resume = !first && !vows.length && !shelves && s.resume[r.genre] !== undefined;
    let run: Run = resume ? resumeRun(s, r.genre) : startRun(r.genre, 0, vows, shelves);
    if (resume) s = clearResume(s, r.genre);
    const log = first ? undefined : logOf(r.genre);
    if (log) log.runs++;
    if (log && resume) log.resumed++;
    const stageQs = () => (r.genre === 'terms' ? shelfQuestions(s, run.shelves) : questionsFor(r.genre));
    for (;;) {
      useOne();
      const boss = run.stage >= r.quests.length;
      const enemy = boss ? r.boss : r.quests[run.stage];
      const ord = runQuestions(s, r.genre, questPool(stageQs(), boss ? undefined : r.quests[run.stage].sources), enemy.focus, run.stage, runStages(r.genre).length, run.asked ?? [], today());
      const base = boss ? { ...battleConfigFor('boss', 4, r.level), rule: r.boss.rule, vows: run.vows } : first ? firstQuestConfig(battleConfigFor('quest', enemy.stars, r.level)) : { ...battleConfigFor('quest', enemy.stars, r.level), vows: run.vows };
      const b = battle(boss ? 'boss' : 'quest', deferNear(ord.questions, enemy.id, s.seen, ord.fixedFirst), withRetort(enemy.id, base, s.seen), {
        playerHp: run.hp, streak: run.streak, ramp: !first, asked: [...(run.asked ?? []), ...pendingNear(enemy.id, s.seen)], fixedFirst: ord.fixedFirst,
        firstAid: firstAidInBattle,
      });
      s = applied(b, r.genre);
      if (log) {
        log.questions += b.answers.length;
        if (boss) log.bossTries++;
        else if (!b.won) log.questLost[run.stage]++;
      }
      if (!b.won) {
        losses[r.genre] = (losses[r.genre] ?? 0) + 1;
        s = isExhausted(b.state) ? bankRun(s, run) : fallWithInsurance(s, run).save;
        return settle();
      }
      const bounty = boss ? defeatBounty('boss', 4, bitingVows(run.vows, r.boss.rule).length) : defeatBounty('quest', enemy.stars, run.vows?.length);
      const d = defeatEnemy(s, run, { hp: b.state.playerHp, bounty, asked: b.answers.map(a => a.id), streak: b.state.streak, sure: first }, rng);
      s = d.save;
      run = d.run;
      settle();
      if (boss || first) {
        s = bankRun(s, run);
        if (boss && log) log.wonAt = answered;
        return settle();
      }
      const bossNext = run.stage >= r.quests.length;
      const snap = s.items.includes('snapshot') && !first && !vows.length && !shelves ? SNAP_HOME_EXTRA : 0;
      const goesHome = (hp: number) => hp <= p.homeHp + snap || (bossNext && hp < p.bossHomeHp + snap);
      // 敵と敵のあいだ：HP が減っていれば応急手当を使う（使っても帰るなら使わない）
      for (let n = aidsBetween(run.hp, s.items.filter(i => i === 'firstaid').length, goesHome); n > 0; n--) {
        s = useItem(s, 'firstaid');
        run = healRun(run, FIRST_AID_HP);
        res.tools.firstaid++;
      }
      if (goesHome(run.hp)) {
        if (log) log.wentHome++;
        if (snap) {
          // スナップショットを残して帰る：次の出発はこの続きの敵から
          s = snapshotRun(useItem(s, 'snapshot'), run);
          res.tools.snapshot++;
        }
        s = bankRun(s, run);
        return settle();
      }
    }
  };

  const exam = () => {
    const next = nextRank(s.rank)!;
    const e = examOf(next);
    const qs = pickQuestions(examGenres(s, next), e.questions, rng, s.seen, EXAM_MIX[next], q => openToPlayer(s, q) && examLevelOk(next)(q));
    const b = battle('exam', qs, { ...DEFAULT_CONFIG, exam: e });
    s = countAnswers(s, b.answers);
    if (b.won) s = applyExam(s, true);
    settle();
  };

  const finalBattle = () => {
    const log = logOf('final');
    const b = battle('final', deferNear(finalOrder(s.seen, rng), FINAL_BOSS.id, s.seen), withRetort(FINAL_BOSS.id, { ...battleConfigFor('final'), rule: FINAL_BOSS.rule }, s.seen), {
      ramp: true, asked: pendingNear(FINAL_BOSS.id, s.seen),
    });
    if (log) {
      log.runs++;
      log.bossTries++;
      log.questions += b.answers.length;
      if (b.won) log.wonAt = answered;
    }
    s = applyFinal(s, b.won, b.points, b.answers);
    if (b.won) s = { ...s, money: s.money + defeatBounty('final') };
    settle();
  };

  /** 手配書の1問勝負 */
  const hunt = (id: string) => {
    const q = questionOf(id);
    if (!q) return;
    const b = battle('wanted', [q], { ...DEFAULT_CONFIG, oneShot: true, enemyMaxHp: 1, enemyAttack: 0, clearBonus: 0 });
    s = applied(b, q.genre);
    settle();
  };

  /** ギルドに寄る：手配書を貼り直し、買い物をし、昇格試験・特別依頼・手配書を片づける */
  const guildVisit = () => {
    s = refillGuildWanted(s, rng);
    shop();
    if (canTakeExam(s)) exam();
    for (const x of specialsOpen(s)) {
      const b = battle('quest', freshOrder(specialQuestions(x.genre), s.seen, rng), { ...DEFAULT_CONFIG, intents: true, enemyMaxHp: 40, enemyAttack: 20, clearBonus: 50 });
      s = applied(b, x.genre);
      if (b.won) s = winSpecial(s, x.key);
      settle();
    }
    // 手がかりとギルドの手配書は全部、自分の手配書は3枚まで（1問ずつ。まちがえても失うものが無い）
    for (const id of [...s.clueWanted]) hunt(id);
    for (const id of [...s.guildWanted]) hunt(id);
    for (const id of ownWanted(s, today()).filter(id => !s.guildWanted.includes(id) && !s.clueWanted.includes(id)).slice(0, 3)) hunt(id);
  };

  /** 買い物：古い地図 → 持ち枠 → 闘技場の招待状 → 羽根ペン → 正解のカードの手がかり → 道具の束（手元に少し残す） */
  const shop = () => {
    const reserve = 100;
    const take = (next: Save | null) => (next ? ((s = next), true) : false);
    if (!dungeonOpen(s) && s.money >= 300 + reserve) take(buyMap(s));
    while (s.money >= reserve + 200 && take(buySlot(s)));
    if (s.money >= 500 + reserve) take(buyInvite(s));
    if (s.money >= 800 + reserve) take(buyCrowCard(s));
    const have = owned();
    const clues = answerCards.filter(c => !have.includes(c.no)).sort((a, b) => cluePrice(a)! - cluePrice(b)!);
    // 前にまちがえた問題ばかりのカードは、ただで手がかりの手配書に移せる（情報屋は売らない）
    for (const c of clues) if (!take(postOwnClue(s, c)) && s.money >= cluePrice(c)! + reserve) take(buyClue(s, c));
    // 持ち枠が保険だけで埋まっていたら1枚売る（束を買えなくなるため）
    if (s.items.length >= s.slots && s.items.every(i => i === 'insurance')) s = sellItems(s, [0]);
    if (s.items.length < s.slots && s.money >= 60 + reserve) {
      const pack = buyPack(s, rng);
      if (pack) s = pack.save;
      // 持ち枠からあふれた分は売る
      if (s.items.length > s.slots) s = sellItems(s, s.items.map((_, i) => i).slice(s.slots));
    }
    settle();
  };

  /** 地下迷宮に1回潜る（10階を踏破するまで） */
  const delve = () => {
    const d = simulateDelve(delvePlayer(p), rng);
    answered += d.questions;
    dungeonQuestions += d.questions;
    const best = d.fellAt === null ? 10 : d.fellAt - 1;
    s = { ...s, points: s.points + d.points, money: s.money + (d.fellAt === null ? d.peakMoney : 0), tally: { ...s.tally, dungeonBest: Math.max(s.tally.dungeonBest, best) } };
    settle();
  };

  /** 次に行く所を決める */
  const nextTrip = () => {
    const open = REGIONS.filter(r => regionOpen(s, r.genre));
    const lv = (r: Region) => ['入門', '中級', '上級', '用語'].indexOf(r.level);
    const byLevel = (a: Region, b: Region) => lv(a) - lv(b);
    // 1. 次の昇格試験に要るボス
    if (examNeeds(s)?.bosses) {
      const lost = (r: Region) => losses[r.genre] ?? 0;
      const r = open.filter(r => MAIN_REGIONS.includes(r.genre) && !s.bosses.includes(r.genre)).sort((a, b) => byLevel(a, b) || lost(a) - lost(b))[0];
      if (r) return regionRun(r);
    }
    // 2. 最後のルートコーズ（A ランクから S に上がるのに要る）
    if (finalUnlocked(s) && !s.finalDefeated) return finalBattle();
    // 3. 昇格試験の貢献度が足りないうちは、行ける中でいちばん難しい本筋の地域を回る（貢献度とカード）
    const need = examNeeds(s);
    if (need && need.points > 0 && !need.bosses) {
      const r = open.filter(r => r.genre !== 'terms').sort((a, b) => byLevel(b, a))[0];
      return regionRun(r);
    }
    // 4. まだカードを持ち帰っていない敵がいる地域、まだボスを倒していない地域
    const missingHunt = open.find(r => r.quests.some(q => !s.huntCards.includes(q.id)) || !s.bosses.includes(r.genre));
    if (missingHunt) return regionRun(missingHunt);
    // 5. 書庫の栞（棚を1つだけ選んで出発）
    const shelf = openShelves(s).find(g => !s.shelfBosses.includes(g));
    if (shelf) return regionRun(regionOf('terms'), [], [shelf]);
    // 6. 誓約のカード（いちばん上の誓約より1つ多く立てて、ボスを倒した地域へ）
    if (s.tally.vowBest < 4 && vowCard(s.tally.vowBest + 1)) {
      const r = open.filter(r => r.genre !== 'terms' && s.bosses.includes(r.genre)).sort(byLevel)[0];
      if (r) return regionRun(r, VOW_IDS.filter(v => bitingVows([v], r.boss.rule).length).slice(0, s.tally.vowBest + 1));
    }
    // 7. 地下迷宮（10階まで）
    if (dungeonOpen(s) && s.tally.dungeonBest < 10) return delve();
    // 8. 習得率：泉がまだなら、いちばん習得率の高いジャンルを100%まで。あとは、まだ正解していない問題がいちばん多いジャンル
    const genres = open.filter(r => r.genre !== 'terms');
    const rate = (r: Region) => { const m = mastery(s.seen, r.genre); return m.mastered / m.total; };
    const left = (r: Region) => { const m = mastery(s.seen, r.genre); return m.total - m.mastered; };
    const target = !owned().includes(fountain.no)
      ? genres.filter(r => rate(r) < 1).sort((a, b) => rate(b) - rate(a))[0]
      : genres.sort((a, b) => left(b) - left(a))[0];
    return regionRun(target ?? genres[0]);
  };

  // 最初の依頼（草原の1体目だけ）
  regionRun(regionOf('basic'), [], undefined, true);
  guildVisit();
  while (answered < maxQuestions && owned().length < CARD_TOTAL) {
    nextTrip();
    guildVisit();
  }
  settle();
  const have = owned();
  res.answered = answered;
  res.correct = correct;
  res.dungeonQuestions = dungeonQuestions;
  res.cards = have.length;
  res.missing = CARDS.filter(c => !have.includes(c.no)).map(c => c.name);
  res.lastCards = order.slice(-5).map(no => CARDS[no - 1].name);
  return res;
}

/** 何回も回して、中央値と幅（10%・90%）をまとめる */
export function summarizeGame(p: SimPlayer, runs: number, maxQuestions: number, make: (seed: number) => () => number, seed = 1, weights?: Partial<Record<ItemId, number>>, firstAidInBattle = true) {
  const all = Array.from({ length: runs }, (_, i) => simulateGame(p, make(seed + i), { maxQuestions, weights, firstAidInBattle }));
  const q = (xs: (number | null | undefined)[]) => {
    const v = xs.filter((x): x is number => typeof x === 'number').sort((a, b) => a - b);
    if (!v.length) return null;
    const at = (f: number) => v[Math.min(v.length - 1, Math.floor(f * v.length))];
    return { p10: at(0.1), mid: at(0.5), p90: at(0.9), reached: v.length / xs.length };
  };
  return {
    player: p.name, runs: all,
    accuracy: all.reduce((n, r) => n + r.correct, 0) / all.reduce((n, r) => n + (r.answered - r.dungeonQuestions), 0),
    rankAt: Object.fromEntries(RANK_ORDER.map(k => [k, q(all.map(r => r.rankAt[k]))])) as Record<Rank, ReturnType<typeof q>>,
    cardsAtRank: Object.fromEntries(RANK_ORDER.map(k => [k, q(all.map(r => r.cardsAtRank[k]))])) as Record<Rank, ReturnType<typeof q>>,
    finalAt: q(all.map(r => r.finalAt)),
    allAnswerAt: q(all.map(r => r.allAnswerAt)),
    halfMoonAt: q(all.map(r => r.halfMoonAt)),
    fountainAt: q(all.map(r => r.fountainAt)),
    completeAt: q(all.map(r => r.completeAt)),
  };
}

