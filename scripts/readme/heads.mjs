/**
 * 見出しの図版。作品名の見出し（h1）と、節の見出し（h2）。
 * GitHub の見出しと同じ書体・大きさ・太さで描き、ふつうの見出しに見せる。
 * キャラクターはサイトと同じく、見出しの文字の上端を足場にして歩く。
 */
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

/**
 * 欧文の字幅と上端（em）。GitHub の見出しの書体（Segoe UI・SF の太さ 600）のおおよその値。
 * 端末ごとの字幅の差は、語の幅を textLength で固定して吸収する
 */
const LATIN = {
  k: { w: 0.55, top: 0.74 },
  u: { w: 0.59, top: 0.52 },
  m: { w: 0.89, top: 0.52 },
  e: { w: 0.55, top: 0.53 },
};

/**
 * 1 行の見出しの字を並べる。和文は 1 字 1em、欧文は LATIN の字幅、空白は欧文の空白の幅。
 * 返す glyphs は { ch, x, w, top }（top は足場の y）、runs は欧文の語（{ text, x, w }。まとめて描く）
 */
function setLine(str, size, x0, baseline) {
  const glyphs = [];
  const runs = [];
  let x = x0;
  for (const ch of str) {
    const lat = LATIN[ch];
    const w = ch === " " ? size * 0.28 : lat ? size * lat.w : size;
    if (lat) {
      const last = runs.at(-1);
      if (last && Math.abs(last.x + last.w - x) < 0.01)
        [last.text, last.w] = [last.text + ch, last.w + w];
      else runs.push({ text: ch, x, w });
    }
    if (ch !== " ")
      glyphs.push({ ch, x, w, latin: !!lat, top: baseline - (lat ? lat.top : topEm(ch)) * size });
    x += w;
  }
  return { glyphs, runs, width: x - x0 };
}

const glyphText = (g, size, baseline, color = "fg") =>
  `<text x="${r(g.x)}" y="${r(baseline)}" font-size="${size}" font-weight="600" class="${color}">${esc(g.ch)}</text>`;

/** 1 行を描く。和文は 1 字ずつ、欧文の語は幅を固定してまとめて描く */
const lineText = (L, size, baseline, color = "fg") =>
  L.glyphs
    .filter((g) => !g.latin)
    .map((g) => glyphText(g, size, baseline, color))
    .join("") +
  L.runs
    .map(
      (run) =>
        `<text x="${r(run.x)}" y="${r(baseline)}" font-size="${size}" font-weight="600" class="${color}" textLength="${r(run.w)}" lengthAdjust="spacing">${esc(run.text)}</text>`,
    )
    .join("");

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
  const narrow = tier === "narrow";
  const lines = narrow ? ["kume", "のポートフォリオ"] : [TITLE];
  const quoteLines = narrow ? ["見た目はスマートに、", "体験は遊び心豊かに。"] : [QUOTE];
  const qH = quoteLines.length * 24;
  const top = qH + 24;
  const H = top + lines.length * 40;
  const W = narrow ? 260 : 380;
  const id = "t";
  const s = 0.8;

  const set = lines.map((l, i) => setLine(l, 32, 0, top + i * 40 + 32));
  let body = `<rect x="0" y="0" width="4" height="${qH}" fill="${c.quoteBar}"/>`;
  body += quoteLines
    .map((q, i) => `<text x="20" y="${17 + i * 24}" font-size="16" class="muted">${esc(q)}</text>`)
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
 * 節の見出し。GitHub の h2（24px・太さ 600・行の高さ 30px）と同じ見た目で、上にキャラクターの空間をとる。
 * <h2> の中に align="absbottom" で置くので、ベースラインは下端から 6px。どの画面の幅でも原寸で置く。
 * scene はキャラクターの小さな劇（持ち物とふるまい）。
 */
export const HEADS = [
  { key: "ideas", title: "大切にしたこと", scene: "glasses", at: 2 },
  { key: "pages", title: "ページ構成", scene: "box", at: 0 },
  { key: "character", title: "キャラクター", scene: "walk", at: 0 },
  { key: "stack", title: "技術構成", scene: "paper", at: 1 },
  { key: "quality", title: "品質の確かめ方", scene: "clock", at: 3 },
  { key: "workflow", title: "開発の進め方", scene: "flag", at: 2 },
];

