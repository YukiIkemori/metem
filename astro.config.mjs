import { defineConfig } from 'astro/config';

// tsam.jp（There's something about Metem）。Firebase Hosting に dist/ をそのまま置く。
// build.format を 'file' にしているのは、旧サイトの URL（/archives/2616、/photo-gallery。末尾スラッシュなし）を
// そのまま残すため。Firebase 側は cleanUrls で .html を外す（tsam.co.jp と同じ作り）。
export default defineConfig({
  site: 'https://tsam.jp',
  trailingSlash: 'never',
  build: { format: 'file', inlineStylesheets: 'auto' },
  devToolbar: { enabled: false },
});
