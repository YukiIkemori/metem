// 原稿（content/）を読んで、頁が使う形にする。
// 文章には手を入れない。ここで足しているのは、並び・番号・日付の書き方・画像の縮小版の道だけ。
import fs from 'node:fs';
import path from 'node:path';
import curation from '../data/curation.json';

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf-8');
const json = (p: string) => JSON.parse(read(p));

export const SITE = {
  name: "There's something about Metem",
  ja: 'ユウキとメテムの旅の記録',
  url: 'https://www.tsam.jp',
};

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
// 原稿の時刻は日本時間（+09:00）なので、文字のまま切り出す
const ymd = (iso: string) => iso.slice(0, 10).split('-').map(Number) as [number, number, number];
export const dot = (iso: string) => iso.slice(0, 10).replaceAll('-', '.');
export const year = (iso: string) => iso.slice(0, 4);
/** 2018-02-12 → 2018年2月12日 */
export const jpDate = (iso: string) => {
  const [y, m, d] = ymd(iso);
  return `${y}年${m}月${d}日`;
};
/** 2018-02 → 2018年2月 */
export const jpMonth = (iso: string) => {
  const [y, m] = ymd(iso);
  return `${y}年${m}月`;
};
/** 旅の期間。2018年2月12日〜19日 ／ 2014年4月27日〜5月22日 */
export const jpRange = (from: string, to: string) => {
  const [y1, m1] = ymd(from);
  const [y2, m2, d2] = ymd(to);
  if (y1 !== y2) return `${jpDate(from)}〜${jpDate(to)}`;
  if (m1 !== m2) return `${jpDate(from)}〜${m2}月${d2}日`;
  return `${jpDate(from)}〜${d2}日`;
};

// ---- 旅行記 --------------------------------------------------------------------
export type Post = {
  id: string;
  title: string;
  description: string;
  places: string[];
  date: string;
  modified: string;
  trip: string;
  no: number;
  path: string; // URL（/travel/<旅>/<何本目>/）。原稿の頭の欄がそのまま正
  html: string;
  images: (Img & { alt: string })[];
  text: string; // 素の文字（llms-full.txt 用）
};

function parsePost(file: string): Post {
  const s = read(path.join('content/posts', file));
  const m = s.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) throw new Error('頭の欄がない: ' + file);
  const head: Record<string, unknown> = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i < 0) continue;
    const k = line.slice(0, i).trim();
    const v = line.slice(i + 1).trim();
    head[k] = v.startsWith('"') || v.startsWith('[') ? JSON.parse(v) : v;
  }
  const html = s.slice(m[0].length).trim();
  const images: Post['images'] = [];
  for (const im of html.matchAll(/<img\b[^>]*>/g)) {
    const tag = im[0];
    const src = tag.match(/\ssrc="([^"]+)"/)?.[1];
    const width = Number(tag.match(/\swidth="(\d+)"/)?.[1]);
    const height = Number(tag.match(/\sheight="(\d+)"/)?.[1]);
    const alt = tag.match(/\salt="([^"]*)"/)?.[1] ?? '';
    if (src && src.startsWith('/') && width && height) images.push({ src, width, height, alt });
  }
  const text = html
    .replace(/<br\s*\/?>/g, '\n')
    .replace(/<\/(p|h\d|li|div|blockquote)>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const post: Post = {
    id: file.replace(/\.html$/, ''),
    title: String(head.title),
    description: String(head.description ?? ''),
    places: (head.places as string[] | undefined) ?? [],
    date: String(head.date),
    modified: String(head.modified ?? head.date),
    trip: String(head.trip),
    no: Number(head.no),
    path: String(head.path),
    html,
    images,
    text,
  };
  if (post.path !== `/travel/${post.trip}/${post.no}/`) throw new Error(`記事の path が形に合わない: ${file} ${post.path}`);
  return post;
}

export const posts: Post[] = fs
  .readdirSync(path.join(ROOT, 'content/posts'))
  .filter((f) => f.endsWith('.html'))
  .map(parsePost)
  .sort((a, b) => a.date.localeCompare(b.date));

// ---- 旅 ------------------------------------------------------------------------
type TripRaw = { slug: string; name: string; count: number; from: string; to: string; description: string; places: string[] };
export type Trip = TripRaw & {
  posts: Post[]; // 古い順（旅の一日目から）
  cover: Img & { alt: string }; // その旅の記事に載っている写真から一枚
  art?: GalleryItem; // その旅で行った場所を描いた lorienbacket さんの絵（ある旅だけ。表紙では写真より先に使う）
  url: string;
};

