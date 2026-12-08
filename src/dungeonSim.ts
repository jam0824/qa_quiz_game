// 地下迷宮の試算：決まった腕前の遊び手に、本物の戦闘と迷宮の決まりで何度も潜らせ、何階で倒れるか・迷宮の主に何問かかるかを数える。
// 難しさのつり合いを、プレイテスト（AI のペルソナは正答率が高すぎる）だけに頼らずに決めるための道具。
// 道具のカード（買う・売る・使う）・時間切れ・遺物「ログ」「フィーチャートグル」・地上へ帰る判断は数えない（遊び手は10階まで降り続ける）
import { answerQuestion, chooseTactic, createBattle, proceed, type BattleState, type Response, type Tactic, type VowId } from './battle';
import {
  DUNGEON_FLOORS, delveMaxHp, enterRoom, gainRelic, noteAnswers, pickDoors, relicChoices, restHeal, retryResult, roomConfig, winFloor, restBeforeLord,
  chestRelic, keyQuestion, ELITE_RELICS, SHOP_RELIC_PRICE, retryQuestion,
  borrowDebt, enterTrap, hirePair, acceptReview, outageResult, chestTrap, regressionResult, buyShopRelic, takeReward,
  type Delve, type Room,
} from './dungeon';
import { ALL_QUESTIONS, askedLast } from './pool';
import { difficulty, type Difficulty } from './difficulty';
import { newSave } from './progress';
import type { QuizQuestion } from './questions';

/** 遊び手：問題の難しさごとの正答率、正解のうちクリティカルの割合、作戦の選び方、賭けに乗るか */
export type Player = {
  name: string;
  accuracy: Record<Difficulty, number>;
  critical: number;
  tactic: (s: BattleState) => Tactic;
  /** 技術的負債を借りる・本番環境に入る */
  bold: boolean;
};

/** 作戦を選ぶときに見える、次の問題の難しさ（連続正解で来た難問は「難しい」） */
const levelOf = (s: BattleState): Difficulty => (s.current.ramped ? 'hard' : difficulty(s.current.question.id));
const risky = (s: BattleState) => s.current.shownIntent === 'heavy' || s.current.shownIntent === 'unknown';

export const PLAYERS: Player[] = [
  { name: '不慣れ', accuracy: { easy: 0.7, normal: 0.6, hard: 0.45 }, critical: 0.1, bold: false, tactic: () => 'guard' },
  {
    name: 'ふつう', accuracy: { easy: 0.85, normal: 0.75, hard: 0.6 }, critical: 0.3, bold: false,
    tactic: s => (risky(s) || levelOf(s) === 'hard' ? 'guard' : levelOf(s) === 'easy' ? 'attack' : 'normal'),
  },
  { name: '慣れ', accuracy: { easy: 0.95, normal: 0.9, hard: 0.8 }, critical: 0.6, bold: true, tactic: s => (risky(s) || levelOf(s) === 'hard' ? 'guard' : 'attack') },
  { name: '完璧', accuracy: { easy: 1, normal: 1, hard: 1 }, critical: 0.9, bold: true, tactic: s => (risky(s) ? 'normal' : 'attack') },
];

/** 一度の潜りの結果 */
export type DelveRun = {
  /** 倒れた階（踏破なら null） */
  fellAt: number | null;
  /** 戦った回数（迷宮の主を含む） */
  battles: number;
  /** 迷宮の主に入ったときのHPと最大HP（主まで行けなければ null） */
  lordHp: { hp: number; max: number } | null;
  /** 迷宮の主の戦いで答えた数 */
  lordQuestions: number | null;
  /** 踏破したときに残ったHP */
  hpLeft: number | null;
  relics: number;
  /** 入った部屋の数（戦わない部屋も） */
  rooms: Partial<Record<Room, number>>;
  /** 扉を選ぶときの預かりの賞金（階ごと。添字は階） */
  moneyAt: number[];
  /** 行商人の扉が一度でも出たか */
  shopOffered: boolean;
};

/** 決まった種から乱数を作る（同じ種なら同じ結果） */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function correctResponse(q: QuizQuestion): Response {
  if (q.type === 'order') return { type: 'order', sequence: q.items };
  if (q.type === 'match') return { type: 'match', pairs: q.pairs };
  if (q.type === 'multi') return { type: 'multi', indices: q.answers };
  return { type: 'choice', index: q.answer };
}
function wrongResponse(q: QuizQuestion): Response {
  if (q.type === 'order') return { type: 'order', sequence: [...q.items].reverse() };
  if (q.type === 'match') return { type: 'match', pairs: q.pairs.map(([l], i) => [l, q.pairs[(i + 1) % q.pairs.length][1]]) };
  if (q.type === 'multi') return { type: 'multi', indices: [q.answers[0], q.choices.findIndex((_, i) => !q.answers.includes(i))] };
  return { type: 'choice', index: (q.answer + 1) % q.choices.length };
}

