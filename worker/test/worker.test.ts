// 記録の置き場の統合テスト：手元の D1（wrangler の getPlatformProxy）に表を作り、Worker の入り口から SQL まで通す
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getPlatformProxy } from 'wrangler';
import { handle, GHOST_SQL, GHOST_FILL_SQL, REPORT_OPEN_MAX, PLAYLOG_ROWS_MAX, PASS_TTL, type Env } from '../src/app';
import { HIDDEN_NAME, type Upload } from '../../src/shared/record';

const PAGES = 'https://jam0824.github.io';
const TOKEN = 'test-report-token-0123456789abcdef';
let proxy: Awaited<ReturnType<typeof getPlatformProxy<Env>>>;
let env: Env;

beforeAll(async () => {
  proxy = await getPlatformProxy<Env>({ configPath: 'wrangler.toml', persist: false });
});
afterAll(async () => {
  await proxy.dispose();
});
beforeEach(async () => {
  env = { ...proxy.env, ALLOW_ORIGINS: `${PAGES},http://localhost:5173`, OFF: '', REPORT_TOKEN: TOKEN, PLAYLOG_UNTIL: '1970-01-02T00:00:00Z' };
  for (const t of ['players', 'board', 'reports', 'playlog']) await env.DB.prepare(`DROP TABLE IF EXISTS ${t}`).run();
  const sql = readFileSync(fileURLToPath(new URL('../schema.sql', import.meta.url).href), 'utf8').replace(/--.*$/gm, '');
  for (const stmt of sql.split(';').map(s => s.trim()).filter(Boolean)) await env.DB.prepare(stmt).run();
});

/** n 番目の人の ID と鍵 */
const idOf = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const secretOf = (n: number) => n.toString(16).padStart(64, '0');

function upload(n: number, over: Partial<Upload> = {}): Upload {
  return {
    ver: 1, id: idOf(n), secret: secretOf(n), name: `転生者${n}`, rank: 'S', points: 5000, cards: 80,
    stats: { basic: [60, 48], mgmt: [50, 40], design: [40, 30], tech: [40, 31], auto: [30, 24], agile: [40, 33], ai: [20, 14], domain: [20, 15], terms: [30, 25] },
    arena: { league: 'unit', wearing: null, seenOk: ['q-1', 'q-2'], seenNg: ['q-3'], pace: { choice: [10, 4] } },
    ...over,
  };
}

/** Worker を呼ぶ。返したあとの仕事（waitUntil）も待つ */
async function call(method: string, path: string, o: { body?: unknown; origin?: string; now?: number; ip?: string; token?: string } = {}) {
  const pending: Promise<unknown>[] = [];
  const req = new Request(`https://worker.test${path}`, {
    method,
    headers: {
      Origin: o.origin ?? PAGES, 'CF-Connecting-IP': o.ip ?? '203.0.113.1',
      ...(o.token !== undefined ? { Authorization: `Bearer ${o.token}` } : {}),
      ...(o.body !== undefined ? { 'Content-Type': 'text/plain' } : {}),
    },
    ...(o.body !== undefined ? { body: typeof o.body === 'string' ? o.body : JSON.stringify(o.body) } : {}),
  });
  const res = await handle(req, env, { waitUntil: (p: Promise<unknown>) => void pending.push(p) }, o.now ?? 1_000_000);
  await Promise.all(pending);
  const text = await res.text();
  return { status: res.status, headers: res.headers, json: text ? JSON.parse(text) : null };
}
const send = (n: number, over: Partial<Upload> = {}, now = 1_000_000) => call('POST', '/me', { body: upload(n, over), now });

