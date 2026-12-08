import { defineConfig } from 'vitest/config';

export default defineConfig({
  // GitHub Pages のサブパス（/リポジトリ名/）でも動くよう相対パスで出力する
  base: './',
  // 画像素材（public/assets）とビルドしたJS・CSSを別のフォルダに分ける
  build: { assetsDir: 'static' },
  test: {
    environment: 'node',
    // Worker（worker/）のテストは worker の中で npm test する（手元の D1 を使うため、依存も別）
    // .claude/worktrees/ はほかのセッションの作業場所（中のテストは拾わない）
    exclude: ['**/node_modules/**', 'worker/**', '.claude/**'],
  },
});
