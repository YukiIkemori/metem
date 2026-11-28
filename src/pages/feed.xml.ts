// RSS（旧サイトの /feed の代わり）。新しい旅行記から 20 本。本文は載せず、書き出しだけ。
import { SITE, posts, postUrl, tripBySlug, describe } from '../lib/site';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function GET() {
  const items = [...posts]
    .reverse()
    .slice(0, 20)
    .map((p) => {
      const link = new URL(postUrl(p.id), SITE.url).href;
      const trip = tripBySlug.get(p.trip);
      return `<item><title>${esc(p.title)}</title><link>${link}</link><guid>${link}</guid><pubDate>${new Date(p.date).toUTCString()}</pubDate>${trip ? `<category>${esc(trip.name)}</category>` : ''}<description>${esc(describe(p.text, 140))}</description></item>`;
    })
    .join('\n');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>${esc(SITE.name)}</title>
<link>${SITE.url}/</link>
<atom:link href="${SITE.url}/feed.xml" rel="self" type="application/rss+xml" />
<description>${esc(SITE.tagline)}</description>
<language>ja</language>
${items}
</channel>
</rss>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}
