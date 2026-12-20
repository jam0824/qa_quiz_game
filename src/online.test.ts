import { describe, expect, it, vi } from 'vitest';
import { newSave, type Save } from './progress';
import { newArena, arenaOf } from './arena';
import { rankingRows } from './arenaRanking';
import { OTHERS, rosterRows, rosterTop, type Member } from './roster';
import { CARD_TOTAL } from './cards';
import { boardOthers, boardRankers, fetchGhosts, fetchPass, meState, needsPass, PASS_RENEW, refreshBoard, sendPlaylog, sendReport, setShare, syncRecord, uploadOf, type Net } from './online';
import { appendLog, deviceId, pendingCount, setLogOn } from './playlog';
import { checkUpload, REPORT_TEXT_MAX, type BoardRow } from './shared/record';

function memStore() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}
type Call = { url: string; init?: RequestInit };
/** 返事を決めた偽の fetch。呼ばれた URL と中身を覚える */
function fakeNet(reply: (c: Call) => Response | Promise<Response> = () => new Response('{"ok":true,"nameShown":true}'), now = { t: 1_000_000 }) {
  const calls: Call[] = [];
  const net: Net = {
    api: 'https://api.test', store: memStore(), now: () => now.t,
    fetch: async (url, init) => {
      const c = { url: String(url), init };
      calls.push(c);
      return reply(c);
    },
  };
  return { net, calls, now };
}

/** 最後のルートコーズを倒して闘技場に出た記録 */
function cleared(): Save {
  const s = newSave('テスト太郎');
  return {
    ...s, rank: 'S', points: 5000, finalDefeated: true,
    stats: { basic: { answered: 60, correct: 48 }, mgmt: { answered: 50, correct: 40 }, design: { answered: 40, correct: 30 }, tech: { answered: 40, correct: 31 },
      auto: { answered: 30, correct: 24 }, agile: { answered: 40, correct: 33 }, ai: { answered: 20, correct: 14 }, domain: { answered: 20, correct: 15 }, terms: { answered: 30, correct: 25 } },
    seen: { 'fl-1': { n: 1, ok: true }, 'fl-2': { n: 2, ok: false } },
    tally: { ...s.tally, dungeonVows: 2, dungeonLordQ: 6, abyssBest: 23, abyssAt: 1_765_000_000_000 },
    cards: [1, 2, 3],
    arena: { ...newArena(), entries: 3, league: 'integration', wearing: 'first-win', titles: ['first-win'], pace: { choice: { n: 10, sum: 4 } }, bestBy: { unit: { points: 790, at: 1_765_000_000_000 } } },
  };
}

describe('送る記録の中身', () => {
  it('名簿・石碑・闘技場に出るものと、確かめに使う答えた数を入れる', () => {
    const u = uploadOf(cleared(), { id: '00000000-0000-4000-8000-000000000001', secret: 'a'.repeat(64) });
    expect(u).toMatchObject({
      ver: 1, name: 'テスト太郎', rank: 'S', points: 5000, dungeon: { vows: 2, lordQ: 6 }, abyss: { best: 23, at: 1_765_000_000_000 },
      arena: { league: 'integration', wearing: 'first-win', seenOk: ['fl-1'], seenNg: ['fl-2'], pace: { choice: [10, 4] }, best: { unit: [790, 1_765_000_000_000] } },
    });
    expect(u.stats.basic).toEqual([60, 48]);
    expect(u.cards).toBeGreaterThanOrEqual(1);
    expect(checkUpload(u).ok).toBe(true);
  });
  it('迷宮を踏破していなければ迷宮の記録を、闘技場に出ていなければ闘技場の記録を入れない', () => {
    const u = uploadOf(newSave('はじめ'), { id: '00000000-0000-4000-8000-000000000001', secret: 'a'.repeat(64) });
    expect(u.dungeon).toBeUndefined();
    expect(u.abyss).toBeUndefined();
    expect(u.arena).toBeUndefined();
  });
});

