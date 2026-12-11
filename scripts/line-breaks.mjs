/**
 * 改行の監査（#268）。ページの文字を 1 字ずつ測って実際の改行の位置を求め、不自然な改行を数える。
 *
 *   node scripts/line-breaks.mjs                                  # 全ページ × 既定の 18 幅（Chromium）
 *   node scripts/line-breaks.mjs --browser webkit                 # Safari と同じ描画エンジン
 *   node scripts/line-breaks.mjs --android                        # つないだ Android の Chrome（下記）
 *   node scripts/line-breaks.mjs --pages /home,/about --widths 375 --base https://portfolio.9me.workers.dev
 *
 * Android：USB デバッグでつなぎ、Chrome を開いたうえで
 *   adb reverse tcp:8787 tcp:8787 && adb forward tcp:9222 localabstract:chrome_devtools_remote
 * を実行しておく（幅は端末の画面幅で固定）。
 *
 * 数える改行：
 * - 文節の途中（BudouX の文節の区切りでも、ビルドで入れた <wbr> でもない所。行より長い文節を除く）
 * - 欧文・数字の途中（英数字どうしの間）
 * - 行頭の禁則（、。）」・ー 小さい仮名など）・行末の開き括弧
 * - 1〜2 字だけの最後の行（句読点を除いて数える）
 * どれか 1 件でもあれば終了コード 1。
 */
import { parseArgs } from "node:util";
import { chromium, webkit } from "@playwright/test";
import { loadDefaultJapaneseParser } from "budoux";
import { allPages } from "./pages.mjs";

const { values: args } = parseArgs({
  options: {
    base: { type: "string", default: "http://127.0.0.1:8787" },
    pages: { type: "string" },
    widths: {
      type: "string",
      default: "280,320,360,375,390,414,480,600,640,680,720,767,768,800,1024,1280,1440,1920",
    },
    browser: { type: "string", default: "chromium" },
    android: { type: "boolean", default: false },
    scheme: { type: "string", default: "light" },
  },
});
// 404 のページ（存在しない URL）も含める
const pages = args.pages ? args.pages.split(",") : [...allPages, "/no-such-page"];
const widths = args.widths.split(",").map(Number);
const parser = loadDefaultJapaneseParser();

