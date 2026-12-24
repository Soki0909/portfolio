/**
 * README の図を描くための道具。色・字形・キャラクターの動きは、サイトのソースから読む。
 * - 色：src/styles/tokens.css と、経路探索の表示の色（src/components/Companion.astro の --viz-*）
 * - ロゴ：src/lib/logo.ts、眼鏡：src/assets/icon/glasses.svg
 * - 書体：サイトの見出しと同じ IBM Plex Sans・Noto Sans JP（700）、等幅は JetBrains Mono。使う文字だけを埋め込む
 */
import { readFileSync } from "node:fs";
import { loadDefaultJapaneseParser } from "budoux";
import subsetFont from "subset-font";
import { LOGO_LETTERS } from "../../src/lib/logo.ts";

const read = (p) => readFileSync(new URL(`../../${p}`, import.meta.url));

/* ---------- 色 ---------- */

function vars(css, selector) {
  const at = css.indexOf(selector);
  const block = css.slice(at, css.indexOf("}", at));
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]),
  );
}
const tokens = read("src/styles/tokens.css").toString();
const companion = read("src/components/Companion.astro").toString();
const vizDark = companion.lastIndexOf(
  "{",
  companion.indexOf("--viz-path", companion.indexOf("--viz-path") + 1),
);
const pick = (t, v) => ({
  fg: t["color-fg"],
  bg: t["color-bg"],
  muted: t["color-muted"],
  line: t["color-line"],
  surface: t["color-surface"],
  path: v["viz-path"],
  predict: v["viz-predict"],
  goal: v["viz-goal"],
});
export const THEMES = {
  light: pick(vars(tokens, ":root {"), vars(companion.slice(companion.indexOf("--viz-path")), "")),
  dark: pick(vars(tokens, ':root[data-theme="dark"]'), vars(companion.slice(vizDark), "")),
};
// GitHub のページの上に直接置く細い線は、サイトの線の色では薄すぎることがあるので少し強める
THEMES.light.rule = "#8c8c8a";
THEMES.dark.rule = "#7c7c7a";
// 紙・画面の見立て。重なりを隠すために塗る面
THEMES.light.sheet = THEMES.light.bg;
THEMES.dark.sheet = THEMES.dark.surface;

/* ---------- 書体 ---------- */

const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("");
const SOURCES = {
  P: {
    buf: read(
      "node_modules/@fontsource-variable/ibm-plex-sans/files/ibm-plex-sans-latin-wght-normal.woff2",
    ),
    axes: { wght: 700 },
  },
  N: { buf: read("node_modules/@expo-google-fonts/noto-sans-jp/700Bold/NotoSansJP_700Bold.ttf") },
  M: {
    buf: read(
      "node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2",
    ),
    axes: { wght: 500 },
  },
};
const WEIGHT = { P: 700, N: 700, M: 500 };

/** TrueType の cmap（形式 4・12）と hmtx から、文字ごとの送り幅と外形（em）を読む */
function advances(ttf) {
  const u16 = (o) => ttf.readUInt16BE(o);
  const u32 = (o) => ttf.readUInt32BE(o);
  const table = {};
  for (let i = 0; i < u16(4); i++) {
    const o = 12 + i * 16;
    table[ttf.toString("latin1", o, o + 4)] = u32(o + 8);
  }
  const upem = u16(table.head + 18);
  const nH = u16(table.hhea + 34);
  const map = new Map();
  const n = u16(table.cmap + 2);
  for (let i = 0; i < n; i++) {
    const o = table.cmap + u32(table.cmap + 8 + i * 8);
    if (u16(o) === 12) {
      for (let g = 0; g < u32(o + 12); g++) {
        const p = o + 16 + g * 12;
        for (let c = u32(p); c <= u32(p + 4); c++) map.set(c, u32(p + 8) + c - u32(p));
      }
    } else if (u16(o) === 4) {
      const seg = u16(o + 6) / 2;
      for (let s = 0; s < seg; s++) {
        const end = u16(o + 14 + s * 2);
        const start = u16(o + 16 + seg * 2 + s * 2);
        const delta = u16(o + 16 + seg * 4 + s * 2);
        const ro = o + 16 + seg * 6 + s * 2;
        const range = u16(ro);
        for (let c = start; c <= end && c < 0xffff; c++) {
          const g = range ? u16(ro + range + (c - start) * 2) : c;
          if (g) map.set(c, (range ? g + delta : c + delta) & 0xffff);
        }
      }
    }
  }
  const long = u16(table.head + 50);
  const loca = (g) => (long ? u32(table.loca + g * 4) : u16(table.loca + g * 2) * 2);
  const adv = (ch) => {
    const g = map.get(ch.codePointAt(0));
    return g ? u16(table.hmtx + Math.min(g, nH - 1) * 4) / upem : undefined;
  };
  /** 字形の外形（em）：左・右・上 */
  adv.box = (ch) => {
    const g = map.get(ch.codePointAt(0));
    if (!g || loca(g) === loca(g + 1)) return undefined;
    const o = table.glyf + loca(g);
    return [2, 6, 8].map((d) => ttf.readInt16BE(o + d) / upem);
  };
  return adv;
}
const toTtf = (k, text) =>
  subsetFont(SOURCES[k].buf, text, { targetFormat: "truetype", variationAxes: SOURCES[k].axes });
