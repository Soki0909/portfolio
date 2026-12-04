# portfolio

久米 蒼輝（KUME Soki）のエンジニア向けポートフォリオサイト。現在は白黒ワイヤーフレーム段階。全体計画は [#1](https://github.com/Soki0909/portfolio/issues/1)、方針は [CLAUDE.md](./CLAUDE.md)、技術判断は [docs/decisions/](./docs/decisions/)。

## 必要なもの

- Node.js 24（`.node-version`）
- pnpm 11（`package.json` の `packageManager`。`corepack enable` でも可）

## 使い方

```sh
pnpm install
pnpm dev                 # http://localhost:4321
```

本番と同じ配信（404・旧 URL の転送・末尾スラッシュの正規化）で確認する場合：

```sh
pnpm build
pnpm preview             # http://127.0.0.1:8787
```

スマートフォンで確認する場合は、同じ LAN 内で `pnpm dev --host` を実行し、表示された LAN の URL を開く（外部には公開されない）。

## 検証

```sh
pnpm format:check        # 整形
pnpm check               # 型検査
pnpm test                # 単体テスト
pnpm build
pnpm verify:dist         # 公開物の安全検査（公開禁止語・内部リンク切れ）
pnpm test:e2e            # E2E（初回は pnpm exec playwright install chromium）
pnpm screenshots         # 目視確認用のスクリーンショット（pnpm preview の起動中に。screenshots/sheets/ に一覧）
```

GitHub Actions（`.github/workflows/ci.yml`）が PR と main への push で同じ検証を行う。

## デプロイ（Cloudflare Workers Builds）

main へのマージで Cloudflare Workers Builds が自動でビルド・デプロイする。GitHub Actions はデプロイしない（検証のみ）。

- サイト：https://portfolio.9me.workers.dev （認証なしで閲覧可。正式公開まで noindex。[ADR 0008](./docs/decisions/0008-public-preview.md)）
- 管理画面：Cloudflare ダッシュボード → Workers & Pages → `portfolio`

| 項目              | 設定                                                                                   |
| ----------------- | -------------------------------------------------------------------------------------- |
| Git リポジトリ    | `Soki0909/portfolio`（GitHub App「Cloudflare Workers and Pages」はこのリポジトリのみ） |
| Production branch | `main`                                                                                 |
| Root directory    | `/`                                                                                    |
| Build command     | `pnpm run build`                                                                       |
| Deploy command    | `pnpm exec wrangler deploy`                                                            |
| Preview builds    | 無効（PR の検証は GitHub Actions）                                                     |
| Build variables   | なし（Node は `.node-version`、pnpm は `packageManager` から自動で選ばれる）           |
| Access            | なし（2026-12-03 に解除。ADR 0008）                                                    |

- `wrangler.jsonc` の `workers_dev` / `preview_urls` はデプロイのたびにダッシュボードの設定を上書きする。公開 URL の有無は設定ファイルで管理する。
- workers.dev への自動化クライアント（既定の User-Agent の curl など）は Cloudflare に遮断されることがある。
- 経緯と理由は [ADR 0007](./docs/decisions/0007-cloudflare-deploy.md)。

## コンテンツの更新

| 内容                             | 場所                             |
| -------------------------------- | -------------------------------- |
| 作品                             | `src/content/works/{id}.md`      |
| 活動                             | `src/content/activities/{id}.md` |
| History の出来事・受賞           | `src/content/events.yaml`        |
| 記事・発表                       | `src/content/articles.yaml`      |
| プロフィール・技術・資格・リンク | `src/data/profile.ts`            |
| 旧 URL の転送表                  | `src/data/legacy-redirects.ts`   |

frontmatter の項目はスキーマ（`src/content.config.ts`）で検証され、関連 ID の誤りはビルドエラーになる。History の期間は作品・活動の `period` から自動生成される。

- リンクは `{ label, url, kind }`。`kind` が site / download / video / repo のものが、代表作品のカードと詳細の冒頭に直接リンクとして出る（info は「外部の情報」）。
- 作品の `form`（開発形態）は、原稿に根拠があるときだけ書く。
- Home の「主な実績」に出す出来事には `events.yaml` で `highlight: 1` のように順番を付ける。
- About の「使った作品」は、作品の `tech` と `src/data/profile.ts` の技術名から自動で対応づけられる。
