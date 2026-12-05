/**
 * 相棒（components/Companion.astro）の振る舞い。装飾なので、動かなくても情報は欠けない。
 *
 * - 足場：ページの文字の行（字形の上端）・画像・図の部品・枠線・背景のある箱・見出しの線。
 *   上に文字などが重なる場所では立ち止まらない（通り道としては使う）
 * - スクロールについてくる：画面の上下の端に近づくと、画面の中ほどの足場へ移る。
 *   経路は「歩く」「端から落ちる」「跳ぶ（高さと距離に上限）」の組み合わせを最短時間で探す
 * - やむを得ないときだけ足場を作る：届かない高さへはリフト（棒）で上がる。画面に足場がなければ棒を出して立つ
 * - 画面の外に置いていかれたら：上ならヘッダーの裏から落ちてくる。下ならリフトで上がってくる
 * - 落ちた高さに応じて着地が変わる（つぶれ・砂ぼこり・目を回す）。弾み（オーバーシュート）は使わない
 * - ページを移るとき：相棒だけがその場に残り（View Transitions の buddy）、新しいページの足場へ降りる
 * - 目はポインターとスクロールの向きを追い、ときどき瞬きする。押すと跳ねて持ち物が動く。ページの終わりで手を振る
 * 動きを減らす設定では動かさない（相棒は出さず、見出しの静止版が見える）。
 */

const STORE = "kume-buddy";
/** 重力（px/s²） */
const G = 3000;
const EASE_TURN = "cubic-bezier(0.7, 0, 0.18, 1)";
const EASE_IO = "cubic-bezier(0.65, 0, 0.35, 1)";
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";
/** 目が動ける範囲（SVG の単位） */
const LOOK = 1.3;

interface Surface {
  x1: number;
  x2: number;
  y: number;
  /** 立ち止まれる区間（上に物が重ならない） */
  free: [number, number][];
  made?: Bar;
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

interface Lines {
  item: string;
  arrive: string[];
  spots?: Record<string, { item?: string; say?: string[] }>;
  events: Record<string, string[]>;
}

/* =========================================================================
 * 足場を測る
 * ========================================================================= */

const SKIP =
  ".site-header, .skip-link, [data-companion], [data-buddy], .buddy-dust, .buddy-bar, [hidden], dialog:not([open])";
const REPLACED = new Set(["IMG", "VIDEO", "CANVAS", "IFRAME"]);
const SHAPES = "path, rect, circle, ellipse, polygon, polyline, line";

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
const flagsOf = new WeakMap<Element, Flags>();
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
      cs.backgroundImage !== "none",
    bt: width(cs.borderTopWidth, cs.borderTopStyle, cs.borderTopColor),
    bb: width(cs.borderBottomWidth, cs.borderBottomStyle, cs.borderBottomColor),
    bottom: el.dataset.perch === "bottom",
  };
  flagsOf.set(el, f);
  return f;
}

/**
 * 相棒自身の部品などは足場にしない。
 * まだ現れていない要素（data-reveal）は足場に含める：画面の外を落ちるときに素通りしないように。
 * 画面に入るとすぐ現れ、少し下にずれていた分は足もとの確認（checkSupport）で合わせる
 */
function hiddenEl(el: Element) {
  return !!el.closest(SKIP);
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
    } else if (f.bt) surface(r.left, r.right, r.top);
    if (f.bb) surface(r.left, r.right, r.bottom - f.bb);
    if (f.bottom) surface(r.left, r.right, r.bottom - 1);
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
    }
    if (!parentOk) continue;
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
  surfaces.push({ x1: 0, x2: docW, y: docH - 1, free: [] });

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

