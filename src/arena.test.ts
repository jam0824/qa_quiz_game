import { describe, it, expect } from 'vitest';
import {
  LEAGUES, LEAGUE_IDS, CONTESTANTS, PLAYER, PRELIM_QUESTIONS, FINAL_QUESTIONS, SEATS, FINALISTS, ROOT_IDS,
  scoreOf, limitOf, hasTie, npcAnswer, startTournament, markOf, roundRows, finalists, placing, settle, newArena, arenaOf,
  canEnter, entryFee, contestant, questionOf, recordPace, SHORT_NAMES, afterReload, seatGhosts, ghostAnswer, shortName, GHOST_SEATS,
  GHOST_FACES, ghostFaces, ghostsBeaten, ghostFeat, correctSummary, entranceAfterWait, related, demoteNote, seatShortNames, rowOrder,
  type Tournament, type Mark, type ArenaRecord, grantTitles, FINAL_MAX,
} from './arena';
import { seededRng } from './shared/rng';
import { TITLES, TITLE_IDS, titleOf, wearable, ROOT_COUNT, notable, showcase, SAGE_NEED } from './arenaTitles';
import { ALL_QUESTIONS } from './pool';
import type { QuizQuestion } from './questions';
import { formOf } from './forms';
import { difficulty } from './difficulty';
import { createBattle, DEFAULT_CONFIG } from './battle';
import type { GhostData } from './shared/record';

const ok = (elapsed = 3): Mark => ({ correct: true, elapsed });
const ng = (elapsed = 8): Mark => ({ correct: false, elapsed });

/** 自分の答えを全部入れた大会。marks は予選8問＋決勝6問の順 */
function played(t: Tournament, marks: Mark[]): Tournament {
  return { ...t, player: marks };
}

describe('点の付け方', () => {
  it('正解は、答えるのが速いほど高く、50〜100点', () => {
    expect(scoreOf(ok(0), 20, false)).toBe(100);
    expect(scoreOf(ok(10), 20, false)).toBe(75);
    expect(scoreOf(ok(20), 20, false)).toBe(50);
  });

  it('点は切り捨てる', () => {
    expect(scoreOf(ok(1), 30, false)).toBe(98); // 100×(1−1/30/2)=98.33
  });

  it('まちがい・時間切れは0点', () => {
    expect(scoreOf(ng(1), 20, false)).toBe(0);
    expect(scoreOf({ correct: false, elapsed: 20, timedOut: true }, 20, false)).toBe(0);
  });

  it('決勝は1.5倍', () => {
    expect(scoreOf(ok(10), 20, true)).toBe(112); // 75×1.5=112.5
  });
});

describe('大会の組み立て', () => {
  it('8つの席に、自分と組の相手7人が座る', () => {
    for (const league of LEAGUE_IDS) {
      const t = startTournament(league, 42, {});
      expect(t.seats).toHaveLength(SEATS);
      expect(t.seats.filter(s => s === PLAYER)).toHaveLength(1);
      const others = t.seats.filter(s => s !== PLAYER);
      expect(new Set(others).size).toBe(7);
      for (const id of others) expect(LEAGUES[league].seats).toContain(id);
    }
  });

  // 30回目のプレイテスト：決勝1問目の解説「実機と同じランタイム環境を使える」が3問目（答えはエミュレーター）の答えになり、
  // 4問目の解説で説明した契約テストが6問目の答えになった。同じ CTAL-ATT 3.1.1 の問題が続けて出た
  it('同じ大会には、近すぎる問題（片方の正解の言葉がもう片方の問題文か解説に出る・同じ出典の節）を入れない', () => {
    for (const league of LEAGUE_IDS) {
      for (let seed = 1; seed <= 40; seed++) {
        const qs = startTournament(league, seed, {}).questions.map(questionOf);
        for (let i = 0; i < qs.length; i++) for (let j = i + 1; j < qs.length; j++) expect(related(qs[i], qs[j]), `${league}/${seed}: ${qs[i].id} と ${qs[j].id}`).toBe(false);
      }
    }
  });

  it('近すぎる問題の見分け方：正解の言葉が問題文か解説に出る・同じ出典の節', () => {
    const q = (id: string, o: Partial<QuizQuestion>) => ({ id, genre: 'design', type: 'choice', text: '', choices: ['A案', 'B案'], answer: 0, explain: '', source: '', ...o }) as QuizQuestion;
    const emulator = q('a', { text: '実機と同じランタイム環境を使い、テストできるものは？', choices: ['エミュレーター', 'シミュレーター'] });
    const model = q('b', { text: 'エミュレーターが、モデル化しているものは？', choices: ['実機のハードウェア', '利用者の操作'], explain: '実機と同じランタイム環境を使える。' });
    expect(related(model, emulator)).toBe(true);
    expect(related(emulator, model)).toBe(true);
    // 同じシラバスの同じ節
    expect(related(q('c', { source: 'CTAL-ATT 3.1.1 テスト自動化（p.30）' }), q('d', { source: 'CTAL-ATT 3.1.1 テスト自動化（p.31）' }))).toBe(true);
    expect(related(q('c', { source: 'CTAL-ATT 3.1.1 テスト自動化（p.30）' }), q('d', { source: 'CTAL-ATT 3.2.1 別の節（p.31）' }))).toBe(false);
    // 31回目のプレイテスト：答えが同じ「振る舞い駆動開発」の2問（前の解説は略語の BDD）、親と子の節（CTEL-TM 8.3 と 8.3.2）が同じ大会に入った
    expect(related(q('g', { choices: ['振る舞い駆動開発', 'TDD'] }), q('h', { choices: ['振る舞い駆動開発', 'ATDD'] }))).toBe(true);
    expect(related(q('i', { explain: 'BDDは振る舞いを Given/When/Then で書く' }), q('j', { choices: ['振る舞い駆動開発', 'ATDD'] }))).toBe(true);
    expect(related(q('k', { source: 'CTEL-TM 8.3 保守（p.80）' }), q('l', { source: 'CTEL-TM 8.3.2 メンテナンス（p.81）' }))).toBe(true);
    expect(related(q('m', { source: 'CTEL-TM 8.3 保守（p.80）' }), q('n', { source: 'CTEL-TM 8.31 別の節（p.90）' }))).toBe(false);
    expect(related(q('o', { source: 'CTEL-TM 8.3 保守（p.80）' }), q('p', { source: 'CTAL-TM 8.3.2 別のシラバス（p.81）' }))).toBe(false);
    // 33回目のプレイテスト：兄弟の節（CT-MBT 3.1.3 と 3.1.1）で、予選の解説が決勝の選択肢を説明していた
    expect(related(q('s', { source: 'CT-MBT 3.1.3 テスト選択基準の例（p.40）' }), q('t', { source: 'CT-MBT 3.1.1 テスト選択基準（p.38）' }))).toBe(true);
    // 2段の節（3.1 と 3.2）は兄弟でも別の話題なので、近すぎるとしない
    expect(related(q('u', { source: 'CT-MBT 3.1 テスト選択基準（p.38）' }), q('v', { source: 'CT-MBT 3.2 別の話題（p.45）' }))).toBe(false);
    // 正解が短い（○×・2字まで）ときは比べない
    expect(related(q('e', { choices: ['○', '×'], text: '○か×か' }), q('f', { text: '○をつける' }))).toBe(false);
  });

  // 32回目のプレイテスト：シラバスがちがう「国際化」の2問（CT-MAT 3.1.7 と CT-GaMe 7.1.1）で、予選の解説から決勝の誤答が外せた。
  // 同じシラバスの問題が1大会に3〜4問まとまった（総合組の CT-AuT・CT-AI・CT-PT）
  it('シラバスがちがっても、問題文が同じ珍しい言葉を話題にしていれば近すぎる', () => {
    expect(related(questionOf('game-82'), questionOf('mat-47'))).toBe(true);
    expect(related(questionOf('game-2'), questionOf('mat-47'))).toBe(true);
  });
  it('同じ大会に、同じシラバスの問題は2問までにする', () => {
    const bookOf = (source: string) => /^(.*?)\s\d/.exec(source)?.[1] ?? source;
    for (const league of LEAGUE_IDS) {
      for (let seed = 1; seed <= 40; seed++) {
        const count = new Map<string, number>();
        for (const id of startTournament(league, seed, {}).questions) {
          const b = bookOf(questionOf(id).source);
          count.set(b, (count.get(b) ?? 0) + 1);
        }
        for (const [b, n] of count) expect(n, `${league}/${seed}: ${b}`).toBeLessThanOrEqual(2);
      }
    }
  });

  it('予選8問と決勝6問を、重ならずに選ぶ', () => {
    const t = startTournament('system', 7, {});
    expect(t.questions).toHaveLength(PRELIM_QUESTIONS + FINAL_QUESTIONS);
    expect(new Set(t.questions).size).toBe(t.questions.length);
  });

  it('同じ乱数の種なら、同じ席と問題になる（読み込み直しても変わらない）', () => {
    expect(startTournament('integration', 99, {})).toEqual(startTournament('integration', 99, {}));
  });

  it('単体組は4択と○×だけ、難しい問題は出さない', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const t = startTournament('unit', seed, {});
      for (const id of t.questions) {
        const q = questionOf(id);
        expect(['ox', 'choice']).toContain(formOf(q));
        expect(difficulty(id)).not.toBe('hard');
      }
    }
  });

  it('言の葉の書庫の用語の問題も出る', () => {
    const genres = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) for (const id of startTournament('integration', seed, {}).questions) genres.add(questionOf(id).genre);
    expect(genres.has('terms')).toBe(true);
  });

  it('まだ答えていない問題を先に選ぶ', () => {
    const seen = Object.fromEntries(ALL_QUESTIONS.filter((_, i) => i % 2 === 0).map(q => [q.id, { n: 1, ok: true }]));
    const t = startTournament('system', 3, seen);
    expect(t.questions.every(id => !seen[id])).toBe(true);
  });

  it('出せない答え方の問題は除く', () => {
    const t = startTournament('system', 5, {}, q => formOf(q) !== 'multi');
    expect(t.questions.some(id => formOf(questionOf(id)) === 'multi')).toBe(false);
  });
});

