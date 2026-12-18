-- 記録の置き場の表（docs/backend.md の「保存する形」）

-- 1人1行。記録を送るたびに上書きする
CREATE TABLE IF NOT EXISTS players (
  id          TEXT PRIMARY KEY,
  secret_hash TEXT NOT NULL,
  name        TEXT NOT NULL,
  name_ok     INTEGER NOT NULL,
  hidden      INTEGER NOT NULL DEFAULT 0,
  rank        TEXT NOT NULL,
  points      INTEGER NOT NULL,
  cards       INTEGER NOT NULL,
  vows        INTEGER,
  lord_q      INTEGER,
  -- 奈落の大迷宮で倒したいちばん深い階と、そこに初めて着いた時刻（2026-12-11 に足した。前からある表には migrations/0002_abyss.sql で足す）
  abyss_best  INTEGER,
  abyss_at    INTEGER,
  stats       TEXT NOT NULL,
  league      TEXT,
  wearing     TEXT,
  seen_ok     TEXT,
  seen_ng     TEXT,
  pace        TEXT,
  pick        INTEGER,
  -- 組ごとの決勝の最高点 {"unit":[点,時刻],...}（闘技場のランキング。2026-12-13 に足した。前からある表には migrations/0003_arena_best.sql で足す）
  arena_best  TEXT,
  ver         INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
-- 闘技場の席に選ぶための索引（名簿と石碑はスナップショットで出すので索引を作らない）
CREATE INDEX IF NOT EXISTS players_pick ON players(league, pick) WHERE league IS NOT NULL AND hidden = 0;

-- 問題のまちがいの報告（docs/backend.md の「問題のまちがいの報告」）。1日1回、クラウドの定期実行が未処理を読み、シラバスと比べて直す PR を出す
CREATE TABLE IF NOT EXISTS reports (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  qid        TEXT NOT NULL,
  build      TEXT NOT NULL,
  body       TEXT NOT NULL,
  -- 送った人の手がかり（IP の SHA-256）。回数の制限にだけ使い、読む口からは出さない
  who        TEXT NOT NULL,
  -- open（未処理）・pr（直す PR を出した）・ok（問題は正しかった）・unclear（決められない。人が見る）
  status     TEXT NOT NULL DEFAULT 'open',
  note       TEXT,
  created_at INTEGER NOT NULL,
  handled_at INTEGER
);
-- 同じ人の1日の件数を数える
CREATE INDEX IF NOT EXISTS reports_who ON reports(who, created_at);
-- 未処理を古い順に読む
CREATE INDEX IF NOT EXISTS reports_status ON reports(status, id);

-- 名簿と石碑のスナップショット（1行だけ）
CREATE TABLE IF NOT EXISTS board (
  k        INTEGER PRIMARY KEY CHECK (k = 1),
  rows     TEXT NOT NULL,
  built_at INTEGER NOT NULL
);

-- テストプレイの記録（src/playlog.ts）。端末がまとめて送った束を1行に。期限（wrangler.toml の PLAYLOG_UNTIL）を過ぎたら受け取らない
CREATE TABLE IF NOT EXISTS playlog (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  -- 端末の印（ゲームが作る乱数の UUID）
  device     TEXT NOT NULL,
  build      TEXT NOT NULL,
  -- ブラウザの名乗り（どの端末か見分ける手がかり）
  ua         TEXT NOT NULL,
  -- 記録の行の JSON の配列
  body       TEXT NOT NULL,
  n          INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  -- この端末から受け取った行の通し番号のいちばん大きいもの（送り直された行を捨てるため。前の版の行は NULL）
  last_seq   INTEGER
);
CREATE INDEX IF NOT EXISTS playlog_device_seq ON playlog (device, last_seq);
