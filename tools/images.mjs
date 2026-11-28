// 画像の縮小版を作る（public/_img/<長辺>/<元の道>.webp）。
//
// 元の画像は旧サイトと同じ道（/wp-content/uploads/…、/images/livedoor/…）に置いてあり、
// 外から直に張られていても切れないよう、そのまま配る。並べて見せるときは縮小版を使う。
//   600  … 一覧・スマホの並び
//   1200 … パソコンの並び・記事の中
//   2000 … 拡大して見るとき（元が小さければ元の大きさまで）
// 出来ているものは作り直さない。元を差し替えたら public/_img を消してから流す。
// public/_img は git に入れない（build のたびに作る）。
import sharp from 'sharp';
import { readdir, stat, mkdir } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.dirname(path.dirname(new URL(import.meta.url).pathname));
const PUB = path.join(ROOT, 'public');
const OUT = path.join(PUB, '_img');
const SIZES = [600, 1200, 2000];
const DIRS = ['wp-content/uploads', 'images/livedoor'];
const EXT = /\.(jpe?g|png|gif)$/i;

async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (EXT.test(e.name)) yield p;
  }
}

const exists = (p) => stat(p).then(() => true, () => false);

let made = 0, kept = 0;
const jobs = [];
for (const d of DIRS) {
  for await (const src of walk(path.join(PUB, d))) jobs.push(src);
}
const queue = [...jobs];
async function worker() {
  while (queue.length) {
    const src = queue.shift();
    const rel = path.relative(PUB, src).replace(EXT, '.webp');
    const meta = await sharp(src).metadata();
    const long = Math.max(meta.width, meta.height);
    for (const size of SIZES) {
      const out = path.join(OUT, String(size), rel);
      if (await exists(out)) { kept++; continue; }
      await mkdir(path.dirname(out), { recursive: true });
      const edge = Math.min(size, long);
      await sharp(src)
        .rotate()
        .resize({ width: meta.width >= meta.height ? edge : null, height: meta.height > meta.width ? edge : null, withoutEnlargement: true })
        .webp({ quality: size >= 2000 ? 80 : 74, effort: 5 })
        .toFile(out);
      made++;
    }
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
console.log(`縮小版: ${made} 枚作成、${kept} 枚は作成済み（元 ${jobs.length} 枚）`);