describe('記録を送る', () => {
  it('置き場の URL が無ければ通信しない', async () => {
    const { net, calls } = fakeNet();
    expect(await syncRecord(cleared(), { ...net, api: '' })).toBe('off');
    expect(await fetchGhosts('unit', ['fl-1'], 1, { ...net, api: '' })).toEqual([]);
    expect(await refreshBoard({ ...net, api: '' })).toBe(false);
    expect(calls).toHaveLength(0);
  });
  it('はじめて送るときに ID と鍵を作り、体を text/plain で送る（前もっての問い合わせを飛ばさない）', async () => {
    const { net, calls } = fakeNet();
    expect(await syncRecord(cleared(), net)).toBe('sent');
    expect(calls[0].url).toBe('https://api.test/me');
    expect(calls[0].init?.method).toBe('POST');
    expect((calls[0].init?.headers as Record<string, string>)['Content-Type']).toBe('text/plain');
    const body = JSON.parse(String(calls[0].init?.body));
    const me = meState(net.store);
    expect(body.id).toBe(me.id);
    expect(body.secret).toBe(me.secret);
  });
  it('変わっていなければ送らない。変わっても前に送ってから60秒たつまでは待つ', async () => {
    const { net, calls, now } = fakeNet();
    await syncRecord(cleared(), net);
    expect(await syncRecord(cleared(), net)).toBe('same');
    const more = { ...cleared(), points: 5100 };
    now.t += 59_999;
    expect(await syncRecord(more, net)).toBe('wait');
    now.t += 1;
    expect(await syncRecord(more, net)).toBe('sent');
    expect(calls).toHaveLength(2);
  });
  it('送れなかったら、次の機会に送り直す', async () => {
    let fail = true;
    const { net, calls } = fakeNet(() => (fail ? Promise.reject(new Error('offline')) : new Response('{"ok":true,"nameShown":true}')));
    expect(await syncRecord(cleared(), net)).toBe('failed');
    fail = false;
    expect(await syncRecord(cleared(), net)).toBe('sent');
    expect(calls).toHaveLength(2);
  });
  it('名前をほかの人に出せないと言われたら覚える', async () => {
    const { net } = fakeNet(() => new Response('{"ok":true,"nameShown":false}'));
    await syncRecord(cleared(), net);
    expect(meState(net.store).nameShown).toBe(false);
  });
  it('「見せない」にしたら記録を消してもらい、以後は送らない', async () => {
    const { net, calls } = fakeNet();
    await syncRecord(cleared(), net);
    await setShare(false, net);
    expect(calls[1].init?.method).toBe('DELETE');
    expect(JSON.parse(String(calls[1].init?.body)).secret).toBe(meState(net.store).secret);
    expect(await syncRecord({ ...cleared(), points: 9000 }, net)).toBe('off');
    await setShare(true, net);
    expect(await syncRecord(cleared(), net)).toBe('sent');
  });
  it('「見せない」で消してもらえなかったら、次の機会に消し直す', async () => {
    let down = true;
    const { net, calls } = fakeNet(c => (down && c.init?.method === 'DELETE' ? Promise.reject(new Error('offline')) : new Response('{"ok":true}')));
    await setShare(false, net);
    expect(calls.filter(c => c.init?.method === 'DELETE')).toHaveLength(1);
    down = false;
    expect(await syncRecord(cleared(), net)).toBe('off');
    expect(calls.filter(c => c.init?.method === 'DELETE')).toHaveLength(2);
    // 消せたら、もう送らない
    await syncRecord(cleared(), net);
    expect(calls.filter(c => c.init?.method === 'DELETE')).toHaveLength(2);
    expect(calls.some(c => c.init?.method === 'POST')).toBe(false);
  });
});

