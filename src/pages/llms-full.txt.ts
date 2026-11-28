// /llms-full.txt。旅行記の本文を、旅ごと・古い順に素の文字で並べる。原稿から作る。手で書かない。
import { SITE, trips, jpDate, jpRange } from '../lib/site';

export function GET() {
  const abs = (p: string) => new URL(p, SITE.url).href;
  const parts = [`# ${SITE.name}（${SITE.ja}） 旅行記の全文`, '', `出典: ${abs('/')}`, ''];
  for (const t of [...trips].reverse()) {
    parts.push(`## ${t.name}（${jpRange(t.from, t.to)}・全${t.count}本）`, '', t.description, '', `目次: ${abs(t.url)}`, '');
    for (const p of t.posts) {
      parts.push(`### ${p.title}`, '', `${jpDate(p.date)}　${abs(p.path)}`);
      if (p.places.length) parts.push(`地名: ${p.places.join('、')}`);
      parts.push('', p.text, '');
    }
  }
  return new Response(parts.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
