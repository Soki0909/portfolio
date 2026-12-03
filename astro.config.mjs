// @ts-check
import { defineConfig } from "astro/config";
import redirects from "./integrations/redirects.ts";

// 静的出力のみ。配信は Cloudflare Workers Static Assets（wrangler.jsonc）。
// URL は末尾スラッシュなしで統一し、/works → works.html の形で出力する。
export default defineConfig({
  output: "static",
  trailingSlash: "never",
  build: {
    format: "file",
  },
  devToolbar: { enabled: false },
  integrations: [redirects()],
});
