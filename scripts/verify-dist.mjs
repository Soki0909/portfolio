// 公開ビルド（dist/）の安全検査。
// 1. 公開してはいけない情報（保留原稿の ID、内部用語、メールアドレス等）が含まれていないか
// 2. 全ページに noindex（正式公開まで）
// 3. サイト内リンク（href="/..."）とページ内アンカーの参照先が存在するか
// 4. 相棒の台詞（src/data/companion.ts）で場所のキーを書いたのに、その場所（data-spot）が
//    どのページにもない（id の変更などで、台詞と持ち物が黙って消える）。作品のキャラクターの案内（guests の guide）も同じ
// 問題があれば一覧を出力して終了コード 1 で終わる。
import { readFile, readdir, stat } from "node:fs/promises";
import { join, relative, sep } from "node:path";

const DIST = new URL("../dist/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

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

async function walk(dir) {
  const out = [];
  for (const name of await readdir(dir)) {
    const p = join(dir, name);
    if ((await stat(p)).isDirectory()) out.push(...(await walk(p)));
    else out.push(p);
  }
  return out;
}

/** src/data/site.ts の indexable と揃える（正式公開時に true にする） */
const INDEXABLE = /indexable:\s*true/.test(
  await readFile(new URL("../src/data/site.ts", import.meta.url), "utf8"),
);
const files = await walk(DIST);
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
  if (!TEXT_EXT.test(f)) continue;
  const text = await readFile(f, "utf8");
  for (const word of FORBIDDEN) {
    if (text.includes(word)) problems.push(`${rel(f)}: 公開禁止の文字列「${word}」`);
  }
  for (const m of text.matchAll(STUDENT_ID))
    problems.push(`${rel(f)}: 学籍番号らしき文字列「${m[0]}」`);
  for (const m of text.matchAll(EMAIL))
    problems.push(`${rel(f)}: メールアドレスらしき文字列「${m[0]}」`);
  if (f.endsWith(".html")) {
    htmlById.set(rel(f), text);
    if (INDEXABLE === false && !/<meta name="robots" content="noindex/.test(text))
      problems.push(`${rel(f)}: noindex がない`);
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
// 作品のキャラクターの案内：書いた場所（見出しの id か data-spot）がそのページにあるか
for (const [file, html] of htmlById) {
  const json = html.match(/<script[^>]*id="guest-lines"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (!json) continue;
  let lines;
  try {
    lines = JSON.parse(json);
  } catch {
    problems.push(`${file}: キャラクターの台詞（guest-lines）が読めない`);
    continue;
  }
  const ids = idsOf(html);
  const spots = new Set([...html.matchAll(/\sdata-spot="([^"]+)"/g)].map((m) => m[1]));
  for (const k of Object.keys(lines.guide ?? {}))
    if (!ids.has(k) && !spots.has(k))
      problems.push(`${file}: キャラクター（${lines.kind}）の案内の場所「${k}」がページにない`);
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
