# 0001 Astro の静的出力 + TypeScript + 標準 CSS

- 日付：2026-12-03
- 状態：採用

## 判断

- Astro 7 の静的出力（`output: "static"`）。SSR アダプターは使わない。
- TypeScript は `astro/tsconfigs/strictest`。
- スタイルは標準 CSS。デザイントークンを CSS カスタムプロパティで一箇所に定義し、各コンポーネントは Astro のスコープ付き `<style>` で書く。Tailwind は入れない。
- UI フレームワーク（React / Svelte）は入れない。History の絞り込みなど局所的な操作は、Astro の `<script>`（TypeScript、バンドルされる）で書く。

## 理由

- サイトの大半は読み物で、主要情報は JS なしで届くべき。静的 HTML を主体にし、操作が必要な部分だけ JS を足す構成が目的に合う。
- 白黒段階では見た目を固めないため、ユーティリティクラスより、トークンと意味のあるクラス名の方が後からデザインを差し替えやすい。
- 今の操作（絞り込み、関連項目の強調）は DOM の属性切り替えで足り、フレームワークのランタイムを配る理由がない。
- 将来、キャラクターやページ横断の状態が中核になれば、その部分だけ島（Svelte 等）として追加する。全体を SvelteKit へ移すのは、ページ横断の持続状態が必須になったときに再評価する（Drive 資料 11・12 と同じ結論）。

## バージョン

`package.json` で完全一致に固定。2026-12-03 時点：astro 7.4.14、typescript 6.0.3、@astrojs/check 0.9.12、vitest 5.1.2、@playwright/test 1.65.2、wrangler 4.170.0、prettier 3.10.1。

- TypeScript 7.0 は公開済みだが、`@astrojs/check` の peer 依存が `^5 || ^6` のため 6 系に留めた。
- prettier 3.10.2 は公開当日だったため一つ前の版にした。
