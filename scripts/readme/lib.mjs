/**
 * README の図版の共通部品：版（画面の幅）、配色、文字の幅と折り返し、SVG の組み立て、キャラクター、動きの時間割。
 * 図版は scripts/readme/build.mjs が書き出す。SVG を手で直さず、ここと figures.mjs を直してから書き出す。
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadDefaultJapaneseParser } from "budoux";
import { FONT_MONO, FONT_SANS } from "./fonts.mjs";

/**
 * GitHub の本文欄の幅（px）。画面の幅から実測した式（Chrome、2026-12）。
 * 〜543px：画面−66、544〜767px：画面−98、768〜1011px：画面−362、1012〜1279px：画面−442、1280px〜：838
 */
export function columnWidth(screen) {
  if (screen >= 1280) return 838;
  if (screen >= 1012) return screen - 442;
  if (screen >= 768) return screen - 362;
  if (screen >= 544) return screen - 98;
  return screen - 66;
}

/**
 * 版。版の幅 w は、その版を使う本文欄の幅の最小値。本文欄の幅が w 以上・次の版の w 未満の画面で、その版を使う。
 * 区切りは kz_2613 の 4 段階（本文欄 〜399・400〜554・555〜808・809〜）に、320px の画面（本文欄 254px）を足したもの。
 * 図は本文欄の幅いっぱいに伸ばし（fluid）、文字は本文と同じ 16px のまま描く。折り返しは w で計算する。
 */
export const TIERS = [254, 324, 400, 555, 680, 809].map((w) => ({
  key: `w${w}`,
  suffix: `-${w}`,
  w,
}));

/** 本文欄の幅に合う版 */
export const tierForColumn = (col) => [...TIERS].reverse().find((t) => col >= t.w) ?? TIERS[0];

/**
 * GitHub の Markdown の配色（Primer。2026-12 に github.com で実測）。
 * line：表の罫線・区切り線、rowLine：表の行の上の線、stripe：表の偶数行、code：インラインコードの背景
 */
export const THEMES = {
  light: {
    fg: "#1f2328",
    muted: "#59636e",
    line: "#d1d9e0",
    rowLine: "rgba(209, 217, 224, 0.7)",
    stripe: "#f6f8fa",
    code: "rgba(129, 139, 152, 0.12)",
    faint: "#f6f8fa",
    bg: "#ffffff",
    quoteBar: "#d1d9e0",
    // サイト（9me.dev）の色。デザインをつける部品（罫線・枠・カード・小道具）に使う
    ink: "#0c0c0c",
    sub: "#5f5f5f",
    hair: "#e1e1e1",
    surface: "#f4f4f3",
  },
  dark: {
    fg: "#f0f6fc",
    muted: "#9198a1",
    line: "#3d444d",
    rowLine: "rgba(61, 68, 77, 0.7)",
    stripe: "#151b23",
    code: "rgba(101, 108, 118, 0.2)",
    faint: "#151b23",
    bg: "#0d1117",
    quoteBar: "#3d444d",
    ink: "#ececea",
    sub: "#a3a3a1",
    hair: "#303030",
    surface: "#1d1d1c",
  },
};

export { FONT_MONO, FONT_SANS };

// ---------------------------------------------------------------------------
// 文字の幅と折り返し
// ---------------------------------------------------------------------------

const metrics = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "metrics.json"), "utf8"),
);
/** metrics.json にない字（measure.mjs を実行し直す） */
export const missingChars = new Set();

/** 字の幅（em）。metrics.json の実測値 */
function em(ch, key) {
  const v = metrics[key][ch];
  if (v !== undefined) return v;
  missingChars.add(ch);
  return ch.codePointAt(0) >= 0x2e80 ? 1 : 0.6;
}

/** 文字列の幅（px） */
export function textWidth(str, size, { weight = 400, mono = false } = {}) {
  const key = mono ? "mono" : weight >= 600 ? "sans600" : "sans400";
  let w = 0;
  for (const ch of str) w += em(ch, key);
  return w * size;
}

