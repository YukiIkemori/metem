// 原稿（content/）を読んで、頁が使う形にする。
// 文章には手を入れない。ここで足しているのは、並び・番号・色・画像の縮小版の道だけ。
import fs from 'node:fs';
import path from 'node:path';
import colors from '../data/colors.json';
import curation from '../data/curation.json';

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf-8');
const json = (p: string) => JSON.parse(read(p));

export const SITE = {
  name: "There's something about Metem",
  tagline: "Metem's travels",
  url: 'https://tsam.jp',
};

// ---- 色 ------------------------------------------------------------------------
export type Palette = { ground: string; shade: string; deep: string };
export const PAPER: Palette = colors.paper;
const IMAGE_COLORS = colors.images as Record<string, Palette>;
export const paletteOf = (src: string): Palette => IMAGE_COLORS[src] ?? PAPER;
export const paletteStyle = (p: Palette) => `--ground:${p.ground};--shade:${p.shade};--deep:${p.deep}`;

// ---- 画像 ----------------------------------------------------------------------
// 縮小版は tools/images.mjs が作る（長辺 600 / 1200 / 2000、元より大きくはしない）
const SIZES = [600, 1200, 2000] as const;
export type Img = { src: string; width: number; height: number };
const webp = (src: string) => src.replace(/\.(jpe?g|png|gif)$/i, '.webp');
export const variant = (src: string, size: number) => `/_img/${size}${webp(src)}`;

/** 縮小版の srcset。長辺で縮めているので、横幅は縦横比から出す */
export function srcset(img: Img) {
  const long = Math.max(img.width, img.height);
  const seen = new Set<number>();
  const parts: string[] = [];
  for (const s of SIZES) {
    const edge = Math.min(s, long);
    const w = img.width >= img.height ? edge : Math.round((img.width * edge) / img.height);
    if (seen.has(w)) continue;
    seen.add(w);
    parts.push(`${variant(img.src, s)} ${w}w`);
  }
  return parts.join(', ');
}

// ---- 日付 ----------------------------------------------------------------------
const pad = (n: number) => String(n).padStart(2, '0');
/** 2018-02-19T00:00:38+09:00 → 2018.02.19（日本時間のまま。原稿の時刻は +09:00） */
export const dot = (iso: string) => iso.slice(0, 10).replaceAll('-', '.');
export const md = (iso: string) => iso.slice(5, 10).replace('-', '.');
export const year = (iso: string) => iso.slice(0, 4);

// ---- 旅行記 --------------------------------------------------------------------
export type Post = {
  id: string;
  title: string;
  date: string;
  modified: string;
  trip: string;
  html: string;
  images: Img[];
  text: string; // 説明文用の素の文字
};

function parsePost(file: string): Post {
  const s = read(path.join('content/posts', file));
  const m = s.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) throw new Error('頭の欄がない: ' + file);
  const head: Record<string, string> = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i < 0) continue;
    const k = line.slice(0, i).trim();
    let v = line.slice(i + 1).trim();
    if (v.startsWith('"')) v = JSON.parse(v);
    head[k] = v;
  }
  const html = s.slice(m[0].length).trim();
  const images: Img[] = [];
  for (const im of html.matchAll(/<img\b[^>]*>/g)) {
    const tag = im[0];
    const src = tag.match(/\ssrc="([^"]+)"/)?.[1];
    const width = Number(tag.match(/\swidth="(\d+)"/)?.[1]);
    const height = Number(tag.match(/\sheight="(\d+)"/)?.[1]);
    if (src && src.startsWith('/') && width && height) images.push({ src, width, height });
  }
  const text = html
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
  return {
    id: file.replace(/\.html$/, ''),
    title: head.title,
    date: head.date,
    modified: head.modified,
    trip: head.trip,
    html,
    images,
    text,
  };
}

export const posts: Post[] = fs
  .readdirSync(path.join(ROOT, 'content/posts'))
  .filter((f) => f.endsWith('.html'))
  .map(parsePost)
  .sort((a, b) => a.date.localeCompare(b.date));

// ---- 旅 ------------------------------------------------------------------------
type TripRaw = { slug: string; name: string; count: number; from: string; to: string };
export type Trip = TripRaw & {
  no: number; // 古い順の番号（2010 年のポルトガルが 1）
  posts: Post[]; // 古い順（旅の一日目から）
  cover: Img;
  palette: Palette;
};

const tripsRaw: TripRaw[] = json('content/trips.json'); // 新しい旅が上
const allImages = new Map<string, Img>();
for (const p of posts) for (const im of p.images) allImages.set(im.src, im);