export function initCompanion() {
  const el = document.querySelector<HTMLElement>("[data-companion]");
  if (!el) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const hop = el.querySelector<SVGGElement>("[data-buddy-hop]")!;
  const pose = el.querySelector<SVGGElement>("[data-buddy-pose]")!;
  const eyes = el.querySelector<SVGGElement>("[data-buddy-eyes]")!;
  const arm = el.querySelector<SVGRectElement>("[data-arm]")!;
  const sayEl = el.querySelector<HTMLElement>("[data-say]");
  let lines: Lines = { item: el.dataset.holding ?? "box", arrive: [], events: {} };
  try {
    lines = {
      ...lines,
      ...JSON.parse(document.getElementById("companion-lines")?.textContent ?? "{}"),
    };
  } catch {}
  const pageItem = lines.item;

  // 大きさから決まる値（px）
  let W = el.offsetWidth || 44;
  const dims = () => {
    W = el.offsetWidth || 44;
    return {
      /** 体の幅（立ち止まるのに要る幅） */
      body: W * 0.45,
      /** 頭の上に要る空き */
      head: W * 0.56,
      walk: Math.max(170, W * 4),
      run: Math.max(420, W * 9.5),
      jumpUp: W * 2.6,
      jumpDown: W * 6,
      jumpX: W * 4.4,
    };
  };
  let D = dims();

  // 状態（足もとの中心。文書座標）
  let x = 0;
  let y = 0;
  let face: 1 | -1 = 1;
  let mode: "hidden" | "stand" | "air" | "busy" = "hidden";
  let restFree = false;
  let busy = false;
  let world: World | null = null;
  const bars: Bar[] = [];
  let wavedAtEnd = false;
  /** 検証用の記録（直近だけ） */
  const traces: string[] = [];
  const trace = (k: string, o: object) => {
    traces.push(
      `${Math.round(performance.now())} ${k} ${JSON.stringify(o, (_, v) => (typeof v === "number" ? Math.round(v) : v))}`,
    );
    if (traces.length > 40) traces.shift();
  };
  /** スクロールの速さ（px/s、下向きが正）。先回りに使う */
  let scrollVel = 0;
  let scrollAt = 0;
  // 一気に飛ぶスクロール（キー・ページ内リンク）は速さに数えすぎない
  const velocity = () => (performance.now() - scrollAt > 250 ? 0 : clamp(scrollVel, -2400, 2400));

  const render = () => {
    const docW = document.documentElement.clientWidth;
    x = clamp(x, W / 2, docW - W / 2);
    el.style.translate = `${(x - W / 2).toFixed(1)}px ${(y - W).toFixed(1)}px`;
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

  /* ---------- 目 ---------- */
  const look = (lx: number, ly: number) => {
    eyes.style.translate = `${lx.toFixed(2)}px ${ly.toFixed(2)}px`;
  };
  const eyeRects = [...eyes.querySelectorAll("rect")];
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
  document.documentElement.addEventListener("pointerleave", () => {
    pointer = undefined;
    if (mode === "stand") look(0, 0);
  });

  const blink = () => {
    if (mode !== "hidden" && document.visibilityState === "visible") eyeShape(0.12, 200);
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

  /* ---------- 喋る ---------- */
  let lastSay = -Infinity;
  let sayTimer: number | undefined;
  const said = new Set<string>();
  /** 吹き出しで一言。続けて喋りすぎないよう、急ぎでなければ間をあける */
  const say = (text: string | undefined, urgent = false, spot = false) => {
    if (!text || !sayEl) return;
    const now = performance.now();
    if (!urgent && now - lastSay < 4200) return;
    // 同じ一言は続けて言わない
    if (sayEl.classList.contains("is-on") && sayEl.textContent === text) return;
    lastSay = now;
    spotSaying = spot;
    sayEl.textContent = text;
    sayEl.style.setProperty("--say-shift", "0px");
    // 画面の左右からはみ出さないようにずらす（しっぽは相棒の上に残す）
    const r = sayEl.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const room = r.width / 2 - 10;
    const shift = r.left < 8 ? 8 - r.left : r.right > vw - 8 ? vw - 8 - r.right : 0;
    sayEl.style.setProperty("--say-shift", `${clamp(shift, -room, room).toFixed(1)}px`);
    sayEl.classList.add("is-on");
    clearTimeout(sayTimer);
    sayTimer = window.setTimeout(() => sayEl.classList.remove("is-on"), 1700 + text.length * 110);
  };
  const sayEvent = (kind: string, urgent = false) => say(pickOne(lines.events[kind]), urgent);

  /** 持ち物を持ち替える（くるりと回して入れ替える） */
  const setItem = (item: string) => {
    if (!item || el.dataset.holding === item) return;
    el.dataset.holding = item;
    const g = el.querySelector(`[data-item="${item}"]`);
    if (g)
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

  /** 今いる区切り（section）に合わせて、持ち物を替え、一言いう */
  let itemSet = false;
  let spotKey: string | null = null;
  let spotSaying = false;
  const updateSpot = () => {
    if (mode === "hidden") return;
    const fy = y - scrollY - 2;
    let key: string | null = null;
    for (const sec of document.querySelectorAll<HTMLElement>("main section[aria-labelledby]")) {
      const k = sec.getAttribute("aria-labelledby")!;
      if (!lines.spots?.[k]) continue;
      const r = sec.getBoundingClientRect();
      if (fy >= r.top - 4 && fy <= r.bottom) key = k;
    }
    const spot = key ? lines.spots![key]! : null;
    // 区切りの外（ページの頭・終わり）では、持っている物をそのまま持つ
    if (spot?.item) setItem(spot.item);
    else if (!itemSet) setItem(pageItem);
    itemSet = true;
    if (key !== spotKey && spotSaying) {
      // 前の区切りの一言は、離れたら引っ込める
      clearTimeout(sayTimer);
      sayEl?.classList.remove("is-on");
      spotSaying = false;
    }
    spotKey = key;
    if (key && spot?.say && !said.has(key)) {
      said.add(key);
      say(pickOne(spot.say), false, true);
    }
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
    const k = clamp(d / 900, 0, 1);
    squash(0.06 + k * 0.3, 220 + k * 420);
    if (d > W * 1.2) dust(Math.round(2 + k * 10), k);
    if (d > W * 7) {
      eyeShape(0.15, 360 + k * 300);
      itemReaction();
      if (d <= W * 14 && Math.random() < 0.6) sayEvent("bigFall");
    }
    if (d > W * 14) {
      sayEvent("hugeFall", true);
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

  /* ---------- 移動 ---------- */
  const setWalking = (on: boolean, fast = false) => {
    el.classList.toggle("is-walking", on);
    el.style.setProperty("--gait", fast ? "170ms" : "280ms");
  };

  /** 歩き回り（idle）の途中でスクロールされたら、すぐにやめて追いかける */
  let interrupt = false;
  const walkTo = async (tx: number) => {
    const dist = Math.abs(tx - x);
    if (dist < 1) return;
    const fast = dist > W * 4;
    const speed = fast ? D.run : D.walk;
    setFace(tx > x ? 1 : -1);
    look(LOOK * 0.8, 0);
    setWalking(true, fast);
    let last = await frame();
    while (Math.abs(tx - x) > 0.5) {
      if (interrupt && busy) break;
      const now = await frame();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const step = speed * dt;
      x = Math.abs(tx - x) <= step ? tx : x + Math.sign(tx - x) * step;
      render();
    }
    setWalking(false);
  };

  /** 放物線で (tx, ty) へ跳ぶ。途中の足場は通り抜ける（上向きの足場は下からくぐれる） */
  const jumpTo = async (tx: number, ty: number) => {
    setFace(tx >= x ? 1 : -1);
    // かがむ
    await done(
      pose.animate([{ scale: "1 1" }, { scale: "1.14 0.8" }], {
        duration: 90,
        easing: EASE_OUT,
        fill: "forwards",
      }),
    );
    if (Math.random() < 0.15) sayEvent("jump");
    const x0 = x;
    const y0 = y;
    const rise = Math.max(0, y0 - ty) + W * 0.45 + Math.abs(tx - x0) * 0.08;
    const vy0 = -Math.sqrt(2 * G * rise);
    const apexY = y0 - rise;
    const t1 = -vy0 / G;
    const t2 = Math.sqrt((2 * Math.max(0, ty - apexY)) / G);
    const T = t1 + t2;
    mode = "air";
    pose.animate([{ scale: "0.88 1.14" }, { scale: "1 1" }], {
      duration: Math.max(160, t1 * 1000),
      easing: EASE_OUT,
      fill: "forwards",
    });
    look(LOOK * 0.6, -LOOK * 0.6);
    const start = await frame();
    for (;;) {
      const t = Math.min(T, ((await frame()) - start) / 1000);
      x = x0 + ((tx - x0) * t) / T;
      y = y0 + vy0 * t + 0.5 * G * t * t;
      if (t > t1) look(LOOK * 0.6, LOOK * 0.6);
      render();
      if (t >= T) break;
    }
    x = tx;
    y = ty;
    render();
    pose.getAnimations().forEach((a) => a.cancel());
    await land(ty - apexY);
  };

  /** 足場（ページの床を除く）がある横の範囲 */
  const spanOf = (w: World): [number, number] => {
    const docW = document.documentElement.clientWidth;
    let lo = Infinity;
    let hi = -Infinity;
    for (const s of w.surfaces)
      if (s.x2 - s.x1 < docW - 2) {
        lo = Math.min(lo, s.x1);
        hi = Math.max(hi, s.x2);
      }
    lo = Math.max(W / 2, lo);
    hi = Math.min(docW - W / 2, hi);
    return lo < hi ? [lo, hi] : [W / 2, docW - W / 2];
  };

  /** 支えがなくなったので落ちる。最初に触れた足場に着地する */
  const fall = async (vx0 = 0, minY = -Infinity, onlyFree = false, vy0 = 0) => {
    trace("fall", { y, minY, onlyFree, vy0 });
    mode = "air";
    const y0 = y;
    const v0bottom = scrollY + innerHeight;
    // 立っていた面には着地し直さない
    let vx = vx0;
    let vy = vy0;
    let last = await frame();
    // 落ち始めに測り直す（文字の大きさや画面の幅が変わった直後でも、今の足場に着地する）
    let w = refresh(y - 40, y + innerHeight * 1.5);
    let span = spanOf(w);
    for (;;) {
      const now = await frame();
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      vy = Math.min(vy + G * dt, 2800);
      vx *= Math.exp(-dt * 10);
      // 足場がある横の範囲の外へは流れない（範囲の外の x のまま、ページの最後まで落ち続けない）
      const ny = y + vy * dt;
      if (ny > w.y2 - 40) {
        w = refresh(y - 40, y + innerHeight * 1.5);
        span = spanOf(w);
      }
      const nx = clamp(x + vx * dt, span[0], span[1]);
      if (nx !== x + vx * dt) vx = 0;
      // ページの床より下へは落ちない（ページが短くなったときも止まる）
      const floor = document.documentElement.scrollHeight - 1;
      let hit: Surface | null =
        ny >= floor ? { x1: 0, x2: Infinity, y: Math.max(floor, y), free: [] } : null;
      for (const s of w.surfaces) {
        if (
          s.y >= Math.max(y - 0.5, y0 + 1, minY) &&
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
      if (vy > 900) eyeRects.forEach((r) => (r.style.scale = "1 1.3"));
      if (hit) {
        y = hit.y;
        trace("land", { y });
        render();
        eyeRects.forEach((r) => (r.style.scale = ""));
        await land(y - y0);
        return;
      }
      y = ny;
      render();
    }
  };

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
  const moveBar = (bar: Bar) => {
    bar.el.style.translate = `${bar.x - bar.w / 2}px ${bar.y}px`;
  };

  /** リフト：足もとに棒を作り、(tx, ty) まで運ぶ */
  const lift = async (tx: number, ty: number) => {
    trace("lift", { x, y, tx, ty });
    mode = "busy";
    const bar = makeBar(x, y);
    await wait(velocity() < -150 ? 60 : 140);
    const x0 = x;
    const y0 = y;
    const dist = Math.hypot(tx - x0, ty - y0);
    const T = clamp(dist / 1600, 0.25, 0.7) * 1000;
    const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const start = await frame();
    for (;;) {
      const t = Math.min(1, ((await frame()) - start) / T);
      const e = ease(t);
      x = x0 + (tx - x0) * e;
      y = y0 + (ty - y0) * e;
      bar.x = x;
      bar.y = y;
      moveBar(bar);
      render();
      if (t >= 1) break;
    }
    squash(0.06, 220);
    await wait(120);
    return bar;
  };

  /* ---------- 経路 ---------- */
  function refresh(y1: number, y2: number) {
    D = dims();
    world = measure(y1, y2, bars, D.head, D.body + 6);
    return world;
  }

  const supportOf = (w: World, px = x, py = y) => {
    let best: Surface | null = null;
    for (const s of w.surfaces)
      if (px >= s.x1 - 1 && px <= s.x2 + 1 && Math.abs(s.y - py) < 3 && (!best || best.made))
        best = s;
    return best;
  };

  /** 最短時間の経路（ダイクストラ）。行き先は、帯の中の立ち止まれる区間 */
  function search(
    w: World,
    start: number,
    band: { y1: number; y2: number; x1: number; x2: number },
  ) {
    const S = w.surfaces;
    const n = S.length;
    const dist = new Float64Array(n).fill(Infinity);
    const entry = new Float64Array(n);
    const prev = new Int32Array(n).fill(-1);
    const via: (Edge | null)[] = new Array(n).fill(null);
    const done = new Uint8Array(n);
    dist[start] = 0;
    entry[start] = x;
    let best = Infinity;
    let goal = -1;
    let goalX = 0;
    const goalOf = (i: number, ex: number) => {
      const s = S[i]!;
      if (s.y < band.y1 || s.y > band.y2) return null;
      let bx = 0;
      let bd = Infinity;
      for (const [a, b] of s.free) {
        const lo = Math.max(a, band.x1);
        const hi = Math.min(b, band.x2);
        if (hi - lo < D.body) continue;
        const px = clamp(ex, lo + D.body / 2, hi - D.body / 2);
        if (Math.abs(px - ex) < bd) {
          bd = Math.abs(px - ex);
          bx = px;
        }
      }
      return bd === Infinity ? null : { x: bx, cost: bd / D.walk };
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
        if (!done[i] && dist[i]! < Infinity && (a < 0 || dist[i]! < dist[a]!)) a = i;
      if (a < 0 || dist[a]! >= best) break;
      done[a] = 1;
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
        if (b === a || done[b]) continue;
        const B = S[b]!;
        const dy = B.y - A.y;
        // 歩いて移れる（ほぼ同じ高さで重なる・接する）
        if (Math.abs(dy) <= 6 && B.x1 <= A.x2 + 6 && B.x2 >= A.x1 - 6) {
          const tx = clamp(xa, Math.max(A.x1, B.x1 - 2), Math.min(A.x2, B.x2 + 2));
          relax(b, ca + Math.abs(tx - xa) / D.walk + 0.03, clamp(tx, B.x1, B.x2), a, {
            kind: "walk",
            x: tx,
            to: b,
          });
          continue;
        }
        // 跳ぶ
        if (dy < -D.jumpUp || dy > D.jumpDown) continue;
        const w = B.x2 - B.x1;
        if (w < D.body * 0.8) continue;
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
        if (dx > D.jumpX) continue;
        const rise = Math.max(0, -dy) + W * 0.45 + dx * 0.08;
        const T = Math.sqrt((2 * rise) / G) + Math.sqrt((2 * (rise + dy)) / G);
        // 文字に重なる所への着地は避ける（通り道としては使える）
        const crowd = B.free.some(([p, q]) => toX >= p && toX <= q) ? 0 : 0.35;
        relax(b, ca + Math.abs(fromX - xa) / D.walk + T + 0.12 + crowd, toX, a, {
          kind: "jump",
          fromX,
          x: toX,
          to: b,
        });
      }
      // 端から落ちる
      for (const dir of [-1, 1] as const) {
        const edgeX = dir > 0 ? A.x2 : A.x1;
        const lx = edgeX + dir * 16;
        let hit = -1;
        for (let c = 0; c < n; c++) {
          const C = S[c]!;
          if (C.y > A.y + 4 && lx >= C.x1 && lx <= C.x2 && (hit < 0 || C.y < S[hit]!.y)) hit = c;
        }
        if (hit < 0 || done[hit]) continue;
        const T = Math.sqrt((2 * (S[hit]!.y - A.y)) / G);
        const crowd = S[hit]!.free.some(([p, q]) => lx >= p && lx <= q) ? 0 : 0.35;
        relax(hit, ca + Math.abs(edgeX - xa) / D.walk + T + 0.1 + crowd, lx, a, {
          kind: "drop",
          edgeX,
          dir,
          to: hit,
        });
      }
    }
    if (goal < 0) return null;
    // 最初の一歩を返す
    const path: Edge[] = [];
    for (let i = goal; i !== start && i >= 0; i = prev[i]!) path.unshift(via[i]!);
    return { first: path[0] ?? null, restX: goalX, steps: path.length, cost: best };
  }

  /**
   * 目指す範囲：画面の中ほど。スクロールしている向きへ先回りする
   * （下へ読み進めているときは、ページが上へ流れるので少し下を目指す）
   */
  const bandOf = (v: ReturnType<typeof view>) => {
    const h = v.bottom - v.top;
    const c = 0.48 + clamp(velocity() * 0.00012, -0.12, 0.12);
    return {
      y1: Math.max(v.top + D.head + 8, v.top + D.head + h * (c - 0.14)),
      y2: Math.min(v.bottom - 8, v.top + h * (c + 0.14)),
      x1: v.left,
      x2: v.right,
    };
  };

  /** 今の位置で落ち着いていられるか（画面に収まり、上に物が重ならない） */
  const comfortable = () => {
    if (mode !== "stand") return false;
    const v = view();
    const h = v.bottom - v.top;
    // 上下の端から 20〜22% に入ったら、早めに動き出す
    // スクロールが速いほど、さらに早めに動き出す（0.3 秒先の位置で判断する）
    const vel = velocity();
    return (
      restFree &&
      y - D.head >= v.top + h * 0.2 + Math.max(0, vel) * 0.3 &&
      y <= v.bottom - h * 0.22 + Math.min(0, vel) * 0.3
    );
  };

  /** 次の一手を決めて実行する。落ち着いていれば false */
  async function step(): Promise<boolean> {
    const v = view();
    const band = bandOf(v);
    const h = v.bottom - v.top;
    const w = refresh(Math.min(v.top, y) - h * 0.6, Math.max(v.bottom, y) + h * 0.6);
    // 作った足場：もう使っていないものは片づける
    const sup = supportOf(w);
    for (const bar of [...bars]) if (sup?.made !== bar) dropBar(bar);

    if (!sup) {
      await fall();
      return true;
    }
    restFree = !!sup.made || freeAt(sup, x);
    if (comfortable()) return false;

    // 画面の外に置いていかれた
    const wideBand = () => ({ ...band, y1: v.top + D.head + h * 0.2, y2: v.bottom - h * 0.22 });
    // 上へ読み戻っているときは、リフトで運ぶあいだに流れる分だけ上を目指す
    const ahead = Math.min(0, velocity()) * 0.45;
    const pick = (b = band) => {
      let best: { x: number; y: number } | null = null;
      let bd = Infinity;
      for (const s of w.surfaces)
        if (s.y >= b.y1 && s.y <= b.y2)
          for (const [a, bb] of s.free) {
            const lo = Math.max(a, b.x1) + D.body / 2;
            const hi = Math.min(bb, b.x2) - D.body / 2;
            if (hi < lo) continue;
            const px = clamp(x, lo, hi);
            const d = Math.abs(px - x) + Math.abs(s.y - (b.y1 + b.y2) / 2) * 0.5;
            if (d < bd) {
              bd = d;
              best = { x: px, y: s.y };
            }
          }
      return best;
    };
    if (y <= v.top + 2) {
      // 体がヘッダーの裏に隠れた：ヘッダーの裏から落ちてくる
      let t = pick() ?? pick(wideBand());
      if (!t) {
        t = makeRest(v, band);
        refresh(v.top - 40, v.bottom + h * 0.6);
      }
      x = t.x;
      y = v.top - 1;
      render();
      sayEvent("catchUp");
      // 目指す範囲より上の足場は通り過ぎる。スクロールの速さを初速にして追いつく
      const vel = Math.max(0, velocity());
      const T = (-vel + Math.sqrt(vel * vel + 2 * G * Math.max(0, band.y1 - y))) / G;
      await fall(0, Math.min(t.y - 1, band.y1) + vel * T, true, vel);
      return true;
    }
    const upBand = { ...band, y1: band.y1 + ahead, y2: band.y2 + ahead };
    if (y - D.head > v.bottom) {
      const t = pick(upBand) ?? pick() ?? pick(wideBand()) ?? makeRest(v, band);
      // 下からリフトで上がってくる
      x = t.x;
      y = v.bottom + W;
      render();
      sayEvent("lift");
      await lift(t.x, t.y);
      mode = "stand";
      return true;
    }

    // 下へ読み進めている最中：道を探さず、足場をすり抜けて目指す高さまで飛び降りる
    if (velocity() > 150 && y < band.y1) {
      await hopDown(band);
      return true;
    }

    const start = w.surfaces.indexOf(sup);
    // 中ほどに立てる所がなければ、落ち着いていられる範囲まで広げて探す
    const r = search(w, start, band) ?? search(w, start, wideBand());
    // 上へ読み戻っている最中：すぐに跳んで届かなければ、リフトで上がる
    if (velocity() < -150 && y > band.y2 && (!r || r.cost > 0.5)) {
      const t = pick(upBand) ?? pick();
      if (t && t.y < y - 4) {
        await lift(t.x, t.y);
        mode = "stand";
        return true;
      }
    }
    // 遠回りになるときは近道する：下へは足場をすり抜けて飛び降り、上へはリフトで
    if (r && r.cost > 1.1) {
      const t = pick();
      if (t && t.y > y + 4) {
        await hopDown(band);
        return true;
      }
      if (t && t.y < y - 4) {
        await lift(t.x, t.y);
        mode = "stand";
        return true;
      }
    }
    if (r && !r.first) {
      if (Math.abs(r.restX - x) < 1) return false;
      await walkTo(r.restX);
      return true;
    }
    if (r && r.first) {
      const e = r.first;
      trace(e.kind, { x, y, to: w.surfaces[e.to]!.y, cost: r.cost });
      if (e.kind === "walk") {
        await walkTo(e.x);
        const B = w.surfaces[e.to]!;
        if (Math.abs(B.y - y) > 0.5) {
          y = B.y;
          render();
        }
      } else if (e.kind === "jump") {
        await walkTo(e.fromX);
        await jumpTo(e.x, w.surfaces[e.to]!.y);
      } else {
        await walkTo(e.edgeX - e.dir * 1);
        setFace(e.dir);
        await fall(e.dir * 170);
      }
      mode = "stand";
      return true;
    }
    // 経路がない：やむを得ず足場を作る
    const t = pick() ?? pick(wideBand()) ?? makeRest(v, band);
    if (t.y < y - 2) sayEvent("lift");
    if (t.y < y - 2) {
      await lift(t.x, t.y);
      mode = "stand";
    } else {
      await walkTo(clamp(t.x, sup.x1 + D.body / 2, sup.x2 - D.body / 2));
      if (Math.abs(t.y - y) > 2) {
        // 目指す高さまで足場をすり抜けて飛び降り、立ち止まれる所に着地する
        // （端から落ちると一段ずつしか降りられず、端の下に何もなければ行き過ぎる）
        await done(
          pose.animate([{ scale: "1 1" }, { scale: "1.12 0.84" }, { scale: "1 1" }], {
            duration: 110,
            easing: EASE_OUT,
          }),
        );
        await fall(0, Math.min(t.y - 1, band.y1), true);
      }
      mode = "stand";
    }
    return true;
  }

  /** 足場をすり抜けて飛び降りる（急ぐとき）。立ち止まれる所にだけ着地する */
  async function hopDown(band: ReturnType<typeof bandOf>) {
    await done(
      pose.animate([{ scale: "1 1" }, { scale: "1.12 0.84" }, { scale: "1 1" }], {
        duration: 110,
        easing: EASE_OUT,
      }),
    );
    // 落ちているあいだにもページは流れるので、その分だけ先の高さを目指す
    const vel = Math.max(0, velocity());
    const lead = (d: number) => vel * ((-vel + Math.sqrt(vel * vel + 2 * G * Math.max(0, d))) / G);
    await fall(0, Math.max(y + 2, band.y1 + lead(band.y1 - y)), true, vel);
    mode = "stand";
  }

  /** 画面に立てる場所がまったくないとき：帯の中に棒を出して、そこに立つ */
  const makeRest = (v: ReturnType<typeof view>, band: ReturnType<typeof bandOf>) => {
    const cx = clamp(x, v.left + W, v.right - W);
    const cy = (band.y1 + band.y2) / 2;
    makeBar(cx, cy);
    trace("makeRest", { cx, cy });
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
    if (running || mode === "hidden") return;
    running = true;
    let settled = false;
    try {
      // 同じ所へ戻ってくる繰り返し（計画と実際のずれ）は打ち切る
      const seen: [number, number][] = [[x, y]];
      looped = false;
      for (let i = 0; i < 24; i++) {
        if (mode !== "air") mode = "stand";
        const bx = x;
        const by = y;
        const moved = await step();
        mode = "stand";
        if (!moved) {
          settled = true;
          break;
        }
        if (Math.abs(x - bx) + Math.abs(y - by) < 1) break;
        if (seen.some(([sx, sy]) => Math.abs(sx - x) < 12 && Math.abs(sy - y) < 2)) {
          trace("loop", { x, y });
          looped = true;
          break;
        }
        seen.push([x, y]);
      }
      look(0, 0);
      follow();
      updateSpot();
      await atEnd();
    } catch {
      // 想定外のことが起きても止まらない（次のスクロールでやり直す）
      mode = "stand";
    } finally {
      running = false;
    }
    restless = settled || comfortable() ? 0 : restless + 1;
    // 繰り返しを打ち切ったときは、画面の中に見えていれば次のスクロールまでその場で待つ
    if (looped && visibleNow()) return;
    if (!comfortable()) wake(restless > 0 ? Math.min(4000, 400 * restless) : 0);
  }
  let wakeFrame = 0;
  let wakeTimer: number | undefined;
  const wake = (delay = 0) => {
    if (wakeFrame || wakeTimer !== undefined) return;
    const go = () => {
      wakeFrame = 0;
      wakeTimer = undefined;
      if (!running && !busy) run();
    };
    if (delay > 0) wakeTimer = window.setTimeout(go, delay);
    else wakeFrame = requestAnimationFrame(go);
  };

  /** ページの終わりに来たら手を振る */
  async function atEnd() {
    const end = scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
    if (!end) {
      wavedAtEnd = false;
      return;
    }
    if (wavedAtEnd) return;
    wavedAtEnd = true;
    look(0, -LOOK * 0.4);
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

  /* ---------- 押すと跳ねる（リンクの中でも移動しない） ---------- */
  hop.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  hop.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    if (mode !== "stand" || running || busy) return;
    if (hop.getAnimations().some((a) => a.playState === "running")) return;
    hop.animate(
      [{ translate: "0 0" }, { translate: "0 -7px", offset: 0.45 }, { translate: "0 0" }],
      {
        duration: 560,
        easing: EASE_IO,
      },
    );
    eyeShape(0.35, 560);
    itemReaction();
    sayEvent("poke", true);
  });

  /* ---------- スクロール・画面の変化 ---------- */
  let lastY = scrollY;
  let settle: number | undefined;
  addEventListener(
    "scroll",
    () => {
      const now = performance.now();
      const dt = Math.max(16, now - scrollAt);
      const inst = ((scrollY - lastY) / dt) * 1000;
      scrollVel = now - scrollAt > 250 ? inst : scrollVel * 0.6 + inst * 0.4;
      scrollAt = now;
      const dir = Math.sign(scrollY - lastY);
      lastY = scrollY;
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

  // 足もとが動いた・消えたとき（画像の読み込み、絞り込み、画面の大きさ）
  let supportTimer: number | undefined;
  const checkSupport = () => {
    clearTimeout(supportTimer);
    supportTimer = window.setTimeout(() => {
      if (mode !== "stand" || running) return;
      const w = refresh(y - innerHeight * 0.5, y + innerHeight * 0.5);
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
      if (!best || !comfortable()) wake();
    }, 140);
  };
  new ResizeObserver(checkSupport).observe(document.body);
  addEventListener("resize", checkSupport);
  setInterval(() => {
    if (document.visibilityState === "visible") checkSupport();
  }, 1500);

  // 落ち着いているときの小さな動き：ときどき少し歩いて、あたりを見る
  const idle = () => {
    setTimeout(
      async () => {
        if (mode === "stand" && !running && !busy && comfortable() && world) {
          const sup = supportOf(world);
          const span = sup?.free.find(([a, b]) => x >= a && x <= b);
          if (span && Math.random() < 0.55) {
            busy = true;
            if (Math.random() < 0.3) sayEvent("idle");
            const tx = clamp(
              x + (Math.random() - 0.5) * W * 5,
              span[0] + D.body / 2,
              span[1] - D.body / 2,
            );
            interrupt = false;
            await walkTo(tx);
            if (!interrupt) {
              look(-LOOK, 0);
              await wait(500);
            }
            if (!interrupt) {
              look(LOOK, 0);
              await wait(500);
            }
            look(0, 0);
            follow();
            busy = false;
            if (!comfortable()) wake();
          }
        }
        idle();
      },
      7000 + Math.random() * 7000,
    );
  };

  /* ---------- ページを移るとき：画面上の位置を残す ---------- */
  addEventListener("pageswap", () => {
    if (mode === "hidden") return;
    const vx = x - scrollX;
    const vy = y - scrollY;
    if (vy < 0 || vy - W > innerHeight || vx < 0 || vx > innerWidth) return;
    try {
      sessionStorage.setItem(
        STORE,
        JSON.stringify({ vx, vy, face, item: el.dataset.holding, t: Date.now() }),
      );
    } catch {}
    el.style.viewTransitionName = "buddy";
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
          comfortable: comfortable(),
          holding: el.dataset.holding,
        }),
        trace: () => traces.join(String.fromCharCode(10)),
      },
    });

  /* ---------- 始まり ---------- */
  const begin = async () => {
    blink();
    idle();
    if (el.hasAttribute("data-arrive")) {
      // 前のページから一緒に来た：遷移が終わるのを待ち、その場から降りる
      try {
        // 遷移の合図が来ないブラウザでも、少し待てば動き出す
        const vt = await Promise.race([
          (window as unknown as { __pageReveal?: Promise<ViewTransition | null> }).__pageReveal,
          wait(1500).then(() => null),
        ]);
        await Promise.race([vt?.finished, wait(2500)]);
      } catch {}
      const r = el.getBoundingClientRect();
      x = r.left + r.width / 2 + scrollX;
      y = r.bottom + scrollY;
      face = el.dataset.face === "-1" ? -1 : 1;
      el.style.position = "";
      el.style.viewTransitionName = "";
      el.removeAttribute("data-arrive");
      el.classList.add("is-on");
      render();
      mode = "stand";
      const w = refresh(y - innerHeight, y + innerHeight);
      if (!supportOf(w)) await fall();
      mode = "stand";
      say(pickOne(lines.arrive), true);
      said.add("__arrive");
      run();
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
    } else {
      const v = view();
      const w = refresh(v.top, v.bottom);
      const band = bandOf(v);
      let found = false;
      for (const s of w.surfaces.sort((a, b) => a.y - b.y))
        if (s.y >= band.y1 && s.y <= band.y2 && s.free.length) {
          const [a, b] = s.free[s.free.length - 1]!;
          x = Math.max(a + D.body / 2, b - D.body);
          y = s.y;
          found = true;
          break;
        }
      if (!found) {
        x = v.right - W * 2;
        y = v.top - 1;
      }
    }
    render();
    el.classList.add("is-on");
    mode = "stand";
    await done(
      hop.animate([{ translate: "0 42px" }, { translate: "0 0" }], {
        duration: 720,
        easing: EASE_TURN,
        fill: "backwards",
      }),
    );
    say(pickOne(lines.arrive));
    run();
  };

  void begin();
}
