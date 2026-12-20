// 記録の置き場（docs/backend.md）との通信：記録を送る・名簿と石碑の一覧を取る・闘技場のゴーストを取る。
// 置き場の URL（ビルドのときの VITE_API）が空なら通信しない。失敗は画面に出さず、残っている一覧かNPCだけで遊べるようにする
import type { Save } from './progress';
import type { Member } from './roster';
import { arenaOf, LEAGUE_IDS, type ArenaRecord, type LeagueId } from './arena';
import { TITLES, type TitleId } from './arenaTitles';
import type { Ranker } from './arenaRanking';
import { collectionRate } from './cards';
import { deviceId, dropSent, logOn, takeBatch } from './playlog';
import { checkUpload, FORM_IDS, GENRE_IDS, REPORT_TEXT_MAX, type BoardRow, type GhostData, type Pair, type Upload } from './shared/record';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
/** 通信に使うもの（テストで差しかえる） */
export type Net = {
  /** 置き場の URL（末尾の / なし）。空なら通信しない */
  api: string;
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  store: Store;
  now: () => number;
  /** Turnstile のサイトキー（ビルドのときの VITE_TURNSTILE_SITEKEY）。あれば、通行証が無いと記録を送らない */
  sitekey?: string;
};

export const defaultNet = (): Net => ({
  api: String(import.meta.env.VITE_API ?? '').replace(/\/+$/, ''),
  fetch: (url, init) => fetch(url, init),
  store: localStorage,
  now: () => Date.now(),
  sitekey: String(import.meta.env.VITE_TURNSTILE_SITEKEY ?? ''),
});

/** 返事を待つ長さ（闘技場の入場の演出のあいだに待つ） */
export const TIMEOUT = 2500;
/** 前に送ってから、次に送るまでの間（置き場の上書きは30秒に1回まで） */
export const SEND_GAP = 60 * 1000;
/** 名簿の一覧を取り直すまでの間（置き場のスナップショットも10分ごとに作り直す） */
export const BOARD_TTL = 10 * 60 * 1000;

// ===== 自分の ID と鍵 =====
const ME_KEY = 'qa-isekai-quest/me';
export type MeState = {
  id: string;
  /** 上書きの鍵。置き場には SHA-256 だけが残る */
  secret: string;
  /** ほかの転生者に記録を見せる（初めは見せる。2026-12-08） */
  share: boolean;
  /** 前に送った時刻と中身（変わっていなければ送らない） */
  sentAt: number;
  sent: string;
  /** 置き場が、名前をほかの人に出せると言ったか（NG の言葉なら false） */
  nameShown: boolean;
  /** 「見せない」にしたが、置き場からまだ消してもらえていない（次の機会に消し直す） */
  unshare: boolean;
  /** 置き場がくれた通行証と、その期限（ヘッドレスのブラウザを記録から外すため。タイトルで判定して取る） */
  pass: string;
  passUntil: number;
};