export const trips: Trip[] = tripsRaw.map((t, i) => {
  const ps = posts.filter((p) => p.trip === t.slug);
  if (ps.length !== t.count) throw new Error(`記事の数が合わない: ${t.slug} ${ps.length} != ${t.count}`);
  const coverSrc = (curation.covers as Record<string, string>)[t.slug];
  const cover = allImages.get(coverSrc);
  if (!cover) throw new Error('表紙の写真が記事に無い: ' + coverSrc);
  return {
    ...t,
    no: tripsRaw.length - i,
    posts: ps,
    cover,
    palette: (colors.trips as Record<string, Palette>)[t.slug],
  };
});
export const tripBySlug = new Map(trips.map((t) => [t.slug, t]));

// ---- URL ----------------------------------------------------------------------
// 旧サイトの URL（/archives/<番号>、/archives/category/travel/<旅> など）は引き継がず、旅の下に記事を置く形にした
// （オーナー 2026-11-28「旧URLは気にしなくていい。新しい整理しやすいURL構造にしていい」）。
//   /travel                 旅の一覧
//   /travel/<旅>            旅（11）
//   /travel/<旅>/<n>        旅行記。n はその旅の中で何本目か（古い順、1 から。頁の「03 / 08」と同じ数）
//   /photo  /illust          ギャラリー。一枚ずつの飛び先は #<id>（旧サイトの単独ページの名前）
//   /novels  /about
// 旅の URL の名前は原稿の slug のまま。英語の綴りと続け書きだけ、ここで直す（原稿の slug は変えていない）。
const TRIP_PATH: Record<string, string> = {
  'chili-bolivia': 'chile-bolivia',
  'centraleuropa-easterneuropa': 'central-eastern-europe',
  southeastasia: 'southeast-asia',
  srilanka: 'sri-lanka',
};
export const tripPath = (slug: string) => TRIP_PATH[slug] ?? slug;
export const tripUrl = (slug: string) => `/travel/${tripPath(slug)}`;
const POST_URL = new Map<string, string>();
for (const t of trips) t.posts.forEach((p, i) => POST_URL.set(p.id, `${tripUrl(t.slug)}/${i + 1}`));
export const postUrl = (id: string) => {
  const u = POST_URL.get(id);
  if (!u) throw new Error('記事の URL が無い: ' + id);
  return u;
};

// ---- ギャラリー ----------------------------------------------------------------
type GalleryRaw = Img & { id: string; caption: string; artist?: string; artistRole?: string };
export type GalleryItem = GalleryRaw & { no: number; palette: Palette; pair?: string };

const pairs: { photo: string; illust: string; trip?: string }[] = curation.pairs;
const photoPair = new Map(pairs.map((p) => [p.photo, p.illust]));
const illustPair = new Map(pairs.map((p) => [p.illust, p.photo]));

const gallery = (kind: 'photo' | 'illust'): GalleryItem[] =>
  (json(`content/gallery/${kind}.json`) as GalleryRaw[]).map((it, i) => ({
    ...it,
    no: i + 1,
    palette: paletteOf(it.src),
    pair: (kind === 'photo' ? photoPair : illustPair).get(it.id),
  }));

export const photos = gallery('photo');
export const illusts = gallery('illust');
export const photoById = new Map(photos.map((p) => [p.id, p]));
export const illustById = new Map(illusts.map((p) => [p.id, p]));
for (const p of pairs) {
  if (!photoById.has(p.photo) || !illustById.has(p.illust)) throw new Error('組の id が無い: ' + JSON.stringify(p));
}

/** 写真とイラストの組（表紙の「写真にメテムが入ってくる」並び）。並びはイラストのギャラリーの順 */
export const places = pairs.map((p) => ({
  photo: photoById.get(p.photo)!,
  illust: illustById.get(p.illust)!,
  trip: p.trip ? tripBySlug.get(p.trip) : undefined,
}));

/** 絵描きさん（最初に出てくる順）と枚数 */
export const artists = (() => {
  const m = new Map<string, { name: string; role: string; count: number; first: number }>();
  for (const it of illusts) {
    const name = it.artist!;
    const a = m.get(name);
    if (a) a.count++;
    else m.set(name, { name, role: it.artistRole ?? '', count: 1, first: it.no });
  }
  return [...m.values()];
})();

// ---- 固定の頁 ------------------------------------------------------------------
export const home = json('content/pages/home.json') as {
  news: { date: string; text: string }[];
  hero: Img & { title: string; caption: string; credit: string };
};
export const about = json('content/pages/about.json') as {
  people: { name: string; lines: string[] }[];
  mail: string;
};
export const novels = json('content/pages/novels.json') as {
  series: string;
  lead: string[];
  books: { title: string; amazon: string; cover: Img; text: string[] }[];
  radio: {
    title: string;
    lead: string;
    image: Img;
    text: string[];
    links: Record<string, string>;
    audio: string;
  };
};

export const firstYear = year(posts[0].date);
export const lastYear = year(posts[posts.length - 1].date);

/** 説明文（meta description）。本文の頭から 110 字まで */
export const describe = (text: string, n = 110) => (text.length > n ? text.slice(0, n) + '…' : text);