describe('相手（NPC）の答え', () => {
  const q = ALL_QUESTIONS.find(x => x.genre === 'design' && x.type === 'choice')!;

  it('同じ乱数なら同じ答えになる', () => {
    const c = contestant('npc_boundary');
    expect(npcAnswer(c, q, 20, seededRng(1))).toEqual(npcAnswer(c, q, 20, seededRng(1)));
  });

  it('答える時間は制限時間の中', () => {
    for (const c of CONTESTANTS) {
      for (let i = 0; i < 30; i++) {
        const m = npcAnswer(c, q, 20, seededRng(i));
        expect(m.elapsed).toBeGreaterThan(0);
        expect(m.elapsed).toBeLessThanOrEqual(20);
        if (m.timedOut) expect(m.correct).toBe(false);
      }
    }
  });

  it('得意な分野の問題は、正解しやすい', () => {
    const c = contestant('npc_boundary');
    const other = ALL_QUESTIONS.find(x => x.genre === 'agile' && x.type === 'choice' && difficulty(x.id) === difficulty(q.id))!;
    const rate = (qq: typeof q) => Array.from({ length: 400 }, (_, i) => npcAnswer(c, qq, 20, seededRng(i)).correct).filter(Boolean).length;
    expect(rate(q)).toBeGreaterThan(rate(other));
  });

  it('上の組の相手ほど強い（平均の点が高い）', () => {
    const avg = (league: keyof typeof LEAGUES) => {
      let sum = 0, n = 0;
      for (const id of LEAGUES[league].seats) {
        for (let i = 0; i < 60; i++) {
          const qq = ALL_QUESTIONS[(i * 37) % ALL_QUESTIONS.length];
          sum += scoreOf(npcAnswer(contestant(id), qq, 20, seededRng(i)), 20, false);
          n++;
        }
      }
      return sum / n;
    };
    expect(avg('integration')).toBeGreaterThan(avg('unit'));
    expect(avg('system')).toBeGreaterThan(avg('integration'));
  });

  it('どの相手にも、席に出す4文字までの短い呼び名がある', () => {
    for (const c of CONTESTANTS) {
      expect(SHORT_NAMES[c.id]).toBeTruthy();
      expect([...SHORT_NAMES[c.id]].length).toBeLessThanOrEqual(4);
    }
  });

  it('総合組には、倒したルートコーズ10体が出てくる', () => {
    expect(ROOT_IDS).toHaveLength(10);
    expect(ROOT_IDS).toHaveLength(ROOT_COUNT);
    for (const id of ROOT_IDS) expect(LEAGUES.system.seats).toContain(id);
  });

  it('席の答えは、大会の種と席と問題で決まる', () => {
    const t = startTournament('unit', 11, {});
    const npc = t.seats.find(s => s !== PLAYER)!;
    expect(markOf(t, npc, 3)).toEqual(markOf({ ...t }, npc, 3));
  });
});

describe('予選と決勝', () => {
  const base = startTournament('unit', 21, {});

  it('予選の順位は、点 → 正解の数 → 答えた時間の合計の順に決める', () => {
    const t = played(base, Array.from({ length: PRELIM_QUESTIONS }, () => ok(0.1)));
    const rows = roundRows(t, 'prelim');
    expect(rows).toHaveLength(SEATS);
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], b = rows[i];
      const order = a.points - b.points || a.correct - b.correct || b.time - a.time;
      expect(order).toBeGreaterThanOrEqual(0);
    }
  });

  it('全問ほぼ0秒で正解すれば、予選は1位', () => {
    const t = played(base, Array.from({ length: PRELIM_QUESTIONS }, () => ok(0.1)));
    expect(roundRows(t, 'prelim')[0].id).toBe(PLAYER);
  });

  it('予選の上位4人が決勝に進む', () => {
    const t = played(base, Array.from({ length: PRELIM_QUESTIONS }, () => ok(0.1)));
    const f = finalists(t);
    expect(f).toHaveLength(FINALISTS);
    expect(f).toEqual(roundRows(t, 'prelim').slice(0, FINALISTS).map(r => r.id));
  });

  it('決勝は予選の点を持ち越さない', () => {
    const t = played(base, [...Array.from({ length: PRELIM_QUESTIONS }, () => ok(0.1)), ...Array.from({ length: FINAL_QUESTIONS }, () => ng())]);
    const rows = roundRows(t, 'final');
    expect(rows).toHaveLength(FINALISTS);
    expect(rows.find(r => r.id === PLAYER)!.points).toBe(0);
  });

  it('予選で落ちたら、5〜8位を予選の順位で付ける', () => {
    const t = played(base, Array.from({ length: PRELIM_QUESTIONS }, () => ng()));
    const p = placing(t);
    expect(p.place).toBeGreaterThanOrEqual(5);
    expect(p.finalist).toBe(false);
  });

  it('決勝まで答えたら、決勝の順位が1〜4位', () => {
    const t = played(base, [...Array.from({ length: PRELIM_QUESTIONS }, () => ok(0.1)), ...Array.from({ length: FINAL_QUESTIONS }, () => ok(0.1))]);
    const p = placing(t);
    expect(p.place).toBe(1);
    expect(p.finalist).toBe(true);
  });
});

describe('読み込み直し', () => {
  const t = startTournament('unit', 31, {});

  it('問題が出ているあいだに読み込み直したら、その問題は時間切れ（0点）にする', () => {
    const asked = { ...t, player: [ok(3), ok(4)], asking: 2 };
    const r = afterReload(asked);
    expect(r.player).toHaveLength(3);
    expect(r.player[2]).toEqual({ correct: false, elapsed: limitOf(questionOf(t.questions[2])), timedOut: true });
    expect(r.asking).toBeUndefined();
  });

  it('答えたあと（次の問題が出る前）に読み込み直したなら、何も変えない', () => {
    const answered = { ...t, player: [ok(3), ok(4)] };
    expect(afterReload(answered)).toEqual(answered);
  });

  it('出ていた問題をもう答えていたら、何も足さない', () => {
    const r = afterReload({ ...t, player: [ok(3), ok(4), ok(5)], asking: 2 });
    expect(r.player).toHaveLength(3);
    expect(r.asking).toBeUndefined();
  });
});

describe('挑戦料', () => {
  it('上の組ほど高い', () => {
    const used = { ...newArena(), trialUsed: true };
    expect(entryFee(used, 'integration')).toBeGreaterThan(entryFee(used, 'unit'));
    expect(entryFee(used, 'system')).toBeGreaterThan(entryFee(used, 'integration'));
  });

  it('最初の1回はお試しで無料', () => {
    expect(entryFee(newArena(), 'unit')).toBe(0);
    expect(entryFee({ ...newArena(), trialUsed: true }, 'unit')).toBe(LEAGUES.unit.fee);
  });

  it('賞金が足りなければ挑めない', () => {
    const rec = { ...newArena(), trialUsed: true };
    expect(canEnter(rec, LEAGUES.unit.fee - 1)).toBe(false);
    expect(canEnter(rec, LEAGUES.unit.fee)).toBe(true);
  });

  // 29回目のプレイテスト：結果の画面から挑むと、払ったのに入場が出なかった（入口の画面にいるときだけ入場を出していた）
  it('ゴーストを待つあいだに画面を移っていなければ、どの画面から挑んでも入場を出す', () => {
    expect(entranceAfterWait('arena', 'arena')).toBe(true);
    expect(entranceAfterWait('arena-result', 'arena-result')).toBe(true);
    // 待つあいだにギルドや入口へ移っていたら出さない（入口では「大会の続きから」になる）
    expect(entranceAfterWait('arena-result', 'guild')).toBe(false);
    expect(entranceAfterWait('arena-result', 'arena')).toBe(false);
    expect(entranceAfterWait('arena', 'guild')).toBe(false);
  });
});

