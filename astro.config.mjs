import { defineConfig } from 'astro/config';

// tsam.jp（There's something about Metem）。Firebase Hosting に dist/ をそのまま置く。
// URL は旧サイトに合わせず、末尾スラッシュつきのフォルダの形にした（/travel/jordan/8/）。
// オーナー 2026-11-28「旧URLとか気にしなくていいから、新しい整理しやすいURL構造にしていい」。
export default defineConfig({
  site: 'https://www.tsam.jp',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'auto' },
  devToolbar: { enabled: false },
});
