# tsam.jp の切り替え手順（メールを守る順番）

> **2026-11-28 14:28 JST 方針を変えた（ユーザーがカードで選択）：新しいサイトは www.tsam.jp で出す。**
> apex の tsam.jp（A・MX）と Gmail の送信設定は動かさない。www の付かない tsam.jp は旧 WordPress のまま残る（さくらに入れないので転送も置けない）。
> この時点で済んでいたこと：A・MX の TTL を 300 に、A `mail.tsam.jp` = 160.16.226.77 を追加（Dots。どちらも害は無いので残してある）。
> MX は `10 tsam.jp.` のまま。Gmail は ikemori@tsam.co.jp の送信サーバーを wp.tsam.co.jp:465 に替える画面まで進めて止めた（yuki@tsam.jp は Gmail に差出人の登録が無かった。Dots 調べ）。
> 下の手順は apex を動かすときのために残す。www の手順：Firebase の tsam-jp に www.tsam.jp を足し、Dots が DNS を置く → 証明書が出たら live → `URL=https://www.tsam.jp node tools/verify.cjs`


2026-11-28 に書いた。同じ日、ユーザーが「これで引っ越し手続き進めてもらえる？」（11:30 JST）。経過は末尾。各段の数字は 2026-11-27 23:30 UTC に公開の DNS で見たもの。

## いまの DNS（お名前.com、NS は 01〜04.dnsv.jp）

| 名前 | 種類 | 値 | TTL |
|---|---|---|---|
| tsam.jp | A | 160.16.226.77（さくらVPS。tsam.co.jp のメールと同じ箱） | 3600 |
| tsam.jp | MX | 10 tsam.jp. | 3600 |
| tsam.jp | TXT | v=spf1 ip4:160.16.226.77 -all | 3600 |
| tsam.jp | TXT | google-site-verification=…（Search Console） | 3600 |
| default._domainkey.tsam.jp | TXT | DKIM の公開鍵 | 3600 |
| www.tsam.jp | — | 無し | |

## apex の A を動かすと止まるもの

1. **yuki@tsam.jp への受信**（MX が apex を指している）
2. **Gmail からの送信**（「他のアドレスから送信」の SMTP が `tsam.jp:465`。ikemori@tsam.co.jp の送信もここ）
3. **さくらの証明書の更新**（一枚の証明書に tsam.jp が入っている。tsam.co.jp と同じ問題。tsam プロジェクトの「リニューアル残作業」）

SPF は IP を直に書いているので、A を動かしても影響しない。DKIM も名前が別なので影響しない。

## 順番

各段は、確かめてから次へ進む。戻し方は各段に書いた。

0. **TTL を下げる**：A・MX を 300 に（一時間待つ）。戻し方：3600 に戻すだけ
1. **見本を出す**：Firebase に新しいサイト（例 `tsam-jp`）を作り、`*.web.app` の見本で全頁を検査（`URL=<見本の URL> node tools/verify.cjs`）。DNS は触らない
2. **受信を mail.tsam.jp に移す**：A `mail.tsam.jp` = 160.16.226.77 を足す → MX を `10 mail.tsam.jp.` に書き換え → 外から yuki@tsam.jp に送って届くのを確かめる。
   戻し方：MX を `10 tsam.jp.` に戻す。
   （さくらの受信側は、届いた宛先のドメインで受けるので、MX の名前が変わっても設定は要らない。tsam.co.jp で 2026-11-26 に同じことをして届いている）
3. **送信の名前を付け替える**：Gmail の送信サーバーを `tsam.jp` から、**さくらの証明書に入っている別の名前**に替える。
   Gmail は証明書の名前が合わないと送信を拒むので、`mail.tsam.jp` は使えない（証明書に無い）。
   いま使える候補は `wp.tsam.co.jp`・`test.tsam.co.jp` など（CNAME で同じ箱を指していて、証明書にも入っている）。
   ただし証明書は 2027-01-29 まで。**本筋は、サーバーを作った人に mail 用の名前で証明書を出してもらうこと**（tsam.co.jp の残作業と同じ相手・同じ依頼）。
   **替えるのは二つ**：yuki@tsam.jp と ikemori@tsam.co.jp（tsam.co.jp の送信も tsam.jp:465 を使っている）。
   Gmail の設定を替えるのはユーザー本人（Gmail の設定画面。そのアドレスのパスワードを入れ直す画面が出る）。
   戻し方：送信サーバーを `tsam.jp` に戻す（A を戻すまでは効かない点に注意）
4. **サイトを切り替える**：A `tsam.jp` を Firebase へ。Firebase に tsam.jp と www.tsam.jp を足し、証明書が出るのを待つ。
   Firebase が証明書を出し終えたら、さくらの証明書の更新を止めないよう、`/.well-known/acme-challenge/:token` を `http://mail.tsam.co.jp/…` へ 302 する保険を firebase.json に入れる（先に入れると Firebase 自身の確かめとぶつかるおそれがあるので、後から）。
   古い DNS の記憶が消えてから `URL=https://tsam.jp node tools/verify.cjs`。
   戻し方：A を 160.16.226.77 に戻す（TTL 300 なら 5 分）。さくらの WordPress は止めない
5. **落ち着いたら**：TTL を 3600 に戻す。Search Console に sitemap を送る

## おすすめの時期

2〜4 は、tsam.co.jp の証明書の件（サーバーを作った人の返事。2026-12-15・12-30 に確認予定）が片づいてからにする。
先に 3 をやると、証明書が直ったあとにもう一度 Gmail の送信設定を替えることになるため。0〜1 はすぐできる。

## 未検証

- Gmail が証明書の名前の不一致で送信を拒むこと（一般に知られている挙動。この環境では 465 番につなげないので実地では見ていない）
- `wp.tsam.co.jp:465` で実際に送れること（証明書の名前は合っているはず）
- 2 番目の Gmail アカウントの送信設定（tsam.co.jp の調べでも未確認のまま）

## 経過

- 2026-11-28 14:53 JST：**www.tsam.jp を公開**（Dots が main 7da728e を live、run 46113821322）。本番の全171頁を verify.cjs で検査して問題 0（Claude）。
  www.tsam.jp は CNAME → tsam-jp.web.app。apex の tsam.jp は旧さくらのまま、**トップだけ www へ 302**（Dots が旧サーバーの Web 設定に入れた。メール・DNS・証明書は触っていない）。
  ユーザーはカードで「両方とも新しいサイトに」を選んだが、Gmail の ikemori@tsam.co.jp を wp.tsam.co.jp:465 で保存すると認証で拒まれた（パスワード不明）。
  **apex の A・MX・Gmail を動かすのは、そのパスワードが分かってから**（上の手順 2〜4）。ACME の 302 は Dots の指示で入れていない

- 2026-11-28 11:30 JST：ユーザーが引っ越しを依頼。firebase.json とワークフロー（`deploy-tsam-jp.yml`）を足した。
  Firebase のサイト `tsam-jp` と GitHub からの名乗り口を Dots に依頼。ブラウザの使用と Gmail のパスワードの有無をユーザーに確認中