describe('記録を送る（POST /me）', () => {
  it('新しい ID なら行を作り、名前をほかの人に出せるかを返す', async () => {
    const r = await send(1);
    expect(r.status).toBe(200);
    expect(r.json).toEqual({ ok: true, nameShown: true });
    const row = await env.DB.prepare('SELECT name, rank, points, league, pick FROM players WHERE id = ?').bind(idOf(1)).first<Record<string, unknown>>();
    expect(row).toMatchObject({ name: '転生者1', rank: 'S', points: 5000, league: 'unit' });
    expect(typeof row!.pick).toBe('number');
  });
  it('鍵が合わなければ上書きしない', async () => {
    await send(1);
    const r = await call('POST', '/me', { body: { ...upload(1, { points: 6000 }), secret: secretOf(2) }, now: 2_000_000 });
    expect(r.status).toBe(403);
    const row = await env.DB.prepare('SELECT points FROM players WHERE id = ?').bind(idOf(1)).first<{ points: number }>();
    expect(row!.points).toBe(5000);
  });
  it('同じ ID の上書きは30秒に1回まで', async () => {
    await send(1, {}, 1_000_000);
    expect((await send(1, { points: 5100 }, 1_029_999)).status).toBe(429);
    expect((await send(1, { points: 5100 }, 1_030_000)).status).toBe(200);
  });
  it('確かめに通らない記録は、わけを付けてはじく', async () => {
    const r = await send(1, { rank: 'S', points: 100 });
    expect(r.status).toBe(400);
    expect(r.json).toEqual({ ok: false, reason: 'rank' });
    expect((await call('POST', '/me', { body: '{' })).json).toEqual({ ok: false, reason: 'shape' });
  });
  it('大きすぎる体ははじく', async () => {
    const r = await call('POST', '/me', { body: 'x'.repeat(70_000) });
    expect(r.status).toBe(413);
  });
  it('NG の言葉の名前は、行は作るが名前を出さない', async () => {
    const r = await send(1, { name: 'バカ' });
    expect(r.json).toEqual({ ok: true, nameShown: false });
  });
  it('はじめて闘技場の記録を送ったときに席の乱数を決め、組が変わったら組を書きかえる', async () => {
    await send(1, { arena: undefined });
    const before = await env.DB.prepare('SELECT league, pick FROM players WHERE id = ?').bind(idOf(1)).first<{ league: string | null; pick: number | null }>();
    expect(before).toEqual({ league: null, pick: null });
    await send(1, {}, 2_000_000);
    const first = await env.DB.prepare('SELECT league, pick FROM players WHERE id = ?').bind(idOf(1)).first<{ league: string; pick: number }>();
    expect(first!.league).toBe('unit');
    await send(1, { arena: { ...upload(1).arena!, league: 'system' } }, 3_000_000);
    const next = await env.DB.prepare('SELECT league, pick FROM players WHERE id = ?').bind(idOf(1)).first<{ league: string; pick: number }>();
    expect(next).toEqual({ league: 'system', pick: first!.pick });
  });
});

describe('名簿と石碑の一覧（GET /board）', () => {
  it('送った人の名簿の行を返す（名前を出せない人は代わりの名前）', async () => {
    await send(1, { dungeon: { vows: 3, lordQ: 5 }, abyss: { best: 27, at: 900_000 } });
    await send(2, { name: 'バカ', arena: undefined, rank: 'B', points: 3300 });
    const r = await call('GET', '/board', { now: 1_000_000 });
    expect(r.status).toBe(200);
    expect(r.json.rows).toEqual(expect.arrayContaining([
      [idOf(1), '転生者1', 'S', 5000, 80, 3, 5, 27, 900_000, 'unit', null, null],
      [idOf(2), HIDDEN_NAME, 'B', 3300, 80, null, null, null, null, null, null, null],
    ]));
  });
  it('10分は同じ一覧を返し、古くなったら返したあとで作り直す', async () => {
    await send(1);
    await call('GET', '/board', { now: 1_000_000 });
    await send(2, {}, 1_100_000);
    expect((await call('GET', '/board', { now: 1_000_000 + 599_999 })).json.rows).toHaveLength(1);
    // 10分を過ぎた1回目は古い一覧を返し、そのあとで作り直す
    expect((await call('GET', '/board', { now: 1_000_000 + 600_000 })).json.rows).toHaveLength(1);
    expect((await call('GET', '/board', { now: 1_000_000 + 600_001 })).json.rows).toHaveLength(2);
  });
  it('闘技場に出た人は、組・名乗っている称号・組ごとの最高点も返す（組ごとの最高点は JSON のまま）', async () => {
    await send(1, { arena: { ...upload(1).arena!, league: 'system', wearing: 'first-win', best: { unit: [790, 5], system: [770, 9] } } });
    const row = (await call('GET', '/board')).json.rows[0];
    expect(row.slice(9)).toEqual(['system', 'first-win', { unit: [790, 5], system: [770, 9] }]);
  });
  it('管理で止めた人は載せない', async () => {
    await send(1);
    await send(2);
    await env.DB.prepare('UPDATE players SET hidden = 1 WHERE id = ?').bind(idOf(2)).run();
    expect((await call('GET', '/board')).json.rows.map((r: unknown[]) => r[0])).toEqual([idOf(1)]);
  });
});

