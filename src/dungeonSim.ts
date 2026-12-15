// 地下迷宮の試算：決まった腕前の遊び手に、本物の戦闘と迷宮の決まりで何度も潜らせ、何階で倒れるか・迷宮の主に何問かかるかを数える。
// 難しさのつり合いを、プレイテスト（AI のペルソナは正答率が高すぎる）だけに頼らずに決めるための道具。
// 道具のカード（買う・売る・使う）・時間切れ・遺物「ログ」「フィーチャートグル」・地上へ帰る判断は数えない（遊び手はいちばん下まで降り続ける）
// 10階の迷宮と、深い迷宮（50階。10階ごとに主）のどちらも潜れる（Variant の abyss）
import { answerQuestion, chooseTactic, createBattle, proceed, type BattleState, type Response, type Tactic, type VowId } from './battle';
import {
  delveMaxHp, delveConfig, isLordFloor, lastFloor, startAbyss, startDelve, enterRoom, gainRelic, noteAnswers, pickDoors, relicChoices, restHeal, retryResult, roomConfig, winFloor, restBeforeLord,
  chestRelic, keyQuestion, ELITE_RELICS, SHOP_RELIC_PRICES, retryQuestion,
  borrowDebt, enterTrap, hirePair, acceptReview, outageResult, chestTrap, regressionResult, buyShopRelic, takeReward,
  BATTLE_ROOMS, spaceOut, eliteSpare, RELICS, RELIC_SLOTS, relicsFull, dropRelic, type Delve, type Room, type RelicId,
} from './dungeon';
import { ALL_QUESTIONS, askedLast, questionOf } from './pool';
import { difficulty, type Difficulty } from './difficulty';
import { newSave } from './progress';
import type { QuizQuestion } from './questions';
import { seededRng, shuffle } from './shared/rng';
import { RELIC_SETS, setsOf, partnerOf, completesSet } from './relicSets';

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
  /** 主の戦い（階・入ったときのHPと最大HP・答えた数・勝ったか） */
  lords: { floor: number; hp: number; max: number; questions: number; won: boolean }[];
  /** この潜りで答えた数（戦い・1問勝負をあわせて。遊ぶ時間の目安） */
  questions: number;
  /** この潜りの戦いでもらった貢献度 */
  points: number;
  /** 預かりの賞金のいちばん多かったとき */
  peakMoney: number;
};

