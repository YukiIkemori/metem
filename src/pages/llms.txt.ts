// /llms.txt。AI に読ませるためのサイトの案内。頁の実体（原稿）から作る。手で書かない。
// 全文は /llms-full.txt（旅行記の本文を素の文字で並べたもの）。
import { SITE, trips, posts, photos, illusts, artists, novels, about, firstYear, lastYear, jpRange } from '../lib/site';

export function GET() {
  const abs = (p: string) => new URL(p, SITE.url).href;
  const out = [
    `# ${SITE.name}（${SITE.ja}）`,
    '',
    `> ${novels.lead.join('')}${firstYear}〜${lastYear}年の${trips.length}の旅を、ユウキが${posts.length}本の旅行記に書いた個人サイト。旅先の写真${photos.length}枚、${artists.length}人の方が描いたメテムのイラスト${illusts.length}枚、Kindle版の小説${novels.books.length}冊も置いています。`,
    '',
    '旅行記の本文をまとめて読むときは /llms-full.txt を使ってください。',
    '',
    '## 旅行記（新しい順）',
    '',
    ...trips.map((t) => `- [${t.name}](${abs(t.url)}): ${jpRange(t.from, t.to)}・全${t.count}本。${t.description}`),
    '',
    '## そのほかの頁',
    '',
    `- [写真](${abs('/photo/')}): 旅先の写真${photos.length}枚と、一枚ずつの説明`,
    `- [イラスト](${abs('/illust/')}): メテムのイラスト${illusts.length}枚。描いた方ごとに絞り込める`,
    `- [小説](${abs('/novels/')}): 『${novels.series}』${novels.books.map((b) => b.title).join('・')}（Kindle版）`,
    `- [プロフィール](${abs('/about/')}): ${about.people.map((p) => `${p.name}（${p.lines[0]}）`).join('と')}。連絡先 ${about.mail}`,
    `- [RSS](${abs('/feed.xml')}): 新しい旅行記20本`,
    '',
  ].join('\n');
  return new Response(out, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
