/**
 * ビルド後に dist/sitemap.xml と dist/robots.txt を書く（#229）。
 * ページは dist の HTML から取り、404 は除く。URL は配信の形（拡張子なし、入口は /）。
 * 検索に載せないときはページ側の noindex で止める（src/data/site.ts の indexable）。robots.txt で止めると noindex が読まれないので、巡回は止めない。
 */
import type { AstroIntegration } from "astro";
import { readdirSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { publicPath } from "../src/lib/og";

const htmlFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? htmlFiles(join(dir, e.name))
      : e.name.endsWith(".html")
        ? [join(dir, e.name)]
        : [],
  );

export function sitemapXml(site: string, paths: string[]): string {
  const urls = [...paths]
    .sort()
    .map((p) => `  <url><loc>${new URL(p, site).href}</loc></url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export default function sitemap(): AstroIntegration {
  let site = "";
  return {
    name: "portfolio:sitemap",
    hooks: {
      "astro:config:done": ({ config }) => {
        site = config.site ?? "";
      },
      "astro:build:done": ({ dir, logger }) => {
        if (!site) throw new Error("astro.config の site がない");
        const root = fileURLToPath(dir);
        const paths = htmlFiles(root)
          .map((f) => "/" + relative(root, f).split(sep).join("/"))
          .filter((p) => p !== "/404.html")
          .map(publicPath);
        writeFileSync(join(root, "sitemap.xml"), sitemapXml(site, paths));
        writeFileSync(
          join(root, "robots.txt"),
          `User-agent: *\nAllow: /\n\nSitemap: ${new URL("/sitemap.xml", site).href}\n`,
        );
        logger.info(`sitemap.xml に ${paths.length} ページ、robots.txt を出力`);
      },
    },
  };
}
