/**
 * Markdown の本文と同じ見た目で組む SVG の組版。GitHub の .markdown-body を実測した寸法で、
 * 段落・箇条書き（入れ子・番号付き）・表・小見出し・インラインコードを描く。
 * 図は等倍で表示するので、ここで組んだ文字は README の本文と同じ大きさ・同じ字間になる。
 *
 * 文字は 1 行を 1 つの <text> で描き、字の位置はブラウザに任せる（1 字ずつ置くと字間が本文とずれる）。
 * 折り返し・枠・足場の位置は metrics.json の字の幅から計算する。
 *
 * 組んだ行と罫線は「足場」（feet）として返し、キャラクターの動きと経路の表示に使う（サイトと同じ考え方）。
 */
import { THEMES, esc, phrases, round as r, textWidth } from "./lib.mjs";

/** 本文：16px・行の高さ 24px。ベースラインは行の上端から 18px（実測） */
export const BODY = 16;
export const LH = 24;
export const BASE = 18;
/** 和文の字の上端（行の上端から）。キャラクターが立つ高さ */
export const GLYPH_TOP = 4;
/** インラインコード：85%、左右の余白 0.34em、背景は行の上端から 2.3px・高さ 21.4px・角丸 6px（実測） */
const CODE = { size: 13.6, padX: 5.44, top: 2.3, h: 21.4, radius: 6 };
/** 箇条書き：字下げ 32px、項目の間 4px、印は本文の左 15px・行の上端から 13px（実測） */
const LIST = { indent: 32, gap: 4, markerDx: 15, markerDy: 13 };
/** 表：セルの余白 6px 13px、罫線 1px */
const CELL = { padY: 6, padX: 13 };
/** 段落・箇条書き・表の下の間隔 */
const BLOCK_GAP = 16;

// ---------------------------------------------------------------------------
// 行内の組版
// ---------------------------------------------------------------------------