let parser;
/** 文節（BudouX）に分ける。行頭に置けない字は前の文節へ寄せ、短いひらがなの文節は前の文節から離さない */
export function phrases(str) {
  parser ??= loadDefaultJapaneseParser();
  const out = parser
    .parse(str)
    .flatMap((ph) => ph.split(/(?<=[ ・])/))
    .filter(Boolean);
  for (let i = 1; i < out.length; i++) {
    const m = /^[・、。，．）」』：！？]+/.exec(out[i]);
    if (m) [out[i - 1], out[i]] = [out[i - 1] + m[0], out[i].slice(m[0].length)];
  }
  for (let i = out.length - 1; i > 0; i--) {
    if (!out[i] || /^[ぁ-ゖー]{1,2}[、。]?$/.test(out[i])) {
      out.splice(i - 1, 2, out[i - 1] + out[i]);
    }
  }
  // 開き括弧は次の文節へ
  for (let i = 0; i < out.length - 1; i++) {
    const m = /[（「『]+$/.exec(out[i]);
    if (m && m[0].length < out[i].length)
      [out[i], out[i + 1]] = [out[i].slice(0, -m[0].length), m[0] + out[i + 1]];
  }
  return out.filter(Boolean);
}

/** 文節の切れ目で、幅に収まるように折り返す。1 つの文節が幅を超えるときだけ字の単位で分ける */
export function wrap(str, size, maxWidth, opts = {}) {
  const fits = (x) => textWidth(x, size, opts) <= maxWidth;
  const lines = [];
  let line = "";
  for (const ph of phrases(str)) {
    if (!line || fits(line + ph)) {
      line += ph;
      continue;
    }
    lines.push(line.trimEnd());
    line = ph.trimStart();
  }
  if (line) lines.push(line.trimEnd());
  return lines.flatMap((l) => {
    if (fits(l)) return [l];
    const out = [];
    let cur = "";
    for (const ch of l) {
      if (cur && !fits(cur + ch)) [out[out.length], cur] = [cur, ""];
      cur += ch;
    }
    return cur ? [...out, cur] : out;
  });
}

// ---------------------------------------------------------------------------
// SVG
// ---------------------------------------------------------------------------

export const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const r = (n) => Math.round(n * 100) / 100;
export { r as round };

/** 文字。lines を渡すと行を重ねる */
export function text(
  x,
  y,
  str,
  { size = 14, weight = 400, color = "fg", mono = false, anchor, spacing, lh } = {},
) {
  const lines = Array.isArray(str) ? str : [str];
  const lead = lh ?? size * 1.55;
  const attrs = [
    `x="${r(x)}"`,
    `y="${r(y)}"`,
    `font-size="${size}"`,
    weight !== 400 ? `font-weight="${weight}"` : "",
    `class="${color}${mono ? " mono" : ""}"`,
    anchor ? `text-anchor="${anchor}"` : "",
    spacing ? `letter-spacing="${spacing}"` : "",
  ]
    .filter(Boolean)
    .join(" ");
  if (lines.length === 1) return `<text ${attrs}>${esc(lines[0])}</text>`;
  return `<text ${attrs}>${lines
    .map((l, i) => `<tspan x="${r(x)}" dy="${i === 0 ? 0 : r(lead)}">${esc(l)}</tspan>`)
    .join("")}</text>`;
}

export const rect = (x, y, w, h, cls = "box") =>
  `<rect x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" class="${cls}"/>`;
export const line = (x1, y1, x2, y2, cls = "ln") =>
  `<path d="M${r(x1)} ${r(y1)}L${r(x2)} ${r(y2)}" class="${cls}"/>`;