/** ページの中で、ブロックごとの文字と改行の位置を集める */
function collect() {
  const SKIP =
    "script, style, svg, code, pre, noscript, template, .visually-hidden, [hidden], dialog:not([open]), [popover]:not(:popover-open), [data-companion]";
  const isBlock = (el) => {
    const d = getComputedStyle(el).display;
    return (
      !d.startsWith("inline") || d === "inline-block" || d === "inline-flex" || d === "inline-grid"
    );
  };
  const blocks = new Map();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const parent = n.parentElement;
    if (!parent || parent.closest(SKIP) || !n.data.trim()) continue;
    let block = parent;
    while (!isBlock(block)) block = block.parentElement;
    // 見えない所（読み上げ専用の 1px の要素とその中）は数えない
    let hiddenBox = false;
    for (let e = block; e && e !== document.body; e = e.parentElement) {
      const r = e.getBoundingClientRect();
      if (r.width <= 2 || r.height <= 2) hiddenBox = true;
    }
    if (hiddenBox) continue;
    const list = blocks.get(block) ?? [];
    // 直前の文字との間に <wbr> がある（ビルドで入れた、折り返してよい位置）
    const prevNode = list.at(-1)?.node;
    const wbrBefore =
      prevNode &&
      [...block.querySelectorAll("wbr")].some(
        (w) =>
          prevNode.compareDocumentPosition(w) & Node.DOCUMENT_POSITION_FOLLOWING &&
          n.compareDocumentPosition(w) & Node.DOCUMENT_POSITION_PRECEDING,
      );
    let first = true;
    const r = document.createRange();
    for (let i = 0; i < n.data.length; i++) {
      const ch = n.data[i];
      r.setStart(n, i);
      r.setEnd(n, i + 1);
      const rects = r.getClientRects();
      if (!rects.length) {
        // 行末で詰められた空白も、文字の位置に残す（空白の後ろの改行を、区切りとして扱うため）
        if (/\s/.test(ch) && list.length) list.push({ ...list.at(-1), ch, w: 0, node: n });
        continue;
      }
      const rect = rects[rects.length - 1];
      list.push({
        ch,
        top: rect.top,
        h: rect.height,
        w: rect.width,
        node: n,
        wbr: first && wbrBefore,
      });
      first = false;
    }
    blocks.set(block, list);
  }
  const out = [];
  for (const [block, chars] of blocks) {
    const text = chars.map((c) => c.ch).join("");
    const breaks = [];
    const forced = [];
    const brs = [...block.querySelectorAll("br")];
    for (let i = 1; i < chars.length; i++) {
      const a = chars[i - 1];
      const b = chars[i];
      if (b.w === 0 && /\s/.test(b.ch)) continue;
      if (b.top > a.top + Math.min(a.h, b.h) * 0.6) {
        breaks.push(i);
        // <br> での改行と、別の要素（格子・横並びの別の欄）へ移った所は、折り返しではない
        const between = (x) =>
          a.node.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING &&
          b.node.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_PRECEDING;
        const boxA = a.node.parentElement.closest("li, dd, dt, td, th, span[class], a, strong");
        const boxB = b.node.parentElement.closest("li, dd, dt, td, th, span[class], a, strong");
        const sameLineBox = boxA === boxB || getComputedStyle(block).display.startsWith("block");
        if (
          brs.some(between) ||
          (a.node !== b.node && !sameLineBox && getComputedStyle(block).display.match(/flex|grid/))
        )
          forced.push(i);
      }
    }
    if (!breaks.length) continue;
    const tag =
      block.tagName.toLowerCase() +
      (block.className ? "." + String(block.className).split(" ")[0] : "");
    const wbrs = chars.flatMap((c, i) => (c.wbr ? [i] : []));
    out.push({ tag, text, breaks, forced, wbrs });
  }
  return out;
}

const HEAD_NG =
  /^[、。，．,.）」』】〕〉》）\]！？!?：；:;・ーぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ々〜]/u;
