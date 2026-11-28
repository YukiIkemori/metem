// sitemap.xml。頁の実体（原稿）から作る。手で書かない。
// lastmod は旅行記だけ（原稿の modified）。ほかの頁は書かない（手で書くと直すたびに嘘になる）。
import { SITE, posts, trips, tripUrl, postUrl } from '../lib/site';

export function GET() {
  const u = (p: string, lastmod?: string) =>
    `<url><loc>${new URL(p, SITE.url).href}</loc>${lastmod ? `<lastmod>${lastmod.slice(0, 10)}</lastmod>` : ''}</url>`;
  const body = [
    ...['/', '/travel', '/photo', '/illust', '/novels', '/about'].map((p) => u(p)),
    ...trips.map((t) => u(tripUrl(t.slug))),
    ...posts.map((p) => u(postUrl(p.id), p.modified || p.date)),
  ].join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
}