/** 矢印（線と、先の三角）。向きは端点から計算する */
export function arrow(x1, y1, x2, y2, cls = "ar") {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const s = 6;
  const p = (da) => `${r(x2 - s * Math.cos(a + da))} ${r(y2 - s * Math.sin(a + da))}`;
  return `<path d="M${r(x1)} ${r(y1)}L${r(x2 - 2 * Math.cos(a))} ${r(y2 - 2 * Math.sin(a))}" class="${cls}"/><path d="M${p(0.5)}L${r(x2)} ${r(y2)}L${p(-0.5)}z" class="ah"/>`;
}

/** 1 枚の SVG。背景は塗らない。動きは「視差効果を減らす」設定で止める */
export function svgDoc(w, h, body, theme, { label = "", css = "", fluid = false } = {}) {
  const c = THEMES[theme];
  // fluid：幅は表示する所（本文欄）に合わせる。中の位置は割合（%）と px で書き、文字は拡大しない
  const size = fluid
    ? `width="100%" height="${r(h)}"`
    : `width="${r(w)}" height="${r(h)}" viewBox="0 0 ${r(w)} ${r(h)}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" ${size}${
    label ? ` role="img" aria-label="${esc(label)}"` : ""
  }>
<style>
text { font-family: ${FONT_SANS}; }
.mono { font-family: ${FONT_MONO}; }
.fg { fill: ${c.fg}; } .muted { fill: ${c.muted}; } .bgc { fill: ${c.bg}; }
.box { fill: none; stroke: ${c.line}; stroke-width: 1; }
.box-strong { fill: none; stroke: ${c.fg}; stroke-width: 1; }
.box-faint { fill: ${c.faint}; stroke: ${c.line}; stroke-width: 1; }
.ln { fill: none; stroke: ${c.line}; stroke-width: 1; }
.ln-strong { fill: none; stroke: ${c.fg}; stroke-width: 1; }
.ln-dash { fill: none; stroke: ${c.muted}; stroke-width: 1; stroke-dasharray: 3 3; }
.ar { fill: none; stroke: ${c.fg}; stroke-width: 1.2; }
.ar-muted { fill: none; stroke: ${c.muted}; stroke-width: 1; stroke-dasharray: 3 3; }
.ah { fill: ${c.fg}; }
.ink { fill: ${c.fg}; } .paper { fill: ${c.bg}; stroke: ${c.fg}; stroke-width: 1.4; }
.inkln { fill: none; stroke: ${c.fg}; stroke-width: 1.6; stroke-linecap: square; }
.inkln-thin { fill: none; stroke: ${c.fg}; stroke-width: 1; }
.eyec { fill: ${c.bg}; } .eyeln { fill: none; stroke: ${c.bg}; stroke-width: 1.2; }
.codebg { fill: ${c.code}; } .stripe { fill: ${c.stripe}; }
.uline { fill: none; stroke: ${c.fg}; stroke-width: 1; }
.dot-open { fill: none; stroke: ${c.fg}; stroke-width: 1; }
.route { fill: none; stroke: ${c.fg}; stroke-width: 1.6; stroke-linejoin: round; }
text { white-space: pre; }
.s-ink { fill: ${c.ink}; } .s-sub { fill: ${c.sub}; } .s-surface { fill: ${c.surface}; }
.s-rule { fill: none; stroke: ${c.ink}; stroke-width: 2; }
.s-line { fill: none; stroke: ${c.ink}; stroke-width: 1; }
.s-frame { fill: none; stroke: ${c.ink}; stroke-width: 1.5; }
.s-hair { fill: none; stroke: ${c.hair}; stroke-width: 1; }
.s-dash { fill: none; stroke: ${c.sub}; stroke-width: 1; stroke-dasharray: 3 3; }
.s-paper { fill: ${c.bg}; stroke: ${c.ink}; stroke-width: 1.4; }
.s-bg { fill: ${c.bg}; }
.s-hairf { fill: ${c.hair}; }
${css}
@media (prefers-reduced-motion: reduce) { * { animation: none !important; } }
</style>
${body}
</svg>
`;
}

