// 表示と器の検査。`npm run build` のあと `npx astro preview` を立てたまま `node tools/verify.cjs`（2〜3分）。
// 頁を渡すとその頁だけ開く（`node tools/verify.cjs /about/`）。別の場所を測るときは URL=https://… を前に付ける。
//   ・全部の頁を 320・390・1440px で開き、横スクロール・画像切れ・h1 が一つか・見出しの段飛ばし・
//     11.5px 未満の字・44px 未満の押すもの（本文の中のリンクは除く）・コンソールのエラーを数える
//   ・開いた直後、まだ読み込まれていない写真が先に場所を取っているか（取っていないと、読み込みで頁がずれる。
//     手元では読み込みが速くて隠れるので、スクロールする前に測る）
//   ・頁の種類ごとの代表は 768・1024・1920px でも見る
//   ・頁の中のリンク（/ で始まるもの）・#飛び先・og:image のファイルが dist/ に実在するか
//   ・title（旅行記は全角30字まで）・description（全角換算で40〜125字）・canonical・構造化データ
//     （読めるか、使わない型 Review・Event・FAQPage などが無いか）・sitemap.xml に 404 以外の全頁があるか
// 一つでも見つかれば終了コード 1。見つかった頁は fail-<幅>-<頁>.png に撮る（置き場所は VERIFY_OUT、既定は作業中のフォルダ）。
// 本文の写真は 1440px で段（720px）より広く出す作り（960px まで）なので、それは問題に数えない。
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');

const BASE = (process.env.URL || 'http://localhost:4321').replace(/\/$/, '');
const ORIGIN = 'https://www.tsam.jp';
const OUT = process.env.VERIFY_OUT || '.';
const dist = path.join(__dirname, '../dist');
const ALL = [320, 390, 1440];
const MORE = [768, 1024, 1920];
const FORBIDDEN = new Set(['Review', 'Event', 'FAQPage', 'SoftwareApplication', 'WebApplication', 'AggregateRating']);

const files = [];
(function walk(d) {
  for (const f of fs.readdirSync(d, { withFileTypes: true })) {
    if (f.isDirectory()) walk(path.join(d, f.name));
    else if (f.name.endsWith('.html')) files.push(path.join(d, f.name));
  }
})(dist);
const toUrl = (fp) => '/' + path.relative(dist, fp).split(path.sep).join('/').replace(/(^|\/)index\.html$/, '$1');
const pages = files.map(toUrl).sort();
const fileOf = (href) => {
  const p = decodeURIComponent(href.split('#')[0].split('?')[0]);
  const fp = p.endsWith('/') ? path.join(dist, p, 'index.html') : path.join(dist, p);
  return fs.existsSync(fp) && fs.statSync(fp).isFile() ? fp : null;
};
// 代表：表紙・旅行記・旅・記事・イラスト・写真・小説・プロフィール・404
const firstTrip = pages.find((p) => /^\/travel\/[^/]+\/$/.test(p));
const firstPost = pages.find((p) => /^\/travel\/[^/]+\/\d+\/$/.test(p));
// 裏の記事（URL を知っている人だけが読める頁。public/k/、tools/ura_pack.mjs）。わざと noindex で sitemap にも載せないので、
// 検索向けの検査はしない（表示の検査はする。鍵の無い URL で開くので「開けません」の頁を測る）
const PRIVATE = new Set(['/k/']);
const sample = new Set(['/', '/travel/', firstTrip, firstPost, '/illust/', '/novels/', '/about/', '/404.html']);

