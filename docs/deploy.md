# デプロイ（GitHub Actions から Firebase Hosting へ）

tsam.co.jp と同じ形（`YukiIkemori/tsam` の `docs/deploy.md`）。Firebase のプロジェクトは `my-retro-bbs`、サイトは `tsam-jp`。

## 出し方

1. 作業の枝で直す → `npm ci && npm run build` → main に入れる
2. ワークフロー `deploy-tsam-jp.yml` を **ref＝main** で流す（Actions の画面の「Run workflow」か workflow_dispatch）
   - `target`：`preview`（3日で消える見本の URL。本番には何も起きない）／`live`（本番）
3. 中身を変えたら、まず `preview` で流し、ログの最後の見本の URL で見る。よければ `live`

## Google への名乗り方（鍵を置かない）

Workload Identity Federation。Google の側は Dots が作る（2026-11-28 に依頼）。値は秘密ではないので、ワークフローの `env` に直に書く。

- **ワークフローのファイルの名前を変えない。**Google の側が名前で絞る
- **`--only hosting:tsam-jp` を外さない。**同じプロジェクトに off-notes と tsam.co.jp のサイトがある

## firebase.json

- `public` は `dist`（Astro の出力。記事は `/travel/<旅>/<no>/index.html`）、`trailingSlash: true`、404 は `dist/404.html`
- さくらの証明書の更新を止めないための `/.well-known/acme-challenge/:token` の 302 は、**まだ入れていない**。
  Firebase が tsam.jp の証明書を出し終えてから入れる（Firebase 自身の確かめと重ならないように。`docs/cutover.md` の 4）