const TAIL_NG = /[（「『【〔〈《（\[]$/u;
const LATIN = /[A-Za-z0-9Ａ-Ｚａ-ｚ０-９]/u;

/** BudouX の文節の区切りの位置（文字の位置） */
const phraseBounds = (text) => {
  const set = new Set([0, text.length]);
  // 空白・記号の前後では区切ってよい
  let at = 0;
  for (const p of parser.parse(text)) {
    at += p.length;
    set.add(at);
  }
  for (let i = 0; i < text.length; i++) {
    if (/[\s ]/.test(text[i])) (set.add(i), set.add(i + 1));
    // 区切りの記号のあとは折り返してよい（禁則で行頭に来ないものは、前に付く）
    if (/[、。・，,／/：:]/.test(text[i])) set.add(i + 1);
    // 閉じ括弧のあと（助詞が続くときは除く。ビルドでつないでいる）
    if (/[）」』]/.test(text[i]) && !/[ぁ-ゖ]/.test(text[i + 1] ?? "")) set.add(i + 1);
  }
  return set;
};

const judge = (blocks) => {
  const found = [];
  for (const { tag, text, breaks, forced, wbrs } of blocks) {
    const bounds = phraseBounds(text);
    // <wbr> の位置も折り返してよい。ただし同じ種類の和文どうし（「年／度」）の間は、文節の区切りでなければ認めない
    const kind = (c) =>
      /[ァ-ヺー]/u.test(c) ? "K" : /[ぁ-ゖ]/u.test(c) ? "H" : /[一-鿿々〆]/u.test(c) ? "C" : "O";
    for (const w of wbrs) {
      const k = kind(text[w - 1] ?? "");
      if (k === "O" || k !== kind(text[w] ?? "")) bounds.add(w);
    }
    const lines = [];
    let s = 0;
    for (const b of [...breaks, text.length]) {
      lines.push(text.slice(s, b));
      s = b;
    }
    for (const b of breaks) {
      if (forced.includes(b)) continue;
      const before = text.slice(0, b).trimEnd();
      const after = text.slice(b).trimStart();
      const at = `${text.slice(Math.max(0, b - 10), b)}／${text.slice(b, b + 10)}`;
      const space = /\s/.test(text[b - 1] ?? "") || /\s/.test(text[b] ?? "");
      // 行より長い欧文の語（空白・ノーブレークスペースでつないだ並び）は、途中で折り返すしかない
      const word = (text.slice(0, b).match(/[^\s ]*$/)[0] + text.slice(b).match(/^[^\s ]*/)[0])
        .length;
      const widest = Math.max(...lines.map((l) => l.length));
      if (!space && LATIN.test(before.at(-1) ?? "") && LATIN.test(after[0] ?? "")) {
        if (word > widest) continue;
        found.push({ kind: "欧文・数字の途中", tag, at });
      } else if (!bounds.has(b)) {
        // 行より長い文節は、途中で折り返すしかない
        const longPhrase = [...bounds].sort((x, y) => x - y).find((x) => x > b);
        const start = [...bounds].sort((x, y) => y - x).find((x) => x < b) ?? 0;
        const lineLen = Math.max(...lines.map((l) => l.length));
        if ((longPhrase ?? b) - start <= lineLen) found.push({ kind: "文節の途中", tag, at });
      }
      if (HEAD_NG.test(after)) found.push({ kind: "行頭の禁則", tag, at });
      if (TAIL_NG.test(before)) found.push({ kind: "行末の開き括弧", tag, at });
    }
    const last = lines.at(-1).replace(/[\s、。，．,.）」』】！？!?・]/gu, "");
    // History の日付の欄（数字の幅の狭い欄）の「2024年度／まで」は、2 行の札として認める
    if (lines.length >= 2 && last.length > 0 && last.length <= 2 && !tag.startsWith("span.ev-date"))
      found.push({ kind: "短い最後の行", tag, at: `…${lines.at(-2).slice(-8)}／${lines.at(-1)}` });
  }
  return found;
};

const results = [];
const run = async (page, label, path) => {
  await page.goto(args.base + path, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  const found = judge(await page.evaluate(collect));
  // Android は端末の幅（読み込んだページの幅。空のページは 980px になる）
  const name = label === "Android" ? `Android ${await page.evaluate(() => innerWidth)}px` : label;
  for (const f of found) results.push({ label: name, path, ...f });
};

if (args.android) {
  const b = await chromium.connectOverCDP("http://127.0.0.1:9222");
  const ctx = b.contexts()[0];
  const page = await ctx.newPage();
  for (const path of pages) await run(page, "Android", path);
  await page.close();
  await b.close();
} else {
  const engine = args.browser === "webkit" ? webkit : chromium;
  const b = await engine.launch();
  for (const w of widths) {
    const ctx = await b.newContext({
      viewport: { width: w, height: 900 },
      colorScheme: args.scheme,
    });
    const page = await ctx.newPage();
    for (const path of pages) await run(page, `${args.browser} ${w}px`, path);
    await ctx.close();
  }
  await b.close();
}

const byKind = Object.groupBy(results, (r) => r.kind);
for (const [kind, list] of Object.entries(byKind)) {
  console.log(`\n■ ${kind}：${list.length} 件`);
  const seen = new Map();
  for (const r of list) {
    const key = `${r.path} ${r.at}`;
    seen.set(key, [...(seen.get(key) ?? []), r.label.replace(/^\S+ /, "")]);
  }
  for (const [key, labels] of seen) console.log(`  ${key}  [${labels.join(" ")}]`);
}
console.log(
  `\n合計 ${results.length} 件（${pages.length} ページ × ${args.android ? "Android" : `${widths.length} 幅`}）`,
);
process.exitCode = results.length ? 1 : 0;