const ADV = {
  P: advances(await toTtf("P", ASCII)),
  M: advances(await toTtf("M", ASCII)),
  N: advances(SOURCES.N.buf),
};
const chain = { display: ["P", "N"], mono: ["M", "N"] };
const fontFor = (ch, role) => chain[role].find((k) => ADV[k](ch) !== undefined);

/** 幅（px）。body は読む人の書体で描かれるので、広いほうに見積もる（和文 1em、欧文 0.6em） */
export function widthOf(text, size, role = "display", tracking = 0) {
  let w = 0;
  for (const ch of text)
    w +=
      (role === "body" ? (/[ -~]/.test(ch) ? 0.6 : 1) : (ADV[fontFor(ch, role) ?? "N"](ch) ?? 1)) *
        size +
      tracking;
  return w;
}

/** 見出しの書体で描いた 1 文字の外形（px。基準線から上が正） */
export function glyphBox(ch, size) {
  const [left, right, top] = ADV[fontFor(ch, "display")].box(ch);
  return { left: left * size, right: right * size, top: top * size };
}

const cache = new Map();
async function face(k, chars) {
  const text = [...new Set(chars)].sort().join("");
  const id = k + text;
  if (!cache.has(id)) {
    const b = await subsetFont(SOURCES[k].buf, text, {
      targetFormat: "woff2",
      variationAxes: SOURCES[k].axes,
    });
    cache.set(
      id,
      `@font-face{font-family:${k};font-weight:${WEIGHT[k]};src:url(data:font/woff2;base64,${b.toString("base64")}) format("woff2")}`,
    );
  }
  return cache.get(id);
}

/* ---------- SVG ---------- */

export const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const r = (n) => String(Math.round(n * 100) / 100);

/** 反対の配色 */
export const opposite = (theme) => (theme === "light" ? "dark" : "light");

export class Fig {
  constructor(w, h, theme, { fluid = false } = {}) {
    Object.assign(this, { w, h, theme, fluid, c: THEMES[theme], out: [], css: [], defs: [] });
    this.used = { display: "", mono: "" };
    this.flip = "";
  }
  add(...s) {
    this.out.push(...s);
    return this;
  }
  /**
   * サイトの要素を描く。README の要素と見分けられるように、GitHub の配色と反対の色で描く。
   * draw の中では this.c と text の色が反対の配色になる
   */
  site(draw) {
    const c = this.c;
    this.c = THEMES[opposite(this.theme)];
    this.flip = "x";
    const out = draw(this.c);
    this.c = c;
    this.flip = "";
    return out;
  }
  text(x, y, s, { size = 16, role = "display", fill = "fg", anchor, tracking } = {}) {
    if (role !== "body") this.used[role] += s;
    return `<text x="${typeof x === "number" ? r(x) : x}" y="${r(y)}" class="${role[0]} ${this.flip}${fill}" font-size="${size}"${anchor ? ` text-anchor="${anchor}"` : ""}${tracking ? ` letter-spacing="${tracking}"` : ""}>${esc(s)}</text>`;
  }
  async svg() {
    const need = { P: "", N: "", M: "" };
    for (const role of ["display", "mono"])
      for (const ch of this.used[role]) need[fontFor(ch, role) ?? "N"] += ch;
    const faces = [];
    for (const k of ["P", "N", "M"]) if (need[k]) faces.push(await face(k, need[k]));
    const c = this.c;
    const used = this.out.join("");
    const fills = [
      ["", c],
      ["x", THEMES[opposite(this.theme)]],
    ].flatMap(([x, t]) =>
      ["fg", "bg", "muted", "path", "predict", "goal"]
        .filter((k) => new RegExp(`class="[^"]*\\b${x}${k}\\b`).test(used))
        .map((k) => `.${x}${k}{fill:${t[k]}}`),
    );
    const css = [
      ...faces,
      `svg{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Noto Sans",Helvetica,Arial,sans-serif}`,
      ...(this.used.display
        ? [`.d{font-family:P,N,sans-serif;font-weight:700;font-kerning:none}`]
        : []),
      ...(this.used.mono
        ? [`.m{font-family:M,N,monospace;font-weight:500;font-kerning:none}`]
        : []),
      ...fills,
      ...this.css,
      ...(this.css.some((s) => s.includes("animation"))
        ? [`@media (prefers-reduced-motion:reduce){*{animation:none!important}}`]
        : []),
    ];
    const box = this.fluid
      ? `width="100%" height="${r(this.h)}"`
      : `viewBox="0 0 ${r(this.w)} ${r(this.h)}" width="${r(this.w)}" height="${r(this.h)}"`;
    return `<svg xmlns="http://www.w3.org/2000/svg" ${box}>\n<style>\n${css.join("\n")}\n</style>\n${this.defs.length ? `<defs>${this.defs.join("\n")}</defs>\n` : ""}${this.out.join("\n")}\n</svg>\n`;
  }
}

