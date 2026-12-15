// 裏の記事（URL を知っている人だけが読める頁）を暗号化して public/k/d/ に置く。
//   URA_KEY_FILE=<鍵のファイル> node tools/ura_pack.mjs /tmp/ura.json <URL一覧の書き出し先>
//
// しくみ（2026-12-15。オーナー「URL知らないと飛べない系」。このリポジトリは公開なので、平文は置けない）
//   ・記事ごとに AES-GCM（128bit）で暗号化した塊を public/k/d/<印>.bin に置く。目次も一つの塊（d/<印>.bin）
//   ・鍵は URL の # より後ろ（https://www.tsam.jp/k/#<鍵>/<印>）。# 以降はサーバーにも GitHub にも渡らない。
//     頁（public/k/index.html）がブラウザの中で鍵を読み、塊を取ってきて復号する
//   ・<印> は鍵と記事の番号から作る（HMAC）。同じ鍵で作り直せば URL は変わらない。塊の名前から番号や題は分からない
//   ・鍵のファイルが無ければ新しく作る（URL が全部変わる）。鍵も URL 一覧も、リポジトリ・チャット・ログに出さない
import { createCipheriv, createHmac, randomBytes } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';

const [src, listOut] = process.argv.slice(2);
const keyFile = process.env.URA_KEY_FILE;
if (!src || !listOut || !keyFile) {
  console.error('使い方: URA_KEY_FILE=<鍵のファイル> node tools/ura_pack.mjs <ura.json> <URL一覧の書き出し先>');
  process.exit(1);
}
const b64u = (b) => Buffer.from(b).toString('base64url');
let key;
if (fs.existsSync(keyFile)) key = Buffer.from(fs.readFileSync(keyFile, 'utf8').trim(), 'base64url');
else {
  key = randomBytes(16);
  fs.writeFileSync(keyFile, b64u(key) + '\n', { mode: 0o600 });
  console.log('新しい鍵を作った（URL は全部新しくなる）');
}
if (key.length !== 16) throw new Error('鍵の長さが違う');
const K = b64u(key);
const mark = (s) => b64u(createHmac('sha256', key).update(s).digest().subarray(0, 12));
const seal = (obj) => {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-128-gcm', key, iv);
  const body = Buffer.concat([c.update(gzipSync(Buffer.from(JSON.stringify(obj)))), c.final(), c.getAuthTag()]);
  return Buffer.concat([iv, body]);
};

const data = JSON.parse(fs.readFileSync(src, 'utf8'));
const dir = path.join(path.dirname(new URL(import.meta.url).pathname), '../public/k/d');
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });

const ORIGIN = 'https://www.tsam.jp';
const lines = [`# 裏の記事の URL（${new Date().toISOString().slice(0, 10)}）。# より後ろが鍵。鍵は全部の記事で一つ。どれか一本の URL を渡すと、目次から全部の記事が読める`, '', `目次  ${ORIGIN}/k/#${K}`, ''];
const index = { groups: [] };
for (const g of data.groups) {
  const posts = g.posts.map((p) => ({ m: mark('post:' + p.id), title: p.title, date: p.date }));
  index.groups.push({ name: g.name, posts });
  lines.push(`## ${g.name}（${posts.length}本）`);
  g.posts.forEach((p, i) => {
    fs.writeFileSync(path.join(dir, posts[i].m + '.bin'), seal({ title: p.title, date: p.date, group: g.name, html: p.html }));
    lines.push(`${p.date}  ${p.title}  ${ORIGIN}/k/#${K}/${posts[i].m}`);
  });
  lines.push('');
}
fs.writeFileSync(path.join(dir, mark('index') + '.bin'), seal(index));
fs.writeFileSync(listOut, lines.join('\n'), { mode: 0o600 });
const n = index.groups.reduce((a, g) => a + g.posts.length, 0);
console.log(`${n} 本を暗号化して public/k/d/ に置いた。URL 一覧 → ${listOut}`);
