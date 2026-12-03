# 0002 Cloudflare Workers Static Assets、Workers Builds、GitHub Actions

- 日付：2026-12-03
- 状態：採用

## 判断

- 配信は Cloudflare Workers Static Assets。`wrangler.jsonc` は assets のみ（Worker スクリプトなし）。
  - `not_found_handling: "404-page"`：存在しないパスは `404.html` を 404 で返す。
  - `html_handling: "drop-trailing-slash"`：`/works/` は `/works` に正規化。
  - 旧 URL の転送は `dist/_redirects`（ビルド時にデータから生成）。
- デプロイは Workers Builds（Cloudflare の Git 連携）。main への push で本番、ほかのブランチでプレビュー。
- GitHub Actions は検証専用（整形、型検査、単体テスト、ビルド、公開物検査、E2E）。デプロイはしない。
- E2E は `astro preview` ではなく `wrangler dev` に対して実行し、本番と同じ 404・転送・末尾スラッシュの挙動を検証する。
- Actions は commit SHA で固定する。

## 理由

- 静的アセットの配信が中心で、サーバー機能・DB・認証は不要。Cloudflare は新規の Git 連携に Workers Builds を案内している（Pages は既存向け）。
- デプロイを Actions と Workers Builds の両方で行うと二重化するため、責務を分けた。
- `wrangler dev` はローカルの workerd で本番と同じアセット処理を再現できる。

## 注意

- 非公開リポジトリでも、workers.dev やプレビュー URL は URL を知っていれば閲覧できる。公開前に隠す必要があれば Cloudflare Access を使う。`noindex` は認証ではない。
- 公開前は全ページに `noindex` を付けている（`src/data/site.ts` の `indexable`）。