describe('闘技場のゴースト（GET /ghosts）', () => {
  const ghosts = (q: string, now = 1_000_000) => call('GET', `/ghosts?${q}`, { now });
  it('同じ組の人から4人まで、自分を除いて返す。問題ごとの最後の正誤を付ける', async () => {
    for (let n = 1; n <= 8; n++) await send(n);
    await send(9, { arena: { ...upload(9).arena!, league: 'system' } });
    const r = await ghosts(`league=unit&me=${idOf(1)}&q=q-1,q-3,q-9&r=42`);
    expect(r.status).toBe(200);
    expect(r.json.ghosts).toHaveLength(4);
    for (const g of r.json.ghosts) {
      expect(g.name).not.toBe('転生者1');
      expect(g.name).not.toBe('転生者9');
      expect(g.known).toEqual([1, 0, null]);
      expect(g.stats.basic).toEqual([60, 48]);
      expect(g.pace).toEqual({ choice: [10, 4] });
      expect(g).not.toHaveProperty('id');
    }
    expect(new Set(r.json.ghosts.map((g: { name: string }) => g.name)).size).toBe(4);
  });
  it('人が少なくても、いる人は取りこぼさない', async () => {
    for (let n = 1; n <= 5; n++) await send(n);
    for (const r of [1, 2, 3, 42, 99, 12345]) {
      const got = await ghosts(`league=unit&me=${idOf(1)}&q=q-1&r=${r}`);
      expect(got.json.ghosts.map((g: { name: string }) => g.name).sort()).toEqual(['転生者2', '転生者3', '転生者4', '転生者5']);
    }
  });
  it('人が少なければ、いる人だけ返す', async () => {
    await send(1);
    await send(2);
    const r = await ghosts(`league=unit&me=${idOf(1)}&q=q-1&r=7`);
    expect(r.json.ghosts.map((g: { name: string }) => g.name)).toEqual(['転生者2']);
  });
  it('名前を出せない人は代わりの名前、止めた人は出さない', async () => {
    await send(1, { name: 'バカ' });
    await send(2);
    await env.DB.prepare('UPDATE players SET hidden = 1 WHERE id = ?').bind(idOf(2)).run();
    const r = await ghosts(`league=unit&me=${idOf(9)}&q=q-1&r=7`);
    expect(r.json.ghosts.map((g: { name: string }) => g.name)).toEqual([HIDDEN_NAME]);
  });
  it('組や問題の形がおかしければはじく', async () => {
    expect((await ghosts('league=pro&q=q-1&r=1')).status).toBe(400);
    expect((await ghosts('league=unit&q=Q 1&r=1')).status).toBe(400);
  });
  it('席を選ぶ問い合わせは索引を使う（読む行を増やさない）', async () => {
    const plan = await env.DB.prepare(`EXPLAIN QUERY PLAN ${GHOST_SQL}`).bind('unit', 0).all<{ detail: string }>();
    expect(plan.results.map(r => r.detail).join(' ')).toContain('players_pick');
    const fill = await env.DB.prepare(`EXPLAIN QUERY PLAN ${GHOST_FILL_SQL}`).bind('unit', 8).all<{ detail: string }>();
    expect(fill.results.map(r => r.detail).join(' ')).toContain('players_pick');
  });
});

