-- テストプレイの記録の表を、前からある本番の D1 に足す（新しく作るときは schema.sql に入っている）
-- 本番：wrangler d1 execute qa-isekai --remote --file migrations/0004_playlog.sql（Worker を出す前に）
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
  created_at INTEGER NOT NULL
);
