/**
 * 見出しの図版。作品名の見出し（h1）と、節の見出し（h2）。
 * GitHub の見出しと同じ書体・大きさ・太さで描き、ふつうの見出しに見せる。
 * キャラクターはサイトと同じく、見出しの文字の上端を足場にして歩く。
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buddyCss,
  esc,
  motionCss,
  placeBuddy,
  plan,
  round as r,
  svgDoc,
  switchCss,
  textWidth,
  THEMES,
  wrap,
} from "./lib.mjs";

/** 字の上端の高さ（em、ベースラインから）。キャラクターが立つ所 */
function topEm(ch) {
  if (ch === "ー") return 0.42;
  if ("ャュョァィゥェォッ".includes(ch)) return 0.62;
  if ("ぁぃぅぇぉっゃゅょ".includes(ch)) return 0.6;
  const c = ch.codePointAt(0);
  if (c >= 0x3040 && c <= 0x309f) return 0.76; // ひらがな
  if (c >= 0x30a0 && c <= 0x30ff) return 0.8; // カタカナ
  return 0.86;
}

/** 欧文の字の上端（em）。表にない字は x の高さとみなす */
const LATIN_TOP = { k: 0.74, u: 0.52, m: 0.52, e: 0.53 };

/**
 * 1 行の見出しの字の位置を、metrics.json の字の幅から求める（描くときは 1 行をまとめて描き、字間はブラウザに任せる）。
 * 返す glyphs は { ch, x, w, top }（top は足場の y）
 */
function setLine(str, size, x0, baseline) {
  const glyphs = [];
  let x = x0;
  for (const ch of str) {
    const w = textWidth(ch, size, { weight: 600 });
    const latin = ch.codePointAt(0) < 0x2e80;
    if (ch !== " ")
      glyphs.push({
        ch,
        x,
        w,
        top: baseline - (latin ? (LATIN_TOP[ch] ?? 0.52) : topEm(ch)) * size,
      });
    x += w;
  }
  return { str, glyphs, width: x - x0, x0 };
}

/** 1 行を描く */
const lineText = (L, size, baseline, color = "fg") =>
  `<text x="${r(L.x0)}" y="${r(baseline)}" font-size="${size}" font-weight="600" class="${color}">${esc(L.str)}</text>`;

/** 字の上を左から右へ歩く区間。高さが変わる所は小さく跳ぶ */
function walkAcross(
  glyphs,
  { from = 0, to = glyphs.length - 1, speed = 64, edgeFrom, edgeTo } = {},
) {
  const segs = [];
  const dir = to >= from ? 1 : -1;
  const cx = (g) => g.x + g.w / 2;
  let prev = glyphs[from];
  if (edgeFrom !== undefined)
    segs.push({ walk: [cx(prev), prev.top], dur: Math.abs(cx(prev) - edgeFrom) / speed });
  for (let i = from + dir; dir > 0 ? i <= to : i >= to; i += dir) {
    const g = glyphs[i];
    const dy = g.top - prev.top;
    const gap = dir > 0 ? g.x - (prev.x + prev.w) : prev.x - (g.x + g.w);
    if (Math.abs(dy) > 2 || gap > 2)
      segs.push({ jump: [cx(g), g.top], h: dy > 2 ? 4 : 5, dur: 0.38 });
    else segs.push({ walk: [cx(g), g.top], dur: Math.abs(cx(g) - cx(prev)) / speed });
    prev = g;
  }
  if (edgeTo !== undefined)
    segs.push({ walk: [edgeTo, prev.top], dur: Math.abs(edgeTo - cx(prev)) / speed });
  return segs;
}

// ---------------------------------------------------------------------------
// 作品名の見出し（h1）と、その上の引用
// ---------------------------------------------------------------------------

const GLASSES = [
  ...readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "../../src/assets/icon/glasses.svg"),
    "utf8",
  ).matchAll(/ d="([^"]+)"/g),
].map((m) => m[1]);

