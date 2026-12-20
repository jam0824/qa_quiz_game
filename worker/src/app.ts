// 記録の置き場（docs/backend.md）の中身。入口は index.ts（workerd は入口のファイルから定数などを export すると起動しないため分ける）：記録を送る・名簿と石碑の一覧・闘技場のゴースト・記録を消す・問題のまちがいの報告。
// 無料枠に収めるため、名簿と石碑は10分ごとに作る1行のスナップショットで返し、ゴーストは索引で1人ずつ引く
import { checkUpload, joinIds, knownOf, HIDDEN_NAME, LEAGUE_KEYS, REPORT_TEXT_MAX, type GhostData, type LeagueKey, type Upload } from '../../src/shared/record';
import { nameAllowed } from '../../src/shared/names';
import { seededRng } from '../../src/shared/rng';

export interface Env {
  DB: D1Database;
  /** 記録を読み書きしてよいページのオリジン（「,」区切り） */
  ALLOW_ORIGINS: string;
  /** "1" なら一覧とゴーストを空で返す */
  OFF?: string;
  /** 報告を読む口の合言葉（wrangler secret put REPORT_TOKEN）。空なら読む口を閉じる */
  REPORT_TOKEN?: string;
  /** テストプレイの記録を受け取る期限（ISO 8601 の時刻）。空・過ぎたら受け取らない */
  PLAYLOG_UNTIL?: string;
  /** Cloudflare Turnstile の鍵（wrangler secret put TURNSTILE_SECRET）。置いたら、通行証のない記録を受け取らない。空なら通行証を見ない */
  TURNSTILE_SECRET?: string;
}
/** 返したあとの仕事を頼む先（ExecutionContext の waitUntil だけを使う） */
export type Ctx = { waitUntil(p: Promise<unknown>): void };

/** スナップショットを作り直すまでの時間 */
export const BOARD_TTL = 10 * 60 * 1000;
/** 同じ ID の上書きの間隔 */
export const UPLOAD_GAP = 30 * 1000;
/** ゴーストに渡す席の数（残りの席は NPC） */
export const GHOST_SEATS = 4;
/** 席を選ぶのに引く点の数（1つの点から並びで取ると同じ顔ぶれがいつも一緒に出るため、いくつもの点から1人ずつ） */
const PICK_POINTS = 10;
const PICK_RANGE = 2 ** 31;
const BODY_MAX = 64 * 1024;
const QID = /^[a-z0-9-]{1,32}$/;
const MAX_QUESTIONS = 20;

/** 闘技場の席に選ぶ1人：組と乱数の点から、索引で1行だけ読む */
export const GHOST_SQL =
  'SELECT id, name, name_ok, rank, wearing, seen_ok, seen_ng, stats, pace FROM players WHERE league = ?1 AND hidden = 0 AND pick >= ?2 ORDER BY pick LIMIT 1';
/** 点から引いて足りなかったとき：索引の頭から、席の数の2倍まで（人が少ないときに取りこぼさない） */
export const GHOST_FILL_SQL =
  'SELECT id, name, name_ok, rank, wearing, seen_ok, seen_ng, stats, pace FROM players WHERE league = ?1 AND hidden = 0 ORDER BY pick LIMIT ?2';
/**
 * 名簿と石碑と闘技場のランキングのスナップショットを、D1 の中で JSON に組んで作り直す（Worker の CPU を使わない）。
 * 組ごとの最高点は JSON の文字列で持っているので、json() で中身のまま入れる
 */
const BOARD_BUILD_SQL = `INSERT OR REPLACE INTO board (k, rows, built_at)
  SELECT 1, json_group_array(json_array(id, CASE name_ok WHEN 1 THEN name ELSE ?1 END, rank, points, cards, vows, lord_q, abyss_best, abyss_at,
    league, wearing, json(arena_best))), ?2
  FROM players WHERE hidden = 0`;