const problems = [];
const bad = (where, msg) => problems.push(`${where}  ${msg}`);
const zen = (s) => [...s].reduce((n, c) => n + (/[\u0000-ÿ｡-ﾟ]/.test(c) ? 0.5 : 1), 0);
const text = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// ---- 器（組み上がった HTML を読むだけで分かること） ----
const ids = {};
const html = {};
for (const fp of files) {
  const u = toUrl(fp);
  const s = fs.readFileSync(fp, 'utf8');
  html[u] = s;
  ids[u] = new Set([...s.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
}
for (const u of pages) {
  const s = html[u];
  const is404 = u === '/404.html';
  for (const m of s.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    let h = m[1].replace(/&amp;/g, '&');
    if (h.startsWith(ORIGIN + '/')) h = h.slice(ORIGIN.length);
    if (/^(https?:|mailto:|tel:|data:|\/\/)/.test(h)) continue;
    if (h.startsWith('#')) {
      if (h.length > 1 && !ids[u].has(h.slice(1))) bad(u, `頁の中の飛び先が無い ${h}`);
      continue;
    }
    if (!h.startsWith('/')) { bad(u, `相対リンク ${h}`); continue; }
    if (!fileOf(h)) { bad(u, `行き先が無い ${h}`); continue; }
    const [p, frag] = h.split('#');
    if (frag && ids[p] && !ids[p].has(frag)) bad(u, `飛び先が無い ${h}`);
  }
  for (const m of s.matchAll(/\ssrcset="([^"]+)"/g)) {
    for (const part of m[1].split(',')) {
      const src = part.trim().split(/\s+/)[0];
      if (src && src.startsWith('/') && !fileOf(src)) bad(u, `srcset の画像が無い ${src}`);
    }
  }
  const meta = (k) => {
    const m = s.match(new RegExp(`<meta (?:name|property)="${k}" content="([^"]*)"`));
    return m ? text(m[1]) : undefined;
  };
  const title = text((s.match(/<title>([^<]*)<\/title>/) || [])[1] || '');
  const robots = meta('robots') || '';
  if (PRIVATE.has(u)) {
    if (!/<meta name="robots" content="noindex, nofollow/.test(s)) bad(u, '裏の頁が noindex, nofollow でない');
    if (!/<meta name="referrer" content="no-referrer"/.test(s)) bad(u, '裏の頁に referrer の止めが無い');
    continue;
  }
  if (is404) {
    if (!robots.startsWith('noindex')) bad(u, '404 が noindex でない');
    continue;
  }
  if (robots.startsWith('noindex')) bad(u, 'noindex になっている');
  if (u.startsWith('/travel/') && zen(title) > 30) bad(u, `title が全角30字を超える（${zen(title)}）`);
  const d = meta('description') || '';
  if (!d) bad(u, 'description が無い');
  else if (zen(d) < 40 || zen(d) > 125) bad(u, `description の長さ（全角換算）${zen(d)}`);
  const canon = (s.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
  if (canon !== ORIGIN + u) bad(u, `canonical がずれる ${canon}`);
  if (meta('og:url') !== canon) bad(u, 'og:url と canonical が違う');
  for (const k of ['og:title', 'og:description', 'og:type', 'og:site_name', 'twitter:card']) if (!meta(k)) bad(u, `${k} が無い`);
  const oi = meta('og:image');
  if (!oi || !oi.startsWith(ORIGIN + '/') || !fileOf(oi.slice(ORIGIN.length))) bad(u, `og:image の画像が無い ${oi}`);
  const lds = [...s.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  if (!lds.length) bad(u, '構造化データが無い');
  for (const raw of lds) {
    let data;
    try { data = JSON.parse(raw); } catch (e) { bad(u, `構造化データが読めない ${e.message}`); continue; }
    (function walk(n) {
      if (Array.isArray(n)) return n.forEach(walk);
      if (!n || typeof n !== 'object') return;
      for (const t of [].concat(n['@type'] || [])) if (FORBIDDEN.has(t)) bad(u, `使わない型 ${t}`);
      if (n['@type'] === 'BlogPosting') for (const k of ['headline', 'datePublished', 'dateModified', 'author', 'image']) if (!(k in n)) bad(u, `BlogPosting に ${k} が無い`);
      Object.values(n).forEach(walk);
    })(data);
  }
}
const sitemap = fs.readFileSync(path.join(dist, 'sitemap.xml'), 'utf8');
const locs = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]));
for (const l of locs) if ([...PRIVATE].some((u) => l.startsWith(ORIGIN + u))) bad('sitemap.xml', `裏の頁が載っている ${l}`);
for (const u of pages) if (u !== '/404.html' && !PRIVATE.has(u) && !locs.has(ORIGIN + u)) bad('sitemap.xml', `載っていない頁 ${u}`);
for (const l of locs) if (!l.startsWith(ORIGIN + '/') || !fileOf(l.slice(ORIGIN.length))) bad('sitemap.xml', `頁の無い URL ${l}`);

// ---- 表示（ブラウザで開いて測ること） ----
const measure = () => {
  const doc = document.documentElement;
  const out = { overflow: doc.scrollWidth - doc.clientWidth, small: [], taps: [], broken: [], skips: [] };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const small = new Set();
  while (walker.nextNode()) {
    const n = walker.currentNode;
    if (!n.textContent.trim()) continue;
    const el = n.parentElement;
    if (!el || el.closest('dialog:not([open])') || el.closest('[hidden]') || el.closest('.vh')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    if (parseFloat(cs.fontSize) < 11.5) small.add(`${el.tagName}.${el.className} ${cs.fontSize}`);
  }
  out.small = [...small].slice(0, 6);
  for (const el of document.querySelectorAll('a[href], button, input, summary')) {
    if (el.closest('dialog:not([open])') || el.closest('[hidden]')) continue;
    if (el.closest('.prose p, .prose li, .radio-text p, .book-buy, .page-lead, .vh') || el.classList.contains('skip')) continue;
    const b = el.getBoundingClientRect();
    if (b.width === 0 && b.height === 0) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    if (b.height < 43.5 || b.width < 24) out.taps.push(`${el.tagName}.${el.className} "${(el.textContent || '').trim().slice(0, 16)}" ${Math.round(b.width)}x${Math.round(b.height)}`);
  }
  out.broken = [...document.images].filter((i) => i.getAttribute('src') && i.complete && i.naturalWidth === 0).map((i) => i.currentSrc || i.src).slice(0, 4);
  const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => +h.tagName[1]);
  out.h1 = hs.filter((x) => x === 1).length;
  for (let i = 1; i < hs.length; i++) if (hs[i] > hs[i - 1] + 1) out.skips.push(`h${hs[i - 1]}→h${hs[i]}`);
  return out;
};

(async () => {
  // `node tools/verify.cjs /about/ /travel/jordan/` のように頁を渡すと、その頁だけを6幅で開く（器の検査は全頁）
  const only = process.argv.slice(2);
  const jobs = [];
  if (only.length) {
    for (const p of only) if (!pages.includes(p)) bad(p, 'dist に無い頁');
    for (const w of [...ALL, ...MORE]) for (const p of only) if (pages.includes(p)) jobs.push({ w, p });
  } else {
    for (const w of ALL) for (const p of pages) jobs.push({ w, p });
    for (const w of MORE) for (const p of sample) if (p) jobs.push({ w, p });
  }
  const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  let next = 0;
  const worker = async () => {
    const ctxs = {};
    while (next < jobs.length) {
      const { w, p } = jobs[next++];
      if (!ctxs[w]) {
        const ctx = await b.newContext({ viewport: { width: w, height: w < 760 ? 844 : 900 }, isMobile: w < 760, hasTouch: w < 760 });
        ctxs[w] = { ctx, page: await ctx.newPage() };
      }
      const { page } = ctxs[w];
      const errors = [];
      const onErr = (e) => errors.push(String(e.message || e).slice(0, 120));
      const onCons = (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 120)); };
      page.on('pageerror', onErr);
      page.on('console', onCons);
      const where = `${w}px ${p}`;
      try {
        const res = await page.goto(BASE + p, { waitUntil: 'networkidle', timeout: 60000 });
        const before = problems.length;
        if (!res || res.status() !== 200) bad(where, `応答 ${res && res.status()}`);
        await page.evaluate(() => document.fonts.ready);
        // まだ読み込まれていない写真が、先に場所を取っているか（取っていないと、読み込んだ瞬間に下の文章がずれる）
        const unsized = await page.evaluate(() => [...document.images]
          .filter((i) => !(i.complete && i.naturalWidth > 0))
          .filter((i) => { const r = i.getClientRects(); return r.length && (r[0].width === 0 || r[0].height === 0); })
          .map((i) => i.getAttribute('src')));
        if (unsized.length) bad(where, `読み込む前に場所を取っていない画像 ${unsized.length}枚 ${unsized.slice(0, 2).join(' ')}`);
        // 遅延読み込みの写真を全部起こしてから測る
        await page.evaluate(async () => {
          for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 25)); }
          window.scrollTo(0, 0);
        });
        await page.waitForLoadState('networkidle').catch(() => {});
        const r = await page.evaluate(measure);
        if (r.overflow > 0) bad(where, `横スクロール ${r.overflow}px`);
        if (r.broken.length) bad(where, `画像切れ ${r.broken.join(' ')}`);
        if (r.h1 !== 1) bad(where, `h1 が ${r.h1} 個`);
        if (r.skips.length) bad(where, `見出しの段飛ばし ${r.skips.join(' ')}`);
        if (r.small.length) bad(where, `11.5px 未満の字 ${r.small.join(' | ')}`);
        if (r.taps.length) bad(where, `44px 未満の押すもの ${r.taps.slice(0, 4).join(' | ')}`);
        if (errors.length) bad(where, `コンソールのエラー ${errors.join(' | ')}`);
        if (problems.length > before) await page.screenshot({ path: path.join(OUT, `fail-${w}${p.replace(/[/#?.]+/g, '-')}.png`) });
      } catch (e) {
        bad(where, `開けない ${String(e.message).split('\n')[0]}`);
      }
      page.off('pageerror', onErr);
      page.off('console', onCons);
    }
    for (const k in ctxs) await ctxs[k].ctx.close();
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  await b.close();
  console.log(`${pages.length} 頁、${jobs.length} 回開いた。問題 ${problems.length} 件`);
  for (const x of problems.slice(0, 80)) console.log('  ' + x);
  if (problems.length > 80) console.log(`  …ほか ${problems.length - 80} 件`);
  process.exit(problems.length ? 1 : 0);
})();