// ---------------------------------------------------------------------------
// キャラクター（サイトの Buddy と同じ形。体は正方形・四分円の角・棒で組む）
// 局所座標：体の中心 x=12、足の裏 y=28。
// ---------------------------------------------------------------------------

/** 持ち物（サイトの Buddy.astro と同じ形） */
export const ITEMS = {
  box: `<rect x="5" y="-1.6" width="14" height="9.6" class="paper"/><path d="M12 -1.6V8" class="inkln-thin"/>`,
  flag: `<rect x="20" y="15" width="2.6" height="2" class="ink"/><rect x="22" y="-10" width="1.8" height="27" class="ink"/><g class="flag-cloth"><path d="M23.8 -10H31l-2.6 3.4L31 -3.2h-7.2z" class="ink"/></g>`,
  paper: `<rect x="20" y="15" width="2.6" height="2" class="ink"/><g class="paper-sheet"><rect x="22.2" y="4" width="9" height="12" class="paper"/><path d="M24.2 7.6h5M24.2 10.2h5M24.2 12.8h3.2" class="inkln-thin"/></g>`,
  clock: `<circle cx="12" cy="1.6" r="6" class="paper"/><path d="M12 1.6V-2.2" class="inkln-thin clock-hand"/><path d="M12 1.6h2.8" class="inkln-thin"/>`,
  cup: `<path d="M6.4 -3.6h11.2v3.4a5.6 5.6 0 0 1 -11.2 0z" class="ink"/><rect x="11" y="1.8" width="2" height="3.4" class="ink"/><rect x="8.4" y="5.2" width="7.2" height="2.8" class="ink"/>`,
  question: `<g transform="translate(13 7) scale(.8)"><path d="M8.6 -4.2a3.4 3.4 0 1 1 4.6 3.2c-0.8 0.3 -1.2 0.9 -1.2 1.8V2.4M12 4.6v1.6" class="inkln"/></g>`,
  glasses: `<circle cx="9.5" cy="15.1" r="3.1" class="glass"/><circle cx="14.5" cy="15.1" r="3.1" class="glass"/>`,
};

/**
 * キャラクターの局所の図形。
 * - 足：立ち（.legs-stand）と歩き（.legs-walk、左右が交互に上がる）を重ね、不透明度で切り替える
 * - 目：ふつう（.eye-open、瞬きする）とにっこり（.eye-happy）
 * - 持ち物：items の名前ごとに .item-名前 で包む
 */
export function buddyShape(id, { items = [], happy = false } = {}) {
  const it = (name) =>
    name === "glasses" ? "" : `<g class="${id}-item-${name}">${ITEMS[name]}</g>`;
  return `<g class="${id}-body">
${items.map(it).join("")}
<path d="M4 24V12a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v12z" class="ink"/>
<g class="${id}-legs-stand"><rect x="6" y="24" width="3.2" height="4" class="ink"/><rect x="14.8" y="24" width="3.2" height="4" class="ink"/></g>
<g class="${id}-legs-walk" opacity="0"><rect x="6" y="24" width="3.2" height="4" class="ink ${id}-leg-a"/><rect x="14.8" y="24" width="3.2" height="4" class="ink ${id}-leg-b"/></g>
<g class="${id}-eye-open"${happy ? ' opacity="0"' : ""}><g class="${id}-blink"><rect x="8.2" y="13" width="2.6" height="4.2" class="eyec"/><rect x="13.2" y="13" width="2.6" height="4.2" class="eyec"/></g></g>
<g class="${id}-eye-happy"${happy ? "" : ' opacity="0"'}><path d="M8 16.4l1.5-2.4 1.5 2.4M13 16.4l1.5-2.4 1.5 2.4" class="eyeln"/></g>
${items.includes("glasses") ? `<g class="${id}-item-glasses">${ITEMS.glasses}</g>` : ""}
</g>`;
}