describe('通行証（ヘッドレスのブラウザを記録から外す）', () => {
  const DAY = 24 * 60 * 60 * 1000;
  /** Turnstile のサイトキーを入れたビルド。/verify には 7 日の通行証を返す */
  function gated(meReply: () => Response = () => new Response('{"ok":true,"nameShown":true}')) {
    const f = fakeNet(c => (c.url.endsWith('/verify') ? new Response(JSON.stringify({ ok: true, pass: 'P1', until: 1_000_000 + 7 * DAY })) : meReply()));
    return { ...f, net: { ...f.net, sitekey: 'site-key' } };
  }
  it('サイトキーが無いビルドでは判定せず、通行証なしで送る', async () => {
    const { net, calls } = fakeNet();
    expect(needsPass(net)).toBe(false);
    expect(await syncRecord(cleared(), net)).toBe('sent');
    expect(JSON.parse(String(calls[0].init?.body)).pass).toBeUndefined();
  });
  it('通行証が無ければ判定が要り、記録は送らない', async () => {
    const { net, calls } = gated();
    expect(needsPass(net)).toBe(true);
    expect(await syncRecord(cleared(), net)).toBe('nopass');
    expect(calls).toHaveLength(0);
  });
  it('トークンを ID と鍵と一緒に /verify へ送って通行証を覚え、以後の記録に付ける', async () => {
    const { net, calls } = gated();
    expect(await fetchPass('tok', net)).toBe(true);
    const me = meState(net.store);
    expect(calls[0].url).toBe('https://api.test/verify');
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ id: me.id, secret: me.secret, token: 'tok' });
    expect(needsPass(net)).toBe(false);
    expect(await syncRecord(cleared(), net)).toBe('sent');
    expect(JSON.parse(String(calls[1].init?.body)).pass).toBe('P1');
  });
  it('期限まで PASS_RENEW を切ったら、次のタイトルで判定し直す（送るのは期限まで続ける）', async () => {
    const { net, now } = gated();
    await fetchPass('tok', net);
    now.t = 1_000_000 + 7 * DAY - PASS_RENEW - 1;
    expect(needsPass(net)).toBe(false);
    now.t += 2;
    expect(needsPass(net)).toBe(true);
    expect(await syncRecord(cleared(), net)).toBe('sent');
    now.t = 1_000_000 + 7 * DAY;
    expect(await syncRecord({ ...cleared(), points: 5100 }, net)).toBe('nopass');
  });
  it('置き場に通行証をはじかれたら捨てて、次のタイトルで判定し直す', async () => {
    const { net } = gated(() => new Response('{"ok":false,"reason":"pass"}', { status: 403 }));
    await fetchPass('tok', net);
    expect(await syncRecord(cleared(), net)).toBe('failed');
    expect(needsPass(net)).toBe(true);
  });
  it('判定に落ちたり通信できなかったりしたら、通行証は無いまま', async () => {
    const { net } = fakeNet(() => new Response('{"ok":false,"reason":"token"}', { status: 403 }));
    const n = { ...net, sitekey: 'site-key' };
    expect(await fetchPass('tok', n)).toBe(false);
    expect(needsPass(n)).toBe(true);
  });
  it('記録を見せない設定なら判定しない', async () => {
    const { net } = gated();
    await setShare(false, net);
    expect(needsPass(net)).toBe(false);
  });
});

describe('名簿と石碑の一覧', () => {
  const rows: BoardRow[] = [
    ['00000000-0000-4000-8000-000000000009', '本物の人', 'S', 4800, 60, 5, 3, 31, 1_765_000_000_000],
    // 奈落の記録が無い前の一覧（7つの行）も読める
    ['00000000-0000-4000-8000-000000000008', 'まだの人', 'D', 1500, 20, null, null],
  ];
  it('10分たつまでは取り直さない。古ければ取り直して残す', async () => {
    const { net, calls, now } = fakeNet(() => new Response(JSON.stringify({ rows, builtAt: 1 })));
    expect(await refreshBoard(net)).toBe(true);
    now.t += 599_999;
    expect(await refreshBoard(net)).toBe(false);
    now.t += 1;
    expect(await refreshBoard(net)).toBe(true);
    expect(calls).toHaveLength(2);
    expect(boardOthers(net.store)).toHaveLength(2);
  });
  it('取りに行っているあいだにもう一度呼ばれても、通信は1回', async () => {
    const { net, calls } = fakeNet(() => new Response(JSON.stringify({ rows, builtAt: 1 })));
    const [a, b] = await Promise.all([refreshBoard(net), refreshBoard(net)]);
    expect(calls).toHaveLength(1);
    expect(a || b).toBe(true);
  });
  it('取れなければ、残っている一覧のまま', async () => {
    const { net, now } = fakeNet(() => new Response(JSON.stringify({ rows, builtAt: 1 })));
    await refreshBoard(net);
    now.t += 700_000;
    const down = { ...net, fetch: async () => new Response('', { status: 500 }) };
    expect(await refreshBoard(down)).toBe(false);
    expect(boardOthers(net.store)).toHaveLength(2);
  });
  it('自分の行は外し、迷宮の記録は踏破した人だけに付ける', async () => {
    const { net } = fakeNet(() => new Response(JSON.stringify({ rows, builtAt: 1 })));
    await syncRecord(cleared(), { ...net, fetch: async () => new Response('{"ok":true,"nameShown":true}') });
    const me = meState(net.store).id;
    await refreshBoard({ ...net, fetch: async () => new Response(JSON.stringify({ rows: [...rows, [me, 'テスト太郎', 'S', 5000, 3, 2, 6]], builtAt: 1 })) });
    const others = boardOthers(net.store);
    expect(others.map(m => m.name)).toEqual(['本物の人', 'まだの人']);
    expect(others[0]).toEqual({ name: '本物の人', rank: 'S', points: 4800, cards: 60, me: false, dungeon: { vows: 5, lordQ: 3 }, abyss: { best: 31, at: 1_765_000_000_000 } });
    expect(others[1].dungeon).toBeUndefined();
    expect(others[1].abyss).toBeUndefined();
  });
  it('統合テスト：取った本物を NPC と同じ並びに混ぜ、名簿と石碑の順位に入る', async () => {
    const { net } = fakeNet(() => new Response(JSON.stringify({ rows, builtAt: 1 })));
    await refreshBoard(net);
    const me: Member = { name: 'あなた', rank: 'B', points: 3500, cards: 30, me: true, dungeon: { vows: 4, lordQ: 4 } };
    const others = [...OTHERS, ...boardOthers(net.store)];
    // 貢献度：本物の 4,800 が NPC のいちばん上（りん 4,380）より上
    expect(rosterRows('points', others, me, CARD_TOTAL)[0].name).toBe('本物の人');
    // 迷宮（石碑）：誓約5つの本物が1位、誓約4つの自分は NPC のりん（4つ・5問）より主を早く倒したので2位
    const stone = rosterTop(rosterRows('dungeon', others, me, CARD_TOTAL), 10);
    expect(stone.top.slice(0, 3).map(x => x.member.name)).toEqual(['本物の人', 'あなた', 'りん']);
  });
});

