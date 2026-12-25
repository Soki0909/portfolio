/**
 * ビルド後に、全ページへ送るセキュリティヘッダーを dist/_headers に足す（#228）。
 *
 * CSP のスクリプトは、ビルドした HTML に実際に書かれたインラインスクリプトのハッシュだけを許す。
 * head に直接埋め込むスクリプト（配色・遷移）も含めるため、Astro の meta の CSP ではなく、
 * ここで全ページの HTML を読んで集め、HTTP ヘッダーで送る（meta では frame-ancestors も効かない）。
 * 部品の位置や時間差を style 属性の変数（--i など）で渡すため、スタイルは inline を許す。
 */
import type { AstroIntegration } from "astro";
import { createHash } from "node:crypto";
import { appendFileSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const htmlFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? htmlFiles(join(dir, e.name))
      : e.name.endsWith(".html")
        ? [join(dir, e.name)]
        : [],
  );

/** CSP の script-src が掛かるインラインスクリプト（src なし。type なし・module・JavaScript・speculationrules・importmap）の本文 */
export function inlineScripts(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    const attrs = m[1]!;
    if (/\bsrc\s*=/.test(attrs)) continue;
    const type = attrs.match(/\btype\s*=\s*"([^"]*)"/)?.[1]?.toLowerCase();
    if (type && !/^(module|speculationrules|importmap)$|javascript|ecmascript/.test(type)) continue;
    out.push(m[2]!);
  }
  return out;
}

export const sha256 = (s: string) =>
  `'sha256-${createHash("sha256").update(s, "utf8").digest("base64")}'`;

/**
 * アクセス解析（Cloudflare Web Analytics）のスクリプトの配信元。HTML には書かず、Cloudflare が配信時に差し込む。
 * 記録は自サイトの /cdn-cgi/rum へ送るので、connect-src は 'self' のままでよい
 */
const ANALYTICS = "https://static.cloudflareinsights.com";

export function buildCsp(scriptHashes: Iterable<string>): string {
  return [
    "default-src 'self'",
    ["script-src 'self'", ANALYTICS, ...[...new Set(scriptHashes)].sort()].join(" "),
    "style-src 'self' 'unsafe-inline'",
    // 見出しの和文フォントの一部は CSS に data: で埋め込まれる
    "font-src 'self' data:",
    "img-src 'self' data:",
    "media-src 'self'",
    // 紹介動画の埋め込み（押したときだけ読む。ItemDetail）
    "frame-src https://www.youtube-nocookie.com",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

export default function securityHeaders(): AstroIntegration {
  return {
    name: "portfolio:security-headers",
    hooks: {
      "astro:build:done": ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        const hashes = new Set<string>();
        for (const f of htmlFiles(root)) {
          for (const s of inlineScripts(readFileSync(f, "utf8"))) hashes.add(sha256(s));
        }
        const body = [
          "",
          "# ここから下はビルドが足す（integrations/security-headers.ts、#228）",
          "/*",
          `  Content-Security-Policy: ${buildCsp(hashes)}`,
          "  X-Content-Type-Options: nosniff",
          "  Referrer-Policy: strict-origin-when-cross-origin",
          "  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()",
          "  Cross-Origin-Opener-Policy: same-origin",
          "  Strict-Transport-Security: max-age=31536000",
          "",
        ].join("\n");
        appendFileSync(join(root, "_headers"), body);
        logger.info(
          `_headers に CSP（インラインスクリプト ${hashes.size} 種）と保護ヘッダーを出力`,
        );
      },
    },
  };
}