/** 歩きの足・瞬き・眼鏡の線など、キャラクターごとの決まった CSS */
export function buddyCss(id, theme, { blinkDelay = 0 } = {}) {
  const c = THEMES[theme];
  return `
.${id}-leg-a { animation: ${id}-step .32s steps(1) infinite; }
.${id}-leg-b { animation: ${id}-step .32s steps(1) infinite; animation-delay: -.16s; }
@keyframes ${id}-step { 0% { transform: translateY(0); } 50% { transform: translateY(-1.6px); } }
.${id}-blink { animation: ${id}-blink 4.6s infinite; animation-delay: ${blinkDelay}s; transform-origin: 12px 15px; }
@keyframes ${id}-blink { 0%, 95%, 100% { transform: scaleY(1); } 97% { transform: scaleY(.15); } }
.${id}-item-glasses .glass { fill: none; stroke: ${c.fg}; stroke-width: 1.3; }
`;
}

// ---------------------------------------------------------------------------
// 動きの時間割。区間（歩く・跳ぶ・落ちる・待つ）を並べ、細かく区切った時刻の位置から CSS の keyframes を作る
// ---------------------------------------------------------------------------

/**
 * @param {{x:number,y:number}} start 足の位置
 * @param {Array<object>} segs 区間。{ walk:[x,y], dur } / { jump:[x,y], h, dur } / { fall:[x,y], dur } / { wait: dur } / { at: [x,y] }（瞬時に置く）
 *   どの区間にも face（1 右向き / -1 左向き）、tag（ほかの keyframes の目印）を付けられる
 * @param {number} T 1 周の秒数（区間の合計より長ければ、残りは最後の位置で待つ）
 */
export function plan(start, segs, T) {
  let t = 0;
  let pos = { ...start };
  let face = 1;
  const parts = [];
  const tags = {};
  for (const s of segs) {
    const from = { ...pos };
    if (s.face) face = s.face;
    let dur = s.dur ?? 0;
    let to = from;
    let kind = "wait";
    if (s.walk) [to, kind] = [{ x: s.walk[0], y: s.walk[1] }, "walk"];
    else if (s.jump) [to, kind] = [{ x: s.jump[0], y: s.jump[1] }, "jump"];
    else if (s.fall) [to, kind] = [{ x: s.fall[0], y: s.fall[1] }, "fall"];
    else if (s.at) [to, kind, dur] = [{ x: s.at[0], y: s.at[1] }, "at", 0];
    else dur = s.wait ?? dur;
    if (kind === "walk" || kind === "jump" || kind === "fall")
      if (!s.face && to.x !== from.x) face = to.x > from.x ? 1 : -1;
    parts.push({ kind, t0: t, t1: t + dur, from, to, h: s.h ?? 10, face });
    if (s.tag) tags[s.tag] = t;
    t += dur;
    pos = to;
  }
  return { parts, T: Math.max(T, t), tags, end: t };
}

const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);

/** 時刻 t の足の位置・向き・伸び縮み */
export function sample(p, t) {
  let cur = p.parts[0];
  for (const part of p.parts) if (part.t0 <= t) cur = part;
  const { kind, t0, t1, from, to, h, face } = cur;
  const u = t1 > t0 ? Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) : 1;
  let x = to.x;
  let y = to.y;
  let sy = 1;
  if (kind === "walk") {
    x = from.x + (to.x - from.x) * u;
    y = from.y + (to.y - from.y) * u;
  } else if (kind === "jump") {
    // 放物線。最高点は高い方の端からさらに h 上
    const top = Math.min(from.y, to.y) - h;
    // 2 つの放物線をつなぐ（上り u<k、下り u>=k）。k は上りと下りの高さの比から
    const up = from.y - top;
    const down = to.y - top;
    const k = Math.sqrt(up) / (Math.sqrt(up) + Math.sqrt(down));
    x = from.x + (to.x - from.x) * u;
    y = u < k ? from.y - up * (1 - ((k - u) / k) ** 2) : top + down * ((u - k) / (1 - k)) ** 2;
    if (u < 0.12) sy = 1.08;
    else if (u > 0.92) sy = 0.9;
  } else if (kind === "fall") {
    x = from.x + (to.x - from.x) * u;
    y = from.y + (to.y - from.y) * u * u;
  } else if (kind === "wait" || kind === "at") {
    x = kind === "at" ? to.x : from.x;
    y = kind === "at" ? to.y : from.y;
  }
  return { x, y, face, sy, kind };
}