describe('記録を消す（DELETE /me）', () => {
  it('鍵が合えば行を消す。合わなければ消さない', async () => {
    await send(1);
    expect((await call('DELETE', '/me', { body: { id: idOf(1), secret: secretOf(2) } })).status).toBe(403);
    expect((await call('DELETE', '/me', { body: { id: idOf(1), secret: secretOf(1) } })).status).toBe(200);
    expect(await env.DB.prepare('SELECT id FROM players').first()).toBeNull();
  });
});

describe('問題のまちがいの報告（/reports）', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const report = (over: Record<string, unknown> = {}, o: { now?: number; ip?: string } = {}) =>
    call('POST', '/reports', { body: { qid: 'fl-1', build: 'abc1234', text: '正解は B だと思う', ...over }, ...o });
  const list = (token = TOKEN) => call('GET', '/reports', { token });
  const mark = (id: number, body: unknown, token = TOKEN) => call('POST', `/reports/${id}`, { body, token });

  it('報告を受け取り、未処理として残す。読む口からは古い順に、問題の ID・版・意見を返す', async () => {
    expect((await report({}, { now: 1_000 })).json).toEqual({ ok: true });
    await report({ qid: 'tm-3', text: '解説の節番号がちがう' }, { now: 2_000, ip: '203.0.113.2' });
    const r = await list();
    expect(r.status).toBe(200);
    expect(r.json.open).toBe(2);
    expect(r.json.reports).toEqual([
      { id: expect.any(Number), qid: 'fl-1', build: 'abc1234', text: '正解は B だと思う', at: 1_000 },
      { id: expect.any(Number), qid: 'tm-3', build: 'abc1234', text: '解説の節番号がちがう', at: 2_000 },
    ]);
    // 送った人の手がかり（IP のハッシュ）は読む口から出さない
    expect(r.json.reports[0]).not.toHaveProperty('who');
  });
  it('意見の前後の空白は落とす。空・長すぎる・問題の ID や版の形がおかしい報告ははじく', async () => {
    await report({ text: '  答えがちがう \n' });
    expect((await list()).json.reports[0].text).toBe('答えがちがう');
    for (const bad of [{ text: '   ' }, { text: 'あ'.repeat(401) }, { text: 3 }, { qid: 'FL 1' }, { qid: 'x'.repeat(33) }, { build: '../x' }]) {
      const r = await report(bad, { ip: '198.51.100.9' });
      expect(r.status).toBe(400);
      expect(r.json).toEqual({ ok: false, reason: 'shape' });
    }
    expect((await call('POST', '/reports', { body: '{' })).status).toBe(400);
    expect((await report({ text: 'あ'.repeat(400) }, { ip: '198.51.100.10' })).status).toBe(200);
  });
  it('同じ人が同じ問題を1日に2回送ったら、2回目は残さない', async () => {
    await report({}, { now: 1_000 });
    expect((await report({ text: 'もう一度' }, { now: 1_000 + DAY - 1 })).json).toEqual({ ok: false, reason: 'dup' });
    expect((await report({ text: 'もう一度' }, { now: 1_000 + DAY })).status).toBe(200);
    // ほかの人なら同じ問題でも残す
    expect((await report({}, { now: 2_000, ip: '203.0.113.7' })).status).toBe(200);
  });
  it('同じ人から1日に10件まで。11件目ははじく', async () => {
    for (let i = 1; i <= 10; i++) expect((await report({ qid: `fl-${i}` }, { now: 1_000 + i })).status).toBe(200);
    const r = await report({ qid: 'fl-11' }, { now: 2_000 });
    expect(r.status).toBe(429);
    expect(r.json).toEqual({ ok: false, reason: 'rate' });
  });
  it('未処理が上限まで溜まったら、それ以上は受け取らない', async () => {
    const values = Array.from({ length: REPORT_OPEN_MAX }, (_, i) => `('fl-1', 'x', 'y', 'w${i}', 'open', 0)`).join(',');
    await env.DB.prepare(`INSERT INTO reports (qid, build, body, who, status, created_at) VALUES ${values}`).run();
    const r = await report();
    expect(r.status).toBe(503);
    expect(r.json).toEqual({ ok: false, reason: 'full' });
  });
  it('読む口は一度に20件まで返し、未処理の数は全部を数える', async () => {
    for (let i = 1; i <= 25; i++) await report({ qid: `fl-${i}` }, { now: i, ip: `203.0.113.${i}` });
    const r = await list();
    expect(r.json.reports).toHaveLength(20);
    expect(r.json.reports[0].qid).toBe('fl-1');
    expect(r.json.open).toBe(25);
  });
  it('処理した報告に印とメモを付けると、読む口から出なくなる。印は決まった3つだけ', async () => {
    await report();
    const id = (await list()).json.reports[0].id;
    expect((await mark(id, { status: 'done', note: 'x' })).status).toBe(400);
    expect((await mark(id, { status: 'pr', note: 'x'.repeat(501) })).status).toBe(400);
    expect((await mark(id, { status: 'pr', note: 'https://github.com/jam0824/qa_quiz_game/pull/1' })).status).toBe(200);
    expect((await list()).json).toEqual({ reports: [], open: 0 });
    const row = await env.DB.prepare('SELECT status, note, body FROM reports WHERE id = ?').bind(id).first();
    expect(row).toEqual({ status: 'pr', note: 'https://github.com/jam0824/qa_quiz_game/pull/1', body: '正解は B だと思う' });
    // 一度付けた印は付け直せない（読む口の合言葉では、処理した記録を書きかえられない）
    expect((await mark(id, { status: 'ok', note: '' })).status).toBe(409);
    expect((await mark(99999, { status: 'ok', note: '' })).status).toBe(404);
  });
  it('合言葉が無い・ちがう・置き場に合言葉が決まっていないときは、読めず印も付けられない', async () => {
    await report();
    expect((await call('GET', '/reports')).status).toBe(401);
    expect((await list('wrong')).status).toBe(401);
    expect((await mark(1, { status: 'ok', note: '' }, 'wrong')).status).toBe(401);
    env = { ...env, REPORT_TOKEN: '' };
    expect((await list('')).status).toBe(401);
  });
  it('止めるとき（OFF）も報告は受け取る', async () => {
    env = { ...env, OFF: '1' };
    expect((await report()).status).toBe(200);
  });
});