const hex = (bytes: Uint8Array) => [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
/** 自分の ID と鍵（無ければ作る）。はじめから遊び直しても同じ ID のまま（Save とは別に残す） */
export function meState(store: Store): MeState {
  try {
    const d = JSON.parse(store.getItem(ME_KEY) ?? 'null');
    if (d && typeof d.id === 'string' && typeof d.secret === 'string') {
      return {
        id: d.id, secret: d.secret, share: d.share !== false, sentAt: Number(d.sentAt) || 0, sent: typeof d.sent === 'string' ? d.sent : '',
        nameShown: d.nameShown !== false, unshare: d.unshare === true,
        pass: typeof d.pass === 'string' ? d.pass : '', passUntil: Number(d.passUntil) || 0,
      };
    }
  } catch {
    // 読めなければ作り直す
  }
  const me: MeState = { id: crypto.randomUUID(), secret: hex(crypto.getRandomValues(new Uint8Array(32))), share: true, sentAt: 0, sent: '', nameShown: true, unshare: false, pass: '', passUntil: 0 };
  saveMe(store, me);
  return me;
}
function saveMe(store: Store, me: MeState) {
  try {
    store.setItem(ME_KEY, JSON.stringify(me));
  } catch {
    // 残せなくても遊べる
  }
}

// ===== 送る記録 =====
const pair = (v: { answered: number; correct: number } | undefined): Pair => [v?.answered ?? 0, v?.correct ?? 0];

/** Save から、置き場に送る記録を作る */
export function uploadOf(s: Save, me: Pick<MeState, 'id' | 'secret'>): Upload {
  const rec = arenaOf(s);
  const u: Upload = {
    ver: 1, id: me.id, secret: me.secret,
    name: s.name, rank: s.rank, points: s.points, cards: collectionRate(s).owned,
    stats: Object.fromEntries(GENRE_IDS.map(g => [g, pair(s.stats[g])])) as Upload['stats'],
  };
  if (s.tally.dungeonLordQ > 0) u.dungeon = { vows: s.tally.dungeonVows, lordQ: s.tally.dungeonLordQ };
  if (s.tally.abyssBest > 0) u.abyss = { best: s.tally.abyssBest, at: s.tally.abyssAt };
  if (rec.entries > 0) {
    const seen = Object.entries(s.seen);
    u.arena = {
      league: rec.league, wearing: rec.wearing,
      seenOk: seen.filter(([, v]) => v.ok).map(([id]) => id),
      seenNg: seen.filter(([, v]) => !v.ok).map(([id]) => id),
      pace: Object.fromEntries(FORM_IDS.flatMap(f => (rec.pace[f] ? [[f, [rec.pace[f]!.n, rec.pace[f]!.sum]]] : []))),
      best: Object.fromEntries(LEAGUE_IDS.flatMap(l => (rec.bestBy[l] ? [[l, [rec.bestBy[l]!.points, rec.bestBy[l]!.at]]] : []))),
    };
  }
  return u;
}

/** 返事を TIMEOUT まで待つ fetch。待ちきれない・通信できないときは null */
async function request(net: Net, path: string, init: RequestInit = {}): Promise<Response | null> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT);
  try {
    return await net.fetch(`${net.api}${path}`, { ...init, signal: abort.signal });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// ===== 通行証（docs/backend.md「ヘッドレスのブラウザを記録から外す」） =====
/** 期限までこれを切ったら、次にタイトルを出したときに判定し直す（遊んでいる途中で期限が切れないように） */
export const PASS_RENEW = 3 * 24 * 60 * 60 * 1000;

/** タイトルで Turnstile の判定をするか：サイトキーのあるビルドで、記録を見せる設定で、通行証が無いか期限が近いとき */
export function needsPass(net: Net = defaultNet()): boolean {
  if (!net.api || !net.sitekey) return false;
  const me = meState(net.store);
  return me.share && me.passUntil - net.now() <= PASS_RENEW;
}

/** Turnstile のトークンを置き場に確かめてもらい、通行証を覚える。もらえなければ false（記録が載らないだけで、遊ぶのは変わらない） */
export async function fetchPass(token: string, net: Net = defaultNet()): Promise<boolean> {
  if (!net.api) return false;
  const me = meState(net.store);
  const res = await request(net, '/verify', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ id: me.id, secret: me.secret, token }) });
  if (!res?.ok) return false;
  const body = (await res.json().catch(() => ({}))) as { pass?: unknown; until?: unknown };
  if (typeof body.pass !== 'string' || typeof body.until !== 'number') return false;
  saveMe(net.store, { ...meState(net.store), pass: body.pass, passUntil: body.until });
  return true;
}

let sending = false;
export type SyncResult = 'off' | 'same' | 'wait' | 'sent' | 'failed' | 'busy' | 'nopass';
/**
 * 記録を送る：名簿・石碑・闘技場に出る値が前に送ったときから変わっていて、前に送ってから SEND_GAP たっていれば。
 * 送れなかったら、次に呼ばれたときに送り直す（ギルドに戻ったとき・闘技場の大会を終えたとき）
 */
export async function syncRecord(s: Save, net: Net = defaultNet()): Promise<SyncResult> {
  if (!net.api || !s.name) return 'off';
  const me = meState(net.store);
  if (!me.share) {
    if (me.unshare) await unshareRemote(net);
    return 'off';
  }
  const u = uploadOf(s, me);
  const { id: _id, secret: _secret, ...content } = u;
  const sent = JSON.stringify(content);
  if (sent === me.sent) return 'same';
  if (net.now() - me.sentAt < SEND_GAP) return 'wait';
  // 置き場ではじかれる記録は送らない（数を仮に決めた境目に、まともな人がかかったときも通信を増やさない）
  if (!checkUpload(u).ok) return 'same';
  // 通行証が無ければ送らない（置き場ではじかれるだけなので）。判定は次にタイトルを出したとき
  const gated = !!net.sitekey;
  if (gated && me.passUntil <= net.now()) return 'nopass';
  if (sending) return 'busy';
  sending = true;
  try {
    const res = await request(net, '/me', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(gated ? { ...u, pass: me.pass } : u) });
    if (res?.status === 403) {
      const why = (await res.json().catch(() => ({}))) as { reason?: unknown };
      if (why.reason === 'pass') saveMe(net.store, { ...meState(net.store), pass: '', passUntil: 0 });
    }
    if (!res?.ok) return 'failed';
    const body = (await res.json().catch(() => ({}))) as { nameShown?: unknown };
    saveMe(net.store, { ...meState(net.store), sentAt: net.now(), sent, nameShown: body.nameShown !== false });
    return 'sent';
  } finally {
    sending = false;
  }
}