export async function handle(req: Request, env: Env, ctx: Ctx, now: number): Promise<Response> {
  const cors = corsHeaders(req, env);
  const reply = (status: number, body: unknown) => new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' },
  });
  try {
    const url = new URL(req.url);
    const route = `${req.method} ${url.pathname}`;
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: { ...cors, 'Access-Control-Allow-Methods': 'GET, POST, DELETE', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' },
      });
    }
    if (route === 'POST /verify') return await postVerify(req, env, now, reply);
    if (route === 'POST /me') return await postMe(req, env, now, reply);
    if (route === 'DELETE /me') return await deleteMe(req, env, reply);
    if (route === 'GET /board') return await getBoard(env, ctx, now, reply);
    if (route === 'GET /ghosts') return await getGhosts(url, env, reply);
    if (route === 'POST /reports') return await postReport(req, env, now, reply);
    if (route === 'GET /reports') return await listReports(req, env, reply);
    const markId = req.method === 'POST' ? /^\/reports\/(\d{1,9})$/.exec(url.pathname)?.[1] : undefined;
    if (markId) return await markReport(req, env, Number(markId), now, reply);
    if (route === 'POST /playlog') return await postPlaylog(req, env, now, reply);
    if (route === 'GET /playlog') return await listPlaylog(req, url, env, reply);
    return reply(404, { ok: false, reason: 'not-found' });
  } catch (e) {
    console.error(e);
    return reply(500, { ok: false, reason: 'error' });
  }
}

type Reply = (status: number, body: unknown) => Response;

