// @ts-check
import { defineConfig } from "astro/config";
import budoux from "./integrations/budoux.ts";
import headingFont from "./integrations/heading-font.ts";
import redirects from "./integrations/redirects.ts";
import ogImages from "./integrations/og-images.ts";
import securityHeaders from "./integrations/security-headers.ts";
import sitemap from "./integrations/sitemap.ts";

// 静的出力のみ。配信は Cloudflare Workers Static Assets（wrangler.jsonc）。
// URL は末尾スラッシュなしで統一し、/works → works.html の形で出力する。
export default defineConfig({
  // 共有用の画像（OGP）の絶対 URL に使う。独自ドメインへ移すときはここを変える（#20）
  site: "https://portfolio.9me.workers.dev",
  output: "static",
  trailingSlash: "never",
  build: {
    format: "file",
  },
  devToolbar: { enabled: false },
  // 原稿にコードブロックはない。Shiki は inline style を出すので使わない（#228）
  markdown: { syntaxHighlight: false },
  // budoux は HTML を書き換えるので、HTML を読む securityHeaders（インラインスクリプトのハッシュ）より前に置く
  integrations: [budoux(), headingFont(), redirects(), ogImages(), sitemap(), securityHeaders()],
});