export const TITLE = "kume のポートフォリオ";
export const QUOTE = "見た目はスマートに、体験は遊び心豊かに。";

/**
 * h1 は <h1> の中に align="absbottom" で置く。画像の下端が見出しの行の下端になるので、
 * 最後の行のベースラインは下端から 8px（GitHub の h1：32px・行の高さ 40px）。
 * 引用は GitHub の引用（16px、左に 0.25em の線、文字は補助の色）と同じ見た目で、
 * 引用と見出しのあいだ（GitHub では 24px）を、キャラクターが歩く空間として使う。
 */
export function title(tier, theme) {
  const c = THEMES[theme];
  // 1 行に収まらない版は「kume」と「のポートフォリオ」の 2 行
  const narrow = textWidth(TITLE, 32, { weight: 600 }) + 24 > tier.w;
  const lines = narrow ? ["kume", "のポートフォリオ"] : [TITLE];
  const quoteLines = wrap(QUOTE, 16, tier.w - 20);
  const qH = quoteLines.length * 24;
  const top = qH + 24;
  const H = top + lines.length * 40;
  const W = Math.ceil(
    Math.min(
      tier.w,
      Math.max(
        ...lines.map((l) => textWidth(l, 32, { weight: 600 }) + 24),
        ...quoteLines.map((q) => 20 + textWidth(q, 16)),
      ),
    ),
  );
  const id = "t";
  const s = 0.8;

  const set = lines.map((l, i) => setLine(l, 32, 0, top + i * 40 + 32));
  let body = `<rect x="0" y="0" width="4" height="${qH}" fill="${c.quoteBar}"/>`;
  body += quoteLines
    .map((q, i) => `<text x="20" y="${18 + i * 24}" font-size="16" class="muted">${esc(q)}</text>`)
    .join("");
  body += set.map((L, i) => lineText(L, 32, top + i * 40 + 32)).join("");

  // 時間割：5 秒は動かない → 左から「k」の上へ歩いて来て、「ume」へ下りる →
  // 首をかしげる → 段差を越えて最後の字で眼鏡をかける → 右の端から落ちて去る
  const g1 = set[0].glyphs;
  const segs = [{ at: [-14, g1[0].top] }, { wait: 5 }];
  const tags = {};
  const mark = (name) => segs.push({ wait: 0, tag: name });
  const think = () => {
    mark("q-on");
    segs.push({ wait: 0.5 }, { wait: 0.5, face: -1 }, { wait: 0.6, face: 1 });
    mark("q-off");
  };
  let g2;
  if (narrow) {
    // 1 行目「kume」の上を歩き、「e」で首をかしげ、右へ下りて 2 行目の「ト」に着く
    g2 = set[1].glyphs;
    segs.push(...walkAcross(g1, { edgeFrom: -14 }));
    think();
    const e = g1.at(-1);
    const iTo = g2.findIndex((g) => g.ch === "ト");
    const land = g2[iTo];
    const lx = land.x + 6;
    segs.push({ walk: [e.x + e.w + 3, e.top], dur: 0.25 });
    segs.push({ fall: [lx, land.top], dur: 0.45 });
    segs.push(...walkAcross(g2, { from: iTo, edgeFrom: lx }));
  } else {
    const iNo = g1.findIndex((g) => g.ch === "の");
    segs.push(...walkAcross(g1, { to: iNo, edgeFrom: -14 }));
    think();
    segs.push(...walkAcross(g1, { from: iNo, to: g1.length - 1 }));
    g2 = g1;
  }
  mark("g-on");
  segs.push({ wait: 1.8 });
  mark("g-off");
  const last = g2.at(-1);
  segs.push({ walk: [last.x + last.w + 6, last.top], dur: 0.32 });
  segs.push({ fall: [last.x + last.w + 14, H + 40], dur: 0.5 });
  const p = plan({ x: -14, y: g1[0].top }, segs, 0);
  p.T = p.end + 4;
  for (const [k, v] of Object.entries(p.tags)) tags[k] = v;

  const css =
    buddyCss(id, theme) +
    motionCss(id, p, { scale: s }) +
    switchCss(
      `${id}-item-question`,
      "opacity",
      [
        [0, 0],
        [tags["q-on"] + 0.1, 1],
        [tags["q-off"], 0],
      ],
      p.T,
    ) +
    switchCss(
      `${id}-item-glasses`,
      "opacity",
      [
        [0, 0],
        [tags["g-on"] + 0.15, 1],
        [tags["g-off"] + 0.32, 0],
      ],
      p.T,
      { fade: 0.15 },
    ) +
    switchCss(
      `${id}-eye-happy`,
      "opacity",
      [
        [0, 0],
        [tags["g-on"] + 0.4, 1],
        [tags["g-off"], 0],
      ],
      p.T,
    ) +
    switchCss(
      `${id}-eye-open`,
      "opacity",
      [
        [0, 1],
        [tags["g-on"] + 0.4, 0],
        [tags["g-off"], 1],
      ],
      p.T,
    );
  body += placeBuddy(id, { items: ["question", "glasses"] }, { x: -30, y: g1[0].top, scale: s });
  return { w: W, h: H, svg: svgDoc(W, H, body, theme, { label: TITLE, css }) };
}

