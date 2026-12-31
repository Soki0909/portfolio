// 公開ビルド（dist/）の安全検査。
// 1. 公開してはいけない情報（保留原稿の ID、内部用語、メールアドレス等）が含まれていないか
// 2. indexable が false のときは全ページに noindex、true のときはどのページにもない
// 3. サイト内リンク（href="/..."）とページ内アンカーの参照先が存在するか
// 4. 相棒の台詞（src/data/companion.ts）で場所のキーを書いたのに、その場所（data-spot）が
//    どのページにもない（id の変更などで、台詞と持ち物が黙って消える）
// 5. _headers の CSP が、各ページのインラインスクリプトをすべて許している（#228）
// 6. 公開するつもりのない種類のファイル（.env・ソースマップ・控えなど）や、秘密の鍵の形の文字列がない
// 問題があれば一覧を出力して終了コード 1 で終わる。
import { createHash } from "node:crypto";
import { readFile, readdir, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const DIST = fileURLToPath(new URL("../dist/", import.meta.url));

/** 公開ビルドに出てはいけない文字列。保留原稿・内部資料・管理用語。 */
const FORBIDDEN = [
  // 公開保留（v4 pending/）
  "iot-toy",
  "math-navigation",
  "roland-experience",
  "video-contest",
  "generative-ai-conference",
  // 内部用語・資料
  "Vault",
  "obsidian",
  "公開候補",
  "公開保留",
  "内部メモ",
  "本人確認",
  "未確認",
  "追記候補",
  "出典監査",
  "source-audit",
  "history-index",
  "drive.google.com",
  "docs.google.com",
];
/** 学籍番号の形式（英字1文字＋数字7桁）。URL や画像名に紛れ込むのを防ぐ */
const STUDENT_ID = /\b[A-Za-z]\d{7}\b/g;
const EMAIL = /[A-Za-z0-9._%+-]+@(?!2x\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const TEXT_EXT = /\.(html|css|js|mjs|json|txt|xml|svg|webmanifest)$|(^|[\/])_(redirects|headers)$/;

/** 公開してよいファイルの種類。ここにないものは、置き間違いとして止める */
const PUBLIC_EXT =
  /\.(html|css|js|json|txt|xml|svg|webmanifest|png|jpe?g|webp|avif|ico|mp4|webm|woff2?|pdf)$/;
const PUBLIC_CONFIG = new Set(["_headers", "_redirects"]);
/** 秘密の鍵の形。見つけても値は出力しない（CI の記録に残るため） */
const SECRETS = [
  ["GitHub のトークン", /\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{40,}/],
  ["AWS のアクセスキー", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["Google の API キー", /\bAIza[0-9A-Za-z_-]{35}/],
  ["AI サービスの API キー", /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}/],
  ["Slack のトークン", /\bxox[abprs]-[A-Za-z0-9-]{10,}/],
  ["npm のトークン", /\bnpm_[A-Za-z0-9]{36}\b/],
  ["秘密鍵", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];

async function walk(dir) {
  const out = [];
  for (const name of await readdir(dir)) {
    const p = join(dir, name);
    if ((await stat(p)).isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}

/** src/data/site.ts の indexable と揃える */
const INDEXABLE = /indexable:\s*true/.test(
  await readFile(new URL("../src/data/site.ts", import.meta.url), "utf8"),
);
const files = await walk(DIST);
const REAL_NAME = /久米|蒼輝|KUME Soki/;
const rel = (p) => relative(DIST, p).split(sep).join("/");
const problems = [];

/** URL パス → dist 内のファイル（Workers の html_handling: drop-trailing-slash 相当） */
const fileSet = new Set(files.map(rel));
function resolvePath(pathname) {
  const clean = decodeURI(pathname).replace(/^\//, "").replace(/\/$/, "");
  if (clean === "") return "index.html";
  if (fileSet.has(clean)) return clean;
  if (fileSet.has(`${clean}.html`)) return `${clean}.html`;
  if (fileSet.has(`${clean}/index.html`)) return `${clean}/index.html`;
  return null;
}

const htmlById = new Map();
for (const f of files) {
  const file = rel(f);
  if (!PUBLIC_CONFIG.has(file) && (!PUBLIC_EXT.test(file) || /(^|\/)\.(?!well-known\/)/.test(file)))
    problems.push(`${file}: 公開するつもりのない種類のファイル`);
  if (!TEXT_EXT.test(file)) continue;
  const text = await readFile(f, "utf8");
  for (const word of FORBIDDEN) {
    if (text.includes(word)) problems.push(`${file}: 公開禁止の文字列「${word}」`);
  }
  for (const [name, pattern] of SECRETS)
    if (pattern.test(text)) problems.push(`${file}: ${name}らしき文字列（値は表示しない）`);
  for (const m of text.matchAll(STUDENT_ID))
    problems.push(`${file}: 学籍番号らしき文字列「${m[0]}」`);
  for (const m of text.matchAll(EMAIL))
    problems.push(`${file}: メールアドレスらしき文字列「${m[0]}」`);
  if (file.endsWith(".html")) {
    htmlById.set(file, text);
    // 本名は About にだけ書く。ほかのページは kume で通す（#186）
    if (file !== "about.html" && REAL_NAME.test(text))
      problems.push(`${file}: 本名が About 以外に出ている`);
    // 共有用の画像（OGP）が実際にある
    const og = text.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
    if (!og) problems.push(`${file}: og:image がない`);
    else if (!fileSet.has(new URL(og).pathname.slice(1)))
      problems.push(`${file}: og:image の画像がない ${og}`);
    // canonical と og:url は配信の URL（拡張子なし）。/home.html は転送を挟む（#229）
    for (const m of text.matchAll(
      /<(?:link rel="canonical" href|meta property="og:url" content)="([^"]+)"/g,
    ))
      if (/\.html$/.test(m[1]))
        problems.push(`${file}: canonical・og:url に .html が付いている ${m[1]}`);
    if (INDEXABLE === false && !/<meta name="robots" content="noindex/.test(text))
      problems.push(`${file}: noindex がない`);
    if (INDEXABLE && /<meta name="robots" content="noindex/.test(text))
      problems.push(`${file}: 公開しているのに noindex がある`);
  }
}

const idsOf = (html) => new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
for (const [file, html] of htmlById) {
  for (const m of html.matchAll(/\shref="([^"]+)"/g)) {
    const href = m[1].replaceAll("&amp;", "&");
    if (!href.startsWith("/") && !href.startsWith("#")) continue;
    if (href.startsWith("//")) continue;
    const url = new URL(href, `https://example.invalid/${file.replace(/\.html$/, "")}`);
    const target = href.startsWith("#") ? file : resolvePath(url.pathname);
    if (!target) {
      problems.push(`${file}: リンク切れ ${href}`);
      continue;
    }
    if (url.hash && target.endsWith(".html")) {
      const id = decodeURIComponent(url.hash.slice(1));
      if (!idsOf(htmlById.get(target) ?? "").has(id))
        problems.push(`${file}: アンカーが存在しない ${href}`);
    }
  }
}

// 4. 相棒の場所：台詞で書いた場所のキーが実際のページにあるか。
//    同じ場所の設定を使うページの種類（作品と活動の詳細など）はまとめて調べる
//    （動画・画像のように、内容があるときだけ現れる場所があるため）
const spotsByPage = new Map(); // 場所の設定 → { configured: Set, found: Set, files: [], kinds: Set }
for (const [file, html] of htmlById) {
  const json = html.match(/<script[^>]*id="companion-lines"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (!json) continue;
  let lines;
  try {
    lines = JSON.parse(json);
  } catch {
    problems.push(`${file}: 相棒の台詞（companion-lines）が読めない`);
    continue;
  }
  const key = JSON.stringify(lines.spots ?? {}) + (lines.itemAt ?? "title");
  const entry = spotsByPage.get(key) ?? {
    configured: new Set(),
    found: new Set(),
    files: [],
    kinds: new Set(),
  };
  entry.kinds.add(lines.page ?? "?");
  for (const k of Object.keys(lines.spots ?? {})) entry.configured.add(k);
  entry.configured.add(lines.itemAt ?? "title");
  for (const m of html.matchAll(/\sdata-spot="([^"]+)"/g)) entry.found.add(m[1]);
  entry.files.push(file);
  spotsByPage.set(key, entry);
}
// 5. CSP：integrations/security-headers.ts とは別に数え直し、ずれ（ビルド後の書き換え等）を見つける
const headers = fileSet.has("_headers") ? await readFile(join(DIST, "_headers"), "utf8") : "";
const csp = headers.match(/^\s*Content-Security-Policy:\s*(.+)$/m)?.[1] ?? "";
if (!csp) problems.push("_headers に Content-Security-Policy がない");
else {
  for (const need of [
    "default-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
  ])
    if (!csp.includes(need)) problems.push(`CSP に ${need} がない`);
  if (/script-src[^;]*'unsafe-(inline|eval)'/.test(csp))
    problems.push("CSP の script-src が unsafe を許している");
  for (const [file, html] of htmlById) {
    for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
      if (/\bsrc\s*=/.test(m[1])) continue;
      const type = m[1].match(/\btype\s*=\s*"([^"]*)"/)?.[1]?.toLowerCase();
      if (type && !/^(module|speculationrules|importmap)$|javascript|ecmascript/.test(type))
        continue;
      const h = `'sha256-${createHash("sha256").update(m[2], "utf8").digest("base64")}'`;
      if (!csp.includes(h))
        problems.push(`${file}: インラインスクリプトが CSP で許されていない ${h}`);
    }
    if (/\son[a-z]+\s*=\s*"/.test(html.replace(/<script[\s\S]*?<\/script>/g, "")))
      problems.push(`${file}: on〜 属性のイベントハンドラーは CSP で止まる`);
  }
}

// CSP 以外の保護ヘッダー（ADR 0020）
for (const need of [
  "X-Content-Type-Options: nosniff",
  "Referrer-Policy: strict-origin-when-cross-origin",
  "Strict-Transport-Security: max-age=31536000",
])
  if (!headers.includes(need)) problems.push(`_headers に ${need} がない`);

// sitemap.xml と robots.txt（#229）。sitemap には 404 以外の全ページ
for (const f of ["sitemap.xml", "robots.txt"]) if (!fileSet.has(f)) problems.push(`${f} がない`);
if (fileSet.has("sitemap.xml")) {
  const locs = (await readFile(join(DIST, "sitemap.xml"), "utf8")).match(/<loc>/g)?.length ?? 0;
  if (locs !== htmlById.size - 1)
    problems.push(`sitemap.xml のページ数 ${locs} が HTML ${htmlById.size} − 404 と合わない`);
}

const unconfigured = [];
for (const { configured, found, files: pages, kinds } of spotsByPage.values()) {
  const kind = [...kinds].join("・");
  for (const k of configured)
    if (!found.has(k))
      problems.push(
        `相棒：ページの種類「${kind}」の場所「${k}」がどのページにもない（data-spot を確認。例 ${pages[0]}）`,
      );
  for (const k of found) if (!configured.has(k)) unconfigured.push(`${kind}#${k}`);
}

if (problems.length) {
  console.error(
    `公開物の検査で ${problems.length} 件の問題:\n` + problems.map((p) => `  - ${p}`).join("\n"),
  );
  process.exit(1);
}
console.log(`公開物の検査 OK（${files.length} ファイル、HTML ${htmlById.size} 件）`);
// 台詞を書いていない場所（押すと見出しから説明する）。必要なら src/data/companion.ts に足す
if (unconfigured.length)
  console.log(`相棒の台詞を書いていない場所：${unconfigured.sort().join("、")}`);