/* ---------- ロゴ・眼鏡 ---------- */

/** ロゴ。x・y は字の本体（u・m・e の上端）の左上、u は 1 マスの px */
export const logo = (x, y, u, color) =>
  `<g transform="translate(${r(x)} ${r(y)}) scale(${r(u)})" fill="${color}" stroke="${color}" stroke-width=".22">${LOGO_LETTERS.map(
    (l) => `<path transform="translate(${l.x} 0)" d="${l.parts.map((p) => p.d).join("")}"/>`,
  ).join("")}</g>`;
export const LOGO_W = 48.5;

const glassesSrc = read("src/assets/icon/glasses.svg").toString();
/** 眼鏡（原画の比率のまま）。w は幅 */
export const glasses = (x, y, w, color) =>
  `<svg x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r((w * 693) / 986)}" viewBox="21 159 986 693" fill="${color}" fill-rule="evenodd">${glassesSrc
    .replace(/^[\s\S]*?<svg[^>]*>/, "")
    .replace(/<\/svg>[\s\S]*$/, "")
    .replace(/ id="[^"]*"/g, "")
    .trim()}</svg>`;

/* ---------- キャラクター（Buddy.astro と同じ部品。1 体 = 40 マス、足もとは (12, 28)） ---------- */

const ITEM = {
  box: (c) =>
    `<path d="M5-1.6h14V8H5z" fill="${c.bg}" stroke="${c.fg}" stroke-width="1.6"/><path d="M12-1.6V8" stroke="${c.fg}" stroke-width="1.6"/>`,
  flag: (c) =>
    `<path d="M20 15h2.6v2H20zM22-10h1.8v27H22zM23.8-10H31l-2.6 3.4L31-3.2h-7.2z" fill="${c.fg}"/>`,
  paper: (c) =>
    `<path d="M20 15h2.6v2H20z" fill="${c.fg}"/><path d="M22.2 4h9v12h-9z" fill="${c.bg}" stroke="${c.fg}" stroke-width="1.6"/><path d="M24.2 7.6h5M24.2 10.2h5M24.2 12.8h3.2" stroke="${c.fg}" stroke-width="1.1"/>`,
  clock: (c) =>
    `<circle cx="12" cy="1.6" r="6" fill="${c.bg}" stroke="${c.fg}" stroke-width="1.6"/><path d="M12 1.6V-2.2M12 1.6h2.8" stroke="${c.fg}" stroke-width="1.6"/>`,
  cup: (c) =>
    `<path d="M6.4-3.6h11.2v3.4a5.6 5.6 0 0 1-11.2 0zM11 1.8h2v3.4h-2zM8.4 5.2h7.2V8H8.4z" fill="${c.fg}"/>`,
  question: (c) =>
    `<path d="M8.6-4.2a3.4 3.4 0 1 1 4.6 3.2c-.8.3-1.2.9-1.2 1.8V2.4M12 4.6v1.6" fill="none" stroke="${c.fg}" stroke-width="1.6"/>`,
  glasses: (c) =>
    `<g fill="none" stroke="${c.bg}" stroke-width="1.1"><circle cx="9.5" cy="15.1" r="3.1"/><circle cx="14.5" cy="15.1" r="3.1"/></g>`,
};
const EYES = {
  open: (c) => `<path class="eye" d="M8.2 13h2.6v4.2H8.2zM13.2 13h2.6v4.2h-2.6z" fill="${c.bg}"/>`,
  happy: (c) =>
    `<path d="M8 16.4l1.5-2.4 1.5 2.4M13 16.4l1.5-2.4 1.5 2.4" fill="none" stroke="${c.bg}" stroke-width="1.3"/>`,
};

