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
  stats       TEXT NOT NULL,
  league      TEXT,
  wearing     TEXT,
  seen_ok     TEXT,
  seen_ng     TEXT,
  pace        TEXT,
  pick        INTEGER,
  ver         INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);
-- 闘技場の席に選ぶための索引（名簿と石碑はスナップショットで出すので索引を作らない）
CREATE INDEX IF NOT EXISTS players_pick ON players(league, pick) WHERE league IS NOT NULL AND hidden = 0;

-- 名簿と石碑のスナップショット（1行だけ）
CREATE TABLE IF NOT EXISTS board (
  k        INTEGER PRIMARY KEY CHECK (k = 1),
  rows     TEXT NOT NULL,
  built_at INTEGER NOT NULL
);