describe('結果の画面と共有の正解の数', () => {
  // 29回目のプレイテスト：「予選 786点 ・ 14/14問正解」が予選だけの正解の数に読めた（5人）
  it('予選と決勝を合わせた数だと分かるように、全部の問題の数から書く', () => {
    const t = startTournament('unit', 3, {});
    expect(correctSummary(played(t, [...Array.from({ length: PRELIM_QUESTIONS }, () => ok()), ...Array.from({ length: FINAL_QUESTIONS }, (_, i) => (i ? ok() : ng()))]))).toBe('全14問中13問正解');
    expect(correctSummary(played(t, Array.from({ length: PRELIM_QUESTIONS }, (_, i) => (i < 6 ? ok() : ng()))))).toBe('全8問中6問正解');
  });
});

/** 決まった順位で大会を終えた形を作る（席の答えはそのまま、自分の答えで順位を作る） */
function finish(rec: ArenaRecord, league: ArenaRecord['league'], how: 'win' | 'second' | 'out' | 'perfect', seed = 5) {
  const t0 = startTournament(league, seed, {});
  let marks: Mark[];
  if (how === 'win' || how === 'perfect') marks = Array.from({ length: PRELIM_QUESTIONS + FINAL_QUESTIONS }, () => ok(0.1));
  else if (how === 'out') marks = Array.from({ length: PRELIM_QUESTIONS }, () => ng());
  else marks = [...Array.from({ length: PRELIM_QUESTIONS }, () => ok(0.1)), ...Array.from({ length: FINAL_QUESTIONS }, () => ng())];
  return settle(rec, played(t0, marks));
}

// 33回目のプレイテスト：点・正解の数・時間が全部同じで、最速の札と実況は自分なのに、順位は2位と出た
describe('同点の並べ方', () => {
  it('点・正解の数・時間が全部同じなら、自分を先に並べる（最速の決め方とそろえる）', () => {
    const row = (id: string) => ({ id, points: 122, correct: 1, time: 3.2, marks: [] });
    expect([row('npc_rin'), row(PLAYER)].sort(rowOrder).map(r => r.id)).toEqual([PLAYER, 'npc_rin']);
    expect([row(PLAYER), row('npc_rin')].sort(rowOrder).map(r => r.id)).toEqual([PLAYER, 'npc_rin']);
    // 時間が短いほうが上なのは変わらない
    expect([{ ...row(PLAYER), time: 3.3 }, row('npc_rin')].sort(rowOrder).map(r => r.id)).toEqual(['npc_rin', PLAYER]);
  });
});

describe('組の上がり下がり', () => {
  it('優勝したら1つ上の組へ', () => {
    const r = finish({ ...newArena(), league: 'unit' }, 'unit', 'win');
    expect(r.record.league).toBe('integration');
    expect(r.promoted).toBe('integration');
  });

  it('総合組で優勝しても、それより上は無い', () => {
    const r = finish({ ...newArena(), league: 'system' }, 'system', 'win');
    expect(r.record.league).toBe('system');
    expect(r.promoted).toBeUndefined();
  });

  it('2回続けて予選で落ちたら1つ下の組へ（その組で3回目の大会から数える）', () => {
    const a = finish({ ...newArena(), league: 'integration', leagueEntries: 2 }, 'integration', 'out');
    expect(a.record.league).toBe('integration');
    const b = finish(a.record, 'integration', 'out', 6);
    expect(b.record.league).toBe('unit');
    expect(b.demoted).toBe('unit');
  });

  // 31回目のプレイテスト：単体組で優勝して結合組に上がり、2回続けて予選落ちしてすぐ単体組へ下がった（挑戦料100G×2が数分で消えた）
  it('上がったばかりの組では、最初の2回の大会の予選落ちは数えない', () => {
    const up = finish({ ...newArena(), league: 'unit' }, 'unit', 'win').record;
    expect(up.league).toBe('integration');
    expect(up.leagueEntries).toBe(0);
    const a = finish(up, 'integration', 'out');
    const b = finish(a.record, 'integration', 'out', 6);
    expect(b.record.league).toBe('integration');
    expect(b.demoted).toBeUndefined();
    expect(b.record.leagueEntries).toBe(2);
    // 3回目からは数える
    const c = finish(b.record, 'integration', 'out', 7);
    const d = finish(c.record, 'integration', 'out', 8);
    expect(d.demoted).toBe('unit');
    expect(d.record.leagueEntries).toBe(0);
  });

  // 32回目のプレイテスト：猶予が画面に出ず、あと何回で下がるかも分からなかった
  it('入口に出す降格の知らせ：猶予の残りと、次に落ちると下がること', () => {
    const r = { ...newArena(), league: 'integration' as const };
    expect(demoteNote({ ...r, leagueEntries: 0 })).toMatch(/最初の2回/);
    expect(demoteNote({ ...r, leagueEntries: 1 })).toMatch(/あと1回/);
    expect(demoteNote({ ...r, leagueEntries: 2, outs: 0 })).toBeNull();
    expect(demoteNote({ ...r, leagueEntries: 3, outs: 1 })).toMatch(/単体組/);
    // 単体組はそれより下が無いので言わない
    expect(demoteNote({ ...newArena(), outs: 1, leagueEntries: 5 })).toBeNull();
    expect(demoteNote(newArena())).toBeNull();
  });

  it('単体組より下には下がらない', () => {
    const a = finish(newArena(), 'unit', 'out');
    const b = finish(a.record, 'unit', 'out', 6);
    expect(b.record.league).toBe('unit');
    expect(b.demoted).toBeUndefined();
  });

  it('いちばん上まで行った組を覚える', () => {
    const r = finish({ ...newArena(), league: 'integration', best: 'integration' }, 'integration', 'win');
    expect(r.record.best).toBe('system');
  });
});

describe('同点', () => {
  it('同じ点の人がいるときだけ、同点の決め方を出す（いつも出していて、説明が多すぎた）', () => {
    expect(hasTie([{ points: 452 }, { points: 452 }, { points: 300 }])).toBe(true);
    expect(hasTie([{ points: 452 }, { points: 451 }, { points: 300 }])).toBe(false);
  });
});