describe('闘技場のランキングの一覧', () => {
  const ghost = '00000000-0000-4000-8000-000000000007';
  const rows: BoardRow[] = [
    [ghost, '総合の人', 'S', 4800, 60, null, null, null, null, 'system', 'first-win', { unit: [790, 5], system: [770, 9] }],
    // 闘技場に出ていない人と、前の一覧の行（闘技場の列が無い）は載せない
    ['00000000-0000-4000-8000-000000000006', '出ていない人', 'B', 3500, 20, null, null, null, null, null, null, null],
    ['00000000-0000-4000-8000-000000000005', '前の行の人', 'D', 1500, 20, null, null],
    // 知らない称号は名乗っていないことにし、おかしな最高点は捨てる
    ['00000000-0000-4000-8000-000000000004', '変な人', 'C', 2600, 20, null, null, null, null, 'unit', 'king', { unit: ['x', 1], pro: [5, 5] } as never],
  ];
  it('闘技場に出た人の組・名乗っている称号・組ごとの最高点を読む（自分の行は外す）', async () => {
    const { net } = fakeNet(() => new Response(JSON.stringify({ rows, builtAt: 1 })));
    await refreshBoard(net);
    expect(boardRankers(net.store)).toEqual([
      { name: '総合の人', league: 'system', wearing: 'first-win', bestBy: { unit: { points: 790, at: 5 }, system: { points: 770, at: 9 } }, me: false },
      { name: '変な人', league: 'unit', wearing: null, bestBy: {}, me: false },
    ]);
    const me = meState(net.store).id;
    await refreshBoard({ ...net, now: () => 10_000_000, fetch: async () => new Response(JSON.stringify({ rows: [[me, ...rows[0].slice(1)]], builtAt: 1 })) });
    expect(boardRankers(net.store)).toEqual([]);
  });
  it('統合テスト：送った最高点が一覧から読めて、組のランキングで NPC の上に並ぶ', async () => {
    const s = cleared();
    const sent = uploadOf(s, { id: ghost, secret: 'a'.repeat(64) });
    // 置き場が一覧に組む形（docs/backend.md）：[..., 組, 名乗っている称号, 組ごとの最高点]
    const row: BoardRow = [ghost, sent.name, sent.rank, sent.points, sent.cards, null, null, null, null, sent.arena!.league, sent.arena!.wearing, sent.arena!.best!];
    const { net } = fakeNet(() => new Response(JSON.stringify({ rows: [row], builtAt: 1 })));
    await refreshBoard(net);
    const unit = rankingRows('unit', boardRankers(net.store), null);
    expect(unit[0]).toMatchObject({ points: arenaOf(s).bestBy.unit!.points, promoted: true });
    expect(unit[0].ranker.name).toBe('テスト太郎');
  });
});