/** ほかの転生者に記録を見せるか。見せないなら、置き場の記録を消してもらう（消せなければ次の機会に消し直す） */
export async function setShare(on: boolean, net: Net = defaultNet()): Promise<void> {
  saveMe(net.store, { ...meState(net.store), share: on, sent: '', sentAt: 0, unshare: !on });
  if (!on) await unshareRemote(net);
}
/** 置き場から自分の記録を消してもらう。消せたら、消し直しの印を外す */
async function unshareRemote(net: Net): Promise<void> {
  if (!net.api) return;
  const me = meState(net.store);
  const res = await request(net, '/me', { method: 'DELETE', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ id: me.id, secret: me.secret }) });
  if (res?.ok) saveMe(net.store, { ...meState(net.store), unshare: false });
}

// ===== 名簿と石碑の一覧 =====
const BOARD_KEY = 'qa-isekai-quest/board';
type BoardCache = { at: number; rows: BoardRow[] };
function boardCache(store: Store): BoardCache | null {
  try {
    const d = JSON.parse(store.getItem(BOARD_KEY) ?? 'null');
    return d && typeof d.at === 'number' && Array.isArray(d.rows) ? d : null;
  } catch {
    return null;
  }
}

let boardLoading: Promise<boolean> | null = null;
/** 一覧が古ければ取り直す。取り直して変わったら true（名簿を描き直す）。取りに行っているあいだの呼び出しは、通信を重ねない */
export async function refreshBoard(net: Net = defaultNet()): Promise<boolean> {
  if (!net.api) return false;
  const cache = boardCache(net.store);
  if (cache && net.now() - cache.at < BOARD_TTL) return false;
  if (boardLoading) return boardLoading.then(() => false);
  boardLoading = loadBoard(net);
  try {
    return await boardLoading;
  } finally {
    boardLoading = null;
  }
}
async function loadBoard(net: Net): Promise<boolean> {
  const res = await request(net, '/board');
  if (!res?.ok) return false;
  const body = (await res.json().catch(() => null)) as { rows?: unknown } | null;
  if (!body || !Array.isArray(body.rows)) return false;
  try {
    net.store.setItem(BOARD_KEY, JSON.stringify({ at: net.now(), rows: body.rows }));
  } catch {
    return false;
  }
  return true;
}

const isRow = (r: unknown): r is BoardRow =>
  Array.isArray(r) && typeof r[0] === 'string' && typeof r[1] === 'string' && typeof r[2] === 'string' && typeof r[3] === 'number' && typeof r[4] === 'number';

/** 残っている一覧の、ほかの本物の転生者（自分の行は外す。自分はいまの Save から足す） */
export function boardOthers(store: Store = localStorage): Member[] {
  const cache = boardCache(store);
  if (!cache) return [];
  const myId = meState(store).id;
  return cache.rows.filter(isRow).filter(r => r[0] !== myId).map(([, name, rank, points, cards, vows, lordQ, best, at]) => ({
    name, rank, points, cards, me: false,
    ...(typeof vows === 'number' && typeof lordQ === 'number' ? { dungeon: { vows, lordQ } } : {}),
    ...(typeof best === 'number' && typeof at === 'number' ? { abyss: { best, at } } : {}),
  }));
}