/** 足もとの中心が原点。w は 40 マスぶんの px（サイトの --buddy-w と同じ数え方） */
export function buddy(c, w, { item, eyes = "open", wave = false } = {}) {
  return `<g transform="scale(${r(w / 40)}) translate(-12 -28)">${item && item !== "glasses" ? `<g class="item">${ITEM[item](c)}</g>` : ""}${
    wave
      ? `<path class="arm" d="M-3 13.4h7V16h-7z" fill="${c.fg}" transform="rotate(40 4 14.7)"/>`
      : ""
  }<path d="M4 24V12a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v12z" fill="${c.fg}"/><path class="leg" d="M6 24h3.2v4H6z" fill="${c.fg}"/><path class="leg l2" d="M14.8 24H18v4h-3.2z" fill="${c.fg}"/>${EYES[eyes](c)}${item === "glasses" ? ITEM.glasses(c) : ""}</g>`;
}
/** 持ち物だけ（サイトで拾われるのを待っているときと同じ）。x は中心、y は底 */
const ITEM_BOX = {
  box: [5, -1.6, 14, 9.6],
  flag: [22, -10, 9, 27],
  paper: [22.2, 4, 9, 12],
  clock: [6, -4.4, 12, 12],
  cup: [6.4, -3.6, 11.2, 11.6],
};
export function thing(c, item, w) {
  const [bx, by, bw, bh] = ITEM_BOX[item];
  return `<g transform="scale(${r(w / 40)}) translate(${r(-bx - bw / 2)} ${r(-by - bh)})">${ITEM[
    item
  ](c)
    .replace(/M20 15h2\.6v2H20z/, "")
    .replace(/<path d="" [^>]*\/>/, "")}</g>`;
}

/* ---------- 動き（scripts/companion.ts と同じ重力・速さ・跳び方） ---------- */

export const G = 3000;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const physics = (W) => ({
  W,
  walk: Math.max(170, W * 4),
  run: Math.max(420, W * 9.5),
  jumpUp: W * 2.6,
  jumpDown: W * 6,
  body: (W * 16) / 40 + 4,
});
export function jump(W, x0, y0, x1, y1, n = 14) {
  const dy = y1 - y0;
  const rise = Math.max(0, -dy) + W * 0.45 + Math.abs(x1 - x0) * 0.08;
  const t1 = Math.sqrt((2 * rise) / G);
  const T = t1 + Math.sqrt((2 * (rise + dy)) / G);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = (T * i) / n;
    pts.push([t, x0 + ((x1 - x0) * t) / T, y0 - G * t1 * t + 0.5 * G * t * t]);
  }
  return { T, pts };
}

/**
 * 時間の順に「立つ・歩く・跳ぶ」を並べ、位置・つぶれ・脚の動きの CSS を作る。
 * slow は見やすくするための倍率（軌跡の形は変えない）
 */