/** 行内の書式：**太字**、`コード`、[[下線]]（リンクの見た目。色は本文と同じ） */
export function parseInline(src) {
  const out = [];
  const re = /\*\*(.+?)\*\*|`(.+?)`|\[\[(.+?)\]\]/g;
  let last = 0;
  for (const m of src.matchAll(re)) {
    if (m.index > last) out.push({ t: src.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ t: m[1], bold: true });
    else if (m[2] !== undefined) out.push({ t: m[2], code: true });
    else out.push(...parseInline(m[3]).map((x) => ({ ...x, u: true })));
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push({ t: src.slice(last) });
  return out;
}

const segWidth = (s) =>
  s.code
    ? textWidth(s.t, CODE.size, { mono: true }) + CODE.padX * 2
    : textWidth(s.t, BODY, { weight: s.bold ? 600 : 400 });

/** 折り返しの単位（文節）。コードは分けない。行頭に置けない字で始まる単位は前の単位につなぐ */
function atoms(tokens) {
  const list = [];
  for (const tok of tokens) {
    const parts = tok.code ? [tok.t] : phrases(tok.t);
    for (const t of parts) list.push([{ ...tok, t }]);
  }
  for (let i = list.length - 1; i > 0; i--) {
    const head = list[i][0];
    const prevTail = list[i - 1].at(-1);
    const glueHead = !head.code && /^[・、。，．）」』：！？]/.test(head.t);
    const glueTail = !prevTail.code && /[（「『]$/.test(prevTail.t);
    if (glueHead || glueTail) list.splice(i - 1, 2, [...list[i - 1], ...list[i]]);
  }
  return list;
}

const atomWidth = (a) => a.reduce((s, x) => s + segWidth(x), 0);

/** 行内を幅 maxW で折り返す。返り値は行の配列（各行は {segs:[{t,bold,code,u,x,w}], w}） */
export function layoutInline(src, maxW) {
  const tokens = typeof src === "string" ? parseInline(src) : src;
  const lines = [];
  let cur = [];
  let curW = 0;
  const flush = () => {
    // 行末の空白を除く
    const last = cur.at(-1);
    if (last && !last.code) last.t = last.t.replace(/\s+$/, "");
    if (cur.length) lines.push(cur);
    cur = [];
    curW = 0;
  };
  for (const a of atoms(tokens)) {
    const w = atomWidth(a);
    if (cur.length && curW + w > maxW) flush();
    if (!cur.length && !a[0].code) a[0] = { ...a[0], t: a[0].t.replace(/^\s+/, "") };
    if (!cur.length && atomWidth(a) > maxW) {
      // 1 つの単位が幅を超えるときだけ字の単位で分ける
      for (const seg of a)
        for (const ch of seg.code ? [seg.t] : seg.t) {
          const piece = { ...seg, t: ch };
          const pw = segWidth(piece);
          if (cur.length && curW + pw > maxW) flush();
          cur.push(piece);
          curW += pw;
        }
      continue;
    }
    cur.push(...a.map((s) => ({ ...s })));
    curW += atomWidth(a);
  }
  flush();
  return lines.map((segs) => {
    // 同じ書式の隣り合う断片をまとめ、位置を決める
    const merged = [];
    for (const s of segs) {
      const p = merged.at(-1);
      if (p && !!p.bold === !!s.bold && !!p.code === !!s.code && !!p.u === !!s.u && !s.code)
        p.t += s.t;
      else merged.push({ ...s });
    }
    let x = 0;
    for (const s of merged) {
      s.x = x;
      s.w = segWidth(s);
      x += s.w;
    }
    return { segs: merged.filter((s) => s.t !== ""), w: x };
  });
}

/** 1 行を描く。字の位置はブラウザに任せ、コードの余白だけ dx で空ける */
export function drawLine(line, x0, top, { color = "fg" } = {}) {
  let bg = "";
  let tspans = "";
  let pendingDx = 0;
  for (const s of line.segs) {
    if (s.code)
      bg += `<rect x="${r(x0 + s.x)}" y="${r(top + CODE.top)}" width="${r(s.w)}" height="${CODE.h}" rx="${CODE.radius}" class="codebg"/>`;
    if (s.u) bg += `<path d="M${r(x0 + s.x)} ${r(top + BASE + 3.5)}h${r(s.w)}" class="uline"/>`;
    const dx = (s.code ? CODE.padX : 0) + pendingDx;
    pendingDx = s.code ? CODE.padX : 0;
    const attrs = [
      dx ? `dx="${r(dx)}"` : "",
      s.bold ? `font-weight="600"` : "",
      s.code ? `class="mono" font-size="${CODE.size}"` : "",
    ]
      .filter(Boolean)
      .join(" ");
    tspans += attrs ? `<tspan ${attrs}>${esc(s.t)}</tspan>` : esc(s.t);
  }
  return `${bg}<text x="${r(x0)}" y="${r(top + BASE)}" class="${color}" font-size="${BODY}" xml:space="preserve">${tspans}</text>`;
}

// ---------------------------------------------------------------------------
// ブロックの組版
// ---------------------------------------------------------------------------

/**
 * 上から順にブロックを積む。y は次のブロックの上端。feet は足場（行の字の上端と罫線）。
 * 返す svg は背景を塗らない（GitHub の本文と同じく、ページの色の上に文字と線だけを描く）
 */
export class Doc {
  /** headroom：図の上端の余白（1 行目の上に立つキャラクターの頭の分） */
  constructor(width, theme, { headroom = 0 } = {}) {
    this.W = width;
    this.c = THEMES[theme];
    this.y = headroom;
    this.gap = 0;
    this.body = "";
    this.feet = [];
  }

  /** 前のブロックとの間隔を足して、次のブロックの上端を返す */
  start(marginTop = 0) {
    this.y += Math.max(this.gap, marginTop);
    this.gap = 0;
    return this.y;
  }

  end(h, marginBottom = BLOCK_GAP) {
    this.y += h;
    this.gap = marginBottom;
  }

  /** 行内を組んで描き、足場を記録する。返り値は高さ */
  lines(src, x, top, maxW, opts = {}) {
    const ls = layoutInline(src, maxW);
    ls.forEach((l, i) => {
      const t = top + i * LH;
      this.body += drawLine(l, x, t, opts);
      if (l.w > 0) this.feet.push({ x0: x, x1: x + l.w, y: t + GLYPH_TOP, top: t, kind: "text" });
    });
    return { h: ls.length * LH, lines: ls };
  }

  p(src, { x = 0, w = this.W - x, color } = {}) {
    const top = this.start();
    const { h } = this.lines(src, x, top, w, { color });
    this.end(h);
    return { top, h };
  }

  h3(src) {
    // 20px・太さ 600・行の高さ 25px、上 24px・下 16px。ベースラインは行の上端から 20px
    const top = this.start(24);
    const size = 20;
    const lines = wrapSized(src, size, this.W);
    lines.forEach((l, i) => {
      this.body += `<text x="0" y="${r(top + i * 25 + 20)}" class="fg" font-size="${size}" font-weight="600" xml:space="preserve">${esc(l)}</text>`;
      this.feet.push({
        x0: 0,
        x1: textWidth(l, size, { weight: 600 }),
        y: top + i * 25 + 3,
        top: top + i * 25,
        kind: "text",
      });
    });
    this.end(lines.length * 25);
    return { top };
  }

  /**
   * 箇条書き。items は [{ text, children? }]。ordered で番号付き。
   * 返り値の items は項目ごとの { top, h, x }（本文の左端）
   */
  list(items, { ordered = false } = {}) {
    const top = this.start();
    const placed = [];
    const walk = (list, level, y0) => {
      let y = y0;
      list.forEach((it, i) => {
        if (i > 0) y += LIST.gap;
        const x = LIST.indent * (level + 1);
        const itemTop = y;
        this.body += this.marker(ordered && level === 0 ? `${i + 1}.` : level, x, y);
        const { h } = this.lines(it.text, x, y, this.W - x);
        y += h;
        placed.push({ top: itemTop, h, x, level, index: i });
        if (it.children) y = walk(it.children, level + 1, y);
      });
      return y;
    };
    const bottom = walk(items, 0, top);
    this.end(bottom - top);
    return { top, h: bottom - top, items: placed };
  }

  /** 箇条書きの印。番号は右寄せ、印は 1 段目が黒丸・2 段目が白丸・3 段目が四角 */
  marker(kind, x, top) {
    if (typeof kind === "string")
      return `<text x="${r(x - textWidth(" ", BODY))}" y="${r(top + BASE)}" class="fg" font-size="${BODY}" text-anchor="end">${kind}</text>`;
    const cx = x - LIST.markerDx;
    const cy = top + LIST.markerDy;
    if (kind === 0) return `<circle cx="${cx}" cy="${cy}" r="3" class="ink"/>`;
    if (kind === 1) return `<circle cx="${cx}" cy="${cy}" r="2.75" class="dot-open"/>`;
    return `<rect x="${cx - 3}" y="${cy - 3}" width="6" height="6" class="ink"/>`;
  }

  /**
   * 表。rows の 1 行目は見出し（太字）。列の幅は中身に合わせ、本文欄に収まらないときは長い列を折り返す。
   * 返り値は { top, h, cols:[{x, w}], rows:[{top, h}] }
   */
  table(rows, { maxW = this.W, cellClass } = {}) {
    const top = this.start();
    const n = rows[0].length;
    const cell = (src, head) =>
      head ? parseInline(src).map((t) => ({ ...t, bold: true })) : parseInline(src);
    const toks = rows.map((row, ri) => row.map((src) => cell(src, ri === 0)));
    // 列の幅：中身の 1 行の幅（max）と、最も長い単位の幅（min）
    const maxC = Array(n).fill(0);
    const minC = Array(n).fill(0);
    toks.forEach((row) =>
      row.forEach((tk, ci) => {
        const ls = layoutInline(tk, 1e6);
        maxC[ci] = Math.max(maxC[ci], ls[0]?.w ?? 0);
        minC[ci] = Math.max(minC[ci], ...atoms(tk).map(atomWidth));
      }),
    );
    const pad = CELL.padX * 2 + 1;
    let widths = maxC.map((w) => Math.ceil(w) + pad);
    const total = widths.reduce((a, b) => a + b, 0) + 1;
    if (total > maxW) {
      const mins = minC.map((w) => Math.ceil(w) + pad);
      const room = maxW - 1 - mins.reduce((a, b) => a + b, 0);
      const extra = widths.map((w, i) => w - mins[i]);
      const sum = extra.reduce((a, b) => a + b, 0);
      widths = mins.map((m, i) => Math.floor(m + (room * extra[i]) / sum));
    }
    const cols = [];
    let x = 0;
    for (const w of widths) {
      cols.push({ x, w });
      x += w;
    }
    const tableW = x + 1;
    // 行
    let y = top;
    const rowsOut = [];
    let fills = "";
    let rules = "";
    const cells = [];
    toks.forEach((row, ri) => {
      const laid = row.map((tk, ci) => layoutInline(tk, cols[ci].w - pad));
      const h = Math.max(...laid.map((l) => l.length)) * LH + CELL.padY * 2 + 1;
      cells.push(
        laid.map((ls, ci) => ({
          x: cols[ci].x,
          w: cols[ci].w,
          top: y,
          h,
          textX: cols[ci].x + 1 + CELL.padX,
          lastEnd: cols[ci].x + 1 + CELL.padX + (ls.at(-1)?.w ?? 0),
          lastTop: y + 1 + CELL.padY + Math.max(0, ls.length - 1) * LH,
          lines: ls,
        })),
      );
      // 偶数行（本体の 2 行目・4 行目…）に薄い背景
      if (ri > 0 && ri % 2 === 0)
        fills += `<rect x="0.5" y="${r(y + 0.5)}" width="${r(tableW - 1)}" height="${r(h)}" class="stripe"/>`;
      laid.forEach((ls, ci) => {
        const cls = cellClass?.(ri, ci);
        let svg = "";
        ls.forEach((l, li) => {
          const lt = y + 1 + CELL.padY + li * LH;
          svg += drawLine(l, cols[ci].x + 1 + CELL.padX, lt);
        });
        this.body += cls ? `<g class="${cls}">${svg}</g>` : svg;
      });
      rowsOut.push({ top: y, h });
      this.feet.push({ x0: 0, x1: tableW, y: y + 0.5, top: y, kind: "rule" });
      rules += `<path d="M0 ${r(y + 0.5)}H${r(tableW)}" class="ln"/>`;
      y += h;
    });
    rules += `<path d="M0 ${r(y + 0.5)}H${r(tableW)}" class="ln"/>`;
    this.feet.push({ x0: 0, x1: tableW, y: y + 0.5, top: y, kind: "rule" });
    for (const c of [...cols.map((c) => c.x), tableW - 1])
      rules += `<path d="M${r(c + 0.5)} ${r(top)}V${r(y + 1)}" class="ln"/>`;
    // 背景と罫線は文字より先に描く
    this.body = fills + rules + this.body;
    this.end(y + 1 - top);
    return { top, h: y + 1 - top, cols, rows: rowsOut, cells, w: tableW };
  }

  get height() {
    return this.y;
  }
}

/** 一続きの文字列を、大きさ size で幅に収まるように折り返す（見出し用） */
function wrapSized(src, size, maxW) {
  const lines = [];
  let line = "";
  for (const ph of phrases(src)) {
    if (line && textWidth(line + ph, size, { weight: 600 }) > maxW) {
      lines.push(line.trimEnd());
      line = ph.trimStart();
    } else line += ph;
  }
  if (line) lines.push(line.trimEnd());
  return lines;
}

/**
 * 表や図の中の見出し。GitHub の h3 と同じ 20px・太さ 600・行の高さ 25px。
 * 本文 16px との比 1.25 は、黄金比の平方根（約 1.272）の段に近い（docs/readme/README.md「文字の大きさ」）。
 * 戻り値は para と同じ形 { svg, h, lines }（lines の w は行の幅）。ベースラインは行の上端から 20px
 */
export const H3 = { size: 20, lh: 25, base: 20 };
export function h3Lines(src, x, top, maxW, { color = "fg" } = {}) {
  const ls = wrapSized(src, H3.size, maxW);
  const svg = ls
    .map(
      (l, i) =>
        `<text x="${r(x)}" y="${r(top + i * H3.lh + H3.base)}" class="${color}" font-size="${H3.size}" font-weight="600" xml:space="preserve">${esc(l)}</text>`,
    )
    .join("");
  return {
    svg,
    h: ls.length * H3.lh,
    lines: ls.map((l) => ({ text: l, w: textWidth(l, H3.size, { weight: 600 }) })),
  };
}