/** その問題に正解する見込み。ペアテストの仲間は4択でまちがいを1つ消すので、外れの一部を当たりに変える */
export function chance(p: Player, q: QuizQuestion, ally = false): number {
  const base = p.accuracy[difficulty(q.id)];
  return ally && q.type === 'choice' && q.choices.length >= 3 ? base + (1 - base) / q.choices.length : base;
}

function shuffled<T>(a: readonly T[], rng: () => number): T[] {
  const out = a.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** 1回の戦いを最後まで戦う */
function fight(d: Delve, p: Player, rng: () => number, v: Variant = {}) {
  const base = roomConfig(d);
  const attacked = v.attack && d.floor < DUNGEON_FLOORS ? { ...base, enemyAttack: v.attack(d.floor) } : base;
  const config = v.vows?.length ? { ...attacked, vows: v.vows } : attacked;
  let s = createBattle(askedLast(shuffled(ALL_QUESTIONS, rng), d.asked ?? []), config, rng, {
    keepOrder: true, playerHp: d.hp, streak: d.streak ?? 0, difficultyOf: difficulty, asked: d.asked,
  });
  const answers: { id: string; correct: boolean }[] = [];
  // レビューの誘いを受けた階：最初のまちがいを1回だけ答え直す（まちがえた選択肢は外して選び直すので、仲間と同じく当たりやすい）
  let review = !!d.next?.review;
  while (s.phase === 'question' && answers.length < 300) {
    s = chooseTactic(s, p.tactic(s));
    const q = s.current.question as QuizQuestion;
    let ok = rng() < chance(p, q, !!d.next?.pair);
    if (!ok && review) {
      review = false;
      ok = rng() < chance(p, q, true);
    }
    // クリティカルは制限時間の4割以内に答えたとき
    const elapsed = s.current.timeLimit * (ok && rng() < p.critical ? 0.3 : 0.6);
    s = answerQuestion(s, ok ? correctResponse(q) : wrongResponse(q), elapsed);
    answers.push({ id: q.id, correct: ok });
    s = proceed(s);
  }
  return { won: s.phase === 'won', hp: s.playerHp, streak: s.streak, answers };
}

/** 1問勝負（宝箱・回帰の部屋・休憩所の解き直し）の問題を1つ選んで答える */
function quiz(d: Delve, p: Player, rng: () => number, id?: string): { id: string; correct: boolean } {
  const q = (id && ALL_QUESTIONS.find(x => x.id === id)) || askedLast(shuffled(ALL_QUESTIONS, rng), d.asked ?? [])[0];
  return { id: q.id, correct: rng() < chance(p, q) };
}

/** 扉を選ぶ：HPが少なければ休憩所、多ければ遺物の取れる部屋を好む */
export function chooseDoor(d: Delve, doors: Room[]): Room {
  const ratio = d.hp / delveMaxHp(d);
  const low: Record<Room, number> = { rest: 10, chest: 5, event: 4, shop: 4, genre: 3, enemy: 2, elite: 0 };
  const high: Record<Room, number> = {
    elite: ratio > 0.7 ? 8 : 3, chest: 7, genre: 5, enemy: 5, event: 4, rest: ratio < 0.8 ? 6 : 1, shop: d.money >= SHOP_RELIC_PRICE ? 6 : 2,
  };
  const score = ratio < 0.45 ? low : high;
  return doors.reduce((a, b) => (score[b] > score[a] ? b : a));
}

/** 一度潜る（10階まで降り続ける） */
/** 試したい決まりの変更（本番のコードに入れる前に、試算だけで比べる） */
export type Variant = {
  /** 1〜9階の敵の攻撃を置き換える（階を受け取る） */
  attack?: (floor: number) => number;
  /** 立てる誓約 */
  vows?: VowId[];
};

export function simulateDelve(p: Player, rng: () => number, v: Variant = {}): DelveRun {
  let d: Delve = { floor: 1, hp: 100, money: 0 };
  let save = newSave('試算');
  const run: DelveRun = { fellAt: null, battles: 0, lordHp: null, lordQuestions: null, hpLeft: null, relics: 0, rooms: {}, moneyAt: [], shopOffered: false };
  const battle = (room: Delve): Delve | null => {
    run.battles++;
    const out = fight(room, p, rng, v);
    if (!out.won) return null;
    return winFloor(noteAnswers(room, out.answers), out.hp, out.answers.map(a => a.id), out.streak);
  };
  while (d.floor <= DUNGEON_FLOORS) {
    // 1階はいきなり戦い、10階は迷宮の主。そのほかは扉を2つから選ぶ
    if (d.floor === 1 || d.floor === DUNGEON_FLOORS) {
      const lord = d.floor === DUNGEON_FLOORS;
      if (lord) d = restBeforeLord(d);
      if (lord) run.lordHp = { hp: d.hp, max: delveMaxHp(d) };
      run.battles++;
      const out = fight(d, p, rng, v);
      if (lord) run.lordQuestions = out.answers.length;
      if (!out.won) return { ...run, fellAt: d.floor, relics: d.relics?.length ?? 0 };
      d = winFloor(noteAnswers(d, out.answers), out.hp, out.answers.map(a => a.id), out.streak);
      if (!lord) d = reward(d);
      continue;
    }
    const doors = pickDoors(d, rng);
    run.moneyAt[d.floor] = d.money;
    if (doors.includes('shop')) run.shopOffered = true;
    const room = chooseDoor(d, doors);
    run.rooms[room] = (run.rooms[room] ?? 0) + 1;
    const r = enterRoom(d, room, rng);
    if (room === 'enemy' || room === 'elite' || room === 'genre') {
      const next = battle(r);
      if (!next) return { ...run, fellAt: d.floor, relics: d.relics?.length ?? 0 };
      // 強敵は遺物（3つから1つ）と、ふつうのごほうびの両方
      const offers = room === 'elite' ? relicChoices(next, rng, ELITE_RELICS) : [];
      d = reward(offers.length ? gainRelic(next, offers[0]) : next);
    } else if (room === 'rest') {
      // 確かめるのは、その問題が6割以上解けそうなら選ぶ（正解+40・まちがい+15。休むのは+30）
      // 確かめる問題は、まちがえた問題と同じ節の別の問題（本番と同じ選び方）
      const id = (r.missed ?? []).at(-1);
      const missedQ = id ? ALL_QUESTIONS.find(x => x.id === id) : undefined;
      const q = missedQ ? retryQuestion(missedQ, shuffled(ALL_QUESTIONS, rng), r.asked ?? []) : undefined;
      if (missedQ && q && chance(p, q) >= 0.6) {
        const a = quiz(r, p, rng, q.id);
        const after = retryResult(r, missedQ.id, a.correct);
        d = winFloor(after, after.hp, [a.id]);
      } else {
        d = winFloor(r, restHeal(r).hp);
      }
    } else if (room === 'chest') {
      const key = keyQuestion(shuffled(ALL_QUESTIONS, rng), r.asked ?? [])!;
      const a = quiz(r, p, rng, key.id);
      const relic = chestRelic(r, rng);
      const after = a.correct ? (relic ? gainRelic(r, relic) : r) : chestTrap(r);
      d = winFloor(after, after.hp, [a.id]);
    } else if (room === 'shop') {
      const bought = buyShopRelic(r) ?? r;
      d = winFloor(bought, bought.hp);
    } else {
      // イベント
      let after = r;
      if (r.event === 'debt' && p.bold) after = borrowDebt(r);
      if (r.event === 'trap' && p.bold) after = enterTrap(r);
      if (r.event === 'pair') after = hirePair(r);
      // レビュー：HPに余裕があれば受ける。故障：倒れないので手伝う。フレーキーなテスト：時間切れを数えないので、試算では隔離しない
      if (r.event === 'review' && r.hp > delveMaxHp(r) * 0.5) after = acceptReview(r);
      if (r.event === 'outage') {
        const a = quiz(r, p, rng);
        after = outageResult(r, a.correct);
      }
      if (r.event === 'regression') {
        const a = quiz(r, p, rng, (r.missed ?? []).at(-1));
        after = regressionResult(r, a.id, a.correct);
      }
      d = winFloor(after, after.hp);
    }
  }
  return { ...run, hpLeft: d.hp, relics: d.relics?.length ?? 0 };

  /** 倒した階のごほうび：HPが7割を切っていれば回復、ほかは賞金 */
  function reward(next: Delve): Delve {
    const k = next.hp < delveMaxHp(next) * 0.7 ? 'heal' : 'money';
    const got = takeReward(save, next, k, rng);
    save = got.save;
    return got.delve;
  }
}

/** 何度も潜らせて数をまとめる */
export function summarize(p: Player, runs: number, seed = 1, v: Variant = {}) {
  const rng = seeded(seed);
  const all = Array.from({ length: runs }, () => simulateDelve(p, rng, v));
  const cleared = all.filter(r => r.fellAt === null);
  const reachedLord = all.filter(r => r.lordHp);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
  const fell: Record<number, number> = {};
  for (const r of all) if (r.fellAt !== null) fell[r.fellAt] = (fell[r.fellAt] ?? 0) + 1;
  const rooms: Partial<Record<Room, number>> = {};
  for (const r of all) for (const [k, v] of Object.entries(r.rooms)) rooms[k as Room] = (rooms[k as Room] ?? 0) + v / runs;
  return {
    player: p.name,
    clearRate: cleared.length / runs,
    reachLordRate: reachedLord.length / runs,
    fellAt: fell,
    battles: avg(all.map(r => r.battles)),
    lordStartHp: avg(reachedLord.map(r => r.lordHp!.hp)),
    lordStartMax: avg(reachedLord.map(r => r.lordHp!.max)),
    lordQuestions: avg(reachedLord.map(r => r.lordQuestions!)),
    hpLeft: avg(cleared.map(r => r.hpLeft!)),
    relics: avg(all.map(r => r.relics)),
    rooms,
  };
}
