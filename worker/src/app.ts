// 記録の置き場（docs/backend.md）の中身。入口は index.ts（workerd は入口のファイルから定数などを export すると起動しないため分ける）：記録を送る・名簿と石碑の一覧・闘技場のゴースト・記録を消す。
// 無料枠に収めるため、名簿と石碑は10分ごとに作る1行のスナップショットで返し、ゴーストは索引で1人ずつ引く
import { checkUpload, joinIds, knownOf, HIDDEN_NAME, LEAGUE_KEYS, type GhostData, type LeagueKey, type Upload } from '../../src/shared/record';
import { nameAllowed } from '../../src/shared/names';

export interface Env {
  DB: D1Database;
  /** 記録を読み書きしてよいページのオリジン（「,」区切り） */
  ALLOW_ORIGINS: string;
  /** "1" なら一覧とゴーストを空で返す */
  OFF?: string;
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
/** 名簿と石碑のスナップショットを、D1 の中で JSON に組んで作り直す（Worker の CPU を使わない） */
const BOARD_BUILD_SQL = `INSERT OR REPLACE INTO board (k, rows, built_at)
  SELECT 1, json_group_array(json_array(id, CASE name_ok WHEN 1 THEN name ELSE ?1 END, rank, points, cards, vows, lord_q)), ?2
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
    if (route === 'POST /me') return await postMe(req, env, now, reply);
    if (route === 'DELETE /me') return await deleteMe(req, env, reply);
    if (route === 'GET /board') return await getBoard(env, ctx, now, reply);
    if (route === 'GET /ghosts') return await getGhosts(url, env, reply);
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
  const hash = await sha256(u.secret);
  const old = await env.DB.prepare('SELECT secret_hash, updated_at, league, pick FROM players WHERE id = ?1').bind(u.id).first<Existing>();
  if (old && old.secret_hash !== hash) return reply(403, { ok: false, reason: 'secret' });
  if (old && now - old.updated_at < UPLOAD_GAP) return reply(429, { ok: false, reason: 'rate' });
  const nameShown = nameAllowed(u.name);
  if (!old) await insert(env, u, hash, nameShown, now);
  else await update(env, u, old, nameShown, now);
  return reply(200, { ok: true, nameShown });
}

/** 共通の列（名簿と石碑・確かめに使う） */
function baseCols(u: Upload, nameShown: boolean, now: number): Record<string, unknown> {
  return {
    name: u.name, name_ok: nameShown ? 1 : 0, rank: u.rank, points: u.points, cards: u.cards,
    vows: u.dungeon?.vows ?? null, lord_q: u.dungeon?.lordQ ?? null, stats: JSON.stringify(u.stats), ver: u.ver, updated_at: now,
  };
}
/** 闘技場の列（索引の列 league・pick は別に扱う） */
const arenaCols = (a: NonNullable<Upload['arena']>): Record<string, unknown> => ({
  wearing: a.wearing, seen_ok: joinIds(a.seenOk), seen_ng: joinIds(a.seenNg), pace: JSON.stringify(a.pace),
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

/** 大会の種から決まる乱数（mulberry32） */
function rngOf(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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
  const rng = rngOf(seed);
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
