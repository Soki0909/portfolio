/**
 * ビルド後に dist/_redirects（Cloudflare Workers Static Assets の転送表）を生成する。
 * 作品・活動の ID はファイル名から取り、旧 URL の形（/docs/:id 等）を新 URL へ 301 で転送する。
 */
import type { AstroIntegration } from "astro";
import { readdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildRedirectRules } from "../src/lib/redirects";

const ids = (dir: string) =>
  readdirSync(fileURLToPath(new URL(`../src/content/${dir}`, import.meta.url)))
    .filter((f) => f.endsWith(".md"))
    .map((f) => f.slice(0, -3));

export default function redirects(): AstroIntegration {
  return {
    name: "portfolio:redirects",
    hooks: {
      "astro:build:done": ({ dir, logger }) => {
        const rules = buildRedirectRules({ works: ids("works"), activities: ids("activities") });
        const body = rules.map((r) => `${r.from} ${r.to} 301`).join("\n") + "\n";
        writeFileSync(new URL("_redirects", dir), body);
        logger.info(`_redirects に ${rules.length} 件の転送を出力`);
      },
    },
  };
}