describe('戦績', () => {
  it('出た回数・優勝・連覇・最高点を数える', () => {
    let rec = newArena();
    rec = finish(rec, 'unit', 'win').record;
    rec = finish({ ...rec, league: 'unit' }, 'unit', 'win', 9).record;
    expect(rec.entries).toBe(2);
    expect(rec.wins).toBe(2);
    expect(rec.streak).toBe(2);
    expect(rec.bestStreak).toBe(2);
    expect(rec.bestFinal).toBeGreaterThan(0);
    rec = finish(rec, 'integration', 'out').record;
    expect(rec.streak).toBe(0);
    expect(rec.bestStreak).toBe(2);
  });

  // 30回目のプレイテスト：結合組で優勝し、次に総合組で初めて優勝しただけで「2連覇！」と出た。連覇は同じ王座を守ったときの言葉
  it('連覇は同じ組で続けて優勝したときだけ数え、組が変わったら1から数える', () => {
    let rec = finish(newArena(), 'unit', 'win').record;
    expect(rec.streak).toBe(1);
    rec = finish(rec, 'integration', 'win').record;
    expect(rec.streak).toBe(1);
    rec = finish(rec, 'system', 'win').record;
    expect(rec.streak).toBe(1);
    rec = finish(rec, 'system', 'win', 9).record;
    expect(rec.streak).toBe(2);
    expect(rec.bestStreak).toBe(2);
    // 読み込み直しても、どの組の連覇かを覚えている
    expect(arenaOf({ arena: JSON.parse(JSON.stringify(rec)) }).streakLeague).toBe('system');
  });

  it('最高点は決勝の点で数える（予選＋決勝の合計だと、結果の画面と共有の「決勝の点」と食い違った。27回目）', () => {
    const t = played(startTournament('unit', 5, {}), Array.from({ length: PRELIM_QUESTIONS + FINAL_QUESTIONS }, () => ok(0.1)));
    const final = roundRows(t, 'final').find(x => x.id === PLAYER)!.points;
    const r = settle(newArena(), t);
    expect(r.record.bestFinal).toBe(final);
    // 予選で落ちた大会は、決勝の最高点を変えない
    expect(finish(r.record, 'integration', 'out').record.bestFinal).toBe(final);
  });

  it('お試しを使ったことを覚える', () => {
    expect(finish(newArena(), 'unit', 'out').record.trialUsed).toBe(true);
  });

  it('分野ごとに正解した数を数える', () => {
    const t = played(startTournament('unit', 5, {}), Array.from({ length: PRELIM_QUESTIONS + FINAL_QUESTIONS }, () => ok(0.1)));
    const rec = settle(newArena(), t).record;
    const total = Object.values(rec.genre).reduce((a, b) => a + (b ?? 0), 0);
    const shelved = t.questions.filter(id => { const q = questionOf(id); return q.genre === 'terms' && !!q.shelf; }).length;
    expect(total).toBe(PRELIM_QUESTIONS + FINAL_QUESTIONS + shelved);
  });

  // 50回目のプレイテスト：CT-AI の用語の問題（term-ai-*）を15問以上正解しても「AIの賢者」が 0/20 のままだった。
  // 問題の画面には分野が出ないので、プレイヤーには AI の問題に見える
  it('書庫の用語の問題は、言の葉とその棚の分野の両方に数える', () => {
    const t0 = startTournament('unit', 5, {});
    const id = ALL_QUESTIONS.find(q => q.genre === 'terms' && q.shelf === 'ai')!.id;
    const t = played({ ...t0, questions: [id, ...t0.questions.slice(1)] }, Array.from({ length: PRELIM_QUESTIONS }, (_, i) => (i ? ng() : ok(0.1))));
    const rec = settle(newArena(), t).record;
    expect(rec.genre.terms).toBe(1);
    expect(rec.genre.ai).toBe(1);
  });

  it('答えた速さを、制限時間に対する割合で答え方ごとに残す（本物の転生者のゴーストに使う）', () => {
    const t = played(startTournament('unit', 5, {}), Array.from({ length: PRELIM_QUESTIONS }, () => ng(4)));
    const pace = recordPace({}, t);
    const n = Object.values(pace).reduce((a, b) => a + (b?.n ?? 0), 0);
    expect(n).toBe(PRELIM_QUESTIONS);
    const sum = Object.values(pace).reduce((a, b) => a + (b?.sum ?? 0), 0);
    const want = t.player.reduce((a, m, i) => a + m.elapsed / limitOf(questionOf(t.questions[i])), 0);
    expect(sum).toBeCloseTo(want, 2);
    expect(settle(newArena(), t).record.pace).toEqual(pace);
  });

  it('前の形の秒数（times）は割合として読まず、割合の合計が数を超える値は捨てる', () => {
    const rec = arenaOf({ arena: { times: { choice: { n: 3, sum: 30 } }, pace: { ox: { n: 2, sum: 0.5 }, choice: { n: 2, sum: 5 } } } });
    expect(rec.pace).toEqual({ ox: { n: 2, sum: 0.5 } });
    expect('times' in rec).toBe(false);
  });
});