export function track(W, start, beats, { name = "b", slow = 1, tail = 0 } = {}) {
  const D = physics(W);
  let [x, y] = start;
  let t = 0;
  const pos = [[0, x, y]];
  const squash = [[0, 1, 1]];
  const steps = [];
  const marks = [];
  for (const b of beats) {
    marks.push([t, b]);
    if (b.stand) t += b.stand;
    else if (b.walk !== undefined) {
      const d = (Math.abs(b.walk - x) / D.walk) * slow;
      steps.push([t, t + d]);
      pos.push([t, x, y]);
      t += d;
      x = b.walk;
      pos.push([t, x, y]);
    } else if (b.jump) {
      const j = jump(W, x, y, ...b.jump);
      squash.push([t, 1, 1], [t + 0.1, 1.12, 0.86]);
      pos.push([t + 0.1, x, y]);
      t += 0.1;
      squash.push([t + 0.06, 0.94, 1.08], [t + j.T * slow - 0.04, 0.97, 1.04]);
      for (const [dt, px, py] of j.pts) pos.push([t + dt * slow, px, py]);
      t += j.T * slow;
      [x, y] = b.jump;
      squash.push([t + 0.05, 1.14, 0.84], [t + 0.22, 1, 1]);
      t += 0.24;
    }
    pos.push([t, x, y]);
  }
  t += tail;
  const L = t;
  const pc = (s) => `${Math.round((s / L) * 1e5) / 1e3}%`;
  const [sx, sy] = start;
  const seen = new Set();
  const uniq = (list, f) =>
    list
      .filter(([s]) => !seen.has(f.name + pc(s)) && seen.add(f.name + pc(s)))
      .map((k) => `${pc(k[0])}{transform:${f(k)}}`)
      .join("");
  const mv = ([, a, b]) => `translate(${r(a - sx)}px,${r(b - sy)}px)`;
  const sq = ([, a, b]) => `scale(${a},${b})`;
  const css = [
    `@keyframes ${name}m{${uniq(pos, mv)}100%{transform:${mv(pos.at(-1))}}}`,
    `@keyframes ${name}s{${uniq(squash, sq)}100%{transform:scale(1,1)}}`,
    `.${name}m{animation:${name}m ${r(L)}s linear infinite}`,
    `.${name}s{animation:${name}s ${r(L)}s linear infinite}`,
  ];
  if (steps.length) {
    // 歩いているあいだだけ、280ms ごとに脚を上げる
    const legs = (off) => {
      const k = [[0, 0]];
      for (const [a, b] of steps) {
        k.push([a, 0]);
        for (let s = a + off; s + 0.14 < b; s += 0.28) k.push([s, 1], [s + 0.14, 0]);
        k.push([b, 0]);
      }
      const at = new Map(k.map(([s, v]) => [pc(s), v]));
      return [...at].map(([p, v]) => `${p}{transform:translateY(${v ? -1.4 : 0}px)}`).join("");
    };
    css.push(
      `@keyframes ${name}l{${legs(0.01)}}`,
      `@keyframes ${name}r{${legs(0.15)}}`,
      `.${name}m .leg{animation:${name}l ${r(L)}s steps(1,end) infinite}`,
      `.${name}m .l2{animation-name:${name}r}`,
    );
  }
  return {
    css,
    length: L,
    marks,
    wrap: (inner) =>
      `<g transform="translate(${r(sx)} ${r(sy)})"><g class="${name}m"><g class="${name}s">${inner}</g></g></g>`,
  };
}

/* ---------- 組版 ---------- */

export const at = (x, y, inner) => `<g transform="translate(${r(x)} ${r(y)})">${inner}</g>`;
/** 図の幅の割合の位置に置く（伸びる図の列・右端） */
export const col = (pc, ...inner) =>
  `<svg x="${r(pc)}%" overflow="visible">${inner.join("")}</svg>`;
export const line = (x1, y1, x2, y2, color, w = 1) =>
  `<path d="M${r(x1)} ${r(y1)}L${r(x2)} ${r(y2)}" fill="none" stroke="${color}" stroke-width="${w}"/>`;
/** 幅いっぱいの横線（伸びる図） */
export const rule = (y, color, w = 1, x1 = 0, x2 = "100%") =>
  `<line x1="${x1}" x2="${x2}" y1="${r(y)}" y2="${r(y)}" stroke="${color}" stroke-width="${w}"/>`;

const parser = loadDefaultJapaneseParser();
/** 文節の区切りで折る。最後の行が短くなりすぎるときは、行の数を変えずに幅を詰めてならす */
export function breakLines(text, size, max, role = "body") {
  // 欧文どうしの空白では折ってよい。中黒・読点・閉じ括弧は行頭に置かない
  const parts = [];
  for (const p of parser.parse(text).flatMap((p) => p.split(/(?<=[!-~] )(?=[!-~])|(?<=・)/)))
    if (
      parts.length &&
      (/^[・、。）」]/.test(p) ||
        /[（「]$/.test(parts.at(-1)) ||
        /[^!-~] $/.test(parts.at(-1)) ||
        (/ $/.test(parts.at(-1)) && !/^[!-~]/.test(p)))
    )
      parts[parts.length - 1] += p;
    else parts.push(p);
  const fill = (w) => {
    const lines = [""];
    for (const p of parts) {
      if (lines.at(-1) && widthOf((lines.at(-1) + p).trimEnd(), size, role) > w) lines.push("");
      lines[lines.length - 1] += p;
    }
    return lines.map((l) => l.trim());
  };
  const base = fill(max);
  if (base.length < 2 || widthOf(base.at(-1), size, role) > max * 0.35) return base;
  let best = base;
  for (let w = max * 0.97; w > max * 0.6; w -= max * 0.03) {
    const t = fill(w);
    if (t.length !== base.length) break;
    best = t;
    if (widthOf(t.at(-1), size, role) > max * 0.35) break;
  }
  return best;
}
/** 折った文を置く。戻り値は描いたものと、最後の行の基準線の y */
export function para(f, x, y, text, max, { size = 16, lh = 26, role = "body", ...rest } = {}) {
  const lines = breakLines(text, size, max, role);
  return {
    svg: lines.map((l, i) => f.text(x, y + i * lh, l, { size, role, ...rest })).join("\n"),
    end: y + (lines.length - 1) * lh,
  };
}
