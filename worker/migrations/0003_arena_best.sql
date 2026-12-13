-- 闘技場のランキングの、組ごとの決勝の最高点の列を、前からある players の表に足す（新しく作る表は schema.sql に入っている）
-- 本番：wrangler d1 execute qa-isekai --remote --file migrations/0003_arena_best.sql（Worker を出す前に）
ALTER TABLE players ADD COLUMN arena_best TEXT;