describe('称号', () => {
  it('47個あり、名前がかぶらない', () => {
    expect(TITLE_IDS).toHaveLength(47);
    expect(new Set(TITLE_IDS.map(id => TITLES[id].name)).size).toBe(47);
  });

  it('SSランクの称号：SS級テストオラクル（虹・隠し）。名前で SS と分かる。大会では取れない', () => {
    expect(TITLES['ss-oracle']).toMatchObject({ name: 'SS級テストオラクル', tier: 'rainbow', group: 'hidden', hidden: true });
    expect(finish(newArena(), 'unit', 'win').earned).not.toEqual(expect.arrayContaining(['ss-oracle']));
  });

  it('迷宮の称号：誓約の覇者（金）と、隠しの五十階の覇者（虹）。大会では取れない', () => {
    expect(TITLES['vow-master']).toMatchObject({ name: '誓約の覇者', tier: 'gold', group: 'delve' });
    // 奈落の大迷宮は10階の迷宮を踏破しないと開かないので、隠しの称号（2026-12-13、ユーザー）
    expect(TITLES['abyss-king']).toMatchObject({ name: '五十階の覇者', tier: 'rainbow', group: 'hidden', hidden: true });
    expect(finish(newArena(), 'unit', 'win').earned).not.toEqual(expect.arrayContaining(['vow-master']));
  });

  it('迷宮で取った称号は、闘技場をまだ開いていなくても記録に入り、あとで名乗れる', () => {
    const got = grantTitles({}, ['abyss-king']);
    expect(got.got).toEqual(['abyss-king']);
    expect(arenaOf(got.save).titles).toEqual(['abyss-king']);
    expect(wearable(arenaOf(got.save), 'abyss-king')).toBe(true);
  });

  it('もう持っている称号は、もう一度は知らせない', () => {
    const once = grantTitles({}, ['vow-master']).save;
    const twice = grantTitles(once, ['vow-master']);
    expect(twice.got).toEqual([]);
    expect(arenaOf(twice.save).titles).toEqual(['vow-master']);
  });

  it('隠しの称号は8つ（大会の5つ、SSランクの試験の1つ、奈落の大迷宮の2つ）', () => {
    expect(TITLE_IDS.filter(id => TITLES[id].hidden)).toHaveLength(8);
  });

  it('組×順位：単体組で優勝すると、精鋭・双璧・覇者とファーストリリース（双璧は2位以内。優勝で組が上がると、もう取れなくなるため）', () => {
    const r = finish(newArena(), 'unit', 'win');
    expect(r.earned).toEqual(expect.arrayContaining(['unit-final', 'unit-second', 'unit-win', 'first-win']));
  });

  it('準優勝なら双璧', () => {
    // 決勝で自分が2位になる大会を探して確かめる
    let found = false;
    for (let seed = 1; seed < 200 && !found; seed++) {
      const t0 = startTournament('unit', seed, {});
      for (const k of [1, 2, 3, 4, 5]) {
        const t = played(t0, [...Array.from({ length: PRELIM_QUESTIONS }, () => ok(0.1)), ...Array.from({ length: FINAL_QUESTIONS }, (_, i) => (i < k ? ok(3) : ng()))]);
        if (placing(t).place !== 2) continue;
        const r = settle(newArena(), t);
        expect(r.earned).toEqual(expect.arrayContaining(['unit-second', 'unit-final']));
        expect(r.earned).not.toContain('unit-win');
        found = true;
        break;
      }
    }
    expect(found).toBe(true);
  });

  it('全問正解で優勝するとオールグリーン', () => {
    expect(finish(newArena(), 'unit', 'perfect').earned).toContain('perfect');
  });

  it('一度取った称号はもう一度は数えない', () => {
    const a = finish(newArena(), 'unit', 'win');
    const b = finish({ ...a.record, league: 'unit' }, 'unit', 'win', 9);
    expect(b.earned).not.toContain('unit-win');
    expect(b.record.titles.filter(id => id === 'unit-win')).toHaveLength(1);
  });

  it('3回続けて優勝すると安定稼働', () => {
    let rec = newArena();
    let earned: string[] = [];
    for (const seed of [1, 2, 3]) {
      const r = finish({ ...rec, league: 'unit' }, 'unit', 'win', seed);
      rec = r.record;
      earned = [...earned, ...r.earned];
    }
    expect(earned).toContain('streak3');
  });

  it('総合組で優勝すると最終防衛線を名乗れ、総合組で優勝を逃すと外れる', () => {
    const a = finish({ ...newArena(), league: 'system' }, 'system', 'win');
    expect(a.record.champion).toBe(true);
    expect(a.record.titles).toContain('guardian');
    const b = finish({ ...a.record, wearing: 'guardian' }, 'system', 'out');
    expect(b.record.champion).toBe(false);
    expect(b.record.titles).not.toContain('guardian');
    expect(b.lostChampion).toBe(true);
    // 名乗っていたら、持っているいちばん珍しい称号に名乗り直す（「なし」に戻すと、席に何も出なくなるため）
    expect(b.record.wearing).toBe('system-win');
  });

  // 32回目のプレイテスト：負けると【最終防衛線】が黙って外れ、名乗りが替わっていた
  it('最終防衛線を名乗っていて外れたら、何に名乗り直したかを返す', () => {
    const a = finish({ ...newArena(), league: 'system' }, 'system', 'win');
    expect(finish({ ...a.record, wearing: 'guardian' }, 'system', 'out').rewore).toBe('system-win');
    expect(finish({ ...a.record, wearing: 'first-win' }, 'system', 'out').rewore).toBeUndefined();
  });

  it('最終防衛線を持ったまま総合組で優勝したら「防衛」とわかる（共有に防衛・連覇が出なかった。27回目）', () => {
    const a = finish({ ...newArena(), league: 'system' }, 'system', 'win');
    expect(a.defended).toBeUndefined();
    const b = finish(a.record, 'system', 'win', 9);
    expect(b.defended).toBe(true);
    expect(b.record.streak).toBe(2);
    // 取り返した（外れたあとにまた優勝した）ときは防衛ではない
    const c = finish(finish(b.record, 'system', 'out').record, 'system', 'win', 11);
    expect(c.defended).toBeUndefined();
  });

  it('最終防衛線を名乗っていなければ、外れても名乗る称号は変えない', () => {
    const a = finish({ ...newArena(), league: 'system' }, 'system', 'win');
    const b = finish({ ...a.record, wearing: 'first-win' }, 'system', 'out');
    expect(b.record.wearing).toBe('first-win');
  });

  it('予選を4位（決勝の境目）で通って優勝すると境界値突破', () => {
    // 自分の点がちょうど4位になる大会を探して確かめる
    let found = false;
    for (let seed = 1; seed < 200 && !found; seed++) {
      const t0 = startTournament('unit', seed, {});
      for (const sec of [2, 4, 6, 8, 10, 12, 14]) {
        const prelim = Array.from({ length: PRELIM_QUESTIONS }, (_, i) => (i < 5 ? ok(sec) : ng()));
        const t = played(t0, prelim);
        if (roundRows(t, 'prelim').findIndex(r => r.id === PLAYER) !== 3) continue;
        const r = settle(newArena(), played(t0, [...prelim, ...Array.from({ length: FINAL_QUESTIONS }, () => ok(0.1))]));
        expect(r.earned).toContain('boundary');
        found = true;
        break;
      }
    }
    expect(found).toBe(true);
  });

  it('予選の最初の3問をまちがえてから優勝するとディザスタリカバリ', () => {
    let found = false;
    for (let seed = 1; seed < 100 && !found; seed++) {
      const marks = [ng(), ng(), ng(), ...Array.from({ length: PRELIM_QUESTIONS - 3 + FINAL_QUESTIONS }, () => ok(0.1))];
      const t = played(startTournament('unit', seed, {}), marks);
      if (placing(t).place !== 1) continue;
      expect(settle(newArena(), t).earned).toContain('dr');
      found = true;
    }
    expect(found).toBe(true);
  });

  it('準優勝が5回で無冠の帝王', () => {
    expect(TITLES.mukan.check({ ...newArena(), runnerUps: 5 }, null)).toBe(true);
    expect(TITLES.mukan.check({ ...newArena(), runnerUps: 4 }, null)).toBe(false);
  });

  it('大会に出た回数で定期実行・デーモン・不滅のデーモン', () => {
    expect(TITLES['entries10'].check({ ...newArena(), entries: 10 }, null)).toBe(true);
    expect(TITLES['entries50'].check({ ...newArena(), entries: 49 }, null)).toBe(false);
    expect(TITLES['entries100'].check({ ...newArena(), entries: 100 }, null)).toBe(true);
  });

  it('分野の問題に合わせて20問正解で〇〇の賢者', () => {
    expect(TITLES['sage-ai'].check({ ...newArena(), genre: { ai: 20 } }, null)).toBe(true);
    expect(TITLES['sage-ai'].check({ ...newArena(), genre: { ai: 19 } }, null)).toBe(false);
    expect(TITLES['sage-terms'].name).toBe('言の葉の賢者');
  });

  it('ルートコーズ10体の一人一人に順位で上回ると、根本原因を断つ者', () => {
    expect(TITLES['root-all'].check({ ...newArena(), beaten: [...ROOT_IDS] }, null)).toBe(true);
    expect(TITLES['root-all'].check({ ...newArena(), beaten: ROOT_IDS.slice(1) }, null)).toBe(false);
  });

  it('同じ大会でルートコーズより上の順位なら、そのルートコーズに勝ったことになる', () => {
    const t = played(startTournament('system', 3, {}), Array.from({ length: PRELIM_QUESTIONS + FINAL_QUESTIONS }, () => ok(0.1)));
    const roots = t.seats.filter(s => ROOT_IDS.includes(s));
    const rec = settle({ ...newArena(), league: 'system' }, t).record;
    expect(rec.beaten).toEqual(expect.arrayContaining(roots));
  });

  it('称号の名前は QA の言葉で、条件と意味が合う（5連覇は高可用性。ファイブナインは稼働率99.999%の意味なので使わない）', () => {
    expect(titleOf('streak3').name).toBe('安定稼働');
    expect(titleOf('streak5').name).toBe('高可用性');
    expect(titleOf('streak10').name).toBe('ゼロダウンタイム');
    expect(titleOf('boundary').name).toBe('境界値突破');
    expect(titleOf('system-win').name).toBe('総合組の覇者');
    expect(titleOf('integration-final').name).toBe('結合組の精鋭');
    expect(titleOf('root-all').name).toBe('根本原因を断つ者');
  });

  it('数を積み上げる称号は、いまの数と要る数が分かる', () => {
    // 連覇は、いま続けて優勝している数で数える
    const r = { ...newArena(), entries: 7, fastest: 12, beaten: ROOT_IDS.slice(0, 4), genre: { ai: 5 }, runnerUps: 2, streak: 2, bestStreak: 3 };
    expect(TITLES.entries10.progress!(r)).toEqual([7, 10]);
    expect(TITLES['shift-left'].progress!(r)).toEqual([12, 30]);
    expect(TITLES['root-all'].progress!(r)).toEqual([4, 10]);
    expect(TITLES['sage-ai'].progress!(r)).toEqual([5, 20]);
    expect(TITLES.streak5.progress!(r)).toEqual([2, 5]);
    // 隠しの称号は、取るまで条件を伏せるので進み具合も出さない
    expect(TITLES.mukan.progress).toBeUndefined();
    // 1回の大会で決まる称号には進み具合が無い
    expect(TITLES.perfect.progress).toBeUndefined();
  });

  it('2位以内の称号は「双璧」（「次席」は2番目の意味で、優勝でも取れる条件と合わなかった）', () => {
    expect(titleOf('unit-second').name).toBe('単体組の双璧');
    expect(titleOf('system-second').name).toBe('総合組の双璧');
  });

  it('同じ大会で同じ組の称号がいくつも取れたら、いちばん上の1つだけを知らせる（下の称号も持ち物には入る）', () => {
    expect(notable(['unit-final', 'unit-second', 'unit-win', 'first-win'])).toEqual(['unit-win', 'first-win']);
    expect(notable(['unit-final', 'unit-second'])).toEqual(['unit-second']);
    expect(notable(['integration-final', 'perfect'])).toEqual(['integration-final', 'perfect']);
  });

  it('共有の絵に載せる称号は、珍しい札（虹 → 金 → 銀 → 銅）から並べる', () => {
    expect(showcase(['unit-win', 'first-win', 'perfect', 'shinsoku'])).toEqual(['shinsoku', 'perfect', 'unit-win', 'first-win']);
    expect(showcase(['system-win', 'guardian', 'system-final'])).toEqual(['guardian', 'system-win', 'system-final']);
  });

  it('名乗れるのは持っている称号だけ', () => {
    expect(wearable({ ...newArena(), titles: ['unit-win'] }, 'unit-win')).toBe(true);
    expect(wearable({ ...newArena(), titles: ['unit-win'] }, 'perfect')).toBe(false);
  });
});

