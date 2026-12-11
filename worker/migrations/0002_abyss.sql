-- 奈落の大迷宮の記録の列を、前からある players の表に足す（新しく作る表は schema.sql に入っている）
-- 本番：wrangler d1 execute qa-isekai --remote --file migrations/0002_abyss.sql（Worker を出す前に）
ALTER TABLE players ADD COLUMN abyss_best INTEGER;
ALTER TABLE players ADD COLUMN abyss_at INTEGER;