function corsHeaders(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get('Origin');
  const allow = env.ALLOW_ORIGINS.split(',').map(s => s.trim()).filter(Boolean);
  return origin && allow.includes(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : { Vary: 'Origin' };
}

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/** 体を読む（大きすぎれば null）。JSON として読めなければ undefined */
async function readBody(req: Request): Promise<unknown | null> {
  const text = await req.text();
  if (text.length > BODY_MAX) return null;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

type Existing = { secret_hash: string; updated_at: number; league: string | null; pick: number | null };

async function postMe(req: Request, env: Env, now: number, reply: Reply): Promise<Response> {
  const body = await readBody(req);
  if (body === null) return reply(413, { ok: false, reason: 'too-large' });
  const check = checkUpload(body);
  if (!check.ok) return reply(400, { ok: false, reason: check.reason });
  const u = check.value;
  if (env.TURNSTILE_SECRET && !(await passOk(env.TURNSTILE_SECRET, u.id, (body as { pass?: unknown }).pass, now))) return reply(403, { ok: false, reason: 'pass' });
  const hash = await sha256(u.secret);
  const old = await env.DB.prepare('SELECT secret_hash, updated_at, league, pick FROM players WHERE id = ?1').bind(u.id).first<Existing>();
  if (old && old.secret_hash !== hash) return reply(403, { ok: false, reason: 'secret' });
  if (old && now - old.updated_at < UPLOAD_GAP) return reply(429, { ok: false, reason: 'rate' });
  const nameShown = nameAllowed(u.name);
  if (!old) await insert(env, u, hash, nameShown, now);
  else await update(env, u, old, nameShown, now);
  return reply(200, { ok: true, nameShown });
}

// ===== ヘッドレスのブラウザを記録から外す（docs/backend.md「ヘッドレスのブラウザを記録から外す」） =====
/** 通行証の期限。タイトルで判定してから、この長さは判定なしで記録を送れる */
export const PASS_TTL = 7 * 24 * 60 * 60 * 1000;
const SITEVERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const ID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SECRET_SHAPE = /^[0-9a-f]{64}$/;
const TOKEN_MAX = 2048;

/** 通行証の署名：Turnstile の鍵で、ID と期限に HMAC-SHA256 をかける（表に残さないので、D1 に書く行が増えない） */
async function passSig(key: string, id: string, until: number): Promise<string> {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(`pass:${key}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(`${id}.${until}`));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function passOk(key: string, id: string, pass: unknown, now: number): Promise<boolean> {
  if (typeof pass !== 'string') return false;
  const m = /^(\d{1,16})\.([0-9a-f]{64})$/.exec(pass);
  if (!m || Number(m[1]) <= now) return false;
  return (await passSig(key, id, Number(m[1]))) === m[2];
}

/** タイトルで受けた Turnstile のトークンを Cloudflare に確かめ、通ったらその ID の通行証を返す */
async function postVerify(req: Request, env: Env, now: number, reply: Reply): Promise<Response> {
  if (!env.TURNSTILE_SECRET) return reply(404, { ok: false, reason: 'off' });
  const body = await readBody(req);
  if (body === null) return reply(413, { ok: false, reason: 'too-large' });
  const { id, secret, token } = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  if (typeof id !== 'string' || !ID_SHAPE.test(id) || typeof secret !== 'string' || !SECRET_SHAPE.test(secret)) return reply(400, { ok: false, reason: 'shape' });
  if (typeof token !== 'string' || !token || token.length > TOKEN_MAX) return reply(400, { ok: false, reason: 'shape' });
  // ほかの人の ID に通行証を取らせない（その ID の行があれば、鍵が合うときだけ）
  const old = await env.DB.prepare('SELECT secret_hash FROM players WHERE id = ?1').bind(id).first<{ secret_hash: string }>();
  if (old && old.secret_hash !== (await sha256(secret))) return reply(403, { ok: false, reason: 'secret' });
  const form = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token });
  const ip = req.headers.get('CF-Connecting-IP');
  if (ip) form.set('remoteip', ip);
  const res = await fetch(SITEVERIFY, { method: 'POST', body: form });
  const out = (await res.json().catch(() => ({}))) as { success?: unknown };
  if (out.success !== true) return reply(403, { ok: false, reason: 'token' });
  const until = now + PASS_TTL;
  return reply(200, { ok: true, pass: `${until}.${await passSig(env.TURNSTILE_SECRET, id, until)}`, until });
}

/** 共通の列（名簿と石碑・確かめに使う） */
function baseCols(u: Upload, nameShown: boolean, now: number): Record<string, unknown> {
  return {
    name: u.name, name_ok: nameShown ? 1 : 0, rank: u.rank, points: u.points, cards: u.cards,
    vows: u.dungeon?.vows ?? null, lord_q: u.dungeon?.lordQ ?? null, abyss_best: u.abyss?.best ?? null, abyss_at: u.abyss?.at ?? null,
    stats: JSON.stringify(u.stats), ver: u.ver, updated_at: now,
  };
}
/** 闘技場の列（索引の列 league・pick は別に扱う） */
const arenaCols = (a: NonNullable<Upload['arena']>): Record<string, unknown> => ({
  wearing: a.wearing, seen_ok: joinIds(a.seenOk), seen_ng: joinIds(a.seenNg), pace: JSON.stringify(a.pace),
  // 前の版のゲームは最高点を送らないので、残っている値を消さない
  ...(a.best ? { arena_best: JSON.stringify(a.best) } : {}),
});
const newPick = () => Math.floor(Math.random() * PICK_RANGE);

async function insert(env: Env, u: Upload, hash: string, nameShown: boolean, now: number) {
  const cols: Record<string, unknown> = { id: u.id, secret_hash: hash, ...baseCols(u, nameShown, now) };
  if (u.arena) Object.assign(cols, arenaCols(u.arena), { league: u.arena.league, pick: newPick() });
  const keys = Object.keys(cols);
  await env.DB.prepare(`INSERT INTO players (${keys.join(', ')}) VALUES (${keys.map((_, i) => `?${i + 1}`).join(', ')})`).bind(...Object.values(cols)).run();
}

/** 上書き。索引の列（league・pick）は値が変わるときだけ入れる（入れると索引のぶん書く行が増えるため） */
async function update(env: Env, u: Upload, old: Existing, nameShown: boolean, now: number) {
  const cols = baseCols(u, nameShown, now);
  if (u.arena) {
    Object.assign(cols, arenaCols(u.arena));
    if (old.league !== u.arena.league) cols.league = u.arena.league;
    if (old.pick === null) cols.pick = newPick();
  }
  const keys = Object.keys(cols);
  await env.DB.prepare(`UPDATE players SET ${keys.map((k, i) => `${k} = ?${i + 1}`).join(', ')} WHERE id = ?${keys.length + 1}`)
    .bind(...Object.values(cols), u.id).run();
}

async function deleteMe(req: Request, env: Env, reply: Reply): Promise<Response> {
  const body = await readBody(req);
  if (!body || typeof body !== 'object') return reply(400, { ok: false, reason: 'shape' });
  const { id, secret } = body as { id?: unknown; secret?: unknown };
  if (typeof id !== 'string' || typeof secret !== 'string') return reply(400, { ok: false, reason: 'shape' });
  const old = await env.DB.prepare('SELECT secret_hash FROM players WHERE id = ?1').bind(id).first<{ secret_hash: string }>();
  if (old && old.secret_hash !== (await sha256(secret))) return reply(403, { ok: false, reason: 'secret' });
  if (old) await env.DB.prepare('DELETE FROM players WHERE id = ?1').bind(id).run();
  return reply(200, { ok: true });
}

async function getBoard(env: Env, ctx: Ctx, now: number, reply: Reply): Promise<Response> {
  if (env.OFF === '1') return reply(200, { rows: [], builtAt: now });
  const build = () => env.DB.prepare(BOARD_BUILD_SQL).bind(HIDDEN_NAME, now).run();
  let snap = await env.DB.prepare('SELECT rows, built_at FROM board WHERE k = 1').first<{ rows: string; built_at: number }>();
  if (!snap) {
    // はじめての1回だけは、作ってから返す
    await build();
    snap = await env.DB.prepare('SELECT rows, built_at FROM board WHERE k = 1').first<{ rows: string; built_at: number }>();
  } else if (now - snap.built_at >= BOARD_TTL) {
    ctx.waitUntil(build());
  }
  // rows はもう JSON なので、読み直さずにつなぐ（CPU を使わない）
  return reply(200, `{"rows":${snap?.rows ?? '[]'},"builtAt":${snap?.built_at ?? now}}`);
}

// ===== 問題のまちがいの報告 =====
/** 同じ人から1日に受け取る数 */
export const REPORT_PER_DAY = 10;
/** 未処理がこれだけ溜まったら受け取らない（読む側の手間と、大量に送りつけられたときの D1 の書く行数を抑える） */
export const REPORT_OPEN_MAX = 300;
/** 読む口が一度に返す数 */
const REPORT_PAGE = 20;
const NOTE_MAX = 500;
const DAY = 24 * 60 * 60 * 1000;
const BUILD = /^[0-9a-z]{1,40}$/;
const MARKS = ['pr', 'ok', 'unclear'];

async function postReport(req: Request, env: Env, now: number, reply: Reply): Promise<Response> {
  const body = await readBody(req);
  if (body === null) return reply(413, { ok: false, reason: 'too-large' });
  const { qid, build, text } = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const trimmed = typeof text === 'string' ? text.trim() : '';
  if (typeof qid !== 'string' || !QID.test(qid) || typeof build !== 'string' || !BUILD.test(build) || !trimmed || trimmed.length > REPORT_TEXT_MAX) {
    return reply(400, { ok: false, reason: 'shape' });
  }
  const who = await sha256(`report:${req.headers.get('CF-Connecting-IP') ?? ''}`);
  const since = now - DAY;
  const [mine, open] = await env.DB.batch<{ n: number; same: number }>([
    env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(qid = ?3), 0) AS same FROM reports WHERE who = ?1 AND created_at > ?2').bind(who, since, qid),
    env.DB.prepare("SELECT COUNT(*) AS n, 0 AS same FROM reports WHERE status = 'open'"),
  ]);
  const m = mine.results[0];
  if (m.same > 0) return reply(409, { ok: false, reason: 'dup' });
  if (m.n >= REPORT_PER_DAY) return reply(429, { ok: false, reason: 'rate' });
  if (open.results[0].n >= REPORT_OPEN_MAX) return reply(503, { ok: false, reason: 'full' });
  await env.DB.prepare('INSERT INTO reports (qid, build, body, who, created_at) VALUES (?1, ?2, ?3, ?4, ?5)').bind(qid, build, trimmed, who, now).run();
  return reply(200, { ok: true });
}

/** 読む口の合言葉が合っているか（長さと中身で時間が変わらないよう、ハッシュどうしを全部比べる） */
async function authorized(req: Request, env: Env): Promise<boolean> {
  const want = env.REPORT_TOKEN ?? '';
  const got = /^Bearer (.+)$/.exec(req.headers.get('Authorization') ?? '')?.[1] ?? '';
  if (!want || !got) return false;
  const [a, b] = await Promise.all([sha256(want), sha256(got)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function listReports(req: Request, env: Env, reply: Reply): Promise<Response> {
  if (!(await authorized(req, env))) return reply(401, { ok: false, reason: 'token' });
  const [rows, count] = await env.DB.batch<Record<string, unknown>>([
    env.DB.prepare("SELECT id, qid, build, body AS text, created_at AS at FROM reports WHERE status = 'open' ORDER BY id LIMIT ?1").bind(REPORT_PAGE),
    env.DB.prepare("SELECT COUNT(*) AS n FROM reports WHERE status = 'open'"),
  ]);
  return reply(200, { reports: rows.results, open: count.results[0].n });
}

/** 処理した報告に印を付ける。未処理のものにだけ付けられる（合言葉で、処理した記録や報告の中身は書きかえられない） */
async function markReport(req: Request, env: Env, id: number, now: number, reply: Reply): Promise<Response> {
  if (!(await authorized(req, env))) return reply(401, { ok: false, reason: 'token' });
  const body = await readBody(req);
  const { status, note } = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  if (typeof status !== 'string' || !MARKS.includes(status) || typeof note !== 'string' || note.length > NOTE_MAX) {
    return reply(400, { ok: false, reason: 'shape' });
  }
  const r = await env.DB.prepare("UPDATE reports SET status = ?1, note = ?2, handled_at = ?3 WHERE id = ?4 AND status = 'open'").bind(status, note, now, id).run();
  if (r.meta.changes) return reply(200, { ok: true });
  const exists = await env.DB.prepare('SELECT 1 AS x FROM reports WHERE id = ?1').bind(id).first();
  return exists ? reply(409, { ok: false, reason: 'handled' }) : reply(404, { ok: false, reason: 'not-found' });
}


type GhostRow = { id: string; name: string; name_ok: number; rank: GhostData['rank']; wearing: string | null; seen_ok: string; seen_ng: string; stats: string; pace: string };

async function getGhosts(url: URL, env: Env, reply: Reply): Promise<Response> {
  const league = url.searchParams.get('league') as LeagueKey;
  const me = url.searchParams.get('me') ?? '';
  const qids = (url.searchParams.get('q') ?? '').split(',').filter(Boolean);
  const seed = Number(url.searchParams.get('r') ?? 0);
  if (!LEAGUE_KEYS.includes(league) || !qids.length || qids.length > MAX_QUESTIONS || !qids.every(q => QID.test(q)) || !Number.isFinite(seed)) {
    return reply(400, { ok: false, reason: 'shape' });
  }
  if (env.OFF === '1') return reply(200, { ghosts: [] });
  const rng = seededRng(seed);
  const points = Array.from({ length: PICK_POINTS }, () => Math.floor(rng() * PICK_RANGE));
  const results = await env.DB.batch<GhostRow>(points.map(p => env.DB.prepare(GHOST_SQL).bind(league, p)));
  const seen = new Set<string>([me]);
  const ghosts: GhostData[] = [];
  const take = (rows: GhostRow[]) => {
    for (const row of rows) {
      if (ghosts.length >= GHOST_SEATS || seen.has(row.id)) continue;
      seen.add(row.id);
      ghosts.push({
        name: row.name_ok === 1 ? row.name : HIDDEN_NAME, rank: row.rank, wearing: row.wearing,
        known: knownOf(row.seen_ok, row.seen_ng, qids), stats: JSON.parse(row.stats), pace: JSON.parse(row.pace),
      });
    }
  };
  take(results.flatMap(r => r.results.slice(0, 1)));
  // 点が近くに固まって足りなかったら（人が少ないときに起きやすい）、索引の頭から足す
  if (ghosts.length < GHOST_SEATS) take((await env.DB.prepare(GHOST_FILL_SQL).bind(league, GHOST_SEATS * 2).all<GhostRow>()).results);
  return reply(200, { ghosts });
}

// ===== テストプレイの記録（src/playlog.ts） =====
/** 1つの束の行の数の上限 */
export const PLAYLOG_BATCH_MAX = 200;
/** 表の行（束）の数の上限。数えずに済むよう、いちばん大きい ID で見る */
export const PLAYLOG_ROWS_MAX = 50_000;
/** 読む口が一度に返す束の数 */
const PLAYLOG_PAGE = 500;
/** 同じ端末の送りが重なって入れられなかったときに読み直す回数 */
const PLAYLOG_TRIES = 3;
const DEVICE = /^[0-9a-f-]{36}$/;
const UA_MAX = 200;

async function postPlaylog(req: Request, env: Env, now: number, reply: Reply): Promise<Response> {
  const until = Date.parse(env.PLAYLOG_UNTIL ?? '');
  if (!(now < until)) return reply(403, { ok: false, reason: 'closed' });
  const body = await readBody(req);
  if (body === null) return reply(413, { ok: false, reason: 'too-large' });
  const { device, build, ua, entries } = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const okEntry = (e: unknown) => {
    if (!e || typeof e !== 'object') return false;
    const { t, at, seq } = e as { t?: unknown; at?: unknown; seq?: unknown };
    return typeof t === 'string' && Number.isFinite(at) && (seq === undefined || (Number.isSafeInteger(seq) && (seq as number) > 0));
  };
  if (typeof device !== 'string' || !DEVICE.test(device) || typeof build !== 'string' || !BUILD.test(build) || typeof ua !== 'string'
    || !Array.isArray(entries) || !entries.length || entries.length > PLAYLOG_BATCH_MAX || !entries.every(okEntry)) {
    return reply(400, { ok: false, reason: 'shape' });
  }
  const last = await env.DB.prepare('SELECT MAX(id) AS id FROM playlog').first<{ id: number | null }>();
  if ((last?.id ?? 0) >= PLAYLOG_ROWS_MAX) return reply(503, { ok: false, reason: 'full' });
  const seqOf = (e: unknown) => (e as { seq?: number }).seq;
  if (!entries.some(e => seqOf(e) !== undefined)) {
    await env.DB.prepare('INSERT INTO playlog (device, build, ua, body, n, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
      .bind(device, build, ua.slice(0, UA_MAX), JSON.stringify(entries), entries.length, now).run();
    return reply(200, { ok: true });
  }
  // 端末が返事を受けられずに送り直した行（受け取り済みの通し番号）を捨てる。読んだあとにほかの送りが入っていたら入れず、読み直す
  for (let i = 0; i < PLAYLOG_TRIES; i++) {
    const had = (await env.DB.prepare('SELECT COALESCE(MAX(last_seq), 0) AS s FROM playlog WHERE device = ?1').bind(device).first<{ s: number }>())!.s;
    const fresh = entries.filter(e => (seqOf(e) ?? Infinity) > had);
    if (!fresh.length) return reply(200, { ok: true });
    const lastSeq = Math.max(had, ...fresh.map(e => seqOf(e) ?? 0));
    const r = await env.DB.prepare(`INSERT INTO playlog (device, build, ua, body, n, created_at, last_seq)
      SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE (SELECT COALESCE(MAX(last_seq), 0) FROM playlog WHERE device = ?1) = ?8`)
      .bind(device, build, ua.slice(0, UA_MAX), JSON.stringify(fresh), fresh.length, now, lastSeq, had).run();
    if (r.meta.changes) return reply(200, { ok: true });
  }
  return reply(503, { ok: false, reason: 'busy' });
}

/** 束を古い順に返す（合言葉は報告の読む口と同じ）。?after=ID でその後から。中身の JSON は D1 の中で組む（Worker の CPU を使わない） */
async function listPlaylog(req: Request, url: URL, env: Env, reply: Reply): Promise<Response> {
  if (!(await authorized(req, env))) return reply(401, { ok: false, reason: 'token' });
  const after = Number(url.searchParams.get('after') ?? 0);
  if (!Number.isInteger(after) || after < 0) return reply(400, { ok: false, reason: 'shape' });
  const r = await env.DB.prepare(`SELECT json_group_array(json_object('id', id, 'device', device, 'build', build, 'ua', ua, 'at', created_at, 'entries', json(body))) AS rows
    FROM (SELECT * FROM playlog WHERE id > ?1 ORDER BY id LIMIT ?2)`).bind(after, PLAYLOG_PAGE).first<{ rows: string }>();
  return reply(200, `{"rows":${r?.rows ?? '[]'}}`);
}