/** 残っている一覧の、闘技場に出たほかの本物の転生者（闘技場のランキングに並べる。自分の行は外す） */
export function boardRankers(store: Store = localStorage): Ranker[] {
  const cache = boardCache(store);
  if (!cache) return [];
  const myId = meState(store).id;
  return cache.rows.filter(isRow).filter(r => r[0] !== myId && LEAGUE_IDS.includes(r[9] as LeagueId)).map(r => {
    const bestBy: ArenaRecord['bestBy'] = {};
    const best = r[11];
    if (best && typeof best === 'object') {
      for (const l of LEAGUE_IDS) {
        const p = best[l];
        if (Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number') bestBy[l] = { points: p[0], at: p[1] };
      }
    }
    const wearing = typeof r[10] === 'string' && r[10] in TITLES ? (r[10] as TitleId) : null;
    return { name: r[1], league: r[9] as LeagueId, wearing, bestBy, me: false };
  });
}

// ===== 闘技場のゴースト =====
const isGhost = (g: unknown): g is GhostData => {
  const d = g as GhostData;
  return !!d && typeof d.name === 'string' && typeof d.rank === 'string' && Array.isArray(d.known) && !!d.stats && typeof d.stats === 'object' && !!d.pace && typeof d.pace === 'object';
};

/** 同じ組のゴーストを取る。取れなければ空（大会はNPCだけで組む） */
export async function fetchGhosts(league: LeagueId, qids: string[], seed: number, net: Net = defaultNet()): Promise<GhostData[]> {
  if (!net.api) return [];
  const q = new URLSearchParams({ league, me: meState(net.store).id, q: qids.join(','), r: String(seed) });
  const res = await request(net, `/ghosts?${q}`);
  if (!res?.ok) return [];
  const body = (await res.json().catch(() => null)) as { ghosts?: unknown } | null;
  return body && Array.isArray(body.ghosts) ? body.ghosts.filter(isGhost).filter(g => g.known.length === qids.length) : [];
}

// ===== 問題のまちがいの報告 =====
/** いま遊んでいるゲームの版（ビルドのときの VITE_BUILD。GitHub Actions ではコミットの SHA） */
export const BUILD = String(import.meta.env.VITE_BUILD ?? '');
export type ReportResult = 'sent' | 'off' | 'empty' | 'long' | 'dup' | 'rate' | 'full' | 'failed';
const REPORT_REJECTS: readonly ReportResult[] = ['dup', 'rate', 'full'];

/** 問題のまちがいの報告を送る。送るのは問題の ID・ゲームの版・意見だけ（問題文は置き場の側でリポジトリから引く） */
export async function sendReport(qid: string, text: string, net: Net = defaultNet(), build = BUILD): Promise<ReportResult> {
  if (!net.api) return 'off';
  const body = text.trim();
  if (!body) return 'empty';
  if (body.length > REPORT_TEXT_MAX) return 'long';
  const ver = build.toLowerCase().replace(/[^0-9a-z]/g, '').slice(0, 12) || 'dev';
  const res = await request(net, '/reports', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ qid, build: ver, text: body }) });
  if (!res) return 'failed';
  if (res.ok) return 'sent';
  const reason = ((await res.json().catch(() => null)) as { reason?: unknown } | null)?.reason;
  return REPORT_REJECTS.find(r => r === reason) ?? 'failed';
}

// ===== テストプレイの記録（src/playlog.ts） =====
export type PlaylogResult = 'off' | 'empty' | 'sent' | 'closed' | 'failed' | 'busy';
let playlogBusy = false;

/**
 * 送る箱の頭から1回ぶんを置き場へ送り、送れたら箱から消す。closed は置き場の受け取りの期限が過ぎた。
 * keepalive は、ページを離れる・隠れるときに送り切るため（fetch の keepalive は 64KB まで。1回ぶんはそれより小さい）
 */
export async function sendPlaylog(net: Net = defaultNet(), build = BUILD, ua = navigator.userAgent, keepalive = false): Promise<PlaylogResult> {
  if (!net.api || !logOn(net.store)) return 'off';
  if (playlogBusy) return 'busy';
  const batch = takeBatch(net.store);
  if (!batch.count) return 'empty';
  playlogBusy = true;
  try {
    if (!batch.entries.length) {
      dropSent(net.store, batch.count);
      return 'empty';
    }
    const ver = build.toLowerCase().replace(/[^0-9a-z]/g, '').slice(0, 12) || 'dev';
    const body = JSON.stringify({ device: deviceId(net.store), build: ver, ua: ua.slice(0, 200), entries: batch.entries });
    const res = await request(net, '/playlog', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body, ...(keepalive ? { keepalive: true } : {}) });
    if (res?.ok) {
      dropSent(net.store, batch.count);
      return 'sent';
    }
    const reason = res ? ((await res.json().catch(() => null)) as { reason?: unknown } | null)?.reason : undefined;
    return reason === 'closed' ? 'closed' : 'failed';
  } finally {
    playlogBusy = false;
  }
}