// 2026-12-13、ユーザー：闘技場の称号を11個足した
describe('足した称号', () => {
  const allOk = () => Array.from({ length: PRELIM_QUESTIONS + FINAL_QUESTIONS }, () => ok(0.1));

  it('名前・札の格・見出し・隠しかどうか', () => {
    expect(TITLES['full-coverage']).toMatchObject({ name: 'フルカバレッジ', tier: 'rainbow', group: 'sage' });
    expect(TITLES.e2e).toMatchObject({ name: 'エンドツーエンド', tier: 'gold', group: 'feat' });
    expect(TITLES.wins10).toMatchObject({ name: 'メジャーリリース', tier: 'silver', group: 'feat' });
    expect(TITLES.wins30).toMatchObject({ name: 'ロングタームサポート', tier: 'gold', group: 'feat' });
    expect(TITLES['field-test']).toMatchObject({ name: 'フィールドテスト', tier: 'silver', group: 'feat' });
    expect(TITLES['roll-forward']).toMatchObject({ name: 'ロールフォワード', tier: 'silver', group: 'feat' });
    expect(TITLES['last-commit']).toMatchObject({ name: 'ラストコミット', tier: 'gold', group: 'feat' });
    expect(TITLES.explorer).toMatchObject({ name: '探索的テスト', tier: 'bronze', group: 'delve' });
    // 奈落の大迷宮は10階の迷宮を踏破しないと開かないので、五十階の覇者と同じく隠し
    expect(TITLES['stress-test']).toMatchObject({ name: 'ストレステスト', tier: 'gold', group: 'hidden', hidden: true });
    expect(TITLES['bug-hunter']).toMatchObject({ name: 'バグハンター', tier: 'silver', group: 'hidden', hidden: true });
    expect(TITLES['all-red']).toMatchObject({ name: 'オールレッド', tier: 'bronze', group: 'hidden', hidden: true });
  });

  it('9分野の賢者の数がそろうとフルカバレッジ。進み具合は届いた分野の数', () => {
    const genre = Object.fromEntries(['basic', 'mgmt', 'design', 'tech', 'auto', 'agile', 'ai', 'domain', 'terms'].map(g => [g, SAGE_NEED]));
    expect(TITLES['full-coverage'].check({ ...newArena(), genre }, null)).toBe(true);
    expect(TITLES['full-coverage'].check({ ...newArena(), genre: { ...genre, terms: SAGE_NEED - 1 } }, null)).toBe(false);
    expect(TITLES['full-coverage'].progress!({ ...newArena(), genre: { ai: SAGE_NEED, mgmt: 25, basic: 3 } })).toEqual([2, 9]);
    // 9つめの賢者と同じ大会で取れる（持っている賢者の称号ではなく、正解した数で決める）
    const r = settle({ ...newArena(), genre: Object.fromEntries(Object.keys(genre).map(g => [g, 100])) }, played(startTournament('unit', 5, {}), allOk()));
    expect(r.earned).toEqual(expect.arrayContaining(['sage-ai', 'full-coverage']));
  });

  it('予選を1位で通って優勝するとエンドツーエンド。予選4位からの優勝では取れない', () => {
    const t = played(startTournament('unit', 5, {}), allOk());
    expect(placing(t)).toMatchObject({ place: 1, prelimPlace: 1 });
    expect(settle(newArena(), t).earned).toContain('e2e');
    const base = { league: 'unit', finalist: true, perfect: false, earlyMiss: false, allFastest: false, lastCommit: false, soleCorrect: false, comeback: false, allMiss: false } as const;
    expect(TITLES.e2e.check(newArena(), { ...base, place: 1, prelimPlace: 4 })).toBe(false);
    expect(TITLES.e2e.check(newArena(), { ...base, place: 2, prelimPlace: 1 })).toBe(false);
  });

  it('優勝10回でメジャーリリース、30回でロングタームサポート', () => {
    expect(TITLES.wins10.check({ ...newArena(), wins: 10 }, null)).toBe(true);
    expect(TITLES.wins10.check({ ...newArena(), wins: 9 }, null)).toBe(false);
    expect(TITLES.wins30.check({ ...newArena(), wins: 30 }, null)).toBe(true);
    expect(TITLES.wins30.progress!({ ...newArena(), wins: 12 })).toEqual([12, 30]);
  });

  it('本物の転生者に合わせて10人勝つとフィールドテスト', () => {
    expect(TITLES['field-test'].check({ ...newArena(), ghostWins: 10 }, null)).toBe(true);
    expect(TITLES['field-test'].check({ ...newArena(), ghostWins: 9 }, null)).toBe(false);
    expect(TITLES['field-test'].progress!({ ...newArena(), ghostWins: 4 })).toEqual([4, 10]);
  });

  it('組が下がったあと、優勝して上の組へ戻るとロールフォワード。はじめて上がるときは取れない', () => {
    const back = finish({ ...newArena(), league: 'integration', best: 'system' }, 'integration', 'win');
    expect(back.earned).toContain('roll-forward');
    const first = finish({ ...newArena(), league: 'integration', best: 'integration' }, 'integration', 'win');
    expect(first.earned).not.toContain('roll-forward');
    // 下がった組で優勝を逃しても取れない
    expect(finish({ ...newArena(), league: 'integration', best: 'system' }, 'integration', 'out').earned).not.toContain('roll-forward');
  });

  it('決勝の最後の問題で単独のトップを奪って優勝するとラストコミット。ずっとトップのままの優勝では取れない', () => {
    let found = false;
    for (let seed = 1; seed < 200 && !found; seed++) {
      const t0 = startTournament('unit', seed, {});
      for (const sec of [6, 8, 10, 12, 14]) {
        const marks = [...Array.from({ length: PRELIM_QUESTIONS }, () => ok(0.1)), ...Array.from({ length: FINAL_QUESTIONS }, (_, i) => (i < FINAL_QUESTIONS - 1 ? (i < 2 ? ng() : ok(sec)) : ok(0.1)))];
        const t = played(t0, marks);
        const before = roundRows(t, 'final', FINAL_QUESTIONS - 1);
        const after = roundRows(t, 'final');
        if (before[0].id === PLAYER || after[0].id !== PLAYER || after[0].points === after[1].points) continue;
        expect(settle(newArena(), t).earned).toContain('last-commit');
        found = true;
        break;
      }
    }
    expect(found).toBe(true);
    expect(settle(newArena(), played(startTournament('unit', 5, {}), allOk())).earned).not.toContain('last-commit');
  });

  it('ほかの全員がまちがえた問題に、ただ一人正解するとバグハンター（決勝は決勝に残った4人で見る）', () => {
    const sole = (t: Tournament) => t.player.some((m, i) => {
      if (!m.correct) return false;
      const seats = i < PRELIM_QUESTIONS ? t.seats : finalists(t);
      return seats.every(s => s === PLAYER || !markOf(t, s, i)?.correct);
    });
    const seen = new Set<boolean>();
    for (let seed = 1; seed < 120 && seen.size < 2; seed++) {
      const t = played(startTournament('system', seed, {}), allOk());
      const want = sole(t);
      expect(settle({ ...newArena(), league: 'system' }, t).earned.includes('bug-hunter'), `seed ${seed}`).toBe(want);
      seen.add(want);
    }
    expect(seen.size).toBe(2);
  });

  it('予選の問題を全部まちがえるとオールレッド。1問でも正解したら取れない', () => {
    expect(finish(newArena(), 'unit', 'out').earned).toContain('all-red');
    const one = played(startTournament('unit', 5, {}), [ok(3), ...Array.from({ length: PRELIM_QUESTIONS - 1 }, () => ng())]);
    expect(settle(newArena(), one).earned).not.toContain('all-red');
    // 時間切れもまちがいに数える
    const timedOut = played(startTournament('unit', 5, {}), Array.from({ length: PRELIM_QUESTIONS }, () => ({ correct: false, elapsed: 20, timedOut: true })));
    expect(settle(newArena(), timedOut).earned).toContain('all-red');
  });
});

describe('記録の読み込み', () => {
  it('記録が無ければ、はじめの値', () => {
    expect(arenaOf({})).toEqual(newArena());
  });

  it('おかしな値は、はじめの値に直す', () => {
    const r = arenaOf({ arena: { league: 'nope', entries: -3, titles: ['unit-win', 'unknown', 5], wearing: 'perfect', genre: { ai: 'x', mgmt: 4 } } });
    expect(r.league).toBe('unit');
    expect(r.entries).toBe(0);
    expect(r.titles).toEqual(['unit-win']);
    // 持っていない称号は名乗れない
    expect(r.wearing).toBeNull();
    expect(r.genre).toEqual({ mgmt: 4 });
  });

  it('制限時間は、闘技場の戦い（昇格試験と同じ出し方）で画面に出る制限時間と同じ', () => {
    for (const q of ALL_QUESTIONS.filter((_, i) => i % 97 === 0)) {
      const b = createBattle([q], { ...DEFAULT_CONFIG, exam: { questions: 1, pass: 0 } }, seededRng(1), { keepOrder: true });
      expect(limitOf(q)).toBe(b.current.timeLimit);
    }
  });
});