describe('テストプレイの記録（/playlog）', () => {
  const DEVICE = '0f8fad5b-d9cb-469f-a165-70867728950e';
  const entries = [{ t: 'open', at: 1, build: '', view: '390x660' }, { t: 'answer', at: 2, q: 'fl-1', ok: true }];
  const post = (over: Record<string, unknown> = {}, o: { now?: number } = {}) =>
    call('POST', '/playlog', { body: { device: DEVICE, build: 'abc1234', ua: 'Android Chrome', entries, ...over }, ...o });
  const read = (q = '', token = TOKEN) => call('GET', `/playlog${q}`, { token });

  it('送った束を1行に残し、合言葉で読むと、端末・版・時刻・中身を古い順に返す', async () => {
    expect((await post({}, { now: 1_000 })).json).toEqual({ ok: true });
    await post({ entries: [{ t: 'memo', at: 3, text: 'ここで迷った' }] }, { now: 2_000 });
    const r = await read();
    expect(r.status).toBe(200);
    expect(r.json.rows).toEqual([
      { id: expect.any(Number), device: DEVICE, build: 'abc1234', ua: 'Android Chrome', at: 1_000, entries },
      { id: expect.any(Number), device: DEVICE, build: 'abc1234', ua: 'Android Chrome', at: 2_000, entries: [{ t: 'memo', at: 3, text: 'ここで迷った' }] },
    ]);
  });
  it('after を付けると、その ID より後だけを返す', async () => {
    await post();
    await post();
    const first = (await read()).json.rows[0].id;
    expect((await read(`?after=${first}`)).json.rows).toHaveLength(1);
  });
  it('合言葉が無い・ちがうと読めない', async () => {
    await post();
    expect((await call('GET', '/playlog')).status).toBe(401);
    expect((await read('', 'wrong')).status).toBe(401);
  });
  it('期限（PLAYLOG_UNTIL）を過ぎたら・期限が無ければ受け取らない', async () => {
    expect((await post({}, { now: 86_400_000 })).json).toEqual({ ok: false, reason: 'closed' });
    env = { ...env, PLAYLOG_UNTIL: '' };
    expect((await post()).status).toBe(403);
    expect((await env.DB.prepare('SELECT COUNT(*) AS n FROM playlog').first<{ n: number }>())!.n).toBe(0);
  });
  it('形のおかしい束ははじく（端末の印・中身が空・多すぎ・時刻や種類の無い行）', async () => {
    expect((await post({ device: 'x' })).status).toBe(400);
    expect((await post({ entries: [] })).status).toBe(400);
    expect((await post({ entries: Array.from({ length: 201 }, (_, i) => ({ t: 'memo', at: i, text: '' })) })).status).toBe(400);
    expect((await post({ entries: [{ t: 'memo', text: '時刻が無い' }] })).status).toBe(400);
    expect((await post({ entries: [{ at: 1 }] })).status).toBe(400);
  });
  it('行が上限まで溜まったら受け取らない', async () => {
    await env.DB.prepare("INSERT INTO playlog (id, device, build, ua, body, n, created_at) VALUES (?1, 'd', 'b', '', '[]', 0, 0)").bind(PLAYLOG_ROWS_MAX).run();
    expect((await post()).json).toEqual({ ok: false, reason: 'full' });
  });

  // ページを閉じるときの送り（keepalive）は、置き場が受け取っても端末が返事を受けられず、次に開いたときに同じ行を送り直す
  const seqd = (...seqs: number[]) => seqs.map(seq => ({ t: 'memo', at: seq, text: `m${seq}`, seq }));
  const rowsOf = async () => (await read()).json.rows.map((r: { device: string; entries: { seq?: number }[] }) => r.entries.map(e => e.seq));
  it('送り直された行（その端末から受け取り済みの通し番号）は捨て、新しい行だけ残す', async () => {
    await post({ entries: seqd(1, 2) });
    expect((await post({ entries: seqd(1, 2, 3) })).json).toEqual({ ok: true });
    expect(await rowsOf()).toEqual([[1, 2], [3]]);
  });
  it('全部受け取り済みなら何も残さずに ok を返す（端末は送る箱から消せる）', async () => {
    await post({ entries: seqd(1, 2) });
    expect((await post({ entries: seqd(1, 2) })).json).toEqual({ ok: true });
    expect(await rowsOf()).toEqual([[1, 2]]);
  });
  it('通し番号は端末ごとに見る', async () => {
    await post({ entries: seqd(1, 2) });
    await post({ device: '1f8fad5b-d9cb-469f-a165-70867728950e', entries: seqd(1) });
    expect(await rowsOf()).toEqual([[1, 2], [1]]);
  });
  it('通し番号の無い行（前の版のゲーム）は、これまでどおり全部残す', async () => {
    await post({ entries: seqd(1, 2) });
    await post();
    await post();
    expect((await read()).json.rows).toHaveLength(3);
  });
  it('通し番号が正の整数でなければはじく', async () => {
    for (const seq of [0, -1, 1.5, '1']) expect((await post({ entries: [{ t: 'memo', at: 1, seq }] })).status).toBe(400);
  });
});

