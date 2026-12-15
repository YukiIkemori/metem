# metem — tsam.jp（There's something about Metem）

ユウキとメテムの旅の記録。旧サイトは さくらVPS 上の WordPress。2026-11-28 から静的サイトへ作り直している。

## いま置いてあるもの

| 場所 | 中身 |
|---|---|
| `content/posts/<番号>.html` | 旅行記 153 本（2010〜2018）。頭の欄は `title`・`description`・`places`・`date`・`modified`・`trip`（旅の slug）・`no`（旅の中で何本目か）・`path`（URL）。本文は旧サイトの HTML から飾りを外したもの。**文章には触れていない**（旧サイトの本文と文字単位で一致を確認済み） |
| `content/trips.json` | 旅 11 本（旧サイトのカテゴリ）。slug・名前・記事数・最初と最後の日付・`description`・`places`。新しい旅が上 |
| `content/gallery/illust.json` | イラスト 74 枚。並びと説明は旧サイトのまま。`id` は旧サイトの単独ページの名前で、頁の中の飛び先（`/illust/#uo_main07`）にも使う。写真のギャラリー（52枚）は 2026-11-28 にオーナーの指示で画像ごと消した（「写真コンテンツ、不要だからまるっと消して」）。`alt` は説明から絵の中身だけを抜いたもの。イラストには `artist`・`artistRole` |
| `content/pages/home.json` | 表紙のお知らせ。表紙に並べる絵は見た目の側が選ぶ（`src/data/curation.json`） |
| `content/pages/about.json` | About（ユウキ・メテム・連絡先 yuki@tsam.jp） |
| `content/pages/novels.json` | Kindle の3冊（ラジオ朗読の紹介は 2026-11-28 にオーナーの指示で外した） |
| `public/images/<年>/<月>/…` | 画像。長辺 2000px まで、Exif（撮影地など）は落とした |
| `public/images/livedoor/…` | 昔の livedoor ブログから直に読んでいた 58 枚を取り込んだもの |
| `raw/` | 2026-11-27 に WordPress の REST から取った写し（移し替えの元） |
| `tools/import_wp.py` | 移し替えの道具。一度きり。**もう流さない**（手で直した原稿を上書きする） |
| `tools/add_seo.py` | `description`・`places` を足し、旅の slug の綴りを直した道具。一度きり。もう流さない |
| `tools/check_seo.py` | 検索向けの欄の検査。**記事の頭の欄や `trips.json` を直したら流す** |

## URL

旧サイトの URL には合わせない（オーナー 2026-11-28「SEOとかアクセスなんて元からなかったから、旧URLとか気にしなくていい」）。転送も置かない。

- `/` 表紙、`/travel/<旅>/` 旅の目次、`/travel/<旅>/<no>/` 記事
- `/illust/`（一枚ごとの飛び先は `#<id>`）、`/novels/`、`/about/`
- `/k/` 裏の記事（下の節）。ナビ・sitemap・feed・llms.txt には出さない
- 作らないもの：コメント（10件。オーナー 2026-11-28）、検索

## 検索と AI の要約のための欄（オーナー 2026-11-28「SEO/AIOを徹底的に意識した作りにしてね」）

- `description`：記事を一本ずつ読んで手で書いた 60〜125 字。**本文にある事実だけ。**その日に何があったかを地名と一緒に前半に置く。
  器はこれを meta description・OGP・構造化データにそのまま使う
- `places`：その日の本文に出てくる地名（本文の綴り）。本文に無い地名は前後の日から推して足さない（空の日もある）。
  本文の誤記は正しい名前で書き、`check_seo.py` の `ALIAS` に本文の綴りを置く（サグラダ・ファミリアなど3つ）
- 旅の `description`・`places`：旅の目次の頁の説明。旅の記事のどれかに出てくる事実だけ
- 新しく記事を足したら、この二つも書いて `python3 tools/check_seo.py`

## 裏の記事（URL を知っている人だけが読める頁）

2026-12-15 オーナー「今表に出してないコンテンツを裏コンテンツ（URL知らないと飛べない系）にして」「写真とかは…削除しちゃっていい」。
旧 WordPress の書き出し（オーナーが渡した zip。下書き・非公開を含む 396 本）のうち、`content/posts` に無い旅行記 227 本（カナダ遊学記・日本一周・エジプトなど）。「その他」「未分類」の 16 本は外した（オーナー 2026-12-15「データ毎消していい」）。

- このリポジトリは公開なので、**平文を入れない**。記事ごとに暗号化した塊だけを `public/k/d/` に置く
- 鍵は URL の `#` より後ろ（`/k/#<鍵>` が目次、`/k/#<鍵>/<印>` が記事）。`#` 以降はサーバーにも GitHub にも渡らず、頁（`public/k/index.html`）がブラウザの中で復号する。鍵は全部の記事で一つなので、どれか一本の URL を渡せば目次から全部読める（記事ごとに分けてはいない）。鍵と URL 一覧はリポジトリの外（オーナーの手元とプロジェクトのファイル）
- 頁は `noindex, nofollow, noarchive`・`referrer` なし。`verify.cjs` は `/k/` の検索向けの検査を飛ばし、表示だけ測る（鍵の無い「開けません」の頁）
- 本文の文章には触れていない。外したのは写真・図・SNS のボタンだけ（文字は元と一致を確認済み）。本文の中の h1 は h2 に下げた
- 作り直し：`python3 -I tools/ura_extract.py <展開した zip> content/posts /tmp/ura.json` → `URA_KEY_FILE=<鍵のファイル> node tools/ura_pack.mjs /tmp/ura.json <URL一覧>`。同じ鍵なら URL は変わらない。鍵のファイルが無いと新しい鍵になり、URL が全部変わる

## 検証

```bash
npm ci && npm run build && npx astro preview   # http://localhost:4321/
node tools/verify.cjs                          # 立てたまま。全170頁、2分半。問題があれば終了コード 1
node tools/verify.cjs /about/                  # 一頁だけ
URL=https://www.tsam.jp node tools/verify.cjs      # 見本や本番を測る
python3 tools/check_seo.py                     # 説明文と地名
```

画像の縮小版（`public/_img`）は git に入れていない。`npm run build` の最初の段（`tools/images.mjs`、sharp）が毎回作る。
出し方は `docs/deploy.md`。

## メール

tsam.jp はメールの名前そのもの（MX・Gmail の送信サーバー）。**DNS を触る前に `docs/cutover.md` を読むこと。**