describe('本物の転生者のゴースト', () => {
  const stats = (a: number, c: number) => Object.fromEntries(['basic', 'mgmt', 'design', 'tech', 'auto', 'agile', 'ai', 'domain', 'terms'].map(g => [g, [a, c]])) as GhostData['stats'];
  const ghost = (name: string, known: GhostData['known'], over: Partial<GhostData> = {}): GhostData =>
    ({ name, rank: 'S', wearing: 'first-win', known, stats: stats(100, 70), pace: { choice: [20, 6], ox: [10, 2] }, ...over });
  const base = () => startTournament('system', 99, {});
  const all = (k: 1 | 0 | null) => Array.from({ length: PRELIM_QUESTIONS + FINAL_QUESTIONS }, () => k);

  it('ゴーストは4席まで。NPC の席と入れかえ、ルートコーズの席は後に回す', () => {
    const t = seatGhosts(base(), ['a', 'b', 'c', 'd', 'e'].map(n => ghost(n, all(1))));
    const ghosts = t.seats.filter(s => s.startsWith('ghost-'));
    expect(GHOST_SEATS).toBe(4);
    expect(ghosts).toHaveLength(4);
    expect(t.seats).toHaveLength(SEATS);
    expect(t.seats).toContain(PLAYER);
    const before = base().seats.filter(s => s !== PLAYER);
    const kept = t.seats.filter(s => s !== PLAYER && !s.startsWith('ghost-'));
    // 入れかえたのは、名簿の転生者から（足りなければルートコーズ）
    const npcBefore = before.filter(s => contestant(s).kind === 'npc').length;
    expect(kept.filter(s => contestant(s).kind === 'root').length).toBe(before.filter(s => contestant(s).kind === 'root').length - Math.max(0, 4 - npcBefore));
  });
  // 31回目のプレイテスト：自分と同じ名前のゴースト（テスト太郎）が座り、実況の「テスト太郎がトップ！」が自分のことか分からなかった
  it('自分と同じ名前のゴーストは座らせない', () => {
    const t = seatGhosts(base(), [ghost('テスト太郎', all(1)), ghost('品質の門番', all(1))], 'テスト太郎');
    const names = t.seats.filter(s => s.startsWith('ghost-')).map(s => contestant(s).name);
    expect(names).toEqual(['品質の門番']);
  });
  it('ゴーストがいなければ、席はそのまま', () => {
    expect(seatGhosts(base(), [])).toEqual(base());
  });
  it('ゴーストの席は、名前・ランク・名乗っている称号を出し、短い呼び名は4文字まで（長ければ3文字と「…」）', () => {
    const t = seatGhosts(base(), [ghost('とても長い名前の転生者', all(1))]);
    const id = t.seats.find(s => s.startsWith('ghost-'))!;
    const c = contestant(id);
    expect(c).toMatchObject({ name: 'とても長い名前の転生者', kind: 'ghost', rank: 'S' });
    expect(c.wearing).toBe('first-win');
    expect(shortName(id)).toBe('とても…');
    const four = seatGhosts(startTournament('unit', 7, {}), [ghost('四文字だ', all(1))]);
    expect(shortName(four.seats.find(x => x.startsWith('ghost-'))!)).toBe('四文字だ');
    expect(shortName('npc_rin')).toBe(SHORT_NAMES.npc_rin);
  });
  // 32回目のプレイテスト：「リグレ」（リグレ職人）と「リグレ…」（ゴーストのリグレッション屋）が見分けられなかった
  it('同じ大会の席の短い呼び名は、見分けがつくようにゴーストの名前を長くする', () => {
    const t = seatGhosts(startTournament('integration', 3, {}), [ghost('リグレッション屋', all(1))]);
    const ids = [...new Set([...t.seats, 'npc_regre'])];
    const names = seatShortNames(ids);
    const g = ids.find(x => x.startsWith('ghost-'))!;
    expect(names.npc_regre).toBe('リグレ');
    expect(names[g]).toBe('リグレッ…');
    // 重ならなければ、いつもの呼び名のまま
    expect(seatShortNames(['npc_rin', g])).toEqual({ npc_rin: SHORT_NAMES.npc_rin, [g]: 'リグレ…' });
  });
  it('ルートコーズの短い呼び名は、名前の中の言葉にする（入場と席で呼び方が変わらない）', () => {
    for (const c of CONTESTANTS.filter(x => x.kind === 'root')) expect(c.name).toContain(SHORT_NAMES[c.id]);
  });
  it('答えたことのある問題は、最後の正誤のまま答える', () => {
    const right = seatGhosts(base(), [ghost('いつも正解', all(1))]);
    const wrong = seatGhosts(base(), [ghost('いつも誤答', all(0))]);
    const g = (t: Tournament) => t.seats.find(s => s.startsWith('ghost-'))!;
    for (let i = 0; i < PRELIM_QUESTIONS; i++) {
      expect(markOf(right, g(right), i)!.correct).toBe(true);
      expect(markOf(wrong, g(wrong), i)!.correct).toBe(false);
    }
  });
  it('答えたことの無い問題は、ジャンルの正答率で決める', () => {
    const q = ALL_QUESTIONS.find(x => formOf(x) === 'choice')!;
    const rate = (g: GhostData) => {
      let n = 0;
      for (let i = 0; i < 2000; i++) if (ghostAnswer(g, q, null, 20, seededRng(i)).correct) n++;
      return n / 2000;
    };
    expect(rate(ghost('x', [], { stats: stats(100, 80) }))).toBeCloseTo(0.8, 1);
    expect(rate(ghost('x', [], { stats: stats(100, 30) }))).toBeCloseTo(0.3, 1);
    // 正答率は 0.05〜0.95 に抑える
    expect(rate(ghost('x', [], { stats: stats(100, 100) }))).toBeCloseTo(0.95, 1);
  });
  it('答える速さは、その答え方の割合の平均で、0.10 より速くしない', () => {
    const q = ALL_QUESTIONS.find(x => formOf(x) === 'choice')!;
    const avg = (g: GhostData) => {
      let sum = 0, n = 0;
      for (let i = 0; i < 1000; i++) {
        const m = ghostAnswer(g, q, 1, 20, seededRng(i));
        sum += m.elapsed;
        n++;
      }
      return sum / n / 20;
    };
    expect(avg(ghost('x', [], { pace: { choice: [10, 3] } }))).toBeCloseTo(0.3, 1);
    expect(avg(ghost('x', [], { pace: { choice: [10, 0.1] } }))).toBeGreaterThanOrEqual(0.1);
    // 闘技場に出たことが無ければ、NPC の「ふつう」と同じ 0.45 のあたり
    expect(avg(ghost('x', [], { pace: {} }))).toBeCloseTo(0.45, 1);
  });
  it('読み込み直しても、ゴーストの答えは変わらない', () => {
    const t = seatGhosts(base(), [ghost('a', all(null))]);
    const again = JSON.parse(JSON.stringify(t)) as Tournament;
    seatGhosts(startTournament('system', 100, {}), [ghost('ほかの大会', all(0))]);
    const id = t.seats.find(s => s.startsWith('ghost-'))!;
    for (let i = 0; i < PRELIM_QUESTIONS; i++) expect(markOf(again, id, i)).toEqual(markOf(t, id, i));
    expect(contestant(id).name).toBe('a');
  });
  it('ゴーストの顔は名前で決まり、同じ人はどの大会でも同じ顔', () => {
    const face = (t: Tournament, name: string) => contestant(t.seats.find(s => s.startsWith('ghost-') && contestant(s).name === name)!).face;
    const a = seatGhosts(base(), [ghost('品質の門番', all(1)), ghost('カオス職人', all(1))]);
    const b = seatGhosts(startTournament('system', 5, {}), [ghost('ベテランQA', all(1)), ghost('品質の門番', all(1))]);
    expect(GHOST_FACES).toHaveLength(8);
    expect(GHOST_FACES).toContain(face(a, '品質の門番'));
    expect(face(b, '品質の門番')).toBe(face(a, '品質の門番'));
  });
  it('同じ大会のゴーストは、名前で決まる顔が重なっても、別の顔にする', () => {
    const names = ['ベテランQA', '探索テスト勢', '境界の番人', 'のんびり検証', 'テストの鬼', 'シフトレフト', 'リグレッション屋', 'ペアワイズ姫', '夜間バッチ', '品質の門番', 'モブ検証員', 'カオス職人'];
    for (let i = 0; i + 4 <= names.length; i++) {
      const faces = ghostFaces(names.slice(i, i + 4));
      expect(new Set(faces).size).toBe(4);
    }
    // 名前が同じでも、席が別なら別の顔
    expect(new Set(ghostFaces(['同名', '同名'])).size).toBe(2);
    // 1人なら、名前で決まる顔そのまま
    expect(ghostFaces(['品質の門番'])[0]).toBe(ghostFaces(['品質の門番', 'カオス職人'])[0]);
  });
  // 30回目のプレイテスト：総合組の同じ4人なのに、大会ごとに顔が入れ替わった（重なったときに席の順で次の顔へずらしていた。
  // 名前から番号を出す計算も偏っていて、12人のうち6人が同じ番号だった）
  it('同じ顔ぶれなら、席の順が変わっても一人一人の顔は変わらない', () => {
    const s = ['ベテランQA', '品質の門番', 'モブ検証員', 'カオス職人'];
    const byName = (names: string[]) => Object.fromEntries(names.map((n, i) => [n, ghostFaces(names)[i]]));
    const first = byName(s);
    for (const order of [[...s].reverse(), [s[2], s[0], s[3], s[1]], [s[1], s[3], s[0], s[2]]]) expect(byName(order)).toEqual(first);
  });
  it('名前で決まる顔は、8種類に均等にばらける（似た名前が多くても、どの顔も平均の7割〜13割）', () => {
    const names = Array.from({ length: 1600 }, (_, i) => [`テスト${i}`, `QA担当${i}号`, `探索の${String.fromCodePoint(0x3042 + (i % 80))}${i}`, `転生者${i * 7}`][i % 4]);
    const count = new Map<string, number>();
    for (const n of names) count.set(ghostFaces([n])[0], (count.get(ghostFaces([n])[0]) ?? 0) + 1);
    expect(count.size).toBe(8);
    for (const [, c] of count) expect(c).toBeGreaterThanOrEqual(200 * 0.7), expect(c).toBeLessThanOrEqual(200 * 1.3);
  });
  it('自分より下の順位になったゴーストの数を数える（共有で「本物の転生者に勝利」と言うため）', () => {
    const t = seatGhosts(base(), [ghost('いつも正解', all(1)), ghost('いつも誤答', all(0)), ghost('誤答2', all(0))]);
    // 自分は全問まちがい：誤答のゴーストとは同点で、時間の速い自分が上
    const lose = played(t, Array.from({ length: PRELIM_QUESTIONS }, () => ng(1)));
    expect(ghostsBeaten(lose)).toEqual({ seated: 3, beaten: 2 });
    // 自分が全問正解で優勝：3人とも下
    const win = played(t, Array.from({ length: PRELIM_QUESTIONS + FINAL_QUESTIONS }, () => ok(0.1)));
    expect(placing(win).place).toBe(1);
    expect(ghostsBeaten(win)).toEqual({ seated: 3, beaten: 3 });
    // ゴーストのいない大会
    expect(ghostsBeaten(played(base(), []))).toEqual({ seated: 0, beaten: 0 });
  });
  it('自分より下の順位になったゴーストの数を、記録に積み上げる（フィールドテストの称号）', () => {
    const t = seatGhosts(base(), [ghost('いつも正解', all(1)), ghost('いつも誤答', all(0)), ghost('誤答2', all(0))]);
    const a = settle({ ...newArena(), league: 'system' }, played(t, Array.from({ length: PRELIM_QUESTIONS }, () => ng(1)))).record;
    expect(a.ghostWins).toBe(2);
    const b = settle(a, played(t, Array.from({ length: PRELIM_QUESTIONS + FINAL_QUESTIONS }, () => ok(0.1)))).record;
    expect(b.ghostWins).toBe(5);
    // 読み込み直しても残る
    expect(arenaOf({ arena: JSON.parse(JSON.stringify(b)) }).ghostWins).toBe(5);
  });
  it('共有で言う手柄：自分より下のゴーストがいれば「本物の転生者 N人に勝利」', () => {
    const t = seatGhosts(base(), [ghost('いつも正解', all(1)), ghost('いつも誤答', all(0)), ghost('誤答2', all(0))]);
    expect(ghostFeat(played(t, Array.from({ length: PRELIM_QUESTIONS }, () => ng(1))))).toBe('本物の転生者2人に勝利');
    expect(ghostFeat(played(base(), Array.from({ length: PRELIM_QUESTIONS }, () => ok(1))))).toBeNull();
    // ゴーストが全員自分より上なら言わない
    const above = seatGhosts(base(), [ghost('いつも正解', all(1))]);
    expect(ghostFeat(played(above, Array.from({ length: PRELIM_QUESTIONS }, () => ng(30))))).toBeNull();
  });
  it('統合テスト：ゴーストのいる大会でも、順位・決勝・結果まで組める', () => {
    const t = played(seatGhosts(base(), [ghost('a', all(1)), ghost('b', all(0))]), Array.from({ length: PRELIM_QUESTIONS + FINAL_QUESTIONS }, () => ok(2)));
    const rows = roundRows(t, 'prelim');
    expect(rows).toHaveLength(SEATS);
    expect(finalists(t)).toHaveLength(FINALISTS);
    const r = settle(newArena(), t);
    expect(r.place).toBeGreaterThanOrEqual(1);
  });
});

