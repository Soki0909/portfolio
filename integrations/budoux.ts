/**
 * 和文の改行位置（#268）。ビルドした全ページの日本語に、文節の区切り（BudouX）で折り返してよい位置
 * （<wbr>）を入れる。CSS（global.css）は word-break: keep-all で、その位置でしか折り返さない。
 *
 * - CSS の word-break: auto-phrase は Chromium だけなので、Safari・Firefox でも同じ位置で折れるよう、
 *   ビルドの段階で入れる（どのブラウザでも、どの幅でも、文節の途中で改行しない）
 * - 行より長い文節は overflow-wrap: break-word で折り返す（はみ出さない）
 * - 「WORD JOINER」「詰めない空白」でつないだ所（src/lib/text.ts の keepLatinPhrases）には入れない
 * - インラインのスクリプトは 1 字も変えない（CSP のハッシュ。変わったらビルドを止める）
 * - 開発サーバー（pnpm dev）には掛からない。改行の確認は pnpm build → pnpm preview で行う
 */
import type { AstroIntegration } from "astro";
import { HTMLProcessingParser, jaModel } from "budoux";
import { parseHTML } from "linkedom";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { inlineScripts } from "./security-headers.ts";

const htmlFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? htmlFiles(join(dir, e.name))
      : e.name.endsWith(".html")
        ? [join(dir, e.name)]
        : [],
  );

/** 文節の区切りを入れない所（コード・フォーム・図・読み上げ専用の文字。読み上げない装飾の文字には入れる） */
const SKIP = "script, style, svg, code, pre, textarea, select, option, title, .visually-hidden";

