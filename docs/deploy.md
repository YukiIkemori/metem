# デプロイ（GitHub Actions から Firebase Hosting へ）

tsam.co.jp と同じ形（`YukiIkemori/tsam` の `docs/deploy.md`）。Firebase のプロジェクトは **tsam.jp 専用の `tsam-jp`**（無料の Spark、既定の URL は tsam-jp.web.app）、サイトも `tsam-jp`。
my-retro-bbs（off-notes・tsam.co.jp）とは分けた。Hosting 管理者の役割はプロジェクト全体に届き、`--only` は権限の境界にならないため（Dots 2026-11-28）。

## 出し方

1. 作業の枝で直す → `npm ci && npm run build` → main に入れる
2. ワークフロー `deploy-tsam-jp.yml` を **ref＝main** で流す（Actions の画面の「Run workflow」か workflow_dispatch）
   - `target`：`preview`（3日で消える見本の URL。本番には何も起きない）／`live`（本番）
3. 中身を変えたら、まず `preview` で流し、ログの最後の見本の URL で見る。よければ `live`

## Google への名乗り方（鍵を置かない）

Workload Identity Federation。Google の側は Dots が 2026-11-28 に作った。値は秘密ではないので、ワークフローの `env` に直に書いてある。

- プロバイダ：`projects/401201016622/locations/global/workloadIdentityPools/tsam-jp-github/providers/github`
- サービスアカウント：`tsam-jp-github-deploy@tsam-jp.iam.gserviceaccount.com`（Hosting 管理者。JSON の鍵は無い）
- 通る条件：このリポジトリ（ID 1475009612）の main の `deploy-tsam-jp.yml` からの workflow_dispatch だけ

- **ワークフローのファイルの名前を変えない。**Google の側が名前で絞る
- `--only hosting:tsam-jp` は念のため残してある

## firebase.json

- `public` は `dist`（Astro の出力。記事は `/travel/<旅>/<no>/index.html`）、`trailingSlash: true`、404 は `dist/404.html`
- さくらの証明書の更新を止めないための `/.well-known/acme-challenge/:token` の 302 は、**まだ入れていない**。
  Firebase が tsam.jp の証明書を出し終えてから入れる（Firebase 自身の確かめと重ならないように。`docs/cutover.md` の 4）
