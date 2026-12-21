/**
 * 相棒（components/Companion.astro）の振る舞い。装飾なので、動かなくても情報は欠けない。
 *
 * - 足場：ページの文字の行（字形の上端）・画像・図の部品・枠線・背景のある箱・見出しの線。
 *   上に文字などが重なる場所では立ち止まらない（重なったら急いで退く）
 * - 目指す点：足場の区間の端（見出しなら最後の字の上）。中途半端な所では立ち止まらない
 * - スクロールについてくる：画面の上下の端に近づくと、画面の中ほどの目指す点へ移る。
 *   経路は「歩く」「端から小さく跳び降りる」「跳ぶ」の組み合わせを最短時間で探す。
 *   急ぐとき・遠いときは放物線で跳ぶ（上へは跳び板で）。真上・真下へのまっすぐな移動は避ける
 * - 画面の外に置いていかれたら：画面の上（ヘッダーの裏）か下から、放物線を描いて跳び込んでくる
 * - 落ちた高さに応じて着地が変わる（つぶれ・砂ぼこり・目を回す）。弾み（オーバーシュート）は使わない
 * - 持ち物はページの中に置いてある。通りかかると拾い、持っていた物をそこに置いていく
 * - 掴んで運べる（押したまま動かす）。放すと落ち、目指す点へ戻る。押すだけなら跳ねて反応する
 * - 場所ごとに、見方・使い方を一言で補う（src/data/companion.ts）
 * - ページを移るとき：相棒だけがその場に残り（View Transitions の buddy）、新しいページの目指す点へ跳び降りる
 * - 表情（目の形・口・気持ちの印）と、落ち着いているときの小さな動き。しばらく何もしないと眠る
 * - 入口（/）：ロゴの上に跳び込み、部品を跳び移る。押されると反応する
 * 動きを減らす設定では動かさない（相棒は出さず、見出しの静止版が見える）。
 */

const STORE = "kume-buddy";
/** 経路探索の可視化を表示している（閲覧者ごと） */
const VIZ_STORE = "kume-buddy-viz";
/** 重力（px/s²） */
const G = 3000;
const EASE_TURN = "cubic-bezier(0.7, 0, 0.18, 1)";
const EASE_IO = "cubic-bezier(0.65, 0, 0.35, 1)";
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
/** 目が動ける範囲（SVG の単位） */
const LOOK = 1.3;
/** 持ち替えたあと、次の物を拾いに行くまでに画面が動く距離（画面の高さに対する割合） */
const SWAP_SPACING = 0.35;

interface Surface {
  x1: number;
  x2: number;
  y: number;
  /** 立ち止まれる区間（上に物が重ならない） */
  free: [number, number][];
  made?: Bar;
  /** ページのいちばん下（目指す点にはしない） */
  floor?: boolean;
}
interface Box {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}
/** 自分で作った足場（リフト・棒） */
interface Bar {
  el: HTMLElement;
  x: number;
  y: number;
  w: number;
}
type Edge =
  | { kind: "walk"; x: number; to: number }
  | { kind: "drop"; edgeX: number; dir: 1 | -1; to: number }
  | { kind: "jump"; fromX: number; x: number; to: number };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const frame = () => new Promise<number>((r) => requestAnimationFrame(r));
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
/** アニメーションの終わりを待つ（途中で取り消されても止まらない） */
const done = (a: Animation) =>
  a.finished.then(
    () => undefined,
    () => undefined,
  );
const pickOne = <T>(list: T[] | undefined) =>
  list && list.length ? list[Math.floor(Math.random() * list.length)] : undefined;

/* =========================================================================
 * 足場を測る
 * ========================================================================= */

const SKIP =
  ".site-header, .skip-link, [data-companion], [data-buddy], .buddy-viz, .buddy-viz-hud, .buddy-dust, .buddy-bar, .buddy-spring, .buddy-loot, [data-fx], [hidden], dialog:not([open])";
const REPLACED = new Set(["IMG", "VIDEO", "CANVAS", "IFRAME"]);
const SHAPES = "path, rect, circle, ellipse, polygon, polyline, line";

/** 1 字ずつ足場を測る文字の大きさ（px）。ページの題名などの大きな見出しだけ */
const BIG_TEXT = 40;
const ctx = document.createElement("canvas").getContext("2d");
const fontOf = new WeakMap<Element, string>();
const ratioCache = new Map<string, number>();

/** 行の箱の上端から、字形の上端までの割合（キャンバスで字形の高さを測る） */
function glyphRatio(el: Element, text: string) {
  if (!ctx) return 0.15;
  let font = fontOf.get(el);
  if (font === undefined) {
    const cs = getComputedStyle(el);
    font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    fontOf.set(el, font);
  }
  const sample = text.trim().slice(0, 80);
  const key = `${font}|${sample}`;
  let r = ratioCache.get(key);
  if (r === undefined) {
    ctx.font = font;
    const m = ctx.measureText(sample);
    const fa = m.fontBoundingBoxAscent;
    const fd = m.fontBoundingBoxDescent;
    r = fa + fd > 0 ? clamp((fa - m.actualBoundingBoxAscent) / (fa + fd), 0, 0.6) : 0.15;
    if (ratioCache.size > 3000) ratioCache.clear();
    ratioCache.set(key, r);
  }
  return r;
}

interface Flags {
  bg: boolean;
  bt: number;
  bb: number;
  bottom: boolean;
}
/** 要素ごとの判定の控え。幅で変わる指定（狭い画面だけの線や隠し方）があるので、大きさが変わったら捨てる */
let flagsOf = new WeakMap<Element, Flags>();
let clippedOf = new WeakMap<Element, boolean>();
addEventListener("resize", () => {
  flagsOf = new WeakMap();
  clippedOf = new WeakMap();
});
const visible = (c: string) =>
  c !== "transparent" && !/rgba\([^)]*,\s*0\)$/.test(c) && !/\/\s*0\)$/.test(c);

function flags(el: HTMLElement): Flags {
  let f = flagsOf.get(el);
  if (f) return f;
  const cs = getComputedStyle(el);
  const bodyBg = getComputedStyle(document.body).backgroundColor;
  const width = (w: string, s: string, c: string) =>
    s !== "none" && s !== "hidden" && visible(c) ? parseFloat(w) || 0 : 0;
  f = {
    bg:
      (visible(cs.backgroundColor) && cs.backgroundColor !== bodyBg) ||
      (cs.backgroundImage !== "none" && !thinBackground(cs.backgroundSize)),
    bt: width(cs.borderTopWidth, cs.borderTopStyle, cs.borderTopColor),
    bb: width(cs.borderBottomWidth, cs.borderBottomStyle, cs.borderBottomColor),
    bottom: el.dataset.perch === "bottom",
  };
  flagsOf.set(el, f);
  return f;
}

/**
 * 背景の画像が線ほどの細さか（リンクの下線は幅 0 の背景で、ポインターが乗ると伸びる）。
 * 箱いっぱいの背景ではないので、箱の上端を足場にしない
 */
function thinBackground(size: string) {
  return size
    .split(",")[0]!
    .trim()
    .split(/\s+/)
    .some((v) => /^-?[\d.]+(px|%)$/.test(v) && parseFloat(v) < (v.endsWith("%") ? 1 : 4));
}

/**
 * 相棒自身の部品と、画面に描かれていない要素は足場にしない（#382）。
 * 見えないのに箱だけ返す要素が、何もない所に足場を作っていた
 */
function hiddenEl(el: Element) {
  return !!el.closest(SKIP) || !rendered(el) || clipped(el);
}

/**
 * 描かれている要素か。閉じた <details> の中身（開いたときの位置の箱を返す）、display: none・
 * visibility: hidden の中、透明（ポインターが乗ると現れる矢印など）を除く
 */
function rendered(el: Element) {
  return typeof el.checkVisibility === "function"
    ? el.checkVisibility({ visibilityProperty: true, opacityProperty: true })
    : true;
}

/** 読み上げ専用に切り抜いた箱（clip: rect(0 0 0 0)）の中か。中身は箱からはみ出した位置を返す */
function clipped(el: Element | null): boolean {
  if (!el || el === document.body) return false;
  let v = clippedOf.get(el);
  if (v === undefined) {
    const cs = getComputedStyle(el);
    v =
      cs.clip === "rect(0px, 0px, 0px, 0px)" ||
      cs.clipPath.startsWith("inset(50%") ||
      clipped(el.parentElement);
    clippedOf.set(el, v);
  }
  return v;
}

interface World {
  surfaces: Surface[];
  obstacles: Box[];
  y1: number;
  y2: number;
}

/** 文書の縦の範囲 [y1, y2]（文書座標）にある足場と、立ち止まりを妨げる物を集める */
function measure(y1: number, y2: number, bars: Bar[], headroom: number, minFree: number): World {
  const sx = scrollX;
  const sy = scrollY;
  const vy1 = y1 - sy;
  const vy2 = y2 - sy;
  const surfaces: Surface[] = [];
  const obstacles: Box[] = [];
  const inRange = (top: number, bottom: number) => bottom >= vy1 && top <= vy2;
  const surface = (l: number, r: number, t: number) => {
    if (r - l >= 6) surfaces.push({ x1: l + sx, x2: r + sx, y: t + sy, free: [] });
  };
  const obstacle = (l: number, r: number, t: number, b: number) =>
    obstacles.push({ x1: l + sx, x2: r + sx, y1: t + sy, y2: b + sy });

  // 要素：画像・図・枠線・背景のある箱・見出しの線
  const svgs: SVGSVGElement[] = [];
  for (const el of document.body.querySelectorAll<Element>("*")) {
    if (el instanceof SVGSVGElement) {
      if (!el.ownerSVGElement) svgs.push(el);
      continue;
    }
    if (!(el instanceof HTMLElement)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 1 || !inRange(r.top, r.bottom)) continue;
    if (hiddenEl(el)) continue;
    if (REPLACED.has(el.tagName)) {
      surface(r.left, r.right, r.top);
      obstacle(r.left, r.right, r.top, r.bottom);
      continue;
    }
    const f = flags(el);
    if (f.bg) {
      surface(r.left, r.right, r.top);
      obstacle(r.left, r.right, r.top, r.bottom);
    } else if (f.bt) {
      surface(r.left, r.right, r.top);
      // 線も、すぐ下で立ち止まるのを妨げる（ボタンの枠の中の文字の上などに立たない）
      obstacle(r.left, r.right, r.top, r.top + f.bt);
    }
    if (f.bb) {
      surface(r.left, r.right, r.bottom - f.bb);
      obstacle(r.left, r.right, r.bottom - f.bb, r.bottom);
    }
    if (f.bottom) {
      surface(r.left, r.right, r.bottom - 1);
      obstacle(r.left, r.right, r.bottom - 1, r.bottom);
    }
  }

  // 図（SVG）：部品ごとに足場にする（ロゴの文字の上、眼鏡のつる、トロフィーの縁など）
  for (const svg of svgs) {
    const r = svg.getBoundingClientRect();
    if (r.width < 2 || !inRange(r.top, r.bottom) || hiddenEl(svg)) continue;
    const shapes = svg.querySelectorAll<SVGGraphicsElement>(SHAPES);
    if (shapes.length === 0 || shapes.length > 120 || r.width < 14) {
      surface(r.left, r.right, r.top);
      obstacle(r.left, r.right, r.top, r.bottom);
      continue;
    }
    for (const s of shapes) {
      if (s.closest("defs, clipPath, mask, symbol")) continue;
      let bb: DOMRect;
      try {
        bb = s.getBBox();
      } catch {
        continue;
      }
      const m = s.getScreenCTM();
      if (!m || bb.width + bb.height === 0) continue;
      const xs: number[] = [];
      const ys: number[] = [];
      for (const [px, py] of [
        [bb.x, bb.y],
        [bb.x + bb.width, bb.y],
        [bb.x, bb.y + bb.height],
        [bb.x + bb.width, bb.y + bb.height],
      ] as const) {
        xs.push(m.a * px + m.c * py + m.e);
        ys.push(m.b * px + m.d * py + m.f);
      }
      const l = Math.min(...xs);
      const rr = Math.max(...xs);
      const t = Math.min(...ys);
      const b = Math.max(...ys);
      if (rr - l < 2 || b - t < 0.5) continue;
      surface(l, rr, t);
      obstacle(l, rr, t, b);
    }
  }

  // 文字：行ごとに、字形の上端を足場にする
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let lastParent: Element | null = null;
  let parentOk = false;
  let bigText = false;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.nodeValue;
    if (!text || !text.trim()) continue;
    const p = n.parentElement;
    if (!p) continue;
    if (p !== lastParent) {
      lastParent = p;
      const pr = p.getBoundingClientRect();
      // 読み上げ専用の文字（1px の箱）は足場にしない
      parentOk = pr.width > 1.5 && pr.height > 1.5 && inRange(pr.top, pr.bottom) && !hiddenEl(p);
      bigText = parentOk && parseFloat(getComputedStyle(p).fontSize) >= BIG_TEXT;
    }
    if (!parentOk) continue;
    // 大きな見出し（ページの題名など）は 1 字ずつ字形の上端を測る。行でいちばん高い字に
    // そろえると、小文字（x の高さ）の上で浮いて見えるため（#298）
    if (bigText) {
      let seg: { l: number; r: number; t: number; b: number } | null = null;
      const flushSeg = () => {
        if (!seg) return;
        surface(seg.l, seg.r, seg.t);
        obstacle(seg.l, seg.r, seg.t, seg.b);
        seg = null;
      };
      for (let i = 0; i < text.length; i++) {
        const ch = text[i]!;
        if (!ch.trim()) {
          flushSeg();
          continue;
        }
        range.setStart(n, i);
        range.setEnd(n, i + 1);
        const rr = range.getBoundingClientRect();
        if (rr.width < 1 || rr.height < 4) continue;
        const top = rr.top + glyphRatio(p, ch) * rr.height;
        if (seg && Math.abs(top - seg.t) < 1.5 && rr.left - seg.r < 3) {
          seg.r = Math.max(seg.r, rr.right);
          continue;
        }
        flushSeg();
        seg = { l: rr.left, r: rr.right, t: top, b: rr.bottom };
      }
      flushSeg();
      continue;
    }
    range.selectNodeContents(n);
    const ratio = glyphRatio(p, text);
    let line: { l: number; r: number; t: number; b: number } | null = null;
    const flush = () => {
      if (!line) return;
      const top = line.t + ratio * (line.b - line.t);
      surface(line.l, line.r, top);
      obstacle(line.l, line.r, top, line.b);
      line = null;
    };
    for (const rr of range.getClientRects()) {
      if (rr.width < 2 || rr.height < 4) continue;
      if (line && Math.abs(rr.top - line.t) < 1.5 && rr.left - line.r < 3) {
        line.r = Math.max(line.r, rr.right);
        continue;
      }
      flush();
      line = { l: rr.left, r: rr.right, t: rr.top, b: rr.bottom };
    }
    flush();
  }

  // 自分で作った足場
  for (const bar of bars) {
    surfaces.push({ x1: bar.x - bar.w / 2, x2: bar.x + bar.w / 2, y: bar.y, free: [], made: bar });
  }

  // 床（ページのいちばん下）
  const docH = document.documentElement.scrollHeight;
  const docW = document.documentElement.clientWidth;
  surfaces.push({ x1: 0, x2: docW, y: docH - 1, free: [], floor: true });

  // 立ち止まれる区間：足場の上 headroom の高さに、何も重ならないところ
  // （物を高さ 48px ごとの棚に分けておき、近い棚だけを調べる）
  const BUCKET = 48;
  const buckets = new Map<number, Box[]>();
  for (const o of obstacles)
    for (let k = Math.floor(o.y1 / BUCKET); k <= Math.floor(o.y2 / BUCKET); k++) {
      const list = buckets.get(k);
      if (list) list.push(o);
      else buckets.set(k, [o]);
    }
  const viewL = sx;
  const viewR = sx + docW;
  for (const s of surfaces) {
    let spans: [number, number][] = [[Math.max(s.x1, viewL), Math.min(s.x2, viewR)]];
    if (spans[0]![1] - spans[0]![0] < minFree) continue;
    const near = new Set<Box>();
    for (let k = Math.floor((s.y - headroom) / BUCKET); k <= Math.floor(s.y / BUCKET); k++)
      for (const o of buckets.get(k) ?? []) near.add(o);
    for (const o of near) {
      if (o.y1 >= s.y - 1.5 || o.y2 <= s.y - headroom) continue;
      if (o.x2 <= s.x1 || o.x1 >= s.x2) continue;
      const next: [number, number][] = [];
      for (const [a, b] of spans) {
        if (o.x2 + 2 <= a || o.x1 - 2 >= b) next.push([a, b]);
        else {
          if (o.x1 - 2 > a) next.push([a, o.x1 - 2]);
          if (o.x2 + 2 < b) next.push([o.x2 + 2, b]);
        }
      }
      spans = next;
      if (spans.length === 0) break;
    }
    s.free = spans.filter(([a, b]) => b - a >= minFree);
  }
  return { surfaces, obstacles, y1, y2 };
}

/* =========================================================================
 * 相棒
 * ========================================================================= */

/** 持ち物の外形（SVG の単位。x, y, 幅, 高さ）。足もとは y = 28、体の中心は x = 12 */
const ITEM_BOX: Record<string, [number, number, number, number]> = {
  box: [4.2, -2.4, 15.6, 11.2],
  flag: [20, -10, 11, 27],
  paper: [20, 3.2, 12, 13.8],
  clock: [5.2, -5.2, 13.6, 13.6],
  cup: [6.4, -3.6, 11.2, 11.6],
  question: [7.8, -8.4, 9.6, 15.4],
  glasses: [5.85, 11.45, 12.3, 7.3],
};
const SVG_NS = "http://www.w3.org/2000/svg";
/** 掴まれて動きを止めるときに投げる */
const GRAB = new Error("grab");