export function correctResponse(q: QuizQuestion): Response {
  if (q.type === 'order') return { type: 'order', sequence: q.items };
  if (q.type === 'match') return { type: 'match', pairs: q.pairs };
  if (q.type === 'multi') return { type: 'multi', indices: q.answers };
  return { type: 'choice', index: q.answer };
}
export function wrongResponse(q: QuizQuestion): Response {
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

/** 1回の戦いを最後まで戦う */
function fight(d: Delve, p: Player, rng: () => number, v: Variant = {}) {
  const full = roomConfig(d);
  const room = v.noSets && full.relics ? { ...full, relics: { ...full.relics, sets: undefined } } : full;
  // 敵の強さを試しに置き換える：強敵・技術的負債の倍率は、元の階の強さとの比で残す
  const swap = v.enemy?.(d.floor, isLordFloor(d));
  const base = swap ? { ...room, enemyMaxHp: Math.round(swap.hp * (room.enemyMaxHp / delveConfig(d).enemyMaxHp)), enemyAttack: swap.attack } : room;
  const attacked = v.attack && !isLordFloor(d) ? { ...base, enemyAttack: v.attack(d.floor) } : base;
  const config = v.vows?.length ? { ...attacked, vows: v.vows } : attacked;
  let s = createBattle(spaceOut(askedLast(shuffle(ALL_QUESTIONS, rng), d.asked ?? []), d.asked ?? []), config, rng, {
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
  // 貢献度：正解1問につき pointsPerCorrect、勝てば clearBonus（battle.ts の calcRewards と同じ）
  const points = answers.filter(a => a.correct).length * config.pointsPerCorrect + (s.phase === 'won' ? config.clearBonus : 0);
  return { won: s.phase === 'won', hp: s.playerHp, streak: s.streak, answers, points };
}

/** 1問勝負（宝箱・回帰の部屋・休憩所の解き直し）の問題を1つ選んで答える */
function quiz(d: Delve, p: Player, rng: () => number, id?: string, count?: { questions: number }): { id: string; correct: boolean } {
  if (count) count.questions++;
  const q = (id && questionOf(id)) || askedLast(shuffle(ALL_QUESTIONS, rng), d.asked ?? [])[0];
  return { id: q.id, correct: rng() < chance(p, q) };
}

/** 扉を選ぶ：HPが少なければ休憩所、多ければ遺物の取れる部屋を好む */
export function chooseDoor(d: Delve, doors: Room[]): Room {
  const ratio = d.hp / delveMaxHp(d);
  const low: Record<Room, number> = { rest: 10, chest: 5, event: 4, shop: 4, genre: 3, enemy: 2, elite: 0 };
  const high: Record<Room, number> = {
    elite: ratio > 0.7 ? 8 : 3, chest: 7, genre: 5, enemy: 5, event: 4, rest: ratio < 0.8 ? 6 : 1, shop: d.money >= SHOP_RELIC_PRICES.common ? 6 : 2,
  };
  const score = ratio < 0.45 ? low : high;
  return doors.reduce((a, b) => (score[b] > score[a] ? b : a));
}

/** 試したい決まりの変更（本番のコードに入れる前に、試算だけで比べる） */
export type Variant = {
  /** 1〜9階の敵の攻撃を置き換える（階を受け取る） */
  attack?: (floor: number) => number;
  /** 立てる誓約 */
  vows?: VowId[];
  /** 深い迷宮（50階）に潜る */
  abyss?: boolean;
  /** 敵の強さを置き換える（階と、主の階かを受け取る。強敵・技術的負債の倍率はそのまま掛かる） */
  enemy?: (floor: number, lord: boolean) => { hp: number; attack: number };
  /** 取らない遺物（強敵の3択では次に並んだものを取り、宝箱と行商人では取らない）。どの遺物が効きすぎているかを切り分ける */
  banRelics?: RelicId[];
  /** 遺物の組を効かせない（組がどれだけ効いているかを切り分ける） */
  noSets?: boolean;
  /** 遺物の持ち枠を置き換える */
  relicSlots?: number;
};

const RANK = { common: 0, rare: 1, legend: 2 } as const;
const rankOf = (r: RelicId) => RANK[RELICS[r].rarity];
/**
 * 遺物を取るか（持ち枠がいっぱいなら、何を手放すか）：組に入っていない遺物のうち、いちばんレア度の低いものを手放す。
 * 手放すものより良い遺物（レア度が上か、同じでも組がそろう）だけ取る。取らないなら null
 */
export function takeRelic(d: Delve, r: RelicId, slots = RELIC_SLOTS): Delve | null {
  if (!relicsFull(d, slots)) return gainRelic(d, r);
  const held = d.relics ?? [];
  const partner = partnerOf(r);
  const keep = new Set<RelicId>([...setsOf(held).flatMap(s => RELIC_SETS[s].pair), ...(partner ? [partner] : [])]);
  const out = held.filter(x => !keep.has(x)).sort((a, b) => rankOf(a) - rankOf(b))[0];
  if (!out || rankOf(out) > rankOf(r) || (rankOf(out) === rankOf(r) && !completesSet(held, r))) return null;
  return gainRelic(dropRelic(d, out), r);
}

/** 一度潜る（いちばん下の階まで降り続ける） */
export function simulateDelve(p: Player, rng: () => number, v: Variant = {}): DelveRun {
  let d: Delve = v.abyss ? startAbyss() : startDelve();
  let save = newSave('試算');
  const run: DelveRun = { fellAt: null, battles: 0, lordHp: null, lordQuestions: null, hpLeft: null, relics: 0, rooms: {}, moneyAt: [], shopOffered: false, lords: [], questions: 0, points: 0, peakMoney: 0 };
  const battle = (room: Delve): Delve | null => {
    run.battles++;
    const out = fight(room, p, rng, v);
    run.questions += out.answers.length;
    run.points += out.points;
    if (!out.won) return null;
    return winFloor(noteAnswers(room, out.answers), out.hp, out.answers.map(a => a.id), out.streak);
  };
  while (d.floor <= lastFloor(d)) {
    run.peakMoney = Math.max(run.peakMoney, d.money);
    // 1階はいきなり戦い、主の階（10階の迷宮は10階、深い迷宮は10階ごと）は主。そのほかは扉を2つから選ぶ
    if (d.floor === 1 || isLordFloor(d)) {
      const lord = isLordFloor(d);
      if (lord) d = restBeforeLord(d);
      if (lord) run.lordHp = { hp: d.hp, max: delveMaxHp(d) };
      run.battles++;
      const out = fight(d, p, rng, v);
      run.questions += out.answers.length;
      run.points += out.points;
      if (lord) run.lordQuestions = out.answers.length;
      if (lord) run.lords.push({ floor: d.floor, ...run.lordHp!, questions: out.answers.length, won: out.won });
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
    if (BATTLE_ROOMS.includes(room)) {
      const next = battle(r);
      if (!next) return { ...run, fellAt: d.floor, relics: d.relics?.length ?? 0 };
      // 強敵は遺物（3つから1つ）と、ふつうのごほうびの両方
      const offers = room === 'elite' ? relicChoices(next, rng, ELITE_RELICS).filter(x => !v.banRelics?.includes(x)) : [];
      // 遺物を全部持っていたら、強敵は遺物のかわりに HP を回復する（ゲームと同じ）
      // 持ち枠がいっぱいなら、並んだ順に取れるものを探す。どれも取らなければ「取らない」（HP+50）
      const took = offers.map(x => takeRelic(next, x, v.relicSlots)).find(x => x !== null);
      d = reward(took ?? (room === 'elite' ? eliteSpare(next) : next));
    } else if (room === 'rest') {
      // 確かめるのは、その問題が6割以上解けそうなら選ぶ（正解+40・まちがい+15。休むのは+30）
      // 確かめる問題は、まちがえた問題と同じ節の別の問題（本番と同じ選び方）
      const id = (r.missed ?? []).at(-1);
      const missedQ = id ? questionOf(id) : undefined;
      const q = missedQ ? retryQuestion(missedQ, shuffle(ALL_QUESTIONS, rng), r.asked ?? []) : undefined;
      if (missedQ && q && chance(p, q) >= 0.6) {
        const a = quiz(r, p, rng, q.id, run);
        const after = retryResult(r, missedQ.id, a.correct);
        d = winFloor(after, after.hp, [a.id]);
      } else {
        d = winFloor(r, restHeal(r).hp);
      }
    } else if (room === 'chest') {
      const key = keyQuestion(shuffle(ALL_QUESTIONS, rng), r.asked ?? [])!;
      const a = quiz(r, p, rng, key.id, run);
      const found = chestRelic(r, rng);
      const relic = found && !v.banRelics?.includes(found) ? found : undefined;
      const after = a.correct ? (relic ? takeRelic(r, relic, v.relicSlots) ?? r : r) : chestTrap(r);
      d = winFloor(after, after.hp, [a.id]);
    } else if (room === 'shop') {
      // 持ち枠がいっぱいなら、手放してから買う（手放すものより良い遺物だけ）
      const offer = r.shop?.relic;
      const room2 = offer && !v.banRelics?.includes(offer) ? (relicsFull(r, v.relicSlots) ? takeRelic(r, offer, v.relicSlots) : r) : null;
      const made = room2 && relicsFull(r, v.relicSlots) ? { ...r, relics: room2.relics!.filter(x => x !== offer), maxHp: room2.maxHp, hp: room2.hp } : room2;
      const bought = (made && buyShopRelic(made)) ?? r;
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
        const a = quiz(r, p, rng, undefined, run);
        after = outageResult(r, a.correct);
      }
      if (r.event === 'regression') {
        const a = quiz(r, p, rng, (r.missed ?? []).at(-1), run);
        after = regressionResult(r, a.id, a.correct);
      }
      d = winFloor(after, after.hp);
    }
  }
  return { ...run, hpLeft: d.hp, relics: d.relics?.length ?? 0, peakMoney: Math.max(run.peakMoney, d.money) };

  /** 倒した階のごほうび：HPが7割を切っていれば回復、ほかは賞金 */
  function reward(next: Delve): Delve {
    const k = next.hp < delveMaxHp(next) * 0.7 ? 'heal' : 'money';
    const got = takeReward(save, next, k, rng);
    save = got.save;
    return got.delve;
  }
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/** 何度も潜らせて数をまとめる */
export function summarize(p: Player, runs: number, seed = 1, v: Variant = {}) {
  const rng = seededRng(seed);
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
    /** 主の階ごとの、たどり着いた割合と倒した割合 */
    lords: [...new Set(all.flatMap(r => r.lords.map(l => l.floor)))].sort((a, b) => a - b).map(floor => {
      const met = all.flatMap(r => r.lords.filter(l => l.floor === floor));
      return { floor, reach: met.length / runs, win: met.filter(l => l.won).length / runs, questions: avg(met.map(l => l.questions)) };
    }),
    /** 倒れた階の中央値（踏破した潜りは Infinity として並べる） */
    medianDepth: median(all.map(r => r.fellAt ?? Infinity)),
    questions: avg(all.map(r => r.questions)),
    points: avg(all.map(r => r.points)),
    peakMoney: avg(all.map(r => r.peakMoney)),
  };
}