const pct = (t, T) => `${r((t / T) * 100)}%`;

/**
 * 位置の keyframes（外側の g：移動）と、向き・伸び縮みの keyframes（内側の g）を作る。
 * scale はキャラクターの大きさ（局所座標の 1 が何 px か）。
 */
export function motionCss(id, p, { scale = 1, step = 0.05 } = {}) {
  const T = p.T;
  const pos = [];
  const pose = [];
  const legs = [];
  let prevKind = null;
  for (let t = 0; t <= T + 1e-9; t += step) {
    const s = sample(p, Math.min(t, T));
    pos.push(
      `${pct(t, T)} { transform: translate(${r(s.x - 12 * scale)}px, ${r(s.y - 28 * scale)}px) scale(${scale}); }`,
    );
    pose.push(
      `${pct(t, T)} { transform: translate(12px, 28px) scale(${s.face}, ${s.sy}) translate(-12px, -28px); }`,
    );
    const walking = s.kind === "walk" ? 1 : 0;
    if (s.kind !== prevKind) legs.push([t, walking]);
    prevKind = s.kind;
  }
  const legKf = (on) =>
    legs.map(([t, w], i) => {
      const v = on ? w : 1 - w;
      const before =
        i === 0
          ? ""
          : `${pct(Math.max(0, t - 0.001), T)} { opacity: ${on ? legs[i - 1][1] : 1 - legs[i - 1][1]}; } `;
      return `${before}${pct(t, T)} { opacity: ${v}; }`;
    });
  return `
.${id}-move { animation: ${id}-move ${r(T)}s linear infinite; }
.${id}-pose { animation: ${id}-pose ${r(T)}s linear infinite; }
.${id}-legs-walk { animation: ${id}-lw ${r(T)}s linear infinite; }
.${id}-legs-stand { animation: ${id}-ls ${r(T)}s linear infinite; }
@keyframes ${id}-move { ${pos.join(" ")} }
@keyframes ${id}-pose { ${pose.join(" ")} }
@keyframes ${id}-lw { ${legKf(true).join(" ")} 100% { opacity: ${legs.at(-1)[1]}; } }
@keyframes ${id}-ls { ${legKf(false).join(" ")} 100% { opacity: ${1 - legs.at(-1)[1]}; } }
`;
}

/**
 * 時刻ごとに切り替わる値（不透明度など）の keyframes。changes は [[秒, 値], ...]（最初は 0 秒）。
 * fade を渡すと、その秒数で滑らかに切り替える
 */
export function switchCss(cls, prop, changes, T, { fade = 0, extra = "" } = {}) {
  const name = `${cls}-${prop.replace(/[^a-z]/g, "")}`;
  const kf = [];
  changes.forEach(([t, v], i) => {
    if (i > 0)
      kf.push(`${pct(Math.max(0, t - (fade || 0.001)), T)} { ${prop}: ${changes[i - 1][1]}; }`);
    kf.push(`${pct(t, T)} { ${prop}: ${v}; }`);
  });
  kf.push(`100% { ${prop}: ${changes.at(-1)[1]}; }`);
  // 動きを止めた（動きを減らす設定の）ときは、最初の値のまま
  return `.${cls} { ${prop}: ${changes[0][1]}; animation: ${name} ${r(T)}s linear infinite; ${extra} }
@keyframes ${name} { ${kf.join(" ")} }
`;
}