/** data/companion.ts の台詞（Companion.astro が JSON で渡す） */
interface Spot {
  item?: string;
  say?: string[];
  sayWithKeyboard?: string[];
  about?: string[];
}
interface Lines {
  page?: string;
  item: string;
  itemAt?: string;
  arrive: string[];
  about?: string[];
  /** 場所のキー（data-spot）ごとの持ち物と一言 */
  spots?: Record<string, Spot>;
  events: Record<string, string[]>;
  templates?: { about?: string[] };
}
/** ページに置いてある持ち物 */
interface Loot {
  item: string;
  el: HTMLElement;
  x: number;
  y: number;
  /** 置き場所の要素（画面の大きさが変わったら、これに合わせて動かす） */
  anchor: Element | null;
  ox: number;
  oy: number;
  /** 置いたときの画面の幅（変わったら置ける所を探し直す） */
  width: number;
  /** ここで持ち替えたばかり（画面から外れるまで、もう一度は拾わない） */
  visited: boolean;
  /** 拾いに行った回数（届かないときにあきらめる） */
  tries: number;
}

/** 経路探索の可視化（scripts/companion-viz.ts）に渡す、測った足場と経路 */
export interface VizSeg {
  kind: "walk" | "arc";
  pts: [number, number][];
}
export interface VizPlan {
  /** どう判断したか */
  how: string;
  segs: VizSeg[];
  goal: { x: number; y: number } | null;
  /** 探索したときの見積もり時間（秒）と手数。直接跳ぶときは null */
  cost: number | null;
  steps: number | null;
  /** 探索で確定した足場（そこまでの時間の短い順。ダイクストラ法が確定した順と同じ） */
  explored: { x1: number; x2: number; y: number; cost: number }[];
  /** 探索の木：確定した各足場へ、いちばん早く着く一手（跳ぶ・降りる・歩いて移る）の線 */
  tree: { pts: [number, number][]; cost: number }[];
  /** 選んだ経路で着く足場の点と、そこまでの時間（秒） */
  waypoints: { x: number; y: number; cost: number }[];
  at: number;
}
export interface VizScan {
  surfaces: {
    x1: number;
    x2: number;
    y: number;
    free: [number, number][];
    made: boolean;
    floor: boolean;
  }[];
  obstacles: Box[];
  anchors: [number, number][];
  loots: { x: number; y: number; item: string }[];
}
export interface VizLive {
  x: number;
  y: number;
  W: number;
  body: number;
  head: number;
  mode: string;
  phase: string;
  intent: string;
  vel: number;
  flight: {
    x0: number;
    y0: number;
    tx: number;
    ty: number;
    apexY: number;
    t1: number;
    T: number;
    at: number;
  } | null;
  /** いま実行している計画（なければ落ち着いている） */
  plan: VizPlan | null;
  /** 画面（ヘッダーの下〜下端。ページの座標） */
  view: { top: number; bottom: number };
  /** 止まっているときの目標帯の中心（画面の高さのおよそ 48%） */
  restMid: number;
  /** 目標帯（スクロールの速さに応じてずれる。探索はこの中の目指す点を行き先にする） */
  band: [number, number];
  /** 続けてスクロールしているとき、跳ぶあいだに流れる分（速さ × 0.4 秒）だけ先の目標帯。ほかは null */
  lead: [number, number] | null;
  /** 落ち着いていられる範囲 */
  wide: [number, number];
}
export interface VizProbe {
  scan: () => VizScan;
  live: () => VizLive;
}