export function heading(h, theme) {
  const size = 24;
  const H = 58;
  const baseline = H - 6;
  const id = `h${h.key.slice(0, 3)}`;
  const s = 0.72;
  const L = setLine(h.title, size, 0, baseline);
  const g = L.glyphs;
  const W = Math.ceil(L.width + 48);
  let body = g.map((x) => glyphText(x, size, baseline)).join("");
  const cx = (k) => g[k].x + g[k].w / 2;
  const T = 14;
  let css = buddyCss(id, theme, { blinkDelay: -1.3 });
  let items = [];
  let p;
  const home = g[h.at];

  if (h.scene === "walk") {
    // 見出しの字の上を歩き、段差（小さい字・長音）を跳んで越え、戻る。足場の線が一瞬見える
    const end = g.length - 1;
    const segs = [
      { at: [cx(0), g[0].top] },
      { wait: 3.2 },
      { wait: 0.8, tag: "lines-on" },
      ...walkAcross(g, { to: end }),
      { wait: 1.2, face: -1 },
      ...walkAcross(g, { from: end, to: 0 }),
      { wait: 0.1, face: 1, tag: "lines-off" },
    ];
    p = plan({ x: cx(0), y: g[0].top }, segs, T);
    // 足場の線（サイトの経路探索の表示と同じ、上端の点線と端の小さな四角）
    const lines = g
      .map(
        (x) =>
          `<path d="M${r(x.x + 3)} ${r(x.top)}H${r(x.x + x.w - 3)}" class="ln-dash"/><rect x="${r(x.x + x.w - 4.5)}" y="${r(x.top - 1.5)}" width="3" height="3" class="box-strong"/>`,
      )
      .join("");
    body += `<g class="${id}-lines">${lines}</g>`;
    css += switchCss(
      `${id}-lines`,
      "opacity",
      [
        [0, 0],
        [p.tags["lines-on"], 1],
        [p.tags["lines-off"], 0],
      ],
      p.T,
      { fade: 0.4 },
    );
  } else if (h.scene === "box") {
    // 箱を頭に載せて、見出しの端から端まで運び、戻る
    items = ["box"];
    const end = g.length - 1;
    p = plan(
      { x: cx(0), y: g[0].top },
      [
        { wait: 4 },
        ...walkAcross(g, { to: end, speed: 40 }),
        { wait: 1.4, face: -1 },
        { walk: [cx(0), g[0].top], dur: (cx(end) - cx(0)) / 40 },
        { wait: 0.1, face: 1 },
      ],
      T,
    );
  } else {
    // その場で持ち物を使う（眼鏡をかける・紙をめくる・時計の針が回る・旗がはためく）
    items = [h.scene];
    p = plan({ x: cx(h.at), y: home.top }, [{ wait: T }], T);
    if (h.scene === "glasses") {
      css += switchCss(
        `${id}-item-glasses`,
        "opacity",
        [
          [0, 0],
          [4, 1],
          [10, 0],
        ],
        T,
        { fade: 0.2 },
      );
      css += switchCss(
        `${id}-eye-happy`,
        "opacity",
        [
          [0, 0],
          [4.3, 1],
          [5.6, 0],
        ],
        T,
      );
      css += switchCss(
        `${id}-eye-open`,
        "opacity",
        [
          [0, 1],
          [4.3, 0],
          [5.6, 1],
        ],
        T,
      );
    } else if (h.scene === "paper") {
      css += `.${id}-item-paper .paper-sheet { transform-box: fill-box; transform-origin: center; animation: ${id}-flip ${T}s infinite; }
@keyframes ${id}-flip { 0%, 30% { transform: scaleX(1); } 33% { transform: scaleX(-1); } 60% { transform: scaleX(-1); } 63%, 100% { transform: scaleX(1); } }`;
    } else if (h.scene === "clock") {
      css += `.${id}-item-clock .clock-hand { transform-box: view-box; transform-origin: 12px 1.6px; animation: ${id}-hand ${T}s linear infinite; }
@keyframes ${id}-hand { 0%, 25% { transform: rotate(0deg); } 50% { transform: rotate(360deg); } 100% { transform: rotate(360deg); } }`;
      css += switchCss(
        `${id}-eye-happy`,
        "opacity",
        [
          [0, 0],
          [7.2, 1],
          [8.8, 0],
        ],
        T,
      );
      css += switchCss(
        `${id}-eye-open`,
        "opacity",
        [
          [0, 1],
          [7.2, 0],
          [8.8, 1],
        ],
        T,
      );
    } else if (h.scene === "flag") {
      css += `.${id}-item-flag .flag-cloth { transform-box: view-box; transform-origin: 23.8px 0; animation: ${id}-wave ${T}s infinite; }
@keyframes ${id}-wave { 0%, 28% { transform: scaleX(1); } 31%, 36% { transform: scaleX(-1); } 39%, 44% { transform: scaleX(1); } 47%, 52% { transform: scaleX(-1); } 55%, 100% { transform: scaleX(1); } }`;
    }
  }
  css += motionCss(id, p, { scale: s });
  const start = p.parts[0].to;
  body += placeBuddy(id, { items }, { x: start.x, y: start.y, scale: s });
  return { w: W, h: H, svg: svgDoc(W, H, body, theme, { label: h.title, css }) };
}