/** キャラクター 1 体を置く（外側：移動、内側：向き）。static を渡すと動かない姿 */
export function placeBuddy(id, shapeOpts, { x, y, scale = 1, face = 1 } = {}) {
  return `<g class="${id}-move" transform="translate(${r(x - 12 * scale)} ${r(y - 28 * scale)}) scale(${scale})"><g class="${id}-pose"${
    face === -1 ? ' transform="translate(24 0) scale(-1 1)"' : ""
  }>${buddyShape(id, shapeOpts)}</g></g>`;
}

// ---------------------------------------------------------------------------
// README の <picture> の組み立て
// ---------------------------------------------------------------------------

/** 画面の幅の区間 [[a, b], ...]（両端を含む px）を media の式にする */
function mediaOf(ranges) {
  return ranges
    .map(([a, b]) =>
      a === 0
        ? `(max-width: ${b}px)`
        : b >= MAX_SCREEN
          ? `(min-width: ${a}px)`
          : `(min-width: ${a}px) and (max-width: ${b}px)`,
    )
    .join(", ");
}
const MAX_SCREEN = 99999;

/** 版の組（同じ図になる版をまとめたもの）が受け持つ画面の幅の区間 */
export function screenRanges(tierKeys) {
  const out = [];
  for (let s = 0; s <= 2000; s++) {
    const mine = tierKeys.includes(tierForColumn(columnWidth(s)).key);
    const last = out.at(-1);
    if (mine && last && last[1] === s - 1) last[1] = s;
    else if (mine) out.push([s, s]);
  }
  const last = out.at(-1);
  if (last && last[1] === 2000) last[1] = MAX_SCREEN;
  return out;
}

/** 区間の補集合 */
function complement(ranges) {
  const out = [];
  let from = 0;
  for (const [a, b] of ranges) {
    if (a > from) out.push([from, a - 1]);
    from = b + 1;
  }
  if (from <= MAX_SCREEN) out.push([from, MAX_SCREEN]);
  return out;
}

/**
 * 図 1 つを、版の組ごとの <picture> に分けて隙間なく並べる。
 * 1 つの <source> に幅とテーマの条件を一緒に書かない（GitHub は外観を固定した利用者に、
 * テーマの条件を含む <source> の media を丸ごと書き換えるため。kz_2613 で確認）。
 * 等倍で表示し、align="absbottom" で行の下端にそろえる（段落の中の画像の下にできる隙間を消す）。
 * @param {string} base 例 "docs/readme/pages"
 * @param {string} alt 最初の <picture> にだけ付ける代替テキスト
 * @param {{suffix:string, tiers:string[]}[]} groups 版の組。1 つだけなら画面の幅で切り替えない
 */
export function pictureMarkup(base, alt, groups, { ext = "svg", align = "absbottom", width } = {}) {
  const hide = base.replace(/[^/]+$/, "hide.svg");
  const a = (align ? ` align="${align}"` : "") + (width ? ` width="${width}"` : "");
  return groups
    .map((g, i) => {
      const altAttr = ` alt="${i === 0 ? esc(alt).replace(/"/g, "&quot;") : ""}"`;
      const media = groups.length > 1 ? mediaOf(complement(screenRanges(g.tiers))) : "";
      const hideSrc = media
        ? `<source media="${media}" srcset="${hide}" width="0" height="0">`
        : "";
      // 本文欄に合わせて伸びる図：幅 100%、高さは版ごとの px
      const size = g.fluid ? ` width="100%" height="${g.h}"` : "";
      return `<picture>${hideSrc}<source media="(prefers-color-scheme: dark)" srcset="${base}${g.suffix}-dark.${ext}"><img src="${base}${g.suffix}-light.${ext}"${a}${size}${altAttr}></picture>`;
    })
    .join("");
}

/** 版の組の、画面の幅の区間を media にしたもの（録画などで使う） */
export const mediaForTiers = (tiers) => mediaOf(screenRanges(tiers));
export const hideMediaForTiers = (tiers) => mediaOf(complement(screenRanges(tiers)));