describe('ヘッドレスのブラウザを記録から外す（POST /verify と、POST /me の通行証）', () => {
  const SECRET = 'test-turnstile-secret';
  /** Cloudflare の確かめ口（siteverify）の偽物。送られた中身を覚え、token が "good" なら通す */
  let asked: URLSearchParams[] = [];
  beforeEach(() => {
    env = { ...env, TURNSTILE_SECRET: SECRET };
    asked = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      expect(url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
      const form = new URLSearchParams(String(init.body));
      asked.push(form);
      return new Response(JSON.stringify({ success: form.get('response') === 'good' }));
    });
  });
  afterEach(() => vi.unstubAllGlobals());
  const verify = (n: number, token = 'good', now = 1_000_000) => call('POST', '/verify', { body: { id: idOf(n), secret: secretOf(n), token }, now });
  const sendWith = (n: number, pass: unknown, now = 1_000_000) => call('POST', '/me', { body: { ...upload(n), pass }, now });

  it('判定に通ったら、その ID の通行証と期限を返す。確かめ口には鍵とトークンと IP を渡す', async () => {
    const r = await verify(1);
    expect(r.status).toBe(200);
    expect(typeof r.json.pass).toBe('string');
    expect(r.json.until).toBe(1_000_000 + PASS_TTL);
    expect(asked[0].get('secret')).toBe(SECRET);
    expect(asked[0].get('response')).toBe('good');
    expect(asked[0].get('remoteip')).toBe('203.0.113.1');
  });
  it('判定に落ちたら通行証を出さない', async () => {
    const r = await verify(1, 'bad');
    expect(r.status).toBe(403);
    expect(r.json).toEqual({ ok: false, reason: 'token' });
  });
  it('通行証があれば記録を受け取る', async () => {
    const { pass } = (await verify(1)).json;
    expect((await sendWith(1, pass)).status).toBe(200);
  });
  it('通行証が無い・期限切れ・ほかの人の・書きかえたものなら受け取らない', async () => {
    const { pass } = (await verify(1)).json;
    const other = (await verify(2)).json.pass;
    const [until, sig] = String(pass).split('.');
    for (const p of [undefined, '', other, `${Number(until) + 1}.${sig}`, 'x.y']) {
      const r = await sendWith(1, p);
      expect(r.status).toBe(403);
      expect(r.json.reason).toBe('pass');
    }
    expect((await sendWith(1, pass, 1_000_000 + PASS_TTL)).status).toBe(403);
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM players').first('n')).toBe(0);
  });
  it('鍵（TURNSTILE_SECRET）を置いていなければ、通行証なしで受け取り、/verify は閉じている', async () => {
    env = { ...env, TURNSTILE_SECRET: '' };
    expect((await send(1)).status).toBe(200);
    expect((await verify(1)).status).toBe(404);
    expect(asked).toHaveLength(0);
  });
  it('ほかの人の ID には、鍵が合わなければ通行証を出さない', async () => {
    await verify(1).then(r => sendWith(1, r.json.pass));
    const r = await call('POST', '/verify', { body: { id: idOf(1), secret: secretOf(2), token: 'good' } });
    expect(r.status).toBe(403);
    expect(r.json.reason).toBe('secret');
  });
  it('ID か鍵の形がおかしければ、確かめ口に問い合わせない', async () => {
    const r = await call('POST', '/verify', { body: { id: 'x', secret: secretOf(1), token: 'good' } });
    expect(r.status).toBe(400);
    expect(asked).toHaveLength(0);
  });
});

describe('CORS と止めるとき', () => {
  it('許したオリジンだけを返す', async () => {
    expect((await call('GET', '/board')).headers.get('Access-Control-Allow-Origin')).toBe(PAGES);
    expect((await call('GET', '/board', { origin: 'https://evil.example' })).headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
  it('前もっての問い合わせ（OPTIONS）に、使ってよいメソッドを返す', async () => {
    const r = await call('OPTIONS', '/me');
    expect(r.status).toBe(204);
    expect(r.headers.get('Access-Control-Allow-Methods')).toContain('DELETE');
    expect(r.headers.get('Access-Control-Max-Age')).toBe('86400');
  });
  it('OFF なら、一覧とゴーストを空で返す', async () => {
    await send(1);
    await send(2);
    env = { ...env, OFF: '1' };
    expect((await call('GET', '/board')).json.rows).toEqual([]);
    expect((await call('GET', `/ghosts?league=unit&me=${idOf(1)}&q=q-1&r=1`)).json.ghosts).toEqual([]);
  });
  it('知らない道は404', async () => {
    expect((await call('GET', '/nope')).status).toBe(404);
  });
});
