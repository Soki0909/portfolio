# CLAUDE.md

久米 蒼輝（KUME Soki）のエンジニア向けポートフォリオ。完全新規開発。現在は白黒ワイヤーフレーム段階（情報配置・文章量・遷移の検証）で、後からデザインとインタラクションを加えて本番へ育てる。

全体計画は Issue #1。主要な技術判断と理由は `docs/decisions/`。

## プロジェクトの思想

- エンジニアとしての作品、技術、本人の担当や成果、考え方を主役にする。
- 情報構造と導線は https://cp20.dev/ を主な参考にする。表現・文言はコピーしない。
- 文章は必要十分に。メタ的な表現（「本ページでは〜」等）や冗長な説明を書かない。
- イベント運営などの活動は独立して扱う。教職課程・学修などエンジニアに直接関係しない経験は大きな括りにまとめる。
- **情報は固定し、表現は変化させる。** 将来の遊び心・インタラクションは、文章・見出し・情報の順序・導線・基本配置を変えない範囲で加える。閲覧者が情報を得るために遊ぶ必要はない。
- 目指す印象：スマート・知的・洗練と遊び心の両立。開いた瞬間の印象、明快さ、閲覧者の行動に反応する変化。
- 入口（`/`）はワンタップで本編（`/home`）へ。詳細ページへの直接アクセスでは入口を強制しない。
- History は作品と活動を時系列で横断する追加の閲覧軸。詳細の内容をコピーせず、同じデータから生成する。
- 軽量性、快適さ、保守性を重視する。主要情報は JS なしで閲覧できること。

## 掲載ルール（厳守）

- 掲載内容の正本は Drive「07_エンジニア中心の掲載範囲_v4」の `pages/`、`works/`、`activities/`、`history-public.json`。実装後は本リポジトリの `src/content/` と `src/data/` が実行時の正本。
- v4 の `pending/`（公開保留 5 件）、`internal/`、監査記録、非公開 Vault の内容は**リポジトリにもビルドにも含めない**。
- 事実を創作しない。数値・役割・受賞は原稿にあるものだけを使う。不足は推測で補わず報告する。
- 個人情報（住所・電話・学籍番号・メールアドレス等）は掲載しない。
- `pnpm verify:dist` が公開禁止語・保留 ID・メールアドレス・内部リンク切れを検査する。禁止語を増やすときは `scripts/verify-dist.mjs` に追加する。

## 技術構成

- Astro 7（静的出力）+ TypeScript（strictest）+ 標準 CSS。UI フレームワークは未導入（必要性が出たら島として追加）。
- コンテンツ：Astro Content Collections。作品・活動は Markdown + frontmatter、出来事・記事は YAML、プロフィールは TS。スキーマは `src/content.config.ts`。
- 参照整合性（関連 ID、出来事の対象）は `src/lib/` でビルド時に検査し、不整合ならビルドが失敗する。
- スタイル：`src/styles/tokens.css` のデザイントークン（CSS カスタムプロパティ）を全体で参照する。色・余白・文字を直接書かない。
- 配信：Cloudflare Workers Static Assets（`wrangler.jsonc`、assets のみ）。デプロイは Workers Builds（Git 連携）。GitHub Actions はデプロイしない。
- URL：末尾スラッシュなし（`build.format: "file"`）。旧 URL の転送は `_redirects` をビルド時に生成。

## コマンド

```sh
pnpm dev            # 開発サーバー http://localhost:4321
pnpm build          # dist/ を生成
pnpm preview        # wrangler dev で本番相当に配信 http://127.0.0.1:8787
pnpm check          # 型検査（astro check）
pnpm test           # 単体テスト（Vitest）
pnpm verify:dist    # 公開物の安全検査（build 後）
pnpm test:e2e       # E2E（build 後。wrangler dev を自動起動）
pnpm format         # 整形
```

変更後は `pnpm format:check && pnpm check && pnpm test && pnpm build && pnpm verify:dist && pnpm test:e2e` が通ることを確認する。

## 作業ルール

- Issue → ブランチ → PR → CI の流れで進める。PR 本文に `Closes #n` を書く。
- main への直接 push はしない。CI が通った PR は squash マージしてよい（2026-12-03 本人承認、本プロジェクトの開発作業に限る）。
- Cloudflare・ドメイン・課金・外部公開の設定は本人が行う（Issue #20）。
- 依存は完全一致でバージョン固定。公開から日が浅い版は避ける（pnpm の minimumReleaseAge）。
- `@astrojs/check` は TypeScript 6 系までの対応のため、TypeScript 7 へは対応後に上げる。

## 参照資料（Google Drive、非公開）

- プロジェクト全体：https://drive.google.com/drive/folders/1rhR-fFI1RV9oJowKynuWOvJNZ-IG3Sxw
- 掲載内容・ページ構成 v4（最新）：https://drive.google.com/drive/folders/1930MQkIps6SfcWQBRtprqAf45ttr42e1
- デザイン思想：https://docs.google.com/document/d/1FgWCIdbfklK62sx7Lnqv66kYPr_xfXMovrtPa5UG2yw/edit
- 技術選定・引継ぎ：https://drive.google.com/drive/folders/1hSRHD8hnew_iTmBTzT3EU2CJufNMyAxI （11・12・13 が最新）
- 情報設計の参考：https://cp20.dev/ ／ 遊び心の参考：https://github.com/jphacks/kz_2613/blob/main/README.md

古い資料と新しい資料が矛盾する場合は新しい意思決定を優先する。