// ---------------------------------------------------------------------------
// 節の見出し（h2）
// ---------------------------------------------------------------------------

/**
 * 節の見出し。字は GitHub の h2（24px・太さ 600・行の高さ 30px）と同じで、ただの見出しに見せる（中身を偽装）。
 * 右に小道具を置く（デザインをつける）。<h2> の中に align="absbottom" で置くので、ベースラインは下端から 6px。
 * 表示して ENTER 秒たつと、キャラクターが左の端から入ってきて見出しの字の上を歩き、小道具を使ってから右の端へ去る。
 */
export const HEADS = [
  { key: "ideas", title: "大切にしたこと", prop: "glasses" },
  { key: "pages", title: "ページ構成", prop: "box" },
  { key: "character", title: "キャラクター", prop: "walk" },
  { key: "stack", title: "技術構成", prop: "paper" },
  { key: "quality", title: "品質の確かめ方", prop: "clock" },
  { key: "workflow", title: "開発の進め方", prop: "flag" },
];

const ENTER = 2.4;

/** 地面に置いた小道具。左下を (x, base) にした図形と、その幅・高さ */
function groundProp(name, x, base) {
  const g = (inner) => `<g transform="translate(${r(x)} ${r(base)})">${inner}</g>`;
  if (name === "glasses") {
    // サイトの眼鏡のアイコンを小さく
    return { w: 30, h: 21, svg: "" };
  }
  if (name === "box")
    return {
      w: 22,
      h: 16,
      svg: g(
        `<rect x="0.7" y="-15.3" width="20.6" height="14.6" class="s-paper"/><path d="M11 -15.3V-0.7M0.7 -11.5H21.3" class="s-line"/>`,
      ),
    };
  if (name === "paper")
    return {
      w: 18,
      h: 22,
      svg: g(
        `<rect x="3.7" y="-21.3" width="13.6" height="17.6" class="s-paper"/><g class="sheet"><rect x="0.7" y="-18.3" width="13.6" height="17.6" class="s-paper"/><path d="M3.5 -13.5h8M3.5 -9.5h8M3.5 -5.5h5" class="s-line"/></g>`,
      ),
    };
  if (name === "clock")
    return {
      w: 20,
      h: 22,
      svg: g(
        `<rect x="8" y="-3" width="4" height="3" class="s-ink"/><circle cx="10" cy="-12" r="8.6" class="s-paper"/><path d="M10 -12V-17.5" class="s-line hand"/><path d="M10 -12h3.6" class="s-line"/>`,
      ),
    };
  if (name === "flag")
    return {
      w: 20,
      h: 28,
      svg: g(
        `<rect x="0" y="-2" width="6" height="2" class="s-ink"/><rect x="2" y="-28" width="2" height="26" class="s-ink"/><g class="cloth"><path d="M4 -28H17l-3.4 4.4L17 -19.2H4z" class="s-ink"/></g>`,
      ),
    };
  return { w: 0, h: 0, svg: "" };
}

