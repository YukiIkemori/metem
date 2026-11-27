# metem — tsam.jp（There's something about Metem）

ユウキとメテムの旅の記録。旧サイトは さくらVPS 上の WordPress。2026-11-28 から静的サイトへ作り直している。

## いま置いてあるもの

| 場所 | 中身 |
|---|---|
| `content/posts/<番号>.html` | 旅行記 153 本（2010〜2018）。頭の欄は `title`・`date`・`modified`・`trip`（旅の slug）。本文は旧サイトの HTML から飾りを外したもの。**文章には触れていない**（旧サイトの本文と文字単位で一致を確認済み） |
| `content/trips.json` | 旅 11 本（旧サイトのカテゴリ）。名前・記事数・最初と最後の日付。新しい旅が上 |
| `content/gallery/photo.json` / `illust.json` | 写真 52 枚・イラスト 74 枚。並びと説明は旧サイトのまま。`id` は旧サイトの単独ページの名前で、頁の中の飛び先（`/photo-gallery#dsc01710`）にも使う |
| `content/pages/home.json` | 表紙のお知らせ（2件）と、表紙の大きなイラスト（Fori さん） |
| `content/pages/about.json` | About（ユウキ・メテム・連絡先 yuki@tsam.jp） |
| `content/pages/novels.json` | Kindle の3冊と、ラジオ朗読（mp3 の抜粋つき） |
| `content/redirects.json` | 旧 URL → 新 URL（`firebase.json` の redirects に写す） |
| `public/wp-content/uploads/…` | 画像。**旧サイトと同じ道**に置いた（外から直に張られていても切れない）。長辺 2000px まで、Exif（撮影地など）は落とした |
| `public/images/livedoor/…` | 昔の livedoor ブログから直に読んでいた 58 枚を取り込んだもの |
| `raw/` | 2026-11-27 に WordPress の REST から取った写し（移し替えの元） |
| `tools/import_wp.py` | 移し替えの道具。一度きり。**もう流さない**（手で直した原稿を上書きする） |

## URL（旧サイトのまま残す）

- 記事 `/archives/<番号>`、旅 `/archives/category/travel/<slug>`
- `/about-us`、`/photo-gallery`、`/illust`、`/novels`
- 消すもの：コメント（10件。オーナー 2026-11-28）、検索、`/feed` 以外の WordPress の道

## メール

tsam.jp はメールの名前そのもの（MX・Gmail の送信サーバー）。**DNS を触る前に `docs/cutover.md` を読むこと。**
