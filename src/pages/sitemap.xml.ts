// sitemap.xml。頁の実体（原稿）から作る。手で書かない。
// lastmod は旅行記だけ（原稿の modified）。旅の目次はその旅の記事のいちばん新しい modified。
// ほかの頁は書かない（手で書くと直すたびに嘘になる）。
import { SITE, posts, trips } from '../lib/site';

export function GET() {
  const u = (p: string, lastmod?: string) =>
    `<url><loc>${new URL(p, SITE.url).href}</loc>${lastmod ? `<lastmod>${lastmod.slice(0, 10)}</lastmod>` : ''}</url>`;
  const latest = (xs: string[]) => xs.sort().at(-1);
  const body = [
    ...['/', '/travel/', '/photo/', '/illust/', '/novels/', '/about/'].map((p) => u(p)),
    ...trips.map((t) => u(t.url, latest(t.posts.map((p) => p.modified)))),
    ...posts.map((p) => u(p.path, p.modified)),
  ].join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
}