export function heading(h, theme) {
  const size = 24;
  const s = 0.72;
  const H = 30 + 24;
  const baseline = H - 6;
  const id = `h${h.key.slice(0, 3)}`;
  const L = setLine(h.title, size, 0, baseline);
  const g = L.glyphs;
  const end = g.length - 1;
  const cx = (k) => g[k].x + g[k].w / 2;
  const px = L.width + 14;
  const prop = groundProp(h.prop, px, baseline);
  const W = Math.ceil(px + prop.w + 40);
  let body = lineText(L, size, baseline);
  if (h.prop === "glasses") {
    const gw = 30;
    const gs = gw / 986;
    body += `<g class="gl-ground"><g transform="translate(${r(px - 21 * gs)} ${r(baseline - 21 - 159 * gs)}) scale(${r(gs * 10000) / 10000})" fill-rule="evenodd">${GLASSES.map((d) => `<path d="${d}" class="s-ink"/>`).join("")}</g></g>`;
  } else body += prop.svg;
  let css = buddyCss(id, theme, { blinkDelay: -1.3 });
  const offL = -16;
  const offR = W + 16;
  // 入ってくる：左の端の外から最初の字に跳び乗り、字の上を最後の字まで歩く
  const segs = [
    { at: [offL, g[0].top] },
    { wait: ENTER },
    { jump: [cx(0), g[0].top], h: 8, dur: 0.5 },
  ];
  segs.push(...walkAcross(g, { from: 0, to: end, speed: 62 }));
  const tag = (name) => segs.push({ wait: 0, tag: name });
  const leaveFromGround = (x) =>
    segs.push({ walk: [offR, baseline], dur: Math.abs(offR - x) / 70 });
  // 小道具の左に下りる位置
  const side = px - 9;
  let items = [];
  if (h.prop === "walk") {
    // 足場の点線が見え、最後の字から少し戻ってまた進み、右の端へ跳んで去る
    segs.splice(2, 0, { wait: 0, tag: "lines-on" });
    segs.push({ wait: 0.6, face: -1 });
    segs.push(...walkAcross(g, { from: end, to: Math.max(0, end - 2), speed: 60 }));
    segs.push({ wait: 0.4, face: 1 });
    segs.push(...walkAcross(g, { from: Math.max(0, end - 2), to: end, speed: 60 }));
    tag("lines-off");
    segs.push({ jump: [offR, g[end].top + 30], h: 6, dur: 0.55 });
    const lines = g
      .map(
        (x) =>
          `<path d="M${r(x.x + 3)} ${r(x.top)}H${r(x.x + x.w - 3)}" class="ln-dash"/><rect x="${r(x.x + x.w - 4.5)}" y="${r(x.top - 1.5)}" width="3" height="3" class="box-strong"/>`,
      )
      .join("");
    body += `<g class="${id}-lines">${lines}</g>`;
  } else if (h.prop === "box") {
    // 箱に跳び乗って見回し、右へ跳び下りて去る
    segs.push({ jump: [px + 11, baseline - 16], h: 8, dur: 0.55 });
    segs.push({ wait: 0.5, face: -1 }, { wait: 0.5, face: 1 });
    tag("act");
    segs.push({ wait: 1.2 });
    segs.push({ jump: [px + prop.w + 12, baseline], h: 6, dur: 0.45 });
    leaveFromGround(px + prop.w + 12);
  } else {
    // 小道具の左に下りて、使ってから、小道具を跳び越えて去る
    segs.push({ jump: [side, baseline], h: 5, dur: 0.45 });
    tag("act");
    segs.push({ wait: h.prop === "glasses" ? 3 : 2.4 });
    tag("act-end");
    segs.push({ jump: [px + prop.w + 12, baseline], h: prop.h + 8, dur: 0.6 });
    leaveFromGround(px + prop.w + 12);
    if (h.prop === "glasses") items = ["glasses"];
  }
  const p = plan({ x: offL, y: g[0].top }, segs, 0);
  p.T = Math.ceil(p.end + 8);
  const T = p.T;
  const t = p.tags;
  const a = (x) => `${r((x / T) * 100)}%`;
  const happyCss = (on, off) =>
    switchCss(
      `${id}-eye-happy`,
      "opacity",
      [
        [0, 0],
        [on, 1],
        [off, 0],
      ],
      T,
    ) +
    switchCss(
      `${id}-eye-open`,
      "opacity",
      [
        [0, 1],
        [on, 0],
        [off, 1],
      ],
      T,
    );
  if (h.prop === "walk")
    css += switchCss(
      `${id}-lines`,
      "opacity",
      [
        [0, 0],
        [t["lines-on"], 1],
        [t["lines-off"], 0],
      ],
      T,
      { fade: 0.4 },
    );
  else if (h.prop === "glasses") {
    // 置いてある眼鏡をかけ、外して戻す
    const on = t.act + 0.3;
    const off = t["act-end"] - 0.3;
    css += switchCss(
      "gl-ground",
      "opacity",
      [
        [0, 1],
        [on, 0],
        [off, 1],
      ],
      T,
      { fade: 0.15 },
    );
    css += switchCss(
      `${id}-item-glasses`,
      "opacity",
      [
        [0, 0],
        [on, 1],
        [off, 0],
      ],
      T,
      { fade: 0.15 },
    );
    css += happyCss(on + 0.3, off - 0.2);
  } else if (h.prop === "box") css += happyCss(t.act, t.act + 1.2);
  else if (h.prop === "paper") {
    css += `.sheet { transform-box: fill-box; transform-origin: left center; animation: ${id}-flip ${T}s infinite; }
@keyframes ${id}-flip { 0%, ${a(t.act + 0.3)} { transform: scaleX(1); } ${a(t.act + 0.6)}, ${a(t.act + 1.6)} { transform: scaleX(-1); } ${a(t.act + 1.9)}, 100% { transform: scaleX(1); } }
`;
    css += happyCss(t.act + 0.6, t["act-end"]);
  } else if (h.prop === "clock") {
    css += `.hand { transform-box: view-box; transform-origin: ${r(px + 10)}px ${r(baseline - 12)}px; animation: ${id}-hand ${T}s linear infinite; }
@keyframes ${id}-hand { 0%, ${a(t.act + 0.2)} { transform: rotate(0deg); } ${a(t.act + 1.8)}, 100% { transform: rotate(360deg); } }
`;
    css += happyCss(t.act + 1.8, t["act-end"]);
  } else if (h.prop === "flag") {
    const f = (k) => a(t.act + 0.2 + k * 0.25);
    css += `.cloth { transform-box: view-box; transform-origin: ${r(px + 4)}px 0; animation: ${id}-wave ${T}s infinite; }
@keyframes ${id}-wave { 0%, ${f(0)} { transform: scaleX(1); } ${f(1)}, ${f(2)} { transform: scaleX(-1); } ${f(3)}, ${f(4)} { transform: scaleX(1); } ${f(5)}, ${f(6)} { transform: scaleX(-1); } ${f(7)}, 100% { transform: scaleX(1); } }
`;
    css += happyCss(t.act + 0.2, t["act-end"]);
  }
  css += motionCss(id, p, { scale: s });
  body += placeBuddy(id, { items }, { x: offL, y: g[0].top, scale: s });
  return { w: W, h: H, svg: svgDoc(W, H, body, theme, { label: h.title, css }) };
}