const tripsRaw: TripRaw[] = json('content/trips.json'); // 新しい旅が上
const allImages = new Map<string, Img & { alt: string }>();
for (const p of posts) for (const im of p.images) allImages.set(im.src, im);

export const trips: Trip[] = tripsRaw.map((t) => {
  const ps = posts.filter((p) => p.trip === t.slug).sort((a, b) => a.no - b.no);
  if (ps.length !== t.count) throw new Error(`記事の数が合わない: ${t.slug} ${ps.length} != ${t.count}`);
  ps.forEach((p, i) => {
    if (p.no !== i + 1) throw new Error(`記事の no が 1 から続いていない: ${t.slug} ${p.no}`);
  });
  const coverSrc = (curation.covers as Record<string, string>)[t.slug];
  const cover = allImages.get(coverSrc);
  if (!cover) throw new Error('表紙の写真が記事に無い: ' + coverSrc);
  return { ...t, posts: ps, cover, url: `/travel/${t.slug}/` };
});
export const tripBySlug = new Map(trips.map((t) => [t.slug, t]));
export const tripUrl = (slug: string) => `/travel/${slug}/`;
export const postById = new Map(posts.map((p) => [p.id, p]));
export const postUrl = (id: string) => {
  const p = postById.get(id);
  if (!p) throw new Error('記事が無い: ' + id);
  return p.path;
};

/** 記事の題から旅の名前を外した残り（「ヨルダン旅行　総括」→「総括」）。旅の目次の中で使う。外せないときは題のまま */
const norm = (s: string) => s.replace(/･/g, '・');
export const dayOf = (post: Post) => {
  const trip = tripBySlug.get(post.trip)!;
  const t = norm(post.title);
  const n = norm(trip.name);
  return t.startsWith(n) && t.length > n.length ? t.slice(n.length).replace(/^[\s　]+/, '') : post.title;
};

// ---- ギャラリー ----------------------------------------------------------------
type GalleryRaw = Img & { id: string; caption: string; alt: string; artist?: string; artistRole?: string };
export type GalleryItem = GalleryRaw & { no: number; pair?: string };

const pairs: { photo: string; illust: string; trip?: string }[] = curation.pairs;
const photoPair = new Map(pairs.map((p) => [p.photo, p.illust]));
const illustPair = new Map(pairs.map((p) => [p.illust, p.photo]));

const gallery = (kind: 'photo' | 'illust'): GalleryItem[] =>
  (json(`content/gallery/${kind}.json`) as GalleryRaw[]).map((it, i) => ({
    ...it,
    no: i + 1,
    pair: (kind === 'photo' ? photoPair : illustPair).get(it.id),
  }));

export const photos = gallery('photo');
export const illusts = gallery('illust');
export const photoById = new Map(photos.map((p) => [p.id, p]));
export const illustById = new Map(illusts.map((p) => [p.id, p]));
for (const p of pairs) {
  if (!photoById.has(p.photo) || !illustById.has(p.illust)) throw new Error('組の id が無い: ' + JSON.stringify(p));
}

/** 描いた方（最初に出てくる順）と枚数 */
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
};
// ---- 表紙に出す絵（見た目の側で選ぶ。curation.json） ---------------------------
const pick = (id: string) => {
  const it = illustById.get(id);
  if (!it) throw new Error('イラストが無い: ' + id);
  return it;
};
/** 表紙の一番上に掛ける絵。列ごと */
export const wall = (curation.wall as string[][]).map((col) => col.map(pick));
/** 二人の紹介に添える絵 */
export const duo = pick(curation.duo);
/** 「38人が描いた、メテム」に大きく出す絵 */
export const showcase = (curation.showcase as string[]).map(pick);
/** SNS で共有されたときの既定の絵 */
export const og = pick(curation.og);
for (const [slug, id] of Object.entries(curation.tripArt as Record<string, string>)) {
  const t = tripBySlug.get(slug);
  if (!t) throw new Error('旅が無い: ' + slug);
  t.art = pick(id);
}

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

/** 字数を全角で数える（半角は 0.5） */
export const width = (s: string) => [...s].reduce((n, c) => n + (/[\x20-\x7e]/.test(c) ? 0.5 : 1), 0);

/** 頁の title。「題｜地名・地名」の形で、全角 30 字に収まるだけ地名を足す（題に入っている地名は足さない） */
export function titleWith(base: string, places: string[], max = 30) {
  const ps = places.filter((p) => !norm(base).includes(norm(p)));
  const used: string[] = [];
  let out = base;
  for (const p of ps) {
    const cand = `${base}｜${[...used, p].join('・')}`;
    if (width(cand) > max) break;
    used.push(p);
    out = cand;
  }
  return out;
}