describe('闘技場のゴーストを取る', () => {
  const ghost = { name: '本物', rank: 'S', wearing: null, known: [1], stats: {}, pace: {} };
  it('組・自分の ID・問題・種を付けて取る', async () => {
    const { net, calls } = fakeNet(() => new Response(JSON.stringify({ ghosts: [ghost] })));
    expect(await fetchGhosts('system', ['fl-1', 'tta-2'], 42, net)).toEqual([]); // 問題の数と正誤の数が合わない返事は使わない
    const two = { ...ghost, known: [1, null] };
    const ok = fakeNet(() => new Response(JSON.stringify({ ghosts: [two] })));
    expect(await fetchGhosts('system', ['fl-1', 'tta-2'], 42, ok.net)).toEqual([two]);
    const url = new URL(calls[0].url);
    expect(url.pathname).toBe('/ghosts');
    expect(Object.fromEntries(url.searchParams)).toEqual({ league: 'system', me: meState(net.store).id, q: 'fl-1,tta-2', r: '42' });
  });
  it('エラー・おかしな返事なら空（大会はNPCだけで組む）', async () => {
    expect(await fetchGhosts('unit', ['fl-1'], 1, fakeNet(() => new Response('', { status: 503 })).net)).toEqual([]);
    expect(await fetchGhosts('unit', ['fl-1'], 1, fakeNet(() => new Response('{"ghosts":3}')).net)).toEqual([]);
  });
  it('2.5秒で返らなければあきらめる', async () => {
    vi.useFakeTimers();
    try {
      const { net } = fakeNet(c => new Promise((_, reject) => c.init?.signal?.addEventListener('abort', () => reject(new Error('abort')))));
      const p = fetchGhosts('unit', ['fl-1'], 1, net);
      await vi.advanceTimersByTimeAsync(2500);
      expect(await p).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('統合テスト：ゴーストを取って闘技場の席に座らせる', () => {
  it('取れれば4人まで座り、取れなければ8席ともNPCで組む。読み込み直しても答えは変わらない', async () => {
    const { startTournament, seatGhosts, markOf, PLAYER, SEATS, PRELIM_QUESTIONS, contestant } = await import('./arena');
    const base = startTournament('unit', 321, {});
    const g = { name: '本物', rank: 'S', wearing: null, known: base.questions.map(() => 1), stats: {}, pace: {} };
    const up = fakeNet(() => new Response(JSON.stringify({ ghosts: [g, { ...g, name: '本物2' }] })));
    const t = seatGhosts(base, await fetchGhosts('unit', base.questions, base.seed, up.net));
    expect(t.seats).toHaveLength(SEATS);
    expect(t.seats.filter(s => s !== PLAYER && contestant(s).kind === 'ghost').map(s => contestant(s).name).sort()).toEqual(['本物', '本物2']);
    const again = JSON.parse(JSON.stringify(t));
    for (let i = 0; i < PRELIM_QUESTIONS; i++) for (const s of t.seats) if (s !== PLAYER) expect(markOf(again, s, i)).toEqual(markOf(t, s, i));
    const down = fakeNet(() => Promise.reject(new Error('offline')));
    const npc = seatGhosts(base, await fetchGhosts('unit', base.questions, base.seed, down.net));
    expect(npc).toEqual(base);
    expect(npc.seats.every(s => s === PLAYER || contestant(s).kind !== 'ghost')).toBe(true);
  });
});

describe('問題のまちがいを報告する', () => {
  it('問題の ID・ゲームの版・前後の空白を落とした意見を、報告の口に送る', async () => {
    const { net, calls } = fakeNet(() => new Response('{"ok":true}'));
    expect(await sendReport('fl-1', '  正解は B だと思う\n', net, 'abc1234')).toBe('sent');
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://api.test/reports');
    expect(calls[0].init?.method).toBe('POST');
    // 前もっての問い合わせ（OPTIONS）を起こさない形で送る
    expect((calls[0].init?.headers as Record<string, string>)['Content-Type']).toBe('text/plain');
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ qid: 'fl-1', build: 'abc1234', text: '正解は B だと思う' });
  });
  it('置き場が無い・意見が空か長すぎるときは送らない', async () => {
    const { net, calls } = fakeNet();
    expect(await sendReport('fl-1', 'x', { ...net, api: '' }, 'abc1234')).toBe('off');
    expect(await sendReport('fl-1', '   ', net, 'abc1234')).toBe('empty');
    expect(await sendReport('fl-1', 'あ'.repeat(REPORT_TEXT_MAX + 1), net, 'abc1234')).toBe('long');
    expect(calls).toHaveLength(0);
  });
  it('置き場がはじいたわけ（同じ問題をもう送った・今日はもう送れない・受け付けを止めている）を返す', async () => {
    for (const [status, reason] of [[409, 'dup'], [429, 'rate'], [503, 'full']] as const) {
      const { net } = fakeNet(() => new Response(JSON.stringify({ ok: false, reason }), { status }));
      expect(await sendReport('fl-1', 'x', net, 'abc1234')).toBe(reason);
    }
  });
  it('通信できない・知らない返事なら failed', async () => {
    expect(await sendReport('fl-1', 'x', fakeNet(() => { throw new Error('offline'); }).net, 'abc1234')).toBe('failed');
    expect(await sendReport('fl-1', 'x', fakeNet(() => new Response('oops', { status: 500 })).net, 'abc1234')).toBe('failed');
  });
  it('ゲームの版は置き場が受け取る形にそろえる（無ければ dev）', async () => {
    const { net, calls } = fakeNet(() => new Response('{"ok":true}'));
    await sendReport('fl-1', 'x', net, 'ABCDEF1234567890abcdef1234567890ABCDEF12');
    await sendReport('fl-1', 'x', net, '');
    expect(calls.map(c => JSON.parse(String(c.init?.body)).build)).toEqual(['abcdef123456', 'dev']);
  });
});

describe('テストプレイの記録を置き場へ送る（統合テスト：書き足し → 送る → 箱が空く）', () => {
  const memo = (at: number) => ({ t: 'memo' as const, at, text: 'メモ' });
  it('箱の行を端末の印・版・ブラウザの名乗りと一緒に POST /playlog へ送り、送れたら箱を空ける', async () => {
    const { net, calls } = fakeNet(() => new Response('{"ok":true}'));
    setLogOn(net.store, true);
    appendLog(net.store, memo(1));
    appendLog(net.store, memo(2));
    expect(await sendPlaylog(net, 'abc1234', 'Android Chrome')).toBe('sent');
    expect(calls[0].url).toBe('https://api.test/playlog');
    expect(calls[0].init?.method).toBe('POST');
    expect((calls[0].init?.headers as Record<string, string>)['Content-Type']).toBe('text/plain');
    expect(JSON.parse(String(calls[0].init?.body))).toEqual({ device: deviceId(net.store), build: 'abc1234', ua: 'Android Chrome', entries: [{ ...memo(1), seq: 1 }, { ...memo(2), seq: 2 }] });
    expect(pendingCount(net.store)).toBe(0);
  });
  it('版が無いとき（手元で動かしたとき）は dev として送る', async () => {
    const { net, calls } = fakeNet(() => new Response('{"ok":true}'));
    setLogOn(net.store, true);
    appendLog(net.store, memo(1));
    await sendPlaylog(net, '', 'ua');
    expect(JSON.parse(String(calls[0].init?.body)).build).toBe('dev');
  });
  it('送れなかったら箱に残す', async () => {
    const { net } = fakeNet(() => new Response('{"ok":false}', { status: 500 }));
    setLogOn(net.store, true);
    appendLog(net.store, memo(1));
    expect(await sendPlaylog(net, 'abc1234', 'ua')).toBe('failed');
    expect(pendingCount(net.store)).toBe(1);
  });
  it('期限を過ぎて閉じていたら closed を返す', async () => {
    const { net } = fakeNet(() => new Response('{"ok":false,"reason":"closed"}', { status: 403 }));
    setLogOn(net.store, true);
    appendLog(net.store, memo(1));
    expect(await sendPlaylog(net, 'abc1234', 'ua')).toBe('closed');
  });
  it('置き場が無い・記録をとっていない・箱が空なら送らない', async () => {
    const { net, calls } = fakeNet();
    expect(await sendPlaylog({ ...net, api: '' }, 'abc1234', 'ua')).toBe('off');
    expect(await sendPlaylog(net, 'abc1234', 'ua')).toBe('off');
    setLogOn(net.store, true);
    expect(await sendPlaylog(net, 'abc1234', 'ua')).toBe('empty');
    expect(calls).toHaveLength(0);
  });
});
