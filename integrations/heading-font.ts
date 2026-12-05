/**
 * 和文見出しのウェブフォント（Noto Sans JP 700）を、サイトの見出しに出てくる文字だけに絞って 1 つ作る。
 *
 * 配布元の分割版（@fontsource、約 120 分割）は、見出しの数十文字のために 1 ページで十数個のファイルを読み、
 * 定義だけで CSS が 100KB を超える。ビルド後の HTML から見出しの文字を集めて元のフォントを絞り、
 * 全ページで共有する 1 ファイル（数十 KB、長期キャッシュ）にする。内容が変わればビルドのたびに作り直される。
 *
 * - 対象は --font-display を使う要素：h1〜h4 と、画像のない作品の組版（ItemCover の .initial）。
 * - 字詰め（palt）などの組版機能は残す（subset-font は既定で全機能を残す）。
 * - 開発サーバーではビルド後の処理がないため、分割版をそのまま読む。
 */
import type { AstroIntegration } from "astro";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import subsetFont from "subset-font";

const SOURCE = fileURLToPath(
  new URL(
    "../node_modules/@expo-google-fonts/noto-sans-jp/700Bold/NotoSansJP_700Bold.ttf",
    import.meta.url,
  ),
);

/** --font-display で描く要素の中身（タグは問わず、入れ子のタグを含む） */
const DISPLAY = [
  /<(h[1-4])\b[^>]*>([\s\S]*?)<\/\1>/g,
  /<(span)\b[^>]*class="[^"]*\binitial\b[^"]*"[^>]*>([\s\S]*?)<\/\1>/g,
];

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
    e[0] === "#"
      ? String.fromCodePoint(
          parseInt(
            e.slice(e[1] === "x" || e[1] === "X" ? 2 : 1),
            e[1]?.toLowerCase() === "x" ? 16 : 10,
          ),
        )
      : (ENTITIES[e.toLowerCase()] ?? m),
  );

/**
 * 見出しの文字を集める（欧文は Space Grotesk が先に描くので、それ以外の文字だけ）。
 * 戻り値は、画面に見える見出し（読み上げ用に隠したものを除く）に和文があるか。先読みするかどうかに使う。
 */
export function displayChars(html: string, into = new Set<string>()): boolean {
  let visible = false;
  for (const re of DISPLAY)
    for (const m of html.matchAll(re)) {
      const text = decode((m[2] ?? "").replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, ""));
      let wide = false;
      for (const c of text)
        if ((c.codePointAt(0) ?? 0) > 0x7e) {
          into.add(c);
          wide = true;
        }
      if (wide && !/^<[^>]*\bvisually-hidden\b/.test(m[0])) visible = true;
    }
  return visible;
}

const htmlFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? htmlFiles(p) : p.endsWith(".html") ? [p] : [];
  });

export default function headingFont(): AstroIntegration {
  return {
    name: "portfolio:heading-font",
    hooks: {
      "astro:config:setup": ({ command, injectScript }) => {
        if (command === "dev")
          injectScript("page-ssr", 'import "@fontsource/noto-sans-jp/700.css";');
      },
      "astro:build:done": async ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        const files = htmlFiles(root);
        const chars = new Set<string>();
        const preload = new Set(files.filter((f) => displayChars(readFileSync(f, "utf8"), chars)));
        const text = [...chars].sort().join("");

        const font = await subsetFont(readFileSync(SOURCE), text, { targetFormat: "woff2" });
        const hash = createHash("sha256").update(font).digest("base64url").slice(0, 8);
        const href = `/_astro/noto-sans-jp-700.${hash}.woff2`;
        writeFileSync(join(root, href), font);

        const face = `<style>@font-face{font-family:"Noto Sans JP";font-style:normal;font-weight:700;font-display:swap;src:url(${href}) format("woff2")}</style>`;
        // 和文の見出しが見えるページだけ先読みする（見えないページでは、ほかの読み込みと帯域を取り合うだけ）
        const link = `<link rel="preload" href="${href}" as="font" type="font/woff2" crossorigin>`;
        for (const f of files) {
          const html = readFileSync(f, "utf8");
          // 文字コードの宣言の直後に置き、早く読み始める
          const at = html.match(/<meta charset="utf-8"\s*\/?>/i);
          if (!at || at.index === undefined) continue;
          const end = at.index + at[0].length;
          const head = (preload.has(f) ? link : "") + face;
          writeFileSync(f, html.slice(0, end) + head + html.slice(end));
        }
        logger.info(
          `見出しのフォント：${chars.size} 字、${Math.round(font.length / 1024)}KB（${href}）`,
        );
      },
    },
  };
}