const LATIN = /[A-Za-z0-9@.:+&'#%Ａ-Ｚａ-ｚ０-９-]/u;
const BLOCK = new Set(
  "ADDRESS ARTICLE ASIDE BLOCKQUOTE BODY BR DD DETAILS DIALOG DIV DL DT FIELDSET FIGCAPTION FIGURE FOOTER FORM H1 H2 H3 H4 H5 H6 HEADER HR LI MAIN NAV OL P SECTION SUMMARY TABLE TBODY TD TH THEAD TR UL WBR".split(
    " ",
  ),
);
type Txt = { data: string; parentElement: Element | null; replaceWith: (...n: unknown[]) => void };

/** 区切りを入れない所の中か */
const skipped = (t: Txt) => Boolean(t.parentElement?.closest(SKIP + ", .phrase-keep"));

/** 文書の順に、テキストと「ここで行が切れてよい」区切り（ブロック・wbr・br）を並べる */
function* walk(node: Node): Generator<{ text: Txt } | { boundary: true }> {
  for (const child of [...node.childNodes]) {
    if (child.nodeType === 3) yield { text: child as unknown as Txt };
    else if (child.nodeType === 1) {
      const tag = (child as Element).tagName;
      if (BLOCK.has(tag)) yield { boundary: true };
      yield* walk(child);
      if (BLOCK.has(tag)) yield { boundary: true };
    }
  }
}

/**
 * 行より長くなりやすい文節（空白・読点・中黒で区切った 14 字以上のまとまり。末尾の助詞を除く）は、文字の種類が替わる所
 * （欧文と和文、カタカナと漢字、助詞のあと）でも折り返せるようにする。区切りがないと、行に収まらない
 * ときに文字の途中で折れる（「NTTレゾナントテク／ノロジー賞」）。
 * 漢字どうし（「合同／会社」「審査委員／特別賞」）・カタカナどうし・ひらがなの前・漢字 1 字の語尾
 * （「テクノロジー／賞」）では切らない。WORD JOINER の隣も切らない
 */
const kind = (c: string) =>
  LATIN.test(c)
    ? "L"
    : /[ァ-ヺー]/u.test(c)
      ? "K"
      : /[ぁ-ゖ]/u.test(c)
        ? "H"
        : /[一-鿿々〆]/u.test(c)
          ? "C"
          : "O";

function splitLongPhrases(body: Node, document: Document) {
  for (const item of [...walk(body)]) {
    if (!("text" in item)) continue;
    const t = item.text;
    const s = t.data;
    if (skipped(t) || s.replace(/\s/g, "").length < 9) continue;
    const cuts: number[] = [];
    // 空白・読点・中黒で区切ったまとまりごとに見る
    const chunkRe = /[^\s、。・，]+[、。・，]?/gu;
    for (const m of s.matchAll(chunkRe)) {
      const chunk = m[0];
      if (chunk.replace(/[\u2060ぁ-ゖ、。・，]+$/u, "").replace(/\u2060/g, "").length < 14)
        continue;
      // 種類が替わる所で切る。ただし切ったあとの両側が 3 字以上のときだけ（「Android／アプリ」は切らない）
      const runs = [
        ...chunk.matchAll(/[A-Za-z0-9@.:+&'#%Ａ-Ｚａ-ｚ０-９-]+|[ァ-ヺー]+|[一-鿿々〆]+|./gu),
      ];
      const runAt = (i: number) =>
        runs.find((x) => x.index! <= i && i < x.index! + x[0].length)?.[0] ?? "";
      for (let i = 1; i < chunk.length; i++) {
        // 欧文と和文をつないだ WORD JOINER（「NTT\u2060レゾナント」）は、長いまとまりでは区切りに替える
        if (chunk[i] === "\u2060" && i + 1 < chunk.length) {
          const x = kind(chunk[i - 1]!);
          const y = kind(chunk[i + 1]!);
          // 全角の英数字との境目（「ウイングアーク１ｓｔ」のような名前）は切らない
          const fullwidth = /[Ａ-Ｚａ-ｚ０-９]/u.test(chunk[i - 1]! + chunk[i + 1]!);
          if (
            !fullwidth &&
            (x === "L") !== (y === "L") &&
            x !== "O" &&
            y !== "O" &&
            y !== "H" &&
            runAt(i - 1).length >= 3 &&
            runAt(i + 1).length >= 3
          ) {
            cuts.push(m.index! + i);
            continue;
          }
        }
        const a = chunk[i - 1]!;
        const b = chunk[i]!;
        const ka = kind(a);
        const kb = kind(b);
        if (ka === kb || ka === "O" || kb === "O" || kb === "H") continue;
        if (a === "\u2060" || b === "\u2060") continue;
        // 漢字 1 字の語尾（後ろが終わり・ひらがな・記号）
        if (kb === "C" && (i + 1 >= chunk.length || kind(chunk[i + 1]!) !== "C")) continue;
        if (runAt(i - 1).length < 3 || runAt(i).length < 3) continue;
        cuts.push(m.index! + i);
      }
    }
    // 見出しの、丁寧形の述語だけで長い文節（「見つかりませんでした」）は、「ま（せん・した）」の前で折れるようにする。
    // 大きな見出しでは 1 行に収まらず、文字の途中（「見つかりませんでし／た」）で折れるため
    if (!cuts.length && s.trim().length >= 9 && t.parentElement?.closest("h1, h2, h3")) {
      const m = /(?<=[^\s]{3})ま(?=せん|した)/u.exec(s);
      if (m) cuts.push(m.index);
    }
    if (!cuts.length) continue;
    const nodes: unknown[] = [];
    let from = 0;
    for (const c of cuts) {
      nodes.push(document.createTextNode(s.slice(from, c)), document.createElement("wbr"));
      from = s[c] === "\u2060" ? c + 1 : c;
    }
    nodes.push(document.createTextNode(s.slice(from)));
    t.replaceWith(...nodes);
  }
}

/**
 * 記号の前後で折り返さないよう WORD JOINER でつなぐ。欧文と和文の境目（「Android／アプリ」）は
 * word-break: keep-all がどのブラウザでも止めるので、つながない（見えない文字は検索やコピーに混ざるため、
 * Chromium が記号の前後で折る所だけに入れる）。
 * 文節の区切り（wbr）・ブロックの境目・空白をはさむ所はつながない
 */
function joinWithinPhrases(body: Node) {
  let prev: Txt | null = null;
  let keptClose = false;
  const closeThenKana = (a: string, b: string) => /[）」』]/u.test(a) && /[ぁ-ゖ]/u.test(b);
  for (const item of [...walk(body)]) {
    if (!("text" in item)) {
      prev = null;
      keptClose = false;
      continue;
    }
    const t = item.text;
    if (skipped(t)) {
      // 括弧書きのまとまり（.phrase-keep）のあとの助詞も、括弧から離さない
      keptClose = /[）」』]$/u.test(t.data);
      prev = null;
      continue;
    }
    let out = "";
    const s = t.data;
    for (let i = 0; i < s.length; i++) {
      out += s[i];
      // 区切りの「／」（「最終発表／協賛10社」）は、前の語から離さない（行頭に来ない）
      if (s[i + 1] === "／" && /\S/u.test(s[i]!)) out += "⁠";
      // 欧文の語の中のハイフン（「EfficientSAM-Ti」）のあとでは折り返さない
      else if (s[i] === "-" && LATIN.test(s[i - 1] ?? "") && LATIN.test(s[i + 1] ?? "")) out += "⁠";
      // 閉じ括弧のあとの助詞（「（数学・工業・情報）を」「）で」）は、括弧から離さない
      else if (closeThenKana(s[i]!, s[i + 1] ?? "")) out += "⁠";
      // 「2〜4人」の「〜」と短い数（年や日付の範囲「2001〜2002.01」はつながず、〜の後ろで折れてよい）
      else if (s[i] === "〜" && /^\d{1,2}(?![\d.])/.test(s.slice(i + 1))) out += "⁠";
    }
    if (prev && s && closeThenKana(prev.data.slice(-1), s[0]!)) prev.data += "⁠";
    if (keptClose && /^[ぁ-ゖ]/u.test(s)) out = "⁠" + out;
    keptClose = false;
    t.data = out;
    prev = s.trim() ? t : prev;
    if (/\s$/.test(s)) prev = null;
  }
}

/**
 * 期間の「〜」のあと（「01末〜02.01」「2020.04〜2023.03」）で折り返せるようにする。Safari は「〜」の
 * あとで折り返さないため、日付の欄が狭いと数の途中で折れる。「2〜4人」のようにつないだ所は除く
 */
function breakAfterRanges(body: Node, document: Document) {
  for (const item of [...walk(body)]) {
    if (!("text" in item)) continue;
    const t = item.text;
    if (skipped(t) || !/〜(?=\d)/u.test(t.data)) continue;
    const parts = t.data.split(/(?<=〜)(?=\d)/u);
    const nodes: unknown[] = [];
    parts.forEach((p, i) => {
      if (i) nodes.push(document.createElement("wbr"));
      nodes.push(document.createTextNode(p));
    });
    t.replaceWith(...nodes);
  }
}

/**
 * 最後の行が 1〜2 字だけにならないよう（「…3日間／使用」）、ブロックの最後の区切りが、終わりから
 * 2 字以内（句読点・括弧を除く）にあるときは外す。最後の 2 文節がまとまって次の行へ送られる
 */
function keepLastPhrase(body: Node, document: Document) {
  const blocks = (body as unknown as Element).querySelectorAll(
    "p, li, dd, dt, td, th, h1, h2, h3, h4, figcaption, blockquote, span[class], a",
  );
  for (const block of blocks) {
    // 読点・中黒のあとが 1〜2 字で終わる（「…効率化、数学」「企画・運営。」）ときは、記号から終わりまでを
    // 折り返さないまとまり（.phrase-keep）で包む。見えない結合文字は、見出しの名前や検索に混ざるので使わない
    const texts = [...walk(block)].flatMap((x) =>
      "text" in x && x.text.data.trim() ? [x.text] : [],
    );
    const lastText = texts.at(-1);
    if (
      lastText &&
      !skipped(lastText) &&
      lastText.parentElement?.closest(
        "p, li, dd, dt, td, th, h1, h2, h3, h4, figcaption, blockquote",
      ) === block
    ) {
      // 空白のあとが 1〜2 字で終わる（「THE HACK 2026 本戦 大賞」）ときは、詰めない空白にする
      lastText.data = lastText.data.replace(/ (?=[^\s、・⁠]{1,2}[。．）」』！？]*$)/u, " ");
      // 段落（p）だけに行う。見出しなどは横並び（flex）のことがあり、包むと別の箱になって名前や配置が変わる
      const m = /[、・][^\s、・⁠]{1,2}[。．）」』！？]*\s*$/u.exec(lastText.data);
      if (m && m.index > 0 && block.tagName === "P" && lastText.parentElement === block) {
        const keep = document.createElement("span");
        keep.className = "phrase-keep";
        keep.textContent = lastText.data.slice(m.index);
        lastText.replaceWith(document.createTextNode(lastText.data.slice(0, m.index)), keep);
      } else if (m && m.index > 0 && /^(LI|DD|TD)$/.test(block.tagName)) {
        // 一覧・表の欄の文（見出しの名前にならない所）は、記号のあとを WORD JOINER でつなぐ
        lastText.data =
          lastText.data.slice(0, m.index + 1) + "⁠" + lastText.data.slice(m.index + 1);
      }
    }
    const wbrs = block.querySelectorAll("wbr");
    const last = wbrs[wbrs.length - 1];
    if (!last || last.closest(".phrase-keep")) continue;
    // 最後の区切りより後ろの文字（入れ子のブロックがあれば、そこで止める）
    let tail = "";
    let ok = true;
    for (let n: Node | null = last.nextSibling ?? null, up: Node = last; ;) {
      if (!n) {
        const parent = up.parentNode;
        if (!parent || parent === block) break;
        up = parent;
        n = parent.nextSibling;
        continue;
      }
      if (
        n.nodeType === 1 &&
        BLOCK.has((n as Element).tagName) &&
        (n as Element).tagName !== "WBR"
      ) {
        ok = false;
        break;
      }
      // 外しておいた要素の目印（コメント）は数えない
      if (n.nodeType === 1 || n.nodeType === 3) tail += n.textContent ?? "";
      up = n;
      n = n.nextSibling;
    }
    const core = tail.replace(/[\s、。，．,.）」』】！？!?・\u2060]/gu, "");
    if (ok && core.length > 0 && core.length <= 2) {
      // 区切りの前が読点・中黒（「効率化、<wbr>数学」）なら、記号のあとも折り返さないようにつなぐ
      const before = last.previousSibling as unknown as Txt | null;
      if (before && (before as unknown as Node).nodeType === 3 && /[、・]$/u.test(before.data))
        before.data += "\u2060";
      last.remove();
    }
  }
}

/** ページの HTML に文節の区切りを入れる。区切りを入れた数も返す */
export function addPhraseBreaks(html: string): { html: string; count: number } {
  const { document } = parseHTML(html);
  // 区切りは <wbr>（既定のゼロ幅スペースは、コピーした文字や検索に混ざるため使わない）
  const parser = new HTMLProcessingParser(jaModel, {
    className: "bx",
    separator: document.createElement("wbr") as unknown as Node,
  });
  const body = document.body as unknown as HTMLElement;
  // 区切りを入れない所は、いったん外して戻す（BudouX の既定の除外に、装飾などを足す）
  const held: { el: Element; mark: Comment }[] = [];
  for (const el of body.querySelectorAll(SKIP)) {
    if (held.some((h) => h.el.contains(el))) continue;
    const mark = document.createComment("bx");
    el.replaceWith(mark);
    held.push({ el, mark });
  }
  parser.applyToElement(body);
  splitLongPhrases(body, document);
  joinWithinPhrases(body);
  breakAfterRanges(body, document);
  keepLastPhrase(body, document);
  for (const { el, mark } of held) mark.replaceWith(el);
  // 区切りの class は付けない（keep-all は global.css が全体に当てる）
  for (const el of body.querySelectorAll(".bx")) {
    el.classList.remove("bx");
    if (!el.getAttribute("class")) el.removeAttribute("class");
  }
  let out = document.toString();
  // つないだ所（WORD JOINER・詰めない空白）の隣の区切りは外す
  out = out.replace(/(\u2060|\u00a0|&#160;)<wbr>|<wbr>(?=\u2060|\u00a0|&#160;)/g, "$1");
  return {
    html: out,
    count: (out.match(/<wbr>/g) ?? []).length - (html.match(/<wbr>/g) ?? []).length,
  };
}

export default function budoux(): AstroIntegration {
  return {
    name: "portfolio:budoux",
    hooks: {
      "astro:build:done": ({ dir, logger }) => {
        let total = 0;
        const files = htmlFiles(fileURLToPath(dir));
        for (const f of files) {
          const before = readFileSync(f, "utf8");
          const { html, count } = addPhraseBreaks(before);
          if (inlineScripts(html).join("\0") !== inlineScripts(before).join("\0"))
            throw new Error(
              `${f}：インラインのスクリプトが変わった（CSP のハッシュが合わなくなる）`,
            );
          writeFileSync(f, html);
          total += count;
        }
        logger.info(`${files.length} ページに文節の区切りを ${total} か所入れた`);
      },
    },
  };
}
