-- テストプレイの記録の表に、端末ごとの受け取り済みの通し番号の列を足す（新しく作る表は schema.sql に入っている）
-- 本番：wrangler d1 execute qa-isekai --remote --file migrations/0005_playlog_seq.sql（Worker を出す前に）
ALTER TABLE playlog ADD COLUMN last_seq INTEGER;
CREATE INDEX IF NOT EXISTS playlog_device_seq ON playlog (device, last_seq);