describe('組ごとの最高点（闘技場のランキング）', () => {
  const allOk = (league: ArenaRecord['league'], seed: number, elapsed = 0.1) =>
    played(startTournament(league, seed, {}), Array.from({ length: PRELIM_QUESTIONS + FINAL_QUESTIONS }, () => ok(elapsed)));
  const finalOf = (t: Tournament) => roundRows(t, 'final').find(x => x.id === PLAYER)!.points;

  it('決勝の点を、出た組の最高点として、出した時刻と一緒に覚える', () => {
    const t = allOk('unit', 5);
    const r = settle(newArena(), t, 1000).record;
    expect(r.bestBy).toEqual({ unit: { points: finalOf(t), at: 1000 } });
  });

  it('前の最高点を超えたときだけ書きかえる（同じ点では時刻も変えない）', () => {
    const t = allOk('unit', 5);
    const pts = finalOf(t);
    const base = { ...newArena(), entries: 1, trialUsed: true };
    expect(settle({ ...base, bestBy: { unit: { points: pts, at: 1 } } }, t, 2000).record.bestBy.unit).toEqual({ points: pts, at: 1 });
    expect(settle({ ...base, bestBy: { unit: { points: pts - 1, at: 1 } } }, t, 2000).record.bestBy.unit).toEqual({ points: pts, at: 2000 });
    expect(settle({ ...base, bestBy: { unit: { points: pts + 1, at: 1 } } }, t, 2000).record.bestBy.unit).toEqual({ points: pts + 1, at: 1 });
  });

  it('予選で落ちた大会と、ほかの組の最高点は変えない', () => {
    const before = { ...newArena(), league: 'integration' as const, bestBy: { unit: { points: 700, at: 1 } } };
    const r = settle(before, played(startTournament('integration', 5, {}), Array.from({ length: PRELIM_QUESTIONS }, () => ng())), 3000).record;
    expect(r.bestBy).toEqual({ unit: { points: 700, at: 1 } });
    const won = settle(before, allOk('integration', 5), 3000).record;
    expect(won.bestBy.unit).toEqual({ points: 700, at: 1 });
    expect(won.bestBy.integration?.at).toBe(3000);
  });

  it('読み込み直しても残り、おかしな値（知らない組・上限を超える点・負の時刻）は捨てる', () => {
    const rec = settle(newArena(), allOk('unit', 5), 1000).record;
    expect(arenaOf({ arena: JSON.parse(JSON.stringify(rec)) }).bestBy).toEqual(rec.bestBy);
    const bad = arenaOf({ arena: { bestBy: { unit: { points: FINAL_MAX + 1, at: 1 }, integration: { points: 500, at: -1 }, nope: { points: 1, at: 1 }, system: { points: 600, at: 5 } } } });
    expect(bad.bestBy).toEqual({ system: { points: 600, at: 5 } });
  });

  it('決勝の点の上限は、全問を0秒で正解したとき', () => {
    expect(FINAL_MAX).toBe(FINAL_QUESTIONS * scoreOf(ok(0), 10, true));
  });
});

describe('自己ベスト', () => {
  it('決勝の点がこれまでの最高を超えたら「自己ベスト」と分かる（初めての大会は言わない）', () => {
    const first = finish(newArena(), 'unit', 'win');
    expect(first.newBest).toBeUndefined();
    const low = settle({ ...first.record, league: 'unit', bestFinal: 99999 }, played(startTournament('unit', 8, {}), Array.from({ length: PRELIM_QUESTIONS + FINAL_QUESTIONS }, () => ok(0.1))));
    expect(low.newBest).toBeUndefined();
    const high = settle({ ...first.record, league: 'unit', bestFinal: 1 }, played(startTournament('unit', 8, {}), Array.from({ length: PRELIM_QUESTIONS + FINAL_QUESTIONS }, () => ok(0.1))));
    expect(high.newBest).toBe(true);
  });
});
