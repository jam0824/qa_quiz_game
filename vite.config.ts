import { defineConfig } from 'vitest/config';

export default defineConfig({
  // GitHub Pages のサブパス（/リポジトリ名/）でも動くよう相対パスで出力する
  base: './',
  // 画像素材（public/assets）とビルドしたJS・CSSを別のフォルダに分ける
  build: { assetsDir: 'static' },
  test: {
    environment: 'node',
  },
});
