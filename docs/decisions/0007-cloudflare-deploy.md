# 0007 Cloudflare Workers Builds の初回設定と Access による保護

- 日付：2026-12-03
- 状態：採用（Access による保護は ADR 0008 で解除）

## 判断

- 配信は Workers Static Assets、デプロイは Workers Builds（GitHub 連携）。main への push で本番デプロイ。
- GitHub App「Cloudflare Workers & Pages」のアクセス範囲は本リポジトリのみ（Only select repositories）。
- 開発中は **Worker 単位の Cloudflare Access（All traffic）** で保護する。Access は Worker の実行前に認証するため、Worker 側に JWT 検証のコードは不要。Zero Trust は無料プランで使う。
- **公開候補を無保護で URL に出さない順序で設定する。**
  1. `wrangler.jsonc` を `workers_dev: false` / `preview_urls: false` にして、公開 URL のない状態で連携・初回デプロイする。
  2. Worker の Access を設定する。
  3. `workers_dev: true` を main にマージし、自動デプロイで workers.dev を有効にする（Access の内側）。
- 非本番ブランチのビルド（プレビュー）は当面無効。PR の検証は GitHub Actions が行う。Version URLs（`preview_urls`）も無効のまま。

## 理由

- `workers_dev` / `preview_urls` は wrangler deploy のたびにダッシュボードの設定を上書きする（公式ドキュメント）。設定ファイル側で公開 URL を制御しないと、ダッシュボードで無効にしても次のデプロイで再び有効になる。
- 連携直後のビルドでサイトが workers.dev に出ると、Access の設定までの間、公開候補が誰でも見られる状態になる。
- プレビューは便利だが、URL ごとの保護と無料枠の消費を増やす。必要になったら Access の内側で有効にする。

## 無料プランの制限（2026-12 時点）

- Workers Builds：月 3,000 分、同時 1 ビルド、20 分でタイムアウト。
- 静的アセット：1 ファイル 25 MiB まで（本サイトの最大は動画の約 3.2 MB）。

## 参照

- https://developers.cloudflare.com/workers/configuration/cloudflare-access/
- https://developers.cloudflare.com/workers/configuration/routing/workers-dev/
- https://developers.cloudflare.com/workers/ci-cd/builds/configuration/
- https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/github-integration/
- https://developers.cloudflare.com/workers/ci-cd/builds/build-image/
- https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/

## 実施結果（2026-12-03）

- Worker：`portfolio`。サイト：https://portfolio.9me.workers.dev
- workers.dev のアカウントサブドメインは、初期値が学籍番号と同じ文字列だったため、本人の指示で `9me` に変更した（Worker を公開する前に変更）。
- GitHub App「Cloudflare Workers and Pages」：連携時に「All repositories」で入っていたため、「Only select repositories」→ `Soki0909/portfolio` のみに変更した。
- ビルド設定：Build `pnpm run build`、Deploy `pnpm exec wrangler deploy`、Root `/`、Preview builds 無効、Build variables なし。Node 24.22.3 と pnpm 11.5.1 は `.node-version` と `packageManager` から自動で選ばれた。
- Zero Trust：Free プラン（本人が選択）。Worker の Access は All traffic、ポリシー「Cloudflare account」（アカウントのメンバーのみ）、セッション 24 時間。
- 自動デプロイ：PR #28 のマージで main へのビルド・デプロイが自動で実行されることを確認した。
- 確認：未認証ではページ・旧 URL・404・動画・`_redirects` のすべてが Access のログインへ 302 で転送され、本文は返らない。認証後は全 32 ページ、サイト内リンク 71 件、旧 URL 9 件、404（3 件）、動画、History の絞り込み・URL 再現・`?focus=` が動作した。