export function initCompanion() {
  const el = document.querySelector<HTMLElement>("[data-companion]");
  if (!el) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  /** キャラクターを消している（CharacterSwitch、#264）。消しているあいだは動かさない */
  const isOff = () => document.documentElement.dataset.character === "off";

  const hop = el.querySelector<SVGGElement>("[data-buddy-hop]")!;
  const pose = el.querySelector<SVGGElement>("[data-buddy-pose]")!;
  const eyes = el.querySelector<SVGGElement>("[data-buddy-eyes]")!;
  const arm = el.querySelector<SVGRectElement>("[data-arm]")!;
  const sayEl = el.querySelector<HTMLElement>("[data-say]");
  const emoteEl = el.querySelector<HTMLElement>("[data-emote]");
  const stage = document.querySelector<HTMLElement>("[data-stage]");
  let lines: Lines = { item: el.dataset.holding ?? "box", arrive: [], events: {} };
  try {
    lines = {
      ...lines,
      ...JSON.parse(document.getElementById("companion-lines")?.textContent ?? "{}"),
    };
  } catch {}
  const pageItem = lines.item;

  // 大きさから決まる値（px）。持ち物で体の外形が変わる
  let W = el.offsetWidth || 44;
  const dims = () => {
    W = el.offsetWidth || 44;
    const b = ITEM_BOX[el.dataset.holding ?? ""];
    const top = Math.min(8, b ? b[1] : 8);
    const right = Math.max(8, b ? b[0] + b[2] - 12 : 8);
    return {
      /** 立ち止まるのに要る幅（持ち物を含む） */
      body: (W * (8 + right)) / 40 + 4,
      /** 頭の上に要る空き（持ち物を含む） */
      head: Math.min(W * 0.9, (W * (28 - top)) / 40 + 2),
      walk: Math.max(170, W * 4),
      run: Math.max(420, W * 9.5),
      jumpUp: W * 2.6,
      jumpDown: W * 6,
    };
  };
  let D = dims();

  /**
   * 放物線の横幅の範囲（dy は下向きが正）。跳ぶのは、落下として自然に見える幅だけにし、足りない分は走って詰める。
   * - 上限：下りは、走って足場から踏み出したときに落ちながら進める距離（落ちる時間 × 走る速さの一部）。
   *   落差が大きいほど少し広い。上り・同じ高さは狭い。
   * - 下限：これより狭いと、ほぼ真上・真下への跳びになる。同じ高さなら跳ばずに歩く。
   */
  const leapSpan = (dy: number) => ({
    min: W * 0.5,
    max:
      dy > W * 0.5
        ? clamp(W * 1.3 + Math.sqrt((2 * dy) / G) * D.run * 0.35, W * 1.6, W * 3.2)
        : W * 1.6,
  });

  // 状態（足もとの中心。文書座標）
  let x = 0;
  let y = 0;
  let face: 1 | -1 = 1;
  let mode: "hidden" | "stand" | "air" | "busy" | "held" = "hidden";
  let started = false;
  let restFree = false;
  /** 目指す点（足場の区間の端、拾った物の横）に立っている */
  let anchored = false;
  /** 目指す点として扱う、今の立ち位置（物を拾った所） */
  let rest: { x: number; y: number } | null = null;
  /** 急ぐ（文字に重なっていたので退く） */
  let hurry = false;
  let busy = false;
  /**
   * 起動している（現れて最初の目指す点へ降りるまで。begin）。そのあいだは、ふだんの移動（run）・
   * 待機中の小さな動き（idle）・足もとの確認などを始めない。同じ位置を二つの処理が書き換えると、
   * 二か所に着地する（#320）
   */
  let booting = true;
  let grabbed = false;
  let world: World | null = null;
  const bars: Bar[] = [];
  const loots: Loot[] = [];
  /**
   * 最後に持ち替えたときの画面の上端。持ち替えは読んでいる区切りごとに 1 回にし、
   * 画面が大きく動くまでは次の物を拾いに行かない（横に並ぶ物を次々に拾って、目指す点へ着かなくなるのを防ぐ）
   */
  let swappedAt: number | null = null;
  let wavedAtEnd = false;
  /** 最後に閲覧者が何かした時刻（眠くなる判断に使う） */
  let lastActive = performance.now();
  /** 検証用：今している動き */
  let phase = "";
  /** 可視化用：今の判断と、跳んでいる放物線 */
  let intent = "";
  let flight: {
    x0: number;
    y0: number;
    tx: number;
    ty: number;
    apexY: number;
    t1: number;
    T: number;
    at: number;
  } | null = null;
  /** 検証用の記録（直近だけ） */
  const traces: string[] = [];
  const trace = (k: string, o: object) => {
    traces.push(
      `${Math.round(performance.now())} ${k} ${JSON.stringify(o, (_, v) => (typeof v === "number" ? Math.round(v) : v))}`,
    );
    if (traces.length > 40) traces.shift();
  };
  /** スクロールの速さ（px/s、下向きが正）。先回りに使う */
  let scrollAt = 0;
  /** 最後にスクロールした向き（下へ 1、上へ -1） */
  let scrollDir = 0;
  /** 続けてスクロールし始めた時刻 */
  let scrollFrom = 0;
  /** 0.3 秒以上続けてスクロールしている（読み進めている）。少し動かしただけのときは先回りしない（#217） */
  const sustained = () => velocity() !== 0 && performance.now() - scrollFrom > 300;
  /**
   * 直近 0.2 秒に動いた量から求める。ホイール 1 回分の瞬間の速さ（数千 px/秒）をそのまま使うと、
   * 少し動かしただけで大きく先回りして行き過ぎるため（#217）。一気に飛ぶスクロールも数えすぎない
   */
  const scrollLog: [number, number][] = [];
  const velocity = () => {
    const now = performance.now();
    if (now - scrollAt > 250) return 0;
    // 0.2 秒より前の記録は捨てる。ただし直前の 1 つは残す（ホイールの合間に速さが 0 にならないように）
    while (scrollLog.length > 2 && now - scrollLog[1]![0] > 200) scrollLog.shift();
    const [t0, y0] = scrollLog[0] ?? [now, scrollY];
    return clamp(((scrollY - y0) / Math.max(120, now - t0)) * 1000, -2400, 2400);
  };

  /** 次の描画を待つ。掴まれたら、そこで今の動きをやめる */
  const tick = async () => {
    const t = await frame();
    if (grabbed) throw GRAB;
    return t;
  };
  /** ms のあいだ、0→1 の進みで f を呼ぶ */
  const tween = async (ms: number, f: (e: number) => void, ease = (t: number) => t) => {
    const s = await tick();
    for (;;) {
      const t = Math.min(1, ((await tick()) - s) / ms);
      f(ease(t));
      if (t >= 1) break;
    }
  };

  const render = () => {
    const docW = document.documentElement.clientWidth;
    x = clamp(x, W / 2, docW - W / 2);
    el.style.translate = `${(x - W / 2).toFixed(1)}px ${(y - W).toFixed(1)}px`;
    if (sayWidth) placeSay();
  };
  const setFace = (f: 1 | -1) => {
    if (f === face) return;
    face = f;
    el.dataset.face = String(f);
  };
  const header = () => document.querySelector(".site-header")?.getBoundingClientRect().bottom ?? 0;
  const view = () => {
    const top = scrollY + Math.max(0, header());
    return {
      top,
      bottom: scrollY + innerHeight,
      left: scrollX,
      right: scrollX + document.documentElement.clientWidth,
    };
  };

  /* ---------- 目・表情 ---------- */
  const look = (lx: number, ly: number) => {
    eyes.style.translate = `${lx.toFixed(2)}px ${ly.toFixed(2)}px`;
  };
  const eyeRects = [...eyes.querySelectorAll('[data-eye="open"] rect')];
  const eyeShape = (sy: number, ms: number) =>
    eyeRects.forEach((r) =>
      r.animate(
        [
          { scale: "1 1" },
          { scale: `1 ${sy}`, offset: 0.3 },
          { scale: `1 ${sy}`, offset: 0.7 },
          { scale: "1 1" },
        ],
        {
          duration: ms,
          easing: EASE_IO,
        },
      ),
    );
  let exprTimer: number | undefined;
  /** 表情（目の形）。ms を渡すと、その後に元へ戻す */
  const expr = (name = "", ms = 0) => {
    clearTimeout(exprTimer);
    if (name) el.dataset.expr = name;
    else delete el.dataset.expr;
    if (name && ms)
      exprTimer = window.setTimeout(() => {
        if (el.dataset.expr === name) delete el.dataset.expr;
      }, ms);
  };
  /** 頭の横に出る気持ちの印（！・？・♪ など） */
  const emote = (glyph: string, ms = 1200) => {
    if (!emoteEl) return;
    emoteEl.textContent = glyph;
    emoteEl.animate(
      [
        { opacity: 0, translate: "0 4px", scale: "0.6" },
        { opacity: 1, translate: "0 0", scale: "1", offset: 0.18 },
        { opacity: 1, translate: "0 -2px", offset: 0.8 },
        { opacity: 0, translate: "0 -5px" },
      ],
      { duration: ms, easing: EASE_OUT },
    );
  };

  let pointer: { x: number; y: number } | undefined;
  const follow = () => {
    if (!pointer || mode !== "stand") return;
    const r = eyes.getBoundingClientRect();
    const dx = (pointer.x - (r.left + r.width / 2)) * face;
    const dy = pointer.y - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(1, d / 160);
    look((dx / d) * LOOK * k, (dy / d) * LOOK * k);
  };
  let eyeFrame = 0;
  addEventListener(
    "pointermove",
    (e) => {
      lastActive = performance.now();
      if (e.pointerType === "touch") return;
      pointer = { x: e.clientX, y: e.clientY };
      if (!eyeFrame)
        eyeFrame = requestAnimationFrame(() => {
          eyeFrame = 0;
          follow();
        });
    },
    { passive: true },
  );
  addEventListener("keydown", () => (lastActive = performance.now()), { passive: true });
  document.documentElement.addEventListener("pointerleave", () => {
    pointer = undefined;
    if (mode === "stand") look(0, 0);
  });

  const blink = () => {
    if (mode !== "hidden" && !el.dataset.expr && document.visibilityState === "visible")
      eyeShape(0.12, 200);
    setTimeout(blink, 2600 + Math.random() * 3800);
  };

  /* ---------- 体の変形・演出 ---------- */
  const squash = (k: number, ms: number) =>
    pose.animate(
      [{ scale: "1 1" }, { scale: `${1 + k * 0.7} ${1 - k}`, offset: 0.22 }, { scale: "1 1" }],
      {
        duration: ms,
        easing: EASE_OUT,
      },
    );
  /** 持ち物の反応（回る・裏返る・掲げる）。弾ませない */
  const itemReaction = () => {
    const holding = el.dataset.holding;
    const item = el.querySelector<SVGGElement>(`[data-item="${holding}"]`);
    if (!item) return;
    const turn = { duration: 720, easing: EASE_TURN };
    const hands = item.querySelector("[data-hands]");
    const flip = item.querySelector("[data-flip]");
    if (hands) hands.animate([{ rotate: "0deg" }, { rotate: "360deg" }], turn);
    else if (holding === "box") item.animate([{ rotate: "0deg" }, { rotate: "90deg" }], turn);
    else if (holding === "question") item.animate([{ rotate: "0deg" }, { rotate: "360deg" }], turn);
    else if (flip)
      flip.animate([{ scale: "1 1" }, { scale: "-1 1", offset: 0.5 }, { scale: "1 1" }], turn);
    else
      item.animate(
        [
          { translate: "0 0" },
          { translate: `0 ${holding === "cup" ? -3.2 : -1.6}px`, offset: 0.4 },
          { translate: "0 0" },
        ],
        { duration: 720, easing: EASE_IO },
      );
  };

  /** 腕で指す（下の文字を示す） */
  const point = (ms: number) =>
    arm.animate(
      [
        { opacity: 0, rotate: "40deg" },
        { opacity: 1, rotate: "-35deg", offset: 0.15 },
        { opacity: 1, rotate: "-25deg", offset: 0.5 },
        { opacity: 1, rotate: "-35deg", offset: 0.85 },
        { opacity: 0, rotate: "40deg" },
      ],
      { duration: ms, easing: EASE_IO },
    );

  /* ---------- 喋る ---------- */
  let lastSay = -Infinity;
  /** いまの一言が反応（わっ、など）か。場所の説明は次のページへ持ち越さない（#240） */
  let sayReaction = false;
  let sayTimer: number | undefined;
  let typeTimer: number | undefined;
  const said = new Set<string>();
  /** 吹き出しの幅（出ていないときは 0）と、引っ込める時刻 */
  let sayWidth = 0;
  let sayEnd = 0;
  /** 前のページから引き継いだ一言を言い終える時刻。それまでは急ぎの一言でも上書きしない */
  let keepUntil = 0;
  /** 吹き出しが画面の左右からはみ出さないようにずらす（しっぽは相棒の上に残す）。動くたびに呼ぶ */
  function placeSay() {
    if (!sayEl) return;
    const vw = document.documentElement.clientWidth;
    const left = x - scrollX - sayWidth / 2;
    const room = sayWidth / 2 - 12;
    const shift = left < 8 ? 8 - left : left + sayWidth > vw - 8 ? vw - 8 - (left + sayWidth) : 0;
    sayEl.style.setProperty("--say-shift", `${clamp(shift, -room, room).toFixed(1)}px`);
  }
  /**
   * 吹き出しで一言。一字ずつ出す（吹き出しの幅は先に全文で決め、途中で伸び縮みさせない）。
   * 続けて喋りすぎないよう、急ぎでなければ間をあける
   */
  const say = (text: string | undefined, urgent = false, spot = false) => {
    if (!text || !sayEl) return false;
    const now = performance.now();
    if (!urgent && now - lastSay < 4200) return false;
    if (now < keepUntil) return false;
    // 同じ一言は続けて言わない
    if (sayEl.classList.contains("is-on") && sayEl.dataset.text === text) return false;
    lastSay = now;
    sayReaction = false;
    spotSaying = spot;
    sayEl.dataset.text = text;
    sayEl.style.width = "";
    sayEl.textContent = text;
    sayWidth = sayEl.offsetWidth;
    sayEl.style.width = `${sayWidth}px`;
    placeSay();
    sayEl.classList.add("is-on");
    typeOut([...text], 0, 1900 + [...text].length * 150);
    return true;
  };
  /** 一字ずつ出す（from 字目から）。ms 後に引っ込める */
  const typeOut = (chars: string[], from: number, ms: number) => {
    if (!sayEl) return;
    let n = from;
    sayEl.textContent = chars.slice(0, n).join("");
    el.classList.toggle("is-talking", n < chars.length);
    clearInterval(typeTimer);
    typeTimer = window.setInterval(() => {
      n++;
      sayEl.textContent = chars.slice(0, n).join("");
      if (n >= chars.length) {
        clearInterval(typeTimer);
        el.classList.remove("is-talking");
      }
    }, 55);
    clearTimeout(sayTimer);
    sayEnd = performance.now() + ms;
    sayTimer = window.setTimeout(hush, ms);
  };
  const hush = () => {
    clearInterval(typeTimer);
    clearTimeout(sayTimer);
    el.classList.remove("is-talking");
    sayEl?.classList.remove("is-on");
    sayWidth = 0;
    spotSaying = false;
  };
  const sayEvent = (kind: string, urgent = false) => {
    const said = say(pickOne(lines.events[kind]), urgent);
    if (said) sayReaction = true;
    return said;
  };

  /** 持ち物を持ち替える */
  const setItem = (item: string, turn = true) => {
    if (!item || el.dataset.holding === item) return;
    el.dataset.holding = item;
    D = dims();
    const g = el.querySelector(`[data-item="${item}"]`);
    if (g && turn)
      void done(
        g.animate(
          [
            { scale: "0.2", rotate: "-180deg", opacity: 0 },
            { scale: "1", rotate: "0deg", opacity: 1 },
          ],
          { duration: 520, easing: EASE_TURN },
        ),
      );
  };

  /* ---------- 場所ごとの一言 ---------- */
  /*
   * 場所は、ページの要素が data-spot="キー" で名乗る（SectionHeading は id がキー）。
   * 台詞は data/companion.ts にキーで書く。書いていない場所は、押したときに見出しから説明を作る
   */
  /** 場所の範囲：見出し（data-spot-scope="section"）なら、その区切り全体。ほかは要素そのもの */
  const regionOf = (e: HTMLElement) =>
    e.dataset.spotScope === "section" ? (e.closest("section") ?? e.parentElement ?? e) : e;
  /** 場所の見出し（物を置く所・説明に使う名前） */
  const headingOf = (e: HTMLElement) =>
    /^H[1-6]$/.test(e.tagName) ? e : (e.querySelector<HTMLElement>("h1, h2, h3") ?? e);
  const spotEls = (key?: string) => [
    ...document.querySelectorAll<HTMLElement>(key ? `[data-spot="${key}"]` : "[data-spot]"),
  ];
  /** 今いる場所の要素（範囲がいちばん小さいもの） */
  let spotEl: HTMLElement | null = null;
  let spotSaying = false;
  const configOf = (e: HTMLElement | null) => (e ? lines.spots?.[e.dataset.spot ?? ""] : undefined);
  /** 押されたときの、今いる場所の説明 */
  const aboutHere = () => {
    if (!spotEl) return lines.about;
    const c = configOf(spotEl);
    if (c?.about) return c.about;
    const label = headingOf(spotEl).textContent?.replace(/\s+/g, " ").trim() ?? "";
    if (label && label.length <= 20 && spotEl.dataset.spotScope === "section")
      return lines.templates?.about?.map((t) => t.replace("{label}", label));
    return lines.about;
  };
  /** 着いたときの一言。キーボードの操作の台詞は、マウスなどで操作する画面（キーボードがあるとみなす）だけで言う */
  const spotLines = (spot: Spot | undefined) => [
    ...(spot?.say ?? []),
    ...(matchMedia("(hover: hover) and (pointer: fine)").matches
      ? (spot?.sayWithKeyboard ?? [])
      : []),
  ];
  /** 今いる場所に、まだ言っていない説明があるか */
  const spotPending = () => {
    const key = spotEl?.dataset.spot;
    return !!key && spotLines(configOf(spotEl)).length > 0 && !said.has(`spot:${key}`);
  };
  const updateSpot = () => {
    if (mode === "hidden") return;
    const fy = y - scrollY - 2;
    let hit: HTMLElement | null = null;
    let size = Infinity;
    for (const e of spotEls()) {
      const r = regionOf(e).getBoundingClientRect();
      if (r.height > 0 && fy >= r.top - 8 && fy <= r.bottom + 4 && r.height < size) {
        hit = e;
        size = r.height;
      }
    }
    if (hit !== spotEl && spotSaying) hush(); // 前の場所の一言は、離れたら引っ込める
    spotEl = hit;
    const key = hit?.dataset.spot;
    const spot = configOf(hit);
    const lines = spotLines(spot);
    if (!key || !lines.length || said.has(`spot:${key}`)) return;
    if (say(pickOne(lines), false, true)) {
      said.add(`spot:${key}`);
      look(0, LOOK * 0.8);
      void point(1900 + 600);
    }
  };

  /* ---------- 話す順番（#280） ---------- */
  /*
   * サイトの説明（ページ・場所の一言）→ 掴んで運べること → たわいもないこと、の順に話す。
   * 掴めることは場所の説明のあとに 1 ページ 1 回まで。自分から言うのは 1 回の訪問で HINTS_PER_VISIT 回まで。
   * 一度掴まれたら言わない（localStorage に覚える）。たわいもないことは、しばらく黙っていたときだけ
   */
  const HINT_STORE = "kume-buddy-grab-hints";
  const GRABBED_STORE = "kume-buddy-grabbed";
  const HINTS_PER_VISIT = 3;
  const CHATS_PER_PAGE = 2;
  const pageStart = performance.now();
  let chats = 0;
  let everGrabbed = false;
  try {
    everGrabbed = localStorage.getItem(GRABBED_STORE) === "1";
  } catch {}
  const hintsThisVisit = () => {
    try {
      return Number(sessionStorage.getItem(HINT_STORE) ?? 0);
    } catch {
      return HINTS_PER_VISIT;
    }
  };
  const sayGrabHint = (urgent: boolean) => {
    if (everGrabbed || said.has("grabHint")) return false;
    if (!sayEvent("grabHint", urgent)) return false;
    said.add("grabHint");
    try {
      sessionStorage.setItem(HINT_STORE, String(hintsThisVisit() + 1));
    } catch {}
    return true;
  };
  const rememberGrabbed = () => {
    everGrabbed = true;
    try {
      localStorage.setItem(GRABBED_STORE, "1");
    } catch {}
  };
  /** 落ち着いているときの一言。言ったら true */
  const chatter = () => {
    const now = performance.now();
    if (now < sayEnd || now < keepUntil) return false;
    const before = lastSay;
    updateSpot();
    if (lastSay !== before) return true;
    if (spotPending()) return false;
    const quiet = now - lastSay;
    if (now - pageStart > 9000 && quiet > 7000 && hintsThisVisit() < HINTS_PER_VISIT)
      if (sayGrabHint(false)) return true;
    if (chats < CHATS_PER_PAGE && quiet > 30000 && Math.random() < 0.5 && sayEvent("chat")) {
      chats++;
      return true;
    }
    return false;
  };

  /** 着地の砂ぼこり：ロゴと同じ部品（正方形・四分円）が足もとから左右へ散る */
  const dust = (count: number, power: number) => {
    const docW = document.documentElement.clientWidth;
    for (let i = 0; i < count; i++) {
      const p = document.createElement("span");
      const size = 2 + Math.random() * (2 + power * 3);
      const dir = i % 2 === 0 ? 1 : -1;
      const dx = dir * (8 + Math.random() * (16 + power * 40));
      const dy = -(3 + Math.random() * (6 + power * 18));
      const px = clamp(x + dir * W * 0.18, size, docW - size - Math.abs(dx));
      p.className = "buddy-dust";
      p.style.cssText = `width:${size}px;height:${size}px;translate:${px}px ${y - size}px;${
        Math.random() < 0.4 ? `border-${dir > 0 ? "top-right" : "top-left"}-radius:100%;` : ""
      }`;
      document.body.append(p);
      p.animate(
        [
          { transform: "translate(0, 0)", opacity: 1 },
          { transform: `translate(${dx * 0.7}px, ${dy}px)`, opacity: 1, offset: 0.45 },
          { transform: `translate(${dx}px, ${dy * 0.2}px)`, opacity: 0 },
        ],
        { duration: 420 + power * 380 + Math.random() * 120, easing: "linear" },
      ).finished.then(
        () => p.remove(),
        () => p.remove(),
      );
    }
  };

  /** 着地：落ちた高さ d（px）に応じて、つぶれ・砂ぼこり・目を回す */
  const land = async (d: number) => {
    phase = "land";
    const k = clamp(d / 900, 0, 1);
    squash(0.06 + k * 0.3, 220 + k * 420);
    if (d > W * 1.2) dust(Math.round(2 + k * 10), k);
    if (d > W * 7) {
      expr("squint", 420 + k * 300);
      itemReaction();
      if (d <= W * 14 && Math.random() < 0.6) sayEvent("bigFall");
    }
    if (d > W * 14) {
      sayEvent("hugeFall", true);
      emote("＊", 1300);
      // 目を回す
      await wait(380);
      const seq = [-1, 1, -1, 1, 0];
      for (const s of seq) {
        look(s * LOOK, 0);
        await wait(110);
      }
    }
    await wait(60 + k * 380);
    look(0, 0);
  };

  const freeAt = (s: Surface, px: number) => s.free.some(([a, b]) => px >= a && px <= b);

  /* ---------- 目指す点 ---------- */
  /** 足場の区間の端（文字の行なら最後の字の上）。広い区間は両端 */
  const anchorsOf = (s: Surface, lo: number, hi: number) => {
    const out: number[] = [];
    if (s.floor) return out;
    // 体の中心が置ける範囲（画面の端では体がはみ出さない所まで）
    const docW = document.documentElement.clientWidth;
    for (const [a, b] of s.free) {
      const l = Math.max(a, lo);
      const r = Math.min(b, hi);
      if (r - l < D.body) continue;
      const min = Math.max(l + D.body / 2, W / 2);
      const max = Math.min(r - D.body / 2, docW - W / 2);
      if (max < min) continue;
      out.push(clamp(r - D.body / 2 - 2, min, max));
      if (r - l > W * 7) out.push(clamp(l + D.body / 2 + 2, min, max));
    }
    return out;
  };
  const isAnchored = (sup: Surface, v: ReturnType<typeof view>) =>
    !!sup.made ||
    (!!rest && Math.abs(rest.x - x) < 3 && Math.abs(rest.y - y) < 2) ||
    // 同じ高さに重なる足場（1〜2px ずれた行など）の目指す点も、ここに立っているとみなす
    (world?.surfaces ?? [sup]).some(
      (s) =>
        Math.abs(s.y - y) < 3 &&
        x >= s.x1 - 1 &&
        x <= s.x2 + 1 &&
        anchorsOf(s, v.left, v.right).some((a) => Math.abs(a - x) < 3),
    );

  /* ---------- 移動 ---------- */
  const setWalking = (on: boolean, fast = false) => {
    el.classList.toggle("is-walking", on);
    el.style.setProperty("--gait", fast ? "170ms" : "280ms");
  };

  /** 歩き回り（idle）の途中でスクロールされたら、すぐにやめて追いかける */
  let interrupt = false;
  const walkTo = async (to: number, run = false, stop?: () => boolean) => {
    phase = "walkTo";
    // 体が画面の外へはみ出す位置へは行けない（render で押し戻され、着かないまま歩き続けない）
    const docW = document.documentElement.clientWidth;
    const tx = clamp(to, W / 2, docW - W / 2);
    const dist = Math.abs(tx - x);
    if (dist < 1) return;
    const fast = run || hurry || dist > W * 4;
    // 踏み切り点へ走るとき（run）は、もとの長い跳躍と同じくらいの時間で着くよう速めに駆ける
    const speed = run ? D.run * 1.35 : hurry ? D.run * 1.2 : fast ? D.run : D.walk;
    setFace(tx > x ? 1 : -1);
    look(LOOK * 0.8, 0);
    setWalking(true, fast);
    try {
      let last = await tick();
      while (Math.abs(tx - x) > 0.5) {
        if ((interrupt && busy) || stop?.()) break;
        const now = await tick();
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const step = speed * dt;
        x = Math.abs(tx - x) <= step ? tx : x + Math.sign(tx - x) * step;
        render();
      }
    } finally {
      setWalking(false);
    }
  };

  /**
   * 放物線で (tx, ty) へ跳ぶ。途中の足場は通り抜ける。
   * 遠いときは重力を強めて、時間がかかりすぎないようにする（形は放物線のまま）
   */
  /**
   * 跳ぶ前に、足場の上を走って踏み切り点まで行く（放物線の横幅を leapSpan に収める）。
   * 足場の端で踏み切っても届かないときは、着地点を着地する足場の上で手前に寄せる（あとは歩いて行く）。
   * 足場の上にいないとき（宙・画面の外から来るとき）は何もしない。
   * 走っているあいだに画面が大きく動いたら、着地点が古くなっているので跳ばない（次の一手で選び直す）。
   * 戻り値は着地点の x。跳ぶ必要がなくなった・跳ぶのをやめたときは null
   */
  const approach = async (tx: number, ty: number): Promise<number | null> => {
    const s = world && supportOf(world);
    if (!s) return tx;
    const dx = tx - x;
    const dy = ty - y;
    const { min, max } = leapSpan(dy);
    // ほぼ同じ高さで近い：跳ばずに歩く（足場の上に収まるときだけ）
    if (Math.abs(dy) <= W * 0.5 && Math.abs(dx) < min && tx >= s.x1 && tx <= s.x2) {
      await walkTo(tx);
      if (Math.abs(ty - y) > 0.5) {
        y = ty;
        render();
      }
      return null;
    }
    const dir = Math.sign(dx) || face;
    const want = Math.abs(dx) > max ? tx - dir * max : Math.abs(dx) < min ? tx - dir * min : x;
    const from = clamp(want, s.x1 + 2, s.x2 - 2);
    if (Math.abs(from - x) > 2) {
      phase = "approach";
      // 走っているあいだにスクロールが始まったら、やめて選び直す（急ぐときは走らずに跳ぶ）
      const sy = scrollY;
      const moved = () => Math.abs(velocity()) > 150 || Math.abs(scrollY - sy) > innerHeight * 0.12;
      await walkTo(from, true, moved);
      if (grabbed) throw GRAB;
      if (moved()) return null;
    }
    if (Math.abs(tx - x) <= max + 1) return tx;
    const t = world && supportOf(world, tx, ty);
    const near = t ? clamp(x + dir * max, t.x1 + D.body / 2, t.x2 - D.body / 2) : tx;
    if (Math.abs(near - x) <= max * 1.2) return near;
    // 下へ跳んでも届かない：足場の端から走り出て落ち、着いた所から改めて向かう
    if (dy > W * 0.5) {
      await walkTo((dir > 0 ? s.x2 : s.x1) + dir * W * 0.35, true);
      if (grabbed) throw GRAB;
      // 文字に重ならない所に着地する
      await fall(dir * D.run * 0.5, -Infinity, true);
      return null;
    }
    return Math.sign(near - x) === dir && Math.abs(near - x) < Math.abs(tx - x) ? near : tx;
  };

  /* ---------- いま実行している計画（経路探索の表示に使う。#217） ---------- */
  /** 放物線の点列（見積もり。実際の跳躍は leap が同じ式で描く） */
  const arc = (x0: number, y0: number, tx: number, ty: number, rise: number) => {
    const apexY = Math.min(y0, ty) - rise;
    const t1 = Math.sqrt((2 * (y0 - apexY)) / G);
    const T = t1 + Math.sqrt((2 * (ty - apexY)) / G);
    const pts: [number, number][] = [];
    for (let i = 0; i <= 18; i++) {
      const t = (T * i) / 18;
      pts.push([x0 + ((tx - x0) * t) / T, y0 - G * t1 * t + 0.5 * G * t * t]);
    }
    return pts;
  };
  /** 実際に選んだ動き。表示は探索をやり直さず、これだけを描く（行かない経路を出さない） */
  let plan: VizPlan | null = null;
  /** 経路に沿って進んでいる最中（一歩ごとの跳躍で、計画を上書きしない） */
  let following = false;
  /** 経路探索の表示が開いている（探索の木などの表示用のデータは、そのときだけ組み立てる） */
  let vizShown = false;
  /** 直接跳ぶときの見込み：走って踏み切り点へ寄り、放物線で跳ぶ（approach・leap と同じ決め方） */
  const aim = (tx: number, ty: number, how: string, run = true, lift?: number) => {
    if (following) return;
    const segs: VizSeg[] = [];
    const s = world && supportOf(world);
    let fx = x;
    if (run && s && Math.abs(velocity()) <= 150) {
      const dx = tx - x;
      const { min, max } = leapSpan(ty - y);
      const dir = Math.sign(dx) || face;
      const want = Math.abs(dx) > max ? tx - dir * max : Math.abs(dx) < min ? tx - dir * min : x;
      fx = clamp(want, s.x1 + 2, s.x2 - 2);
      if (Math.abs(fx - x) > 2)
        segs.push({
          kind: "walk",
          pts: [
            [x, y],
            [fx, y],
          ],
        });
    }
    const ddx = Math.abs(tx - fx);
    const rise =
      lift ??
      (ty > y
        ? clamp(W * 0.4 + ddx * 0.08, W * 0.4, W * 1.2)
        : clamp(W * 0.7 + ddx * 0.12, W * 0.6, W * 2.4));
    segs.push({ kind: "arc", pts: arc(fx, y, tx, ty, rise) });
    plan = {
      how,
      segs,
      goal: { x: tx, y: ty },
      cost: null,
      steps: null,
      explored: [],
      tree: [],
      waypoints: [],
      at: performance.now(),
    };
  };
  /** 一度に跳んでよい横の距離。これを超える長い横跳び（画面を横切るような跳躍）はしない（#300） */
  const leapCap = (dy: number) => leapSpan(dy).max * 1.25;
  /** 行き先の足場の上で、横に跳べる距離に収まる所があれば、そこへ着地点を寄せる */
  const nearer = (tx: number, ty: number) => {
    const cap = leapCap(ty - y);
    if (Math.abs(tx - x) <= cap) return tx;
    const t = world && supportOf(world, tx, ty);
    if (!t) return tx;
    const near = clamp(x + Math.sign(tx - x) * cap, t.x1 + D.body / 2, t.x2 - D.body / 2);
    return Math.abs(near - x) < Math.abs(tx - x) ? near : tx;
  };
  const leap = async (
    tx: number,
    ty: number,
    opts: { rise?: number; crouch?: boolean; approach?: boolean } = {},
  ) => {
    const by = phase;
    aim(tx, ty, intent || "跳ぶ", opts.approach !== false, opts.rise);
    // 急いでスクロールしている最中は走って寄らない（そのあいだに置いていかれる）。
    // 着地点は pickIn が放物線の幅に収まるものを選ぶ
    if (opts.approach !== false && Math.abs(velocity()) <= 150) {
      const to = await approach(tx, ty);
      if (to === null) return;
      tx = to;
    }
    tx = nearer(tx, ty);
    // まだ遠い（急いでいて走らなかったなど）：跳ばずに走って寄り、届かなければ足場の端から降りて、
    // 着いた所から選び直す。足場を組んで戻るとき（approach: false）は、そのまま跳ぶ
    const cap = leapCap(ty - y);
    const from = world && supportOf(world);
    if (opts.approach !== false && from && Math.abs(tx - x) > cap) {
      const dir = Math.sign(tx - x);
      phase = "approach";
      await walkTo(clamp(tx - dir * cap, from.x1 + 2, from.x2 - 2), true);
      if (grabbed) throw GRAB;
      tx = nearer(tx, ty);
      if (Math.abs(tx - x) > leapCap(ty - y)) {
        await walkTo((dir > 0 ? from.x2 : from.x1) + dir * W * 0.35, true);
        if (grabbed) throw GRAB;
        await fall(dir * D.run * 0.5, -Infinity, true);
        return;
      }
    }
    phase = "leap";
    trace("leap", { x, y, tx, ty, by, on: !!(world && supportOf(world)) });
    setFace(tx >= x ? 1 : -1);
    // 読み進めている最中に下へ跳ぶときは、かがまず、ほとんど上がらない（横へ踏み出す放物線）。
    // 上がると、流れていく画面の上へはみ出してしまう
    const rushing = ty > y && velocity() > 150;
    if (opts.crouch !== false && !rushing)
      await done(
        pose.animate([{ scale: "1 1" }, { scale: "1.14 0.8" }], {
          duration: 90,
          easing: EASE_OUT,
          fill: "forwards",
        }),
      );
    if (grabbed) throw GRAB;
    const x0 = x;
    const y0 = y;
    const dx = tx - x0;
    const dist = Math.hypot(dx, ty - y0);
    const rise =
      opts.rise ??
      (rushing
        ? W * 0.1
        : ty > y0
          ? clamp(W * 0.4 + Math.abs(dx) * 0.08, W * 0.4, W * 1.2)
          : clamp(W * 0.7 + Math.abs(dx) * 0.12, W * 0.6, W * 2.4));
    const apexY = Math.min(y0, ty) - rise;
    const a = y0 - apexY;
    const b = ty - apexY;
    const hurried = Math.abs(velocity()) > 150;
    const T0 = hurried ? clamp(0.25 + dist / 3200, 0.3, 0.6) : clamp(0.3 + dist / 2600, 0.36, 0.85);
    const g = Math.max(G, ((Math.sqrt(2 * a) + Math.sqrt(2 * b)) / T0) ** 2);
    const t1 = Math.sqrt((2 * a) / g);
    const T = t1 + Math.sqrt((2 * b) / g);
    const vy0 = -g * t1;
    mode = "air";
    flight = { x0, y0, tx, ty, apexY, t1, T, at: performance.now() };
    pose.animate([{ scale: "0.88 1.14" }, { scale: "1 1" }], {
      duration: Math.max(160, t1 * 1000),
      easing: EASE_OUT,
      fill: "forwards",
    });
    look(LOOK * 0.6, -LOOK * 0.6);
    const start = await tick();
    for (;;) {
      const t = Math.min(T, ((await tick()) - start) / 1000);
      x = x0 + (dx * t) / T;
      y = y0 + vy0 * t + 0.5 * g * t * t;
      if (t > t1) look(LOOK * 0.6, LOOK * 0.6);
      render();
      if (t >= T) break;
    }
    x = tx;
    y = ty;
    render();
    pose.getAnimations().forEach((an) => an.cancel());
    trace("land", { y });
    await land(b);
  };

  /** 足場の間の小さな跳び（経路の一歩） */
  const jumpTo = async (tx: number, ty: number) => {
    phase = "jumpTo";
    if (Math.random() < 0.15) sayEvent("jump");
    await leap(tx, ty, {
      rise: Math.max(0, y - ty) + W * 0.45 + Math.abs(tx - x) * 0.08,
    });
  };

  /** 跳び板：足もとに出し、縮めてから (tx, ty) へ放り上げる */
  const spring = async (tx: number, ty: number) => {
    // 跳び板からも、狭い放物線で上がる（横へ離れていれば、先に走って近づく）。
    // 上へ読み戻っている最中は、走るあいだに画面が流れて置いていかれるので、すぐに上がる
    aim(tx, ty, intent || "跳び板で上がる");
    following = true;
    let to: number | null;
    try {
      to = velocity() < -150 ? nearer(tx, ty) : await approach(tx, ty);
    } finally {
      following = false;
    }
    if (to === null) return;
    tx = to;
    phase = "spring";
    trace("spring", { x, y, tx, ty });
    mode = "busy";
    const sw = W * 0.8;
    const sh = W * 0.42;
    const s = document.createElement("span");
    s.className = "buddy-spring";
    s.innerHTML = `<svg viewBox="0 0 20 10" preserveAspectRatio="none"><rect x="0" y="0" width="20" height="1.8"/><path d="M5 1.8 15 4 5 6.2 15 8.4" style="fill:none;stroke:var(--color-fg);stroke-width:1.3"/><rect x="2" y="8.4" width="16" height="1.6"/></svg>`;
    s.style.cssText = `width:${sw}px;height:${sh}px;translate:${x - sw / 2}px ${y - sh}px;transform-origin:50% 100%`;
    document.body.append(s);
    const y0 = y;
    // 読み戻っている最中は、板の動きを短くする（そのあいだにも画面は流れる）
    const k = velocity() < -150 ? 0.55 : 1;
    try {
      // 板が伸びて体を持ち上げ、縮んでから放り上げる
      s.animate([{ scale: "1 0" }, { scale: "1 1" }], { duration: 140 * k, easing: EASE_OUT });
      await tween(140 * k, (e) => {
        y = y0 - sh * e;
        render();
      });
      s.animate([{ scale: "1 1" }, { scale: "1 0.45" }], {
        duration: 120 * k,
        easing: EASE_IO,
        fill: "forwards",
      });
      squash(0.2, 240 * k);
      await tween(120 * k, (e) => {
        y = y0 - sh + sh * 0.55 * e;
        render();
      });
      s.animate([{ scale: "1 0.45" }, { scale: "1 1.15" }, { scale: "1 1", opacity: 0 }], {
        duration: 420,
        easing: EASE_OUT,
        fill: "forwards",
      });
      sayEvent("spring");
      await leap(tx, ty, { crouch: false, approach: false });
    } finally {
      window.setTimeout(() => s.remove(), 500);
    }
  };

  /** 足場（ページの床を除く）がある横の範囲 */
  const spanOf = (w: World): [number, number] => {
    const docW = document.documentElement.clientWidth;
    let lo = Infinity;
    let hi = -Infinity;
    for (const s of w.surfaces)
      if (!s.floor && s.x2 - s.x1 < docW - 2) {
        lo = Math.min(lo, s.x1);
        hi = Math.max(hi, s.x2);
      }
    lo = Math.max(W / 2, lo);
    hi = Math.min(docW - W / 2, hi);
    return lo < hi ? [lo, hi] : [W / 2, docW - W / 2];
  };

  /**
   * 支えがなくなったので落ちる（投げられたときも）。最初に触れた足場に着地する。
   * thrown：投げられた。横の勢いがゆっくり落ち、どの足場にも着地する
   */
  /** 投げられて足場の上を滑るときの減速（px/s²） */
  const SKID = 1300;
  const fall = async (vx0 = 0, minY = -Infinity, onlyFree = false, vy0 = 0, thrown = false) => {
    phase = "fall";
    trace("fall", { y, minY, onlyFree, vy0, thrown });
    mode = "air";
    const y0 = y;
    const v0bottom = scrollY + innerHeight;
    let vx = vx0;
    let vy = vy0;
    let last = await tick();
    // 落ち始めに測り直す（文字の大きさや画面の幅が変わった直後でも、今の足場に着地する）
    let w = refresh(y - innerHeight * 0.5, y + innerHeight * 1.5);
    let span = spanOf(w);
    const docW = document.documentElement.clientWidth;
    /** 壁で跳ね返った時刻 */
    let bounced = -Infinity;
    /** 投げられて、下に何もない所で組んだ足場 */
    let caught: Bar | null = null;
    for (;;) {
      const now = await tick();
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      vy = Math.min(vy + G * dt, 2800);
      vx *= Math.exp(-dt * (thrown ? 1.2 : 10));
      const ny = y + vy * dt;
      if (ny > w.y2 - 40 || ny < w.y1 + 40) {
        w = refresh(Math.min(y, ny) - innerHeight * 0.5, Math.max(y, ny) + innerHeight * 1.5);
        span = spanOf(w);
      }
      // 横の壁：投げられたときは画面の端（内容の外の余白まで飛ぶ）。
      // ほかは足場がある横の範囲（範囲の外の x のまま、ページの最後まで落ち続けない）。
      // 範囲の外で落ち始めたときは、範囲の端へ瞬間移動せず、落ちながら滑らかに寄る
      let nx: number;
      if (!thrown && (x < span[0] || x > span[1])) {
        const to = clamp(x, span[0], span[1]);
        nx = Math.abs(to - x) < 0.5 ? to : x + (to - x) * (1 - Math.exp(-dt * 14));
        if (Math.sign(vx) === Math.sign(x - to)) vx = 0;
      } else {
        const lo = thrown ? W / 2 : span[0];
        const hi = thrown ? docW - W / 2 : span[1];
        nx = clamp(x + vx * dt, lo, hi);
        if (nx !== x + vx * dt) {
          vx = -vx * (thrown ? 0.35 : 0.3);
          bounced = now;
        }
      }
      // ページの床より下へは落ちない（ページが短くなったときも止まる）
      const floor = document.documentElement.scrollHeight - 1;
      let hit: Surface | null =
        ny >= floor ? { x1: 0, x2: Infinity, y: Math.max(floor, y), free: [] } : null;
      if (vy > 0)
        for (const s of w.surfaces) {
          if (
            s.y >= Math.max(y - 0.5, thrown ? -Infinity : y0 + 1, minY) &&
            (!onlyFree || s.made || s.y > v0bottom || freeAt(s, nx)) &&
            s.y <= ny &&
            // 経路の計画（端から落ちる先）と同じ基準で着地する
            nx >= s.x1 &&
            nx <= s.x2 &&
            (!hit || s.y < hit.y)
          )
            hit = s;
        }
      x = nx;
      if (vy > 900) expr("wide");
      // 投げられて、下に何もない所（内容の外の余白など）にいる：勢いが落ち着いたら
      // （壁で跳ね返ったあと・横の勢いが弱まったあとの下りで。画面の下に着く前には必ず）、
      // 落ちていく少し先に足場を組み、そこへ着地する（空中でぴたりと止まらない）
      if (
        thrown &&
        !caught &&
        !hit &&
        vy >= 0 &&
        y > scrollY + header() + W &&
        (now - bounced > 120 || bounced < 0) &&
        (bounced > 0 || Math.abs(vx) < 220 || ny > scrollY + innerHeight - W * 2) &&
        overVoid(w, nx, ny)
      ) {
        // 0.14 秒先の高さ（画面の下端より上）。横は、その高さに着く時刻の位置
        const t0 = 0.14;
        const by = Math.max(
          ny + 2,
          Math.min(ny + vy * t0 + 0.5 * G * t0 * t0, scrollY + innerHeight - 6),
        );
        const t = (-vy + Math.sqrt(vy * vy + 2 * G * (by - ny))) / G;
        const bx = clamp(nx + vx * t, W / 2, docW - W / 2);
        caught = makeBar(bx, by);
        w.surfaces.push({
          x1: caught.x - caught.w / 2,
          x2: caught.x + caught.w / 2,
          y: caught.y,
          free: [],
          made: caught,
        });
        trace("catch", { x, y, vx, vy, bx, by: caught.y });
      }
      if (hit) {
        y = hit.y;
        render();
        let drop = y - Math.min(y0, y);
        if (thrown && Math.abs(vx) > 150 && !hit.made) {
          // 投げられた勢いが残っている：着いた足場の上を滑って止まる（着いた所でぴたりと止まらない）。
          // 足場の端から外れたら、残った勢いのまま落ちる
          trace("skid", { x, y, vx, vy });
          squash(0.06 + clamp(vy / 2800, 0, 1) * 0.25, 280);
          dust(4, clamp(Math.abs(vx) / 1600, 0.2, 1));
          vy = 0;
          drop = 0;
          phase = "skid";
          let off = false;
          for (;;) {
            const t = await tick();
            const d = Math.min(0.04, (t - last) / 1000);
            last = t;
            vx -= Math.sign(vx) * Math.min(Math.abs(vx), SKID * d);
            let sx = x + vx * d;
            if (sx < W / 2 || sx > docW - W / 2) {
              sx = clamp(sx, W / 2, docW - W / 2);
              vx = -vx * 0.35;
              bounced = t;
            }
            off = !w.surfaces.some((q) => Math.abs(q.y - y) < 2 && sx >= q.x1 && sx <= q.x2);
            x = sx;
            render();
            if (off || Math.abs(vx) < 30) break;
          }
          if (off) {
            phase = "fall";
            continue;
          }
        }
        trace("land", { y });
        if (el.dataset.expr === "wide") expr();
        await land(drop);
        if (caught && hit.made !== caught) dropBar(caught);
        return { bar: hit.made && hit.made === caught ? caught : null };
      }
      y = ny;
      render();
    }
  };

  /** 真下に着地できる足場がない（内容の外の余白など。ページの床は数えない） */
  const overVoid = (w: World, px: number, py: number) =>
    !w.surfaces.some((s) => !s.floor && px >= s.x1 && px <= s.x2 && s.y >= py - 0.5);

  /** 自分で作る足場：棒が足もとに組み上がる */
  const makeBar = (bx: number, by: number) => {
    const bar: Bar = { el: document.createElement("span"), x: bx, y: by, w: W * 0.95 };
    bar.el.className = "buddy-bar";
    const h = Math.max(4, W * 0.13);
    bar.el.style.cssText = `width:${bar.w}px;height:${h}px;translate:${bx - bar.w / 2}px ${by}px`;
    document.body.append(bar.el);
    bar.el.animate([{ scale: "0 1" }, { scale: "1 1" }], { duration: 260, easing: EASE_TURN });
    bars.push(bar);
    return bar;
  };
  const dropBar = (bar: Bar) => {
    const i = bars.indexOf(bar);
    if (i >= 0) bars.splice(i, 1);
    bar.el
      .animate([{ scale: "1 1" }, { scale: "0 1" }], {
        duration: 220,
        easing: EASE_TURN,
        fill: "forwards",
      })
      .finished.then(
        () => bar.el.remove(),
        () => bar.el.remove(),
      );
  };

  /* ---------- 置いてある物 ---------- */
  /** 置いた物を、足場（字形の上端）から少し浮かせる（字に重ねて見せない） */
  const LIFT = () => W * 0.12;
  const lootSize = (item: string) => {
    const b = ITEM_BOX[item] ?? ITEM_BOX.box!;
    return { w: (b[2] * W) / 40, h: (b[3] * W) / 40 };
  };
  const drawLoot = (l: Loot) => {
    const b = ITEM_BOX[l.item] ?? ITEM_BOX.box!;
    const src = el.querySelector(`[data-item="${l.item}"]`);
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", b.join(" "));
    if (src) {
      const g = src.cloneNode(true) as SVGGElement;
      g.style.display = "inline";
      svg.append(g);
    }
    l.el.replaceChildren(svg);
    l.el.dataset.loot = l.item;
    const s = lootSize(l.item);
    l.el.style.width = `${s.w}px`;
    l.el.style.height = `${s.h}px`;
    l.el.style.translate = `${l.x - s.w / 2}px ${l.y - s.h - LIFT()}px`;
  };
  /** 置き場所の要素に対する位置を覚える */
  const pin = (l: Loot) => {
    if (!l.anchor) return;
    const r = l.anchor.getBoundingClientRect();
    l.ox = l.x - (r.left + scrollX);
    l.oy = l.y - (r.top + scrollY);
  };
  /** 要素の上の行（見出しなら最後の字の上）で、物を置ける所 */
  const slotOn = (target: Element) => {
    const r = target.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return null;
    const top = r.top + scrollY;
    const w = refresh(top - 20, r.bottom + scrollY + 10);
    const list = w.surfaces
      .filter(
        (s) =>
          !s.made &&
          !s.floor &&
          s.y >= top - 2 &&
          s.y <= r.bottom + scrollY &&
          s.x1 >= r.left + scrollX - 2 &&
          s.x2 <= r.right + scrollX + 2,
      )
      .sort((a, b) => a.y - b.y);
    for (const s of list)
      for (const [a, b] of [...s.free].reverse()) {
        const iw = W * 0.4;
        if (b - a >= iw + D.body + 8) return { x: b - iw / 2 - 2, y: s.y };
      }
    return null;
  };
  const placeLoot = (item: string, target: Element | null) => {
    if (!target || loots.some((l) => l.anchor === target)) return;
    // 要素の上に置けなければ、親の中（見出しのまわりの説明など）で置ける所を探す
    const at = slotOn(target) ?? (target.parentElement && slotOn(target.parentElement));
    if (!at) return;
    const l: Loot = {
      item,
      el: document.createElement("span"),
      x: at.x,
      y: at.y,
      anchor: target,
      ox: 0,
      oy: 0,
      width: document.documentElement.clientWidth,
      visited: false,
      tries: 0,
    };
    l.el.className = "buddy-loot";
    l.el.setAttribute("aria-hidden", "true");
    document.body.append(l.el);
    drawLoot(l);
    pin(l);
    loots.push(l);
  };
  /** 物を置く要素：場所の見出し（ページの持ち物は itemAt の場所、既定はページ見出し） */
  const lootTarget = (key: string) => {
    const e = spotEls(key)[0];
    return e ? headingOf(e) : null;
  };
  const placeLoots = () => {
    const held = el.dataset.holding;
    if (held !== pageItem)
      placeLoot(pageItem, lootTarget(lines.itemAt ?? "title") ?? document.querySelector("main h1"));
    for (const [key, s] of Object.entries(lines.spots ?? {}))
      if (s.item && s.item !== held) placeLoot(s.item, lootTarget(key));
  };
  /** 画面の大きさや文字の折り返しが変わったら、置き場所の要素に合わせて動かす */
  const syncLoots = (w: World | null) => {
    const width = document.documentElement.clientWidth;
    const kept = world;
    let moved = false;
    for (const l of loots) {
      // 幅が変わると行の折り返しが変わる。要素からの距離のままだと、見出しの右端の近くに置いた物が
      // 幅を狭めたときに画面の外へ残り、横にスクロールできてしまった。置ける所を探し直す
      if (l.anchor?.isConnected && l.width !== width) {
        l.width = width;
        const at = slotOn(l.anchor) ?? (l.anchor.parentElement && slotOn(l.anchor.parentElement));
        moved = true;
        if (at) {
          l.x = at.x;
          l.y = at.y;
          drawLoot(l);
          pin(l);
          continue;
        }
      }
      if (l.anchor?.isConnected) {
        const r = l.anchor.getBoundingClientRect();
        const nx = r.left + scrollX + l.ox;
        const ny = r.top + scrollY + l.oy;
        if (Math.abs(nx - l.x) + Math.abs(ny - l.y) > 0.5) {
          l.x = nx;
          l.y = ny;
          if (w) {
            let best: Surface | null = null;
            for (const s of w.surfaces)
              if (
                l.x >= s.x1 &&
                l.x <= s.x2 &&
                Math.abs(s.y - l.y) < W * 0.6 &&
                (!best || Math.abs(s.y - l.y) < Math.abs(best.y - l.y))
              )
                best = s;
            if (best) l.y = best.y;
          }
          drawLoot(l);
        }
      }
      // 置ける所が見つからなくても、画面の外には出さない
      const half = lootSize(l.item).w / 2 + 2;
      if (l.x > width - half) {
        l.x = width - half;
        drawLoot(l);
        pin(l);
      }
    }
    // 置き場所を探すために測り直した足場で、相棒の足場を置き換えない
    if (moved) world = kept;
  };
  /** 拾いに行く物：画面の中ほどにあり、持っている物と違い、ここで持ち替えたばかりではない */
  const wantedLoot = (v: ReturnType<typeof view>) => {
    if (Math.abs(velocity()) > 200 || !loots.length) return null;
    const h = v.bottom - v.top;
    if (swappedAt !== null) {
      if (Math.abs(v.top - swappedAt) < h * SWAP_SPACING) return null;
      swappedAt = null;
    }
    let best: Loot | null = null;
    for (const l of loots) {
      if (l.y < v.top - h * 0.3 || l.y > v.bottom + h * 0.3) {
        l.visited = false;
        l.tries = 0;
      }
      if (l.visited || l.item === el.dataset.holding) continue;
      // 画面に見えている物（ページ見出しの上など、画面の上のほうの物も拾う）
      if (l.y - D.head < v.top + 4 || l.y > v.bottom - h * 0.12) continue;
      if (l.x < v.left || l.x > v.right) continue;
      // 下へ読み進めた直後は、少しだけ上へ引き返して拾うことはしない（先回りして跳び降りたあとに
      // 戻ると、行き過ぎて戻るように見える。#217）。区切りの見出しのそばなど、離れた物は拾う
      if (scrollDir > 0 && performance.now() - scrollAt < 2000 && l.y < y - 4 && l.y > y - h * 0.15)
        continue;
      if (!best || Math.hypot(l.x - x, l.y - y) < Math.hypot(best.x - x, best.y - y)) best = l;
    }
    return best;
  };
  /** 拾うときに立つ所：物の横（来た向きの側）、なければ反対側、なければ物の位置。立てなければ null */
  const standBy = (l: Loot, w: World) => {
    let sup: Surface | null = null;
    for (const q of w.surfaces)
      if (
        !q.made &&
        l.x >= q.x1 &&
        l.x <= q.x2 &&
        Math.abs(q.y - l.y) < W * 0.3 &&
        (!sup || Math.abs(q.y - l.y) < Math.abs(sup.y - l.y))
      )
        sup = q;
    if (!sup) return null;
    const s = lootSize(l.item);
    const gap = s.w / 2 + W * 0.3;
    const side = x <= l.x ? -1 : 1;
    const docW = document.documentElement.clientWidth;
    for (const px of [l.x + side * gap, l.x - side * gap, l.x])
      if (px >= W / 2 && px <= docW - W / 2 && freeAt(sup, px)) return { x: px, y: sup.y };
    return null;
  };
  /**
   * 物を持ち替える：置いてある物を拾い、持っていた物をそこに置く。
   * viewTop は拾いに行くと決めたときの画面の上端（向かう途中でスクロールされても、決めた時点の区切りで数える）
   */
  const swap = async (l: Loot, viewTop: number) => {
    phase = "swap";
    trace("swap", { item: l.item });
    setFace(l.x >= x ? 1 : -1);
    look(LOOK * 0.6, LOOK);
    await done(
      pose.animate([{ scale: "1 1" }, { scale: "1.1 0.82" }], {
        duration: 160,
        easing: EASE_OUT,
        fill: "forwards",
      }),
    );
    const s = lootSize(l.item);
    const headX = x - s.w / 2;
    const headY = y - W * 0.95;
    await done(
      l.el.animate(
        [
          { translate: `${l.x - s.w / 2}px ${l.y - s.h - LIFT()}px`, opacity: 1 },
          { translate: `${headX}px ${headY}px`, opacity: 0 },
        ],
        { duration: 240, easing: EASE_IO, fill: "forwards" },
      ),
    );
    const old = el.dataset.holding ?? pageItem;
    setItem(l.item, false);
    l.item = old;
    drawLoot(l);
    l.el.getAnimations().forEach((an) => an.cancel());
    const o = lootSize(old);
    l.el.animate(
      [
        { translate: `${x - o.w / 2}px ${headY}px`, opacity: 0 },
        {
          translate: `${l.x - o.w / 2}px ${l.y - o.h - LIFT() - W * 0.3}px`,
          opacity: 1,
          offset: 0.6,
        },
        { translate: `${l.x - o.w / 2}px ${l.y - o.h - LIFT()}px`, opacity: 1 },
      ],
      { duration: 300, easing: EASE_IO },
    );
    pose.getAnimations().forEach((an) => an.cancel());
    squash(0.1, 260);
    l.visited = true;
    l.tries = 0;
    swappedAt = viewTop;
    rest = { x, y };
    expr("happy", 1100);
    emote("♪", 1100);
    if (Math.random() < 0.5) sayEvent("pick", true);
    itemReaction();
    await wait(300);
    look(0, 0);
  };

  /* ---------- 経路 ---------- */
  function refresh(y1: number, y2: number) {
    D = dims();
    world = measure(y1, y2, bars, D.head, D.body + 6);
    return world;
  }

  /** 足もとの足場。重なる足場が 1〜2px ずれて並ぶときは、いちばん近い高さ（同じなら広いほう）を選ぶ */
  const supportOf = (w: World, px = x, py = y) => {
    let best: Surface | null = null;
    // 端を 1px まで許すが、x を実際に含む足場を先に選ぶ。同じ高さで隣り合う足場の境目の少し先に
    // 立つと、幅の広い隣の足場を選び続け、そこから乗り移る経路を何度も歩き直していた（#324）
    const score = (s: Surface) =>
      (s.made ? 10 : 0) +
      (px < s.x1 || px > s.x2 ? 5 : 0) +
      Math.abs(s.y - py) -
      (s.x2 - s.x1) * 1e-4;
    for (const s of w.surfaces)
      if (px >= s.x1 - 1 && px <= s.x2 + 1 && Math.abs(s.y - py) < 3)
        if (!best || score(s) < score(best)) best = s;
    return best;
  };

  interface Band {
    y1: number;
    y2: number;
    x1: number;
    x2: number;
    /** この x に立つ（物を拾うとき） */
    at?: number;
  }

  /** 横へ d px 移る時間（遠いときは走る。walkTo と同じ基準） */
  const walkCost = (d: number) => d / (d > W * 4 ? D.run : D.walk);
  /** 最短時間の経路（ダイクストラ）。行き先は、帯の中の目指す点 */
  function search(w: World, start: number, band: Band) {
    const S = w.surfaces;
    const n = S.length;
    const dist = new Float64Array(n).fill(Infinity);
    const entry = new Float64Array(n);
    const prev = new Int32Array(n).fill(-1);
    const via: (Edge | null)[] = new Array(n).fill(null);
    const fin = new Uint8Array(n);
    dist[start] = 0;
    entry[start] = x;
    let best = Infinity;
    let goal = -1;
    let goalX = 0;
    const goalOf = (i: number, ex: number) => {
      const s = S[i]!;
      if (s.y < band.y1 || s.y > band.y2) return null;
      if (band.at !== undefined)
        return band.at >= s.x1 && band.at <= s.x2
          ? { x: band.at, cost: walkCost(Math.abs(band.at - ex)) }
          : null;
      let bx = 0;
      let bd = Infinity;
      for (const px of anchorsOf(s, band.x1, band.x2))
        if (Math.abs(px - ex) < bd) {
          bd = Math.abs(px - ex);
          bx = px;
        }
      return bd === Infinity ? null : { x: bx, cost: walkCost(bd) };
    };
    const relax = (j: number, c: number, ex: number, from: number, e: Edge) => {
      if (c < dist[j]!) {
        dist[j] = c;
        entry[j] = ex;
        prev[j] = from;
        via[j] = e;
      }
    };
    for (let iter = 0; iter < n; iter++) {
      let a = -1;
      for (let i = 0; i < n; i++)
        if (!fin[i] && dist[i]! < Infinity && (a < 0 || dist[i]! < dist[a]!)) a = i;
      if (a < 0 || dist[a]! >= best) break;
      fin[a] = 1;
      const A = S[a]!;
      const xa = entry[a]!;
      const g = goalOf(a, xa);
      if (g && dist[a]! + g.cost < best) {
        best = dist[a]! + g.cost;
        goal = a;
        goalX = g.x;
      }
      const ca = dist[a]!;
      for (let b = 0; b < n; b++) {
        if (b === a || fin[b]) continue;
        const B = S[b]!;
        const dy = B.y - A.y;
        // 歩いて移れる（ほぼ同じ高さで重なる・接する）
        if (Math.abs(dy) <= 6 && B.x1 <= A.x2 + 6 && B.x2 >= A.x1 - 6) {
          const tx = clamp(xa, Math.max(A.x1, B.x1 - 2), Math.min(A.x2, B.x2 + 2));
          relax(b, ca + walkCost(Math.abs(tx - xa)) + 0.03, clamp(tx, B.x1, B.x2), a, {
            kind: "walk",
            x: tx,
            to: b,
          });
          continue;
        }
        // 跳ぶ
        if (dy < -D.jumpUp || dy > D.jumpDown) continue;
        const bw = B.x2 - B.x1;
        if (bw < D.body * 0.8) continue;
        let fromX = clamp(clamp(xa, B.x1, B.x2), A.x1 + 2, A.x2 - 2);
        let toX = clamp(fromX, B.x1 + D.body / 2, B.x2 - D.body / 2);
        // 下へは床を突き抜けられないので、足場の外へ出てから降りる
        if (dy > 0 && toX >= A.x1 - 2 && toX <= A.x2 + 2) {
          const right = B.x2 - D.body / 2 > A.x2 + D.body;
          const left = B.x1 + D.body / 2 < A.x1 - D.body;
          if (!right && !left) continue;
          const goRight = right && (!left || Math.abs(A.x2 - xa) < Math.abs(xa - A.x1));
          fromX = goRight ? A.x2 - 2 : A.x1 + 2;
          toX = goRight
            ? Math.max(A.x2 + D.body, B.x1 + D.body / 2)
            : Math.min(A.x1 - D.body, B.x2 - D.body / 2);
        }
        const dx = Math.abs(toX - fromX);
        if (dx > leapSpan(dy).max) continue;
        const rise = Math.max(0, -dy) + W * 0.45 + dx * 0.08;
        const T = Math.sqrt((2 * rise) / G) + Math.sqrt((2 * (rise + dy)) / G);
        // 文字に重なる所への着地は避ける（通り道としては使える）
        const crowd = B.free.some(([p, q]) => toX >= p && toX <= q) ? 0 : 0.35;
        relax(b, ca + walkCost(Math.abs(fromX - xa)) + T + 0.12 + crowd, toX, a, {
          kind: "jump",
          fromX,
          x: toX,
          to: b,
        });
      }
      // 端から降りる（小さく跳んで、下の足場へ）
      for (const dir of [-1, 1] as const) {
        const edgeX = dir > 0 ? A.x2 : A.x1;
        const lx = edgeX + dir * 16;
        let hit = -1;
        for (let c = 0; c < n; c++) {
          const C = S[c]!;
          if (C.y > A.y + 4 && lx >= C.x1 && lx <= C.x2 && (hit < 0 || C.y < S[hit]!.y)) hit = c;
        }
        if (hit < 0 || fin[hit]) continue;
        const T = Math.sqrt((2 * (S[hit]!.y - A.y)) / G);
        const crowd = S[hit]!.free.some(([p, q]) => lx >= p && lx <= q) ? 0 : 0.35;
        relax(hit, ca + walkCost(Math.abs(edgeX - xa)) + T + 0.1 + crowd, lx, a, {
          kind: "drop",
          edgeX,
          dir,
          to: hit,
        });
      }
    }
    if (goal < 0) return null;
    // 最初の一歩を返す（可視化のために、経路全体と調べた足場も）
    const path: Edge[] = [];
    const from: number[] = [];
    for (let i = goal; i !== start && i >= 0; i = prev[i]!) {
      path.unshift(via[i]!);
      from.unshift(prev[i]!);
    }
    return {
      first: path[0] ?? null,
      restX: goalX,
      steps: path.length,
      cost: best,
      path,
      from,
      goal,
      /** 確定した足場：番号・そこまでの時間・一つ前の足場・着く x・着く一手 */
      explored: () => {
        const out: { i: number; cost: number; prev: number; x: number; via: Edge | null }[] = [];
        for (let i = 0; i < n; i++)
          if (fin[i])
            out.push({ i, cost: dist[i]!, prev: prev[i]!, x: entry[i]!, via: via[i] ?? null });
        return out.sort((a, b) => a.cost - b.cost);
      },
    };
  }

  /**
   * 目指す範囲：画面の中ほど。スクロールしている向きへ先回りする
   * （下へ読み進めているときは、ページが上へ流れるので少し下を目指す）
   */
  const bandOf = (v: ReturnType<typeof view>): Band => {
    const h = v.bottom - v.top;
    const c = 0.48 + clamp(velocity() * 0.00012, -0.12, 0.12);
    return {
      y1: Math.max(v.top + D.head + 8, v.top + D.head + h * (c - 0.14)),
      y2: Math.min(v.bottom - 8, v.top + h * (c + 0.14)),
      x1: v.left,
      x2: v.right,
    };
  };

  /**
   * 跳ぶあいだに流れる分だけ、目標帯を先へずらす（続けてスクロールしているときだけ）。
   * スクロールが止まっても落ち着いていられる範囲（上 20%〜下 22%）の内側に収める（出ると、止まったあとに戻る）
   */
  const leadOf = (b: Band, v: ReturnType<typeof view>): Band => {
    if (!sustained()) return b;
    const h = v.bottom - v.top;
    const lo = v.top + D.head + h * 0.22;
    const hi = v.bottom - h * 0.24;
    const d = clamp(velocity() * 0.4, lo - b.y1, hi - b.y2);
    return { ...b, y1: b.y1 + d, y2: b.y2 + d };
  };

  /** 今の位置で落ち着いていられるか（画面に収まり、目指す点にいて、上に物が重ならない） */
  const comfortable = () => {
    if (mode !== "stand") return false;
    const v = view();
    const h = v.bottom - v.top;
    // 上下の端から 20〜22% に入ったら、早めに動き出す
    // スクロールが速いほど、さらに早めに動き出す（0.3 秒先の位置で判断する）
    const vel = velocity();
    return (
      restFree &&
      anchored &&
      y - D.head >= v.top + h * 0.2 + Math.max(0, vel) * 0.3 &&
      y <= v.bottom - h * 0.22 + Math.min(0, vel) * 0.3 &&
      !wantedLoot(v)
    );
  };

  /** 帯の中の目指す点を、今の位置から近い順に選ぶ。lateral：真上・真下を避けて、放物線を描ける所 */
  const pickIn = (w: World, b: Band, lateral = false) => {
    let best: { x: number; y: number } | null = null;
    let bd = Infinity;
    const docW = document.documentElement.clientWidth;
    for (const s of w.surfaces)
      if (s.y >= b.y1 && s.y <= b.y2)
        for (const a of anchorsOf(s, b.x1, b.x2)) {
          let px = a;
          const reach = leapSpan(s.y - y);
          // 真上・真下の目指す点：同じ区間の少し横に降り、そこから歩く（放物線を描くため）
          if (lateral && Math.abs(px - x) < reach.min) {
            const span = s.free.find(([p, q]) => a >= p && a <= q);
            if (span) {
              const lo = Math.max(span[0] + D.body / 2, W / 2);
              const hi = Math.min(span[1] - D.body / 2, docW - W / 2);
              for (const c of [x + W * 1.2, x - W * 1.2])
                if (c >= lo && c <= hi && Math.abs(px - x) < reach.min) px = c;
            }
          }
          const ax = Math.abs(px - x);
          const d =
            ax +
            Math.abs(s.y - (b.y1 + b.y2) / 2) * 0.5 +
            // 放物線の幅に収まる目指す点を選ぶ（収まらなければ、超えた分の 3 倍を遠さに足す）
            (lateral && ax < reach.min ? W * 4 : 0) +
            (lateral && ax > reach.max ? (ax - reach.max) * 3 : 0);
          if (d < bd) {
            bd = d;
            best = { x: px, y: s.y };
          }
        }
    return best;
  };

  /** 次の一手を決めて実行する。落ち着いていれば false */
  async function step(): Promise<boolean> {
    const v = view();
    const band = bandOf(v);
    const h = v.bottom - v.top;
    const w = refresh(Math.min(v.top, y) - h * 0.6, Math.max(v.bottom, y) + h * 0.6);
    syncLoots(w);
    // 作った足場：もう使っていないものは片づける
    const sup = supportOf(w);
    for (const bar of [...bars]) if (sup?.made !== bar) dropBar(bar);

    if (!sup) {
      intent = "足場がない：落ちる";
      await fall();
      return true;
    }
    restFree = !!sup.made || freeAt(sup, x);
    anchored = isAnchored(sup, v);
    if (rest && !anchored) rest = null;
    if (comfortable()) {
      intent = "落ち着いている";
      return false;
    }

    const wideBand = (): Band => ({
      ...band,
      y1: v.top + D.head + h * 0.2,
      y2: v.bottom - h * 0.22,
    });
    const pick = (b: Band = band, lateral = false) => pickIn(w, b, lateral);
    // 文字に重なっている：急いで退く
    hurry = !restFree && y - D.head >= v.top && y <= v.bottom;
    if (hurry) {
      intent = "文字に重なっている：急いで退く";
      emote("!", 700);
      if (!said.has("flee")) {
        said.add("flee");
        sayEvent("flee", true);
      }
    }

    // 画面の上に置いていかれた：いた所の真上（ヘッダーの裏）から、近くの目指す点へ放物線で降りてくる。
    // 出てくる横の位置は、いた位置のまま（行き先から決めると、いなかった所から現れて見える）
    if (y <= v.top + 2) {
      x = clamp(x, v.left + W / 2, v.right - W / 2);
      let t = pick(leadOf(band, v), true) ?? pick(band, true) ?? pick(wideBand(), true);
      if (!t) {
        t = makeRest(v, band);
        refresh(v.top - 40, v.bottom + h * 0.6);
      }
      y = v.top - W * 0.2;
      render();
      intent = "画面の上に置いていかれた：上から跳び込む";
      sayEvent("catchUp");
      // ヘッダーの裏から出てすぐ下へ（上がるとヘッダーに隠れたままになる）
      await leap(t.x, t.y, { crouch: false, rise: W * 0.05 });
      return true;
    }
    // 画面の下に置いていかれた：いた所の真下から、近くの目指す点へ放物線で跳び上がってくる
    if (y - D.head > v.bottom) {
      x = clamp(x, v.left + W / 2, v.right - W / 2);
      const t =
        pick(leadOf(band, v), true) ??
        pick(band, true) ??
        pick(wideBand(), true) ??
        makeRest(v, band);
      y = v.bottom + W * 0.4;
      render();
      intent = "画面の下に置いていかれた：下から跳び上がる";
      sayEvent("spring");
      await leap(t.x, t.y, { crouch: false });
      return true;
    }

    // 置いてある物を拾いに行く（立つ所がない・何度か試して届かない物はあきらめる）
    const loot = wantedLoot(v);
    const at = loot && standBy(loot, w);
    if (loot && (!at || loot.tries > 4)) loot.visited = true;
    else if (loot && at) {
      if (Math.abs(at.x - x) < 2 && Math.abs(at.y - y) < 2) {
        await swap(loot, v.top);
        return true;
      }
      loot.tries++;
      intent = "置いてある物を拾いに行く";
      const start = w.surfaces.indexOf(sup);
      const r = search(w, start, {
        y1: at.y - 1,
        y2: at.y + 1,
        x1: v.left,
        x2: v.right,
        at: at.x,
      });
      // 経路が行き先より下を通るとき（降りてから跳び上がる）は、行き過ぎて戻るように見えるので直接跳ぶ（#217）
      const dips = !!r && r.path.some((e) => w.surfaces[e.to]!.y > Math.max(y, at.y) + W * 0.5);
      if (r && r.cost < 1.5 && !dips) {
        if ((await advance(r, w)) && !r.first) await swap(loot, v.top);
      } else if (at.y < y - 4 && Math.abs(at.y - y) > W * 1.5) await spring(at.x, at.y);
      else await leap(at.x, at.y);
      return true;
    }

    // 下へ読み進めている最中：道を探さず、目指す点へ放物線で跳び降りる
    if (velocity() > 150) {
      const t = pick(leadOf(band, v), true) ?? pick(band, true) ?? pick(wideBand(), true);
      if (t && t.y > y + 4) {
        intent = "読み進めている：先回りして跳び降りる";
        await leap(t.x, t.y);
        return true;
      }
    }

    const start = w.surfaces.indexOf(sup);
    // 落ち着いていられる範囲にいるのに目指す点にいないだけなら、その範囲で近い目指す点へ。
    // そうでなければ中ほどを目指し、なければ落ち着いていられる範囲まで広げて探す
    const wb = wideBand();
    const inZone = y >= wb.y1 && y <= wb.y2;
    const r = inZone
      ? (search(w, start, wb) ?? search(w, start, band))
      : (search(w, start, band) ?? search(w, start, wb));
    // 上へ読み戻っている最中：すぐに跳んで届かなければ、跳び板で上がる
    if (velocity() < -150 && (!r || r.cost > 0.3)) {
      const t = pick(leadOf(band, v), true) ?? pick(band, true);
      if (t && t.y < y - 4) {
        intent = "読み戻っている：跳び板で上がる";
        await spring(t.x, t.y);
        return true;
      }
    }
    // 遠回りになるときは近道する：下へは跳び降り、上へは跳び板で
    // （ほぼ同じ高さなら跳ばずに走る）
    if (r && r.cost > 1.1) {
      const t = pick(band, true) ?? pick(wb, true);
      if (t && t.y > y + W * 0.5) {
        intent = "遠回りになる：近道して跳び降りる";
        await leap(t.x, t.y);
        return true;
      }
      if (t && t.y < y - W * 0.5) {
        intent = "遠回りになる：跳び板で上がる";
        await spring(t.x, t.y);
        return true;
      }
    }
    if (r) {
      intent = r.first ? "最短経路に沿って移動" : "目指す点まで歩く";
      await advance(r, w);
      return true;
    }
    intent = "経路がない：目指す点へ直接跳ぶ";
    // 経路がない：目指す点へ跳ぶ。どこにもなければ足場を作る
    const t = pick(band, true) ?? pick(wideBand(), true) ?? makeRest(v, band);
    if (t.y < y - 2) await spring(t.x, t.y);
    else await leap(t.x, t.y);
    return true;
  }

  /** 一手（歩いて移る・跳ぶ・降りる）を、表示する線にする。cx はその足場に着いたときの x */
  const edgeSegs = (e: Edge, A: Surface, B: Surface, cx: number) => {
    const segs: VizSeg[] = [];
    const walk = (x1: number, y1: number, x2: number, y2: number) =>
      segs.push({
        kind: "walk",
        pts: [
          [x1, y1],
          [x2, y2],
        ],
      });
    if (e.kind === "walk") {
      walk(cx, A.y, e.x, A.y);
      cx = clamp(e.x, B.x1, B.x2);
      if (Math.abs(B.y - A.y) > 0.5) walk(cx, A.y, cx, B.y);
    } else if (e.kind === "jump") {
      walk(cx, A.y, e.fromX, A.y);
      const rise = Math.max(0, A.y - B.y) + W * 0.45 + Math.abs(e.x - e.fromX) * 0.08;
      segs.push({ kind: "arc", pts: arc(e.fromX, A.y, e.x, B.y, rise) });
      cx = e.x;
    } else {
      const ex = e.edgeX - e.dir;
      walk(cx, A.y, ex, A.y);
      const lx = clamp(e.edgeX + e.dir * Math.max(16, W * 0.7), B.x1 + 2, B.x2 - 2);
      segs.push({ kind: "arc", pts: arc(ex, A.y, lx, B.y, W * 0.45 + Math.abs(lx - ex) * 0.08) });
      cx = lx;
    }
    return { segs, cx };
  };

  /**
   * 探索の結果を、表示するもの（選んだ経路の線・経由点・行き先・確定した足場・探索の木）にする。
   * どれも探索が実際に求めた値で、表示のために探索し直さない
   */
  const vizOf = (r: NonNullable<ReturnType<typeof search>>, w: World) => {
    const S = w.surfaces;
    const segs: VizSeg[] = [];
    const waypoints: VizPlan["waypoints"] = [];
    const found = vizShown ? r.explored() : [];
    const costOf = new Map(found.map((f) => [f.i, f.cost]));
    let cx = x;
    r.path.forEach((e, k) => {
      const B = S[e.to]!;
      const step = edgeSegs(e, S[r.from[k]!]!, B, cx);
      segs.push(...step.segs);
      cx = step.cx;
      waypoints.push({ x: cx, y: B.y, cost: costOf.get(e.to) ?? 0 });
    });
    const gy = S[r.goal]!.y;
    segs.push({
      kind: "walk",
      pts: [
        [cx, gy],
        [r.restX, gy],
      ],
    });
    const entryOf = new Map(found.map((f) => [f.i, f.x]));
    const tree: VizPlan["tree"] = [];
    for (const f of found) {
      if (!f.via || f.prev < 0) continue;
      const A = S[f.prev]!;
      // 着いたあとの歩きを除いた、移る動きの線（跳ぶ・降りるは放物線）
      const { segs: es } = edgeSegs(f.via, A, S[f.i]!, entryOf.get(f.prev) ?? A.x1);
      const move = es.filter((sg) => sg.kind === "arc");
      tree.push({ pts: (move.length ? move : es.slice(-1)).flatMap((sg) => sg.pts), cost: f.cost });
    }
    return {
      segs,
      goal: { x: r.restX, y: gy },
      waypoints,
      tree,
      explored: found.map((f) => ({ x1: S[f.i]!.x1, x2: S[f.i]!.x2, y: S[f.i]!.y, cost: f.cost })),
    };
  };

  /**
   * 経路の最初の一歩を進む（目指す点に着いていれば、そこまで歩く）。
   * 歩いているあいだに画面が大きく動いたら、経路が古くなっているのでやめる（次の一手で選び直す。#154）
   */
  async function advance(r: NonNullable<ReturnType<typeof search>>, w: World): Promise<boolean> {
    plan = {
      how: intent,
      ...vizOf(r, w),
      cost: r.cost,
      steps: r.steps,
      at: performance.now(),
    };
    following = true;
    try {
      return await step1(r, w);
    } finally {
      following = false;
    }
  }
  async function step1(r: NonNullable<ReturnType<typeof search>>, w: World): Promise<boolean> {
    const sy = scrollY;
    const stale = () => Math.abs(scrollY - sy) > innerHeight * 0.12;
    const walk = async (to: number) => {
      await walkTo(to, false, stale);
      return !stale();
    };
    if (!r.first) return walk(r.restX);
    const e = r.first;
    const B = w.surfaces[e.to]!;
    trace(e.kind, { x, y, to: B.y, cost: r.cost });
    if (e.kind === "walk") {
      if (!(await walk(e.x))) return false;
      // 隣の足場の上まで歩いてから乗り移る（端のすき間の手前で止まると、元の足場に戻ってしまう）
      if (x < B.x1 || x > B.x2) await walkTo(clamp(x, B.x1 + 0.5, B.x2 - 0.5));
      if (Math.abs(B.y - y) > 0.5) {
        y = B.y;
        render();
      }
      return true;
    } else if (e.kind === "jump") {
      if (!(await walk(e.fromX))) return false;
      await jumpTo(e.x, B.y);
      return true;
    }
    // 端まで歩き、小さく跳んで下の足場へ（真下へは落ちない）
    if (!(await walk(e.edgeX - e.dir * 1))) return false;
    const lx = clamp(e.edgeX + e.dir * Math.max(16, W * 0.7), B.x1 + 2, B.x2 - 2);
    await jumpTo(lx, B.y);
    return true;
  }

  /**
   * 画面に立てる場所がまったくないとき：棒を出して、そこに立つ。
   * 立つ所は、体が文字や画像にいちばん重ならない所を、落ち着いていられる範囲から選ぶ。
   * 文字が続く所では、画面の左右の端から体を半分ほど出してのぞく（読むのを妨げない。#221）
   */
  const makeRest = (v: ReturnType<typeof view>, band: Band) => {
    const h = v.bottom - v.top;
    const bw = D.body;
    const bh = D.head;
    const obs = world?.obstacles ?? [];
    const mid = (band.y1 + band.y2) / 2;
    const xs: number[] = [v.left + bw * 0.05, v.right - bw * 0.05];
    for (let cx = v.left + bw / 2; cx <= v.right - bw / 2; cx += 8) xs.push(cx);
    let cx = clamp(x, v.left + W, v.right - W);
    let cy = mid;
    let best = Infinity;
    for (let yy = v.top + D.head + h * 0.2; yy <= v.bottom - h * 0.22; yy += 6)
      for (const xx of xs) {
        const L = xx - bw / 2;
        const R = xx + bw / 2;
        const T = yy - bh;
        const B = yy + 4;
        let over = 0;
        for (const o of obs) {
          if (o.x2 <= L || o.x1 >= R || o.y2 <= T || o.y1 >= B) continue;
          over += (Math.min(R, o.x2) - Math.max(L, o.x1)) * (Math.min(B, o.y2) - Math.max(T, o.y1));
        }
        // 画面の外に隠れる分は少しだけ減点し、重ならないなら中ほど・今の位置の近くを選ぶ
        const hidden = 1 - (Math.min(R, v.right) - Math.max(L, v.left)) / bw;
        const score =
          over + hidden * bw * bh * 0.15 + Math.abs(yy - mid) * 0.5 + Math.abs(xx - x) * 0.05;
        if (score < best) {
          best = score;
          cx = xx;
          cy = yy;
        }
      }
    // 棒は画面の中に収める（端からのぞくときは、端に寄せて出す）
    makeBar(clamp(cx, v.left + W * 0.475, v.right - W * 0.475), cy);
    trace("makeRest", { cx, cy, best: Math.round(best) });
    sayEvent("makeRest", true);
    return { x: cx, y: cy };
  };

  let running = false;
  let looped = false;
  const visibleNow = () => {
    const v = view();
    return mode === "stand" && y - D.head >= v.top && y <= v.bottom;
  };
  /** 落ち着けなかった回数（続くときは間をあけて、休まず動き続けないようにする） */
  let restless = 0;
  async function run() {
    if (running || booting || mode === "hidden" || grabbed || isOff()) return;
    running = true;
    let settled = false;
    try {
      // 同じ所へ戻ってくる繰り返し（計画と実際のずれ）は打ち切る
      const seen: [number, number][] = [[x, y]];
      looped = false;
      for (let i = 0; i < 24; i++) {
        if (isOff()) break;
        if (mode !== "air") mode = "stand";
        const bx = x;
        const by = y;
        const moved = await step();
        mode = "stand";
        if (!moved) {
          settled = true;
          break;
        }
        if (grabbed) throw GRAB;
        if (Math.abs(x - bx) + Math.abs(y - by) < 1) break;
        if (seen.some(([sx, sy]) => Math.abs(sx - x) < 12 && Math.abs(sy - y) < 2)) {
          trace("loop", { x, y });
          looped = true;
          // 経路の計画が行き来している：落ち着いていられる範囲の、いちばん近い目指す点へ直接跳ぶ
          if (!comfortable()) {
            const v = view();
            const h = v.bottom - v.top;
            const w = refresh(v.top - h * 0.2, v.bottom + h * 0.2);
            const t = pickIn(w, {
              y1: v.top + D.head + h * 0.2,
              y2: v.bottom - h * 0.22,
              x1: v.left,
              x2: v.right,
            });
            if (t && Math.hypot(t.x - x, t.y - y) > 2) {
              if (t.y < y - W * 1.5) await spring(t.x, t.y);
              else await leap(t.x, t.y);
              mode = "stand";
              rest = { x, y };
              anchored = true;
            }
          }
          break;
        }
        seen.push([x, y]);
      }
      hurry = false;
      if (settled || comfortable()) plan = null;
      look(0, 0);
      follow();
      updateSpot();
      await atEnd();
    } catch (e) {
      // 掴まれた：掴まれている状態のまま。想定外のことが起きても止まらない（次のスクロールでやり直す）
      plan = null;
      if (e !== GRAB) mode = "stand";
    } finally {
      running = false;
      hurry = false;
    }
    if (grabbed) return;
    restless = settled || comfortable() ? 0 : restless + 1;
    // 繰り返しを打ち切ったときは、画面の中に見えていれば次のスクロールまでその場で待つ
    if (looped && visibleNow()) return;
    if (!comfortable()) wake(restless > 0 ? Math.min(4000, 400 * restless) : 0);
  }
  let wakeFrame = 0;
  let wakeTimer: number | undefined;
  const wake = (delay = 0) => {
    if (wakeFrame || wakeTimer !== undefined || isOff()) return;
    const go = () => {
      wakeFrame = 0;
      wakeTimer = undefined;
      if (!running && !busy && !grabbed) run();
    };
    if (delay > 0) wakeTimer = window.setTimeout(go, delay);
    else wakeFrame = requestAnimationFrame(go);
  };

  /** ページの終わりに来たら手を振る */
  async function atEnd() {
    const end = scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
    if (!end || stage) {
      wavedAtEnd = false;
      return;
    }
    if (wavedAtEnd) return;
    wavedAtEnd = true;
    look(0, -LOOK * 0.4);
    expr("happy", 1300);
    sayEvent("end", true);
    await done(
      arm.animate(
        [
          { opacity: 0, rotate: "0deg" },
          { opacity: 1, rotate: "40deg", offset: 0.12 },
          { rotate: "80deg", offset: 0.32 },
          { rotate: "35deg", offset: 0.52 },
          { rotate: "80deg", offset: 0.72 },
          { opacity: 1, rotate: "40deg", offset: 0.9 },
          { opacity: 0, rotate: "0deg" },
        ],
        { duration: 1300, easing: EASE_IO },
      ),
    );
  }

  /* ---------- 押す・掴む ---------- */
  const poke = () => {
    if (hop.getAnimations().some((a) => a.playState === "running")) return;
    hop.animate(
      [{ translate: "0 0" }, { translate: "0 -7px", offset: 0.45 }, { translate: "0 0" }],
      {
        duration: 560,
        easing: EASE_IO,
      },
    );
    expr(Math.random() < 0.5 ? "happy" : "wide", 600);
    itemReaction();
    // 今いる場所の説明（なければページの説明）を先に。言い終えた場所では、掴めること、ふだんの反応の順
    updateSpot();
    const about = aboutHere();
    const key = `about:${spotEl?.dataset.spot ?? "page"}`;
    if (about && !said.has(key)) {
      if (say(pickOne(about), true)) {
        said.add(key);
        void point(1900 + 600);
      }
    } else if (sayGrabHint(true)) return;
    else if (about && Math.random() < 0.5) {
      if (say(pickOne(about), true)) void point(1900 + 600);
    } else sayEvent("poke", true);
  };

  let press: { id: number; x0: number; y0: number; timer: number } | null = null;
  /** 掴んでいるポインター（画面座標）と、投げる勢いを測るための直近の位置 */
  let holdAt = { cx: 0, cy: 0 };
  let holdHist: [number, number, number][] = [];
  const HANG = () => W * 0.62;
  /** これより速く動かしながら放すと投げる（px/s） */
  const THROW = 320;

  const grab = () => {
    if (grabbed || !started) return;
    grabbed = true;
    interrupt = true;
    trace("grab", { x, y });
    mode = "held";
    hurry = false;
    rest = null;
    hush();
    setWalking(false);
    pose.getAnimations().forEach((a) => a.cancel());
    el.classList.add("is-held");
    document.documentElement.classList.add("buddy-dragging");
    expr("squint");
    emote("!", 900);
    sayEvent("grab", true);
    rememberGrabbed();
    look(0, -LOOK * 0.5);
    hop.style.transformBox = "view-box";
    hop.style.transformOrigin = "12px 6px";
    const loop = async () => {
      let last = performance.now();
      let swing = 0;
      while (grabbed) {
        const now = await frame();
        // 放された後の 1 フレームで傾きを書き戻さない（体が斜めのまま残る）
        if (!grabbed) break;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const tx = holdAt.cx + scrollX;
        const ty = holdAt.cy + scrollY + HANG();
        const k = 1 - Math.exp(-dt * 18);
        const px = x;
        x += (tx - x) * k;
        y += (ty - y) * k;
        y = Math.max(W, y);
        // 運ばれる向きと逆へ揺れる
        const target = clamp(-((x - px) / Math.max(dt, 0.001)) * 0.03, -28, 28);
        swing += (target - swing) * (1 - Math.exp(-dt * 10));
        hop.style.rotate = `${swing.toFixed(1)}deg`;
        render();
      }
    };
    void loop();
  };

  /**
   * 下に足場のない所（内容の外の余白など）で止まったとき：足もとに棒を組んで立ち、
   * 見えている高さの近い足場へ跳んで戻る。戻ったら true。impact は着いた勢い（落ちた高さ）
   */
  const rescue = async (made: Bar | null = null) => {
    const w = refresh(y - innerHeight * 0.75, y + innerHeight * 0.75);
    const v = view();
    // 見えている高さの足場を優先し、その中で今の位置に近い所（立てる幅のある区間）へ
    let best: { x: number; y: number } | null = null;
    let score = Infinity;
    for (const s of w.surfaces) {
      // 自分で組んだ足場（今立っている棒など）へは戻らない
      if (s.floor || s.made) continue;
      const seen = s.y > v.top + W && s.y < v.bottom - W * 0.2;
      for (const [a, b] of s.free) {
        if (b - a < D.body) continue;
        const px = clamp(x, Math.max(a, v.left) + D.body / 2, Math.min(b, v.right) - D.body / 2);
        if (px < a || px > b) continue;
        const d = Math.abs(px - x) + Math.abs(s.y - y) + (seen ? 0 : innerHeight);
        if (d < score) {
          best = { x: px, y: s.y };
          score = d;
        }
      }
    }
    if (!best) {
      if (made) dropBar(made);
      return false;
    }
    trace("rescue", { x, y, tx: best.x, ty: best.y });
    // 投げられて組んだ足場には着地済み。そっと放されたときは、ここで足もとに組む
    const bar = made ?? makeBar(x, y);
    mode = "stand";
    render();
    if (!made) await land(W * 0.3);
    expr();
    sayEvent("drop");
    await wait(420);
    if (grabbed) throw GRAB;
    try {
      if (best.y < y - W * 1.5) await spring(best.x, best.y);
      else await leap(best.x, best.y, { approach: false });
    } finally {
      dropBar(bar);
    }
    mode = "stand";
    return true;
  };

  const release = async () => {
    if (!grabbed) return;
    // 直近 0.1 秒の動きから、投げる勢いを決める
    const now = performance.now();
    const recent = holdHist.filter(([t]) => now - t < 110);
    let vx = 0;
    let vy = 0;
    if (recent.length >= 2) {
      const [t0, x0, y0] = recent[0]!;
      const [t1, x1, y1] = recent[recent.length - 1]!;
      const dt = Math.max(0.016, (t1 - t0) / 1000);
      vx = clamp((x1 - x0) / dt, -1600, 1600);
      vy = clamp((y1 - y0) / dt, -1600, 1600);
    }
    grabbed = false;
    holdHist = [];
    el.classList.remove("is-held");
    document.documentElement.classList.remove("buddy-dragging");
    hop.animate([{ rotate: hop.style.rotate || "0deg" }, { rotate: "0deg" }], {
      duration: 260,
      easing: EASE_OUT,
    });
    hop.style.rotate = "";
    hop.style.transformOrigin = "";
    hop.style.transformBox = "";
    expr("wide");
    trace("release", { x, y, vx, vy });
    running = true;
    try {
      // 勢いをつけて放されたら投げられる（その場で止まらない）。
      // そっと放されたとき、下に足場がなければ、足もとに棒を組んで立ち、足場のある所へ跳んで戻る
      const thrown = Math.hypot(vx, vy) > THROW;
      const w = refresh(y - innerHeight * 0.5, y + innerHeight * 1.5);
      let done = false;
      if (!thrown && overVoid(w, x, y)) done = await rescue();
      if (!done) {
        const r = await fall(vx, -Infinity, false, vy, true);
        // 組んだ足場に着いたら、足場のある所へ跳んで戻る（戻る先がなければ、そのまま落ちる）
        if (r.bar && !(await rescue(r.bar))) await fall();
        if (!r.bar) {
          expr();
          mode = "stand";
          sayEvent("drop");
          await wait(250);
        }
      }
    } catch (e) {
      if (e !== GRAB) mode = "stand";
    } finally {
      running = false;
    }
    if (!grabbed) {
      anchored = false;
      wake();
    }
  };

  hop.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  hop.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (!started || mode === "hidden" || press || grabbed) return;
    lastActive = performance.now();
    try {
      hop.setPointerCapture(e.pointerId);
    } catch {}
    holdAt = { cx: e.clientX, cy: e.clientY };
    holdHist = [[performance.now(), e.clientX, e.clientY]];
    // 押したまま少し待つか、動かすと掴む
    press = { id: e.pointerId, x0: e.clientX, y0: e.clientY, timer: window.setTimeout(grab, 320) };
  });
  hop.addEventListener("pointermove", (e) => {
    if (!press || e.pointerId !== press.id) return;
    holdAt = { cx: e.clientX, cy: e.clientY };
    holdHist.push([performance.now(), e.clientX, e.clientY]);
    if (holdHist.length > 12) holdHist.shift();
    if (!grabbed && Math.hypot(e.clientX - press.x0, e.clientY - press.y0) > 6) grab();
  });
  const endPress = (e: PointerEvent, cancel = false) => {
    if (!press || e.pointerId !== press.id) return;
    clearTimeout(press.timer);
    press = null;
    if (grabbed) void release();
    else if (!cancel) poke();
  };
  hop.addEventListener("pointerup", (e) => endPress(e));
  hop.addEventListener("pointercancel", (e) => endPress(e, true));
  hop.addEventListener("lostpointercapture", (e) => endPress(e, true));

  /* ---------- スクロール・画面の変化 ---------- */
  let lastY = scrollY;
  let settle: number | undefined;
  addEventListener(
    "scroll",
    () => {
      const now = performance.now();
      lastActive = now;
      if (now - scrollAt > 250) {
        scrollLog.length = 0;
        scrollFrom = now;
      }
      if (!scrollLog.length) scrollLog.push([now, lastY]);
      scrollLog.push([now, scrollY]);
      scrollAt = now;

      const dir = Math.sign(scrollY - lastY);
      if (dir) scrollDir = dir;
      lastY = scrollY;
      if (el.dataset.expr === "closed") expr();
      if (mode === "stand" && !running && dir) look(0, dir * LOOK);
      clearTimeout(settle);
      settle = window.setTimeout(() => {
        if (mode === "stand" && !running) {
          look(0, 0);
          follow();
          void atEnd();
        }
      }, 360);
      if (busy) interrupt = true;
      if (!comfortable()) {
        restless = 0;
        clearTimeout(wakeTimer);
        wakeTimer = undefined;
        wake();
      }
    },
    { passive: true },
  );

  // 足もとが動いた・消えたとき（画像の読み込み、絞り込み、画面の大きさ）。文字に重なったら退く
  let supportTimer: number | undefined;
  const checkSupport = () => {
    clearTimeout(supportTimer);
    supportTimer = window.setTimeout(() => {
      if (mode !== "stand" || running || booting || busy || grabbed) return;
      const w = refresh(y - innerHeight * 0.5, y + innerHeight * 0.5);
      syncLoots(w);
      let best: Surface | null = null;
      for (const s of w.surfaces)
        if (
          x >= s.x1 - 1 &&
          x <= s.x2 + 1 &&
          Math.abs(s.y - y) < W &&
          (!best || Math.abs(s.y - y) < Math.abs(best.y - y))
        )
          best = s;
      if (best && Math.abs(best.y - y) > 0.5) {
        y = best.y;
        render();
      }
      if (best) {
        restFree = !!best.made || freeAt(best, x);
        anchored = isAnchored(best, view());
      }
      if (!best || !comfortable()) wake();
    }, 140);
  };
  new ResizeObserver(checkSupport).observe(document.body);
  addEventListener("resize", checkSupport);
  // 幅が変わったら、置いてある物はその場で置き直す（待つと、画面の外に残った物の分だけスマホが
  // ページを縮小して表示した。相棒が立っているかどうかに関係なく動かしてよい）
  addEventListener("resize", () => {
    if (loots.length) syncLoots(null);
  });
  setInterval(() => {
    if (document.visibilityState === "visible") checkSupport();
  }, 1000);

  /* ---------- 落ち着いているときの小さな動き ---------- */
  const fidgets: (() => Promise<void>)[] = [
    // あたりを見回す
    async () => {
      look(-LOOK, 0);
      await wait(500);
      if (interrupt) return;
      look(LOOK, 0);
      await wait(500);
    },
    // その場で小さく跳ねる
    async () => {
      expr("happy", 900);
      emote("♪", 1000);
      await done(
        hop.animate(
          [
            { translate: "0 0" },
            { translate: "0 -5px", offset: 0.25 },
            { translate: "0 0", offset: 0.5 },
            { translate: "0 -5px", offset: 0.75 },
            { translate: "0 0" },
          ],
          { duration: 760, easing: EASE_IO },
        ),
      );
    },
    // 足もとの文字をのぞき込む
    async () => {
      look(LOOK * 0.5, LOOK);
      await done(
        pose.animate(
          [
            { rotate: "0deg" },
            { rotate: `${face * 10}deg`, offset: 0.3 },
            { rotate: `${face * 10}deg`, offset: 0.7 },
            { rotate: "0deg" },
          ],
          { duration: 1400, easing: EASE_IO },
        ),
      );
    },
    // 持ち物で遊ぶ
    async () => {
      itemReaction();
      await wait(760);
    },
    // 伸びをして、あくび
    async () => {
      expr("closed", 900);
      await done(
        pose.animate(
          [
            { scale: "1 1" },
            { scale: "0.9 1.14", offset: 0.4 },
            { scale: "0.9 1.14", offset: 0.6 },
            { scale: "1 1" },
          ],
          {
            duration: 1000,
            easing: EASE_IO,
          },
        ),
      );
    },
    // 座りこむ
    async () => {
      await done(
        pose.animate(
          [
            { scale: "1 1" },
            { scale: "1.08 0.8", offset: 0.15 },
            { scale: "1.08 0.8", offset: 0.85 },
            { scale: "1 1" },
          ],
          {
            duration: 1800,
            easing: EASE_IO,
          },
        ),
      );
    },
    // くるりと向きを変える
    async () => {
      setFace(face === 1 ? -1 : 1);
      await wait(600);
      if (interrupt) return;
      setFace(face === 1 ? -1 : 1);
      await wait(200);
    },
    // ？ と首をかしげる
    async () => {
      emote("?", 1100);
      await done(
        hop.animate(
          [
            { rotate: "0deg" },
            { rotate: "-9deg", offset: 0.3 },
            { rotate: "-9deg", offset: 0.7 },
            { rotate: "0deg" },
          ],
          {
            duration: 1100,
            easing: EASE_IO,
          },
        ),
      );
    },
  ];
  /** 入口：ロゴの部品を跳び移る */
  /** 入口で前にいた所（行き来を避けて、毎回ちがう所へ移る） */
  let lastSpot: { x: number; y: number } | null = null;
  const hopAround = async () => {
    if (!world) return false;
    const v = view();
    const cands: { x: number; y: number; from?: number }[] = [];
    const back: typeof cands = [];
    // 入口は画面の中を広く移り歩く（ほかのページは近くの足場だけ）
    const far = stage ? W * 12 : W * 6;
    const high = stage ? W * 4 : W * 3;
    // 入口は文字の部品（幅が体の 1 体分ほど）を跳び移る。leap に任せて走って寄ると、部品の端から
    // 体が外へ出て、下へ届かないときは端から走り出て床まで落ちる。入口では、今の足場の上で
    // 体がはみ出さない所から 1 回の跳躍で届く所だけを選び、踏み切り点まで歩いてから直接跳ぶ
    const sup = stage ? supportOf(world) : null;
    const span: readonly number[] | null | undefined =
      sup && (sup.made ? [sup.x1, sup.x2] : sup.free.find(([a, b]) => x >= a - 1 && x <= b + 1));
    const lo = span ? Math.min(x, span[0]! + D.body / 2) : x;
    const hi = span ? Math.max(x, span[1]! - D.body / 2) : x;
    /**
     * 踏み切り点（今の足場の上）。1 回の跳躍で届かなければ null。
     * 入口は読み進めるページではないので、同じ高さ・上へも体 3.2 個分まで跳ぶ（部品の細いスマホ幅でも移り歩ける）
     */
    const takeoff = (px: number, py: number) => {
      const { min } = leapSpan(py - y);
      const max = Math.max(leapSpan(py - y).max, W * 3.2);
      const dir = Math.sign(px - x);
      const from = clamp(px - dir * clamp(Math.abs(px - x), min, max), lo, hi);
      const d = Math.abs(px - from);
      return d >= min - 1 && d <= max + 1 && Math.sign(px - from) === dir ? from : null;
    };
    for (const s of world.surfaces)
      if (s.y > v.top + D.head && s.y < v.bottom - 8)
        for (const px of anchorsOf(s, v.left, v.right)) {
          if (
            Math.abs(px - x) <= (stage ? W * 0.7 : W) ||
            Math.abs(px - x) >= far ||
            Math.abs(s.y - y) >= high
          )
            continue;
          // 前にいた所へは戻らない。入口では、ほかに行ける所がないときだけ戻る（k の縦棒の上など）
          const prev =
            !!lastSpot && Math.abs(px - lastSpot.x) < W && Math.abs(s.y - lastSpot.y) < 2;
          if (!stage) {
            if (!prev) cands.push({ x: px, y: s.y });
            continue;
          }
          const from = takeoff(px, s.y);
          if (from !== null) (prev ? back : cands).push({ x: px, y: s.y, from });
        }
    const t = pickOne(cands.length ? cands : back);
    if (!t) return false;
    lastSpot = { x, y };
    mode = "busy";
    if (t.from === undefined) await leap(t.x, t.y);
    else {
      if (Math.abs(t.from - x) > 1) await walkTo(t.from);
      if (grabbed) throw GRAB;
      // 歩くあいだにスクロールされたら跳ばない（踏み切り点に着いていない）
      if (Math.abs(t.from - x) <= 1) await leap(t.x, t.y, { approach: false });
    }
    mode = "stand";
    rest = { x, y };
    anchored = true;
    return true;
  };
  const idle = () => {
    setTimeout(
      async () => {
        if (mode === "stand" && !running && !booting && !busy && !grabbed && comfortable()) {
          busy = true;
          interrupt = false;
          try {
            // 入口では眠らず、1.5 秒ずつ止まりながら別の所へ移る（話したあとも移る）
            if (stage) {
              if (chatter()) await wait(1600);
              if (!(await hopAround())) await pickOne(fidgets)!();
            } else if (performance.now() - lastActive > 30000) {
              // 眠る（スクロールするか、動かすと起きる）
              expr("closed");
              sayEvent("sleep");
              while (!interrupt && !grabbed && performance.now() - lastActive > 30000) {
                emote("z", 1400);
                await wait(1600);
              }
              if (el.dataset.expr === "closed") expr();
            } else if (chatter()) await wait(1200);
            else await pickOne(fidgets)!();
          } catch {
            // 掴まれた
          } finally {
            look(0, 0);
            follow();
            busy = false;
            if ((mode as string) === "busy") mode = "stand";
          }
          if (!grabbed && !comfortable()) wake();
        }
        idle();
      },
      // 入口は一定の間（1.5 秒）を置いて次の動きへ
      stage ? 1500 : 5000 + Math.random() * 6000,
    );
  };

  /* ---------- 入口：画面を押すと反応する ---------- */
  if (stage) {
    stage.addEventListener("pointerdown", (e) => {
      if (mode !== "stand" || running || booting || busy || grabbed) return;
      setFace(e.clientX + scrollX > x ? 1 : -1);
      look(LOOK, e.clientY - (y - scrollY) > 0 ? LOOK * 0.5 : -LOOK * 0.5);
      expr("wide", 700);
      emote("!", 800);
      window.setTimeout(() => {
        sayEvent("tap", true);
      }, 900);
    });
  }

  /* ---------- ページを移るとき：画面上の位置を残す ---------- */
  // 移る直前（pageswap）だけで残すと、負荷が高いときに新しいページが先に読みに来て、位置が渡らない
  // （別のプロセスなので順番が保証されない。#231）。移り始めた時点（navigate）でも残しておく
  const handOff = () => {
    if (mode === "hidden" || isOff()) return;
    const vx = x - scrollX;
    const vy = y - scrollY;
    if (vy < 0 || vy - W > innerHeight || vx < 0 || vx > innerWidth) return;
    try {
      // 反応の一言を喋っている途中なら、続きを新しいページで言い終える。
      // 場所の説明は前のページのことなので持ち越さない（新しいページの説明と取り違えるため。#240）
      const text = sayWidth && sayEl && sayReaction ? (sayEl.dataset.text ?? "") : "";
      const talk = text
        ? {
            text,
            n: [...(sayEl?.textContent ?? "")].length,
            left: Math.max(900, sayEnd - performance.now()),
            width: sayWidth,
            shift: sayEl?.style.getPropertyValue("--say-shift") ?? "0px",
          }
        : null;
      sessionStorage.setItem(
        STORE,
        JSON.stringify({ vx, vy, face, item: el.dataset.holding, talk, t: Date.now() }),
      );
    } catch {}
  };
  addEventListener("pageswap", () => {
    handOff();
    if (mode !== "hidden") el.style.viewTransitionName = "buddy";
  });
  // Navigation API（Chromium）。同じサイトの別のページへ移るときだけ
  const nav = (window as { navigation?: EventTarget }).navigation;
  nav?.addEventListener("navigate", (e) => {
    const n = e as Event & {
      destination: { url: string; sameDocument: boolean };
      hashChange: boolean;
    };
    if (n.hashChange || n.destination.sameDocument) return;
    if (new URL(n.destination.url).origin !== location.origin) return;
    handOff();
  });
  // 戻る・進むでページがそのまま戻ってきたとき
  addEventListener("pageshow", (e) => {
    if (e.persisted) {
      el.style.viewTransitionName = "";
      wake();
    }
  });

  // 検証用：?buddy-debug のとき（同じタブでは以後も）、状態と測った足場を外から読めるようにする
  // （E2E と scripts/companion-stress.mjs で使う）
  let debug = location.search.includes("buddy-debug");
  try {
    if (debug) sessionStorage.setItem("kume-buddy-debug", "1");
    else debug = sessionStorage.getItem("kume-buddy-debug") === "1";
  } catch {}
  if (debug)
    Object.assign(window, {
      __buddy: {
        world: () => refresh(scrollY - innerHeight * 0.2, scrollY + innerHeight * 1.2),
        state: () => ({
          x,
          y,
          mode,
          running,
          busy,
          restFree,
          anchored,
          phase,
          intent,
          comfortable: comfortable(),
          holding: el.dataset.holding,
          loots: loots.map((l) => ({ item: l.item, x: l.x, y: l.y })),
        }),
        trace: () => traces.join(String.fromCharCode(10)),
        /** その点で立っていることになる足場 [x1, x2, y]（#324） */
        supportAt: (px: number, py: number) => {
          const s = supportOf(
            refresh(scrollY - innerHeight * 0.2, scrollY + innerHeight * 1.2),
            px,
            py,
          );
          return s && [s.x1, s.x2, s.y];
        },
        plan: () => {
          const v = view();
          const h = v.bottom - v.top;
          const w = refresh(Math.min(v.top, y) - h * 0.6, Math.max(v.bottom, y) + h * 0.6);
          const sup = supportOf(w);
          if (!sup) return null;
          const band = bandOf(v);
          const wb = { ...band, y1: v.top + D.head + h * 0.2, y2: v.bottom - h * 0.22 };
          const start = w.surfaces.indexOf(sup);
          return {
            sup: [sup.x1, sup.x2, sup.y, sup.free],
            anchors: anchorsOf(sup, v.left, v.right),
            band,
            wb,
            body: D.body,
            r1: search(w, start, wb),
            r2: search(w, start, band),
          };
        },
      },
    });

  /* ---------- 経路探索の可視化（フッターの切り替え。scripts/companion-viz.ts） ---------- */
  const probe: VizProbe = {
    // 足場を測るが、相棒の world は書き換えない（表示の有無で動きを変えない。#374）
    scan: () => {
      const v = view();
      const h = v.bottom - v.top;
      const w = measure(v.top - h * 0.3, v.bottom + h * 0.3, bars, D.head, D.body + 6);
      const anchors: [number, number][] = [];
      for (const q of w.surfaces)
        if (q.y >= v.top && q.y <= v.bottom)
          for (const a of anchorsOf(q, v.left, v.right)) anchors.push([a, q.y]);
      return {
        surfaces: w.surfaces.map((q) => ({
          x1: q.x1,
          x2: q.x2,
          y: q.y,
          free: q.free,
          made: !!q.made,
          floor: !!q.floor,
        })),
        obstacles: w.obstacles,
        anchors,
        loots: loots.map((l) => ({ x: l.x, y: l.y, item: l.item })),
      };
    },
    // 毎フレーム呼ぶ。目標帯はスクロールに合わせて求め直す（測定より安い）
    live: () => {
      const v = view();
      const h = v.bottom - v.top;
      const band = bandOf(v);
      const lead = sustained() ? leadOf(band, v) : null;
      return {
        x,
        y,
        W,
        body: D.body,
        head: D.head,
        mode,
        phase,
        intent,
        vel: velocity(),
        flight,
        plan,
        view: { top: v.top, bottom: v.bottom },
        // 速さが 0 のときの目標帯の中心（bandOf と同じ式）
        restMid:
          (Math.max(v.top + D.head + 8, v.top + D.head + h * 0.34) +
            Math.min(v.bottom - 8, v.top + h * 0.62)) /
          2,
        band: [band.y1, band.y2],
        lead: lead ? [lead.y1, lead.y2] : null,
        wide: [v.top + D.head + h * 0.2, v.bottom - h * 0.22],
      };
    },
  };
  const vizButtons = [...document.querySelectorAll<HTMLButtonElement>("[data-viz-toggle]")];
  let vizEnabled = false;
  let unmountViz: (() => void) | null = null;
  const setViz = async (on: boolean) => {
    vizEnabled = on;
    vizShown = on;
    try {
      if (on) localStorage.setItem(VIZ_STORE, "1");
      else localStorage.removeItem(VIZ_STORE);
    } catch {}
    for (const b of vizButtons) b.setAttribute("aria-pressed", String(on));
    if (!on) {
      unmountViz?.();
      unmountViz = null;
      return;
    }
    if (unmountViz) return;
    try {
      const m = await import("./companion-viz");
      // 読み込み中の切り替えを反映し、同じモジュールを待っている処理があっても一度だけ開く。
      if (vizEnabled && !unmountViz) unmountViz = m.mountViz(probe, () => void setViz(false));
    } catch {
      if (vizEnabled) void setViz(false);
    }
  };
  for (const b of vizButtons) {
    b.hidden = false;
    b.addEventListener("click", () => void setViz(!vizEnabled));
  }

  /* ---------- 始まり ---------- */
  /**
   * 入口のロゴが組み上がり終わるのを待つ。入口のスクリプト（scripts/entrance.ts）が終わったときに
   * data-built を付ける。どちらのスクリプトが先に動くかは決まっていないので、アニメーションを探さず
   * 印を待つ（#322）。印が付かないとき（動きを減らす設定の切り替えなど）も、決まった時間で先へ進む
   */
  const logoBuilt = () =>
    new Promise<void>((resolve) => {
      const logo = document.querySelector("[data-logo-wrap] [data-kume]");
      if (!logo || logo.hasAttribute("data-built")) return resolve();
      const ob = new MutationObserver(() => {
        if (!logo.hasAttribute("data-built")) return;
        ob.disconnect();
        resolve();
      });
      ob.observe(logo, { attributes: true, attributeFilter: ["data-built"] });
      window.setTimeout(() => {
        ob.disconnect();
        resolve();
      }, 4000);
    });

  /**
   * 現れて、最初の目指す点へ降りるまで（前のページから来た・入口・直接開いた）。終わったら begin が
   * ふだんの移動を始める
   */
  const boot = async () => {
    // 前のページから来たかを決める前に、前のページの位置を置き終える（Companion.astro）。先読みしたページが
    // 表示に切り替わるときは、こちらが先に起動することがあり、置かれる前に「直接開いた」と決めると、
    // あとから付く画面基準の配置（fixed）が残り、スクロールした分だけずれて描かれる（#318）
    (window as { __buddyPlace?: () => void }).__buddyPlace?.();
    try {
      if (localStorage.getItem(VIZ_STORE) === "1") void setViz(true);
    } catch {}
    blink();
    idle();
    if (el.hasAttribute("data-arrive")) {
      // 前のページから一緒に来た：遷移が終わるのを待ち、その場から目指す点へ跳び降りる
      try {
        // 遷移の合図が来ないブラウザでも、少し待てば動き出す
        const vt = await Promise.race([
          (window as unknown as { __pageReveal?: Promise<ViewTransition | null> }).__pageReveal,
          wait(1500).then(() => null),
        ]);
        await Promise.race([vt?.finished, wait(2500)]);
        // 見出しの文字が現れ終わるのを待つ（現れる途中の文字は下にずれていて、そこへ降りると
        // 文字が止まったあとに足もとがずれてカクつく。#217）
        const settling = document
          .getAnimations()
          .filter(
            (an) =>
              an.playState === "running" &&
              an.effect?.getTiming().iterations !== Infinity &&
              !(an.effect as KeyframeEffect | null)?.pseudoElement &&
              !el.contains((an.effect as KeyframeEffect | null)?.target ?? null),
          );
        await Promise.race([Promise.allSettled(settling.map((an) => an.finished)), wait(1200)]);
        // 入口へ戻ったとき：ロゴは遷移が終わってから組み上がる。組み上がる前の部品に降りない（#322）
        if (stage) await logoBuilt();
      } catch {}
      const r = el.getBoundingClientRect();
      x = r.left + r.width / 2 + scrollX;
      y = r.bottom + scrollY;
      face = el.dataset.face === "-1" ? -1 : 1;
      el.style.position = "";
      el.style.viewTransitionName = "";
      el.removeAttribute("data-arrive");
      // 前のページで喋っていた一言の続き（インラインスクリプトが途中まで出している）
      let carried = false;
      try {
        const talk = JSON.parse(el.dataset.talk ?? "null") as {
          text: string;
          n: number;
          left: number;
          width: number;
        } | null;
        delete el.dataset.talk;
        if (talk && sayEl) {
          carried = true;
          sayReaction = true;
          sayEl.dataset.text = talk.text;
          sayWidth = talk.width;
          lastSay = performance.now();
          typeOut([...talk.text], talk.n, talk.left);
          keepUntil = sayEnd;
          // 引っ込めるときの動きは戻す（インラインスクリプトが出す動きを止めている）
          requestAnimationFrame(() => sayEl.style.removeProperty("transition"));
        }
      } catch {}
      el.classList.add("is-on");
      render();
      mode = "stand";
      started = true;
      const v = view();
      const w = refresh(Math.min(y, v.top) - 40, v.bottom + innerHeight * 0.5);
      if (!supportOf(w)) {
        const t =
          pickIn(w, bandOf(v), true) ??
          pickIn(w, { ...v, y1: v.top + D.head, y2: v.bottom - 8, x1: v.left, x2: v.right });
        trace("arrive", { x, y, t });
        try {
          // 目指す点へ跳んで向かう。高いときは跳び板で上がる（落ちると画面の下まで行き、
          // 戻るのに時間がかかる。#154・#168）。目指す点がないときだけ落ちる
          if (t && t.y < y - W * 1.5) await spring(t.x, t.y);
          else if (t) await leap(t.x, t.y);
          else await fall();
        } catch {
          // 掴まれた（掴まれた状態のまま。#321）
        }
      }
      if (!grabbed) mode = "stand";
      if (carried)
        window.setTimeout(() => say(pickOne(lines.arrive)), sayEnd - performance.now() + 600);
      else say(pickOne(lines.arrive), true);
      placeLoots();
      return;
    }
    if (stage) {
      // 入口：ロゴが組み上がるのを待ち、画面の上からロゴの上へ跳び込んでくる
      let seen = false;
      try {
        seen = sessionStorage.getItem("kume-entered") === "1";
      } catch {}
      await Promise.all([wait(seen ? 800 : 1700), logoBuilt()]);
      const v = view();
      const w = refresh(v.top, v.bottom);
      const logo = document.querySelector("[data-logo-wrap]")?.getBoundingClientRect();
      const inLogo = logo
        ? {
            y1: logo.top + scrollY,
            y2: logo.bottom + scrollY,
            x1: logo.left + scrollX,
            x2: logo.right + scrollX,
          }
        : { y1: v.top, y2: v.bottom, x1: v.left, x2: v.right };
      x = (v.left + v.right) / 2;
      const t =
        pickIn(w, inLogo) ??
        pickIn(w, { y1: v.top + D.head, y2: v.bottom - 8, x1: v.left, x2: v.right });
      x = t ? t.x - W * 3 : x;
      y = v.top - W * 0.2;
      render();
      el.classList.add("is-on");
      mode = "stand";
      started = true;
      try {
        if (t) await leap(t.x, t.y, { crouch: false, rise: W * 0.8 });
        else await fall();
        rest = { x, y };
      } catch {
        // 掴まれた（掴まれた状態のまま。#321）
      }
      if (!grabbed) mode = "stand";
      expr("happy", 1000);
      say(pickOne(lines.arrive), true);
      placeLoots();
      return;
    }
    // 直接開いた：見出しの目印の位置で、面の内側から顔を出す
    const spawn = [...document.querySelectorAll<HTMLElement>("[data-buddy]")].find((s) => {
      const r = s.getBoundingClientRect();
      return r.bottom > header() && r.top < innerHeight && r.width > 0;
    });
    // 見出しの文字が現れ終わってから測る（現れる途中は文字が下にずれている）
    await wait(
      spawn ? parseFloat(getComputedStyle(spawn).getPropertyValue("--buddy-delay")) || 200 : 200,
    );
    const settling =
      spawn?.parentElement?.closest("h1, section, div")?.getAnimations({ subtree: true }) ?? [];
    await Promise.allSettled(
      settling
        .filter((an) => an.effect?.getTiming().iterations !== Infinity)
        .map((an) => an.finished),
    );
    if (spawn) {
      const r = spawn.getBoundingClientRect();
      x = r.left + r.width / 2 + scrollX;
      y = r.bottom + scrollY;
      rest = { x, y };
    } else {
      const v = view();
      const w = refresh(v.top, v.bottom);
      const t =
        pickIn(w, bandOf(v)) ??
        pickIn(w, { y1: v.top + D.head, y2: v.bottom - 8, x1: v.left, x2: v.right });
      if (t) {
        x = t.x;
        y = t.y;
      } else {
        x = v.right - W * 2;
        y = v.top - 1;
      }
    }
    render();
    el.classList.add("is-on");
    mode = "stand";
    started = true;
    await done(
      hop.animate([{ translate: "0 42px" }, { translate: "0 0" }], {
        duration: 720,
        easing: EASE_TURN,
        fill: "backwards",
      }),
    );
    say(pickOne(lines.arrive));
    placeLoots();
  };
  const begin = async () => {
    try {
      await boot();
    } catch {
      // 想定外のことが起きても、ふだんの移動は始める
      if (!grabbed && mode !== "hidden") mode = "stand";
    } finally {
      booting = false;
    }
    run();
  };

  // 消しているときは始めず、表示に切り替えたときに始める（#264）。
  // 動いている途中で消したら一言を引っ込めて止まり、表示に戻したらその場から動き出す
  let begun = false;
  const prerendering = () => !!(document as Document & { prerendering?: boolean }).prerendering;
  const start = () => {
    // 先読み中は始めない。先読み中にも届く合図（pageshow で当て直す表示の切り替え）で始めると、
    // 前のページの位置が残る前に「直接開いた」と決めてしまう（#318）
    if (begun || isOff() || prerendering()) return;
    begun = true;
    void begin();
  };
  addEventListener("kume-character", () => {
    if (isOff()) hush();
    else if (begun) wake();
    else start();
  });
  // 先読みしたページでは、表示に切り替わってから始める（前のページから一緒に来たかは、そのとき分かる）
  if (prerendering()) document.addEventListener("prerenderingchange", start, { once: true });
  else start();
}
