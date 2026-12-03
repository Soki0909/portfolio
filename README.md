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
```

GitHub Actions（`.github/workflows/ci.yml`）が PR と main への push で同じ検証を行う。

## デプロイ（Cloudflare Workers Builds）

Cloudflare ダッシュボード → Workers & Pages → Create → Import a repository で本リポジトリを連携する。

| 項目                                 | 値                                                        |
| ------------------------------------ | --------------------------------------------------------- |
| Worker 名                            | `portfolio`（`wrangler.jsonc` の `name` と一致させる）    |
| Production branch                    | `main`                                                    |
| Root directory                       | `/`                                                       |
| Build command                        | `pnpm build`                                              |
| Deploy command                       | `pnpm exec wrangler deploy`                               |
| Non-production branch deploy command | `pnpm exec wrangler versions upload`                      |
| 環境変数                             | `NODE_VERSION=24`（`.node-version` が読まれない場合のみ） |

- GitHub App のアクセス範囲は本リポジトリだけにする。
- workers.dev とプレビュー URL は URL を知っていれば誰でも見られる。公開前に隠す場合は Cloudflare Access を設定する。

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
