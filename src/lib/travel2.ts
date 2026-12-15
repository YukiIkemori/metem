// 裏の旅行記（/travel2/）。旧 WordPress で表に出していなかった記事（content/travel2.json）。
// 2026-12-15 オーナー「URL知ってれば皆読めてもいいや」。ナビ・sitemap・feed・llms.txt には出さず、noindex, nofollow。
// 写真は外してある（オーナー「写真とかは…削除しちゃっていい」）。文章には触れない。
import data from '../../content/travel2.json';

export type Post2 = { id: string; title: string; date: string; html: string; no: number; path: string };
export type Trip2 = { slug: string; name: string; url: string; posts: Post2[] };

export const trips2: Trip2[] = data.trips.map((t) => ({
  slug: t.slug,
  name: t.name,
  url: `/travel2/#${t.slug}`,
  posts: t.posts.map((p, i) => ({ ...p, no: i + 1, path: `/travel2/${t.slug}/${i + 1}/` })),
}));
export const count2 = trips2.reduce((n, t) => n + t.posts.length, 0);
