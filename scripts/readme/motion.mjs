/**
 * キャラクターの動きを、サイト（src/scripts/companion.ts）と同じ式で計算し、SVG の CSS アニメーションにする。
 *
 * - 長さ（重力・速さ・跳ぶ高さ・砂ぼこり）は、サイトの体の幅 44px を基準に README の体の幅 W に比例させる。
 *   時間（ミリ秒）はサイトと同じ。だから README の中でも、サイトと同じ速さ・同じ放物線に見える。
 * - 経路はサイトと同じダイクストラ法（search）で選び、同じ手順（step1：歩く・跳ぶ・端から小さく跳んで降りる）で進む。
 * - 本文欄の幅に合わせて伸びる図（lib.mjs の fluid）では、横の位置を「割合 % ＋ px」で持つ（X）。
 *   物理の計算は版の幅（Wn）での px で行い、描くときに calc(p% + apx) にする。
 *
 * 使い方：const a = new Actor({ id, W, x: X(10), y: 40 }); a.wait(2); a.walkTo(X(80)); … ;
 *         const { markup, css } = a.render(T, theme);
 */
import { THEMES, esc, r, widthOf } from "./lib.mjs";

/** 吹き出しの字の幅（本文の書体） */
const textWidth = (s, size) => widthOf(s, size, "body");

/** サイトの体の幅（px） */
const SITE_W = 44;
/** 重力（サイトの px/s²） */
const G = 3000;
/** 目が動ける範囲（体の局所座標） */
export const LOOK = 1.3;
/** サイトの局所座標 1 の大きさ（44px / 40） */
const SITE_UNIT = SITE_W / 40;

export const EASE_TURN = [0.7, 0, 0.18, 1];
export const EASE_IO = [0.65, 0, 0.35, 1];
export const EASE_OUT = [0.22, 1, 0.36, 1];
const LINEAR = null;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** cubic-bezier の進み具合 */
export function cubic(e) {
  if (!e) return (u) => u;
  const [x1, y1, x2, y2] = e;
  const bz = (s, a, b) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  const dbz = (s, a, b) => 3 * a * (1 - s) ** 2 + 6 * (b - a) * s * (1 - s) + 3 * (1 - b) * s * s;
  return (u) => {
    if (u <= 0) return 0;
    if (u >= 1) return 1;
    let s = u;
    for (let i = 0; i < 10; i++) {
      const d = bz(s, x1, x2) - u;
      if (Math.abs(d) < 1e-7) break;
      const dd = dbz(s, x1, x2);
      if (Math.abs(dd) < 1e-6) break;
      s = clamp(s - d / dd, 0, 1);
    }
    // 収まらなかったときは二分法
    if (Math.abs(bz(s, x1, x2) - u) > 1e-4) {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 40; i++) {
        s = (lo + hi) / 2;
        if (bz(s, x1, x2) < u) lo = s;
        else hi = s;
      }
    }
    return bz(s, y1, y2);
  };
}

/** keyframes（[{o, v:[...]}]）の、進み具合 p の値 */
function kfAt(kfs, p) {
  if (p <= kfs[0].o) return kfs[0].v;
  for (let i = 1; i < kfs.length; i++) {
    const a = kfs[i - 1];
    const b = kfs[i];
    if (p <= b.o) {
      const u = b.o > a.o ? (p - a.o) / (b.o - a.o) : 1;
      return a.v.map((v, k) => v + (b.v[k] - v) * u);
    }
  }
  return kfs.at(-1).v;
}

/** 決まった乱数（毎回同じ図になる） */
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// 横の位置：割合（p、%）＋ px（a）
// ---------------------------------------------------------------------------

/** 横の位置。p は図の幅に対する割合（%） */
export const X = (a, p = 0) => ({ p, a });
const addX = (x, d) => ({ p: x.p, a: x.a + d });
const lerpX = (x0, x1, s) => ({ p: x0.p + (x1.p - x0.p) * s, a: x0.a + (x1.a - x0.a) * s });
/** CSS の長さ */
export const cssX = (x) =>
  Math.abs(x.p) < 1e-6 ? `${r(x.a)}px` : `calc(${r(x.p * 1000) / 1000}% + ${r(x.a)}px)`;
/** SVG の属性で置くとき（割合があれば入れ子の svg で） */
export const atX = (x, y, inner) =>
  Math.abs(x.p) < 1e-6
    ? `<g transform="translate(${r(x.a)} ${r(y)})">${inner}</g>`
    : `<svg x="${r(x.p * 1000) / 1000}%" overflow="visible"><g transform="translate(${r(x.a)} ${r(y)})">${inner}</g></svg>`;

// ---------------------------------------------------------------------------
// 形（サイトの Buddy.astro と同じ）
// ---------------------------------------------------------------------------

/** 持ち物の外形 [x, y, 幅, 高さ]（サイトの ITEM_BOX） */
export const ITEM_BOX = {
  box: [4.2, -2.4, 15.6, 11.2],
  flag: [20, -10, 11, 27],
  paper: [20, 3.2, 12, 13.8],
  clock: [5.2, -5.2, 13.6, 13.6],
  cup: [6.4, -3.6, 11.2, 11.6],
  question: [7.8, -8.4, 9.6, 15.4],
  glasses: [5.85, 11.45, 12.3, 7.3],
};

/** 持ち物の図形（局所座標）。cls は反応の動きを付ける部品のクラス名の前置き */
export function itemShape(name, cls = "") {
  switch (name) {
    case "box":
      return `<rect x="5" y="-1.6" width="14" height="9.6" class="b-paper"/><path d="M12 -1.6V8" class="b-line"/>`;
    case "flag":
      return `<rect x="20" y="15" width="2.6" height="2"/><rect x="22" y="-10" width="1.8" height="27"/><path d="M23.8 -10H31l-2.6 3.4L31 -3.2h-7.2z" class="${cls}flip-flag"/>`;
    case "paper":
      return `<rect x="20" y="15" width="2.6" height="2"/><g class="${cls}flip-paper"><rect x="22.2" y="4" width="9" height="12" class="b-paper"/><path d="M24.2 7.6h5M24.2 10.2h5M24.2 12.8h3.2" class="b-line b-thin"/></g>`;
    case "clock":
      return `<circle cx="12" cy="1.6" r="6" class="b-paper"/><path d="M12 1.6V-2.2M12 1.6h2.8" class="b-line ${cls}hands"/>`;
    case "cup":
      return `<path d="M6.4 -3.6h11.2v3.4a5.6 5.6 0 0 1 -11.2 0z"/><rect x="11" y="1.8" width="2" height="3.4"/><rect x="8.4" y="5.2" width="7.2" height="2.8"/>`;
    case "question":
      return `<path d="M8.6 -4.2a3.4 3.4 0 1 1 4.6 3.2c-0.8 0.3 -1.2 0.9 -1.2 1.8V2.4M12 4.6v1.6" class="b-line"/>`;
    case "glasses":
      return `<circle cx="9.5" cy="15.1" r="3.1" class="b-glasses"/><circle cx="14.5" cy="15.1" r="3.1" class="b-glasses"/>`;
    default:
      return "";
  }
}

/** キャラクターと持ち物の共通の CSS（配色） */
export function buddyStyle(theme) {
  const c = THEMES[theme];
  return `.b-ink, .b-ink * { fill: ${c.fg}; }
.b-paper { fill: ${c.bg}; stroke: ${c.fg}; stroke-width: 1.6; }
.b-line { fill: none; stroke: ${c.fg}; stroke-width: 1.6; stroke-linecap: square; }
.b-thin { stroke-width: 1.1; }
.b-glasses { fill: none; stroke: ${c.bg}; stroke-width: 1.1; }
.b-eyes { fill: ${c.bg}; }
.b-eyeln { fill: none; stroke: ${c.bg}; stroke-width: 1.3; stroke-linecap: square; }
.b-say { fill: ${c.bg}; stroke: ${c.fg}; stroke-width: 1; }
.b-saytext { fill: ${c.fg}; }
.b-cover { fill: ${c.bg}; }
.b-dust { fill: ${c.fg}; }
.b-emote { fill: ${c.fg}; font-weight: 700; }
.b-loot .b-glasses { stroke: ${c.fg}; }
`;
}

// ---------------------------------------------------------------------------
// 足場と経路（サイトの measure・anchorsOf・search と同じ決め方）
// ---------------------------------------------------------------------------

/**
 * 足場。x1・x2 は X（割合＋px）、y は px。free は立ち止まれる区間（[X, X]、省略時は全体）
 * @returns {{x1:object,x2:object,y:number,free:Array}}
 */
export const surface = (x1, x2, y, free) => ({ x1, x2, y, free: free ?? [[x1, x2]] });

/**
 * 立ち止まれる区間を決める（サイトの measure と同じ：上に物が重なる所は立ち止まれない）。
 * obstacles は {x1, x2, y1, y2}（x は X）。head は頭の上に要る空き（px）。Wn は割合を px に直す幅
 */
export function freeSections(surfaces, obstacles, head, Wn, minFree = 0) {
  const nx = (x) => (x.p * Wn) / 100 + x.a;
  for (const s of surfaces) {
    // 区間の端は X のまま持つ（割合の位置を保つ）
    let parts = [[s.x1, s.x2]];
    for (const o of obstacles) {
      if (!(o.y2 > s.y - head && o.y1 < s.y - 0.5)) continue;
      parts = parts.flatMap(([p, q]) => {
        if (nx(o.x2) <= nx(p) || nx(o.x1) >= nx(q)) return [[p, q]];
        const out = [];
        if (nx(o.x1) - nx(p) > 1) out.push([p, o.x1]);
        if (nx(q) - nx(o.x2) > 1) out.push([o.x2, q]);
        return out;
      });
    }
    s.free = parts.filter(([p, q]) => nx(q) - nx(p) >= minFree);
  }
  return surfaces;
}

// ---------------------------------------------------------------------------
// キャラクター
// ---------------------------------------------------------------------------

export class Actor {
  /**
   * @param {object} o
   * @param {string} o.id CSS のクラス名の前置き
   * @param {number} o.W 体の幅（px。サイトは 44）
   * @param {{p:number,a:number}} o.x 足もとの中心
   * @param {number} o.y 足もとの高さ
   * @param {number} [o.Wn] 図の幅（版の幅。割合の位置を px に直すときに使う）
   * @param {string} [o.item] 持っている物
   * @param {boolean} [o.below] 面の内側に隠れた状態から始める（emerge で顔を出す）
   */
  constructor({ id, W = 36, x, y, Wn = 838, face = 1, item = "glasses", below = false, seed = 7 }) {
    Object.assign(this, { id, W, Wn, face, item });
    this.k = SITE_W / W;
    this.u = W / 40;
    this.t = 0;
    this.x = x;
    this.y = y;
    this.rand = rng(seed);
    this.moves = [[0, x, y]];
    this.poseAnims = [];
    this.hopAnims = [];
    this.armAnims = [];
    /** 気持ちの印（♪ など）のベースラインの上限（図の上端で切れないように） */
    this.emoteMinY = -Infinity;
    this.hop0 = below ? 42 / SITE_UNIT : 0;
    this.faceTrack = [[0, face]];
    this.gait = [[0, "stand"]];
    this.looks = [[0, 0, 0]];
    this.exprs = [[0, ""]];
    this.items = [[0, item]];
    this.usedItems = new Set([item]);
    this.says = [];
    this.emotes = [];
    this.dusts = [];
    this.reactions = [];
    this.loots = [];
    this.tags = {};
    this.flights = [];
  }

  // ---- 大きさから決まる値（サイトの dims。README の px） ----
  sp(v) {
    return v / this.k;
  }
  get D() {
    const W = this.W;
    return {
      walk: this.sp(Math.max(170, SITE_W * 4)),
      run: this.sp(Math.max(420, SITE_W * 9.5)),
      jumpUp: W * 2.6,
      jumpDown: W * 6,
      body: (W * 16) / 40 + this.sp(4),
      head: Math.min(W * 0.9, (W * 20) / 40 + this.sp(2)),
    };
  }
  /** 割合の位置を px に（版の幅で） */
  nx(x) {
    return (x.p * this.Wn) / 100 + x.a;
  }
  leapSpan(dy) {
    const W = this.W;
    return {
      min: W * 0.5,
      max:
        dy > W * 0.5
          ? clamp(
              W * 1.3 + this.sp(Math.sqrt((2 * dy * this.k) / G) * 420 * 0.35),
              W * 1.6,
              W * 3.2,
            )
          : W * 1.6,
    };
  }
  walkCost(d) {
    return d / (d > this.W * 4 ? this.D.run : this.D.walk);
  }

  // ---- 記録 ----
  mark(name) {
    this.tags[name] = this.t;
    return this;
  }
  wait(s) {
    this.t += s;
    this.move();
    return this;
  }
  move() {
    this.moves.push([this.t, this.x, this.y]);
  }
  /** その場に瞬時に置く（図の外で位置を移すとき） */
  place(x, y) {
    this.moves.push([this.t - 0.0005, this.x, this.y]);
    this.x = typeof x === "number" ? X(x) : x;
    this.y = y;
    this.move();
    return this;
  }
  setFace(f) {
    if (f !== this.face) {
      this.face = f;
      this.faceTrack.push([this.t, f]);
    }
  }
  look(lx, ly) {
    this.looks.push([this.t, lx, ly]);
  }
  expr(name = "", ms = 0) {
    this.exprs.push([this.t, name]);
    if (name && ms) this.exprs.push([this.t + ms / 1000, ""]);
  }
  setGait(g) {
    this.gait.push([this.t, g]);
  }
  setItem(name) {
    this.item = name;
    this.usedItems.add(name);
    this.items.push([this.t, name]);
  }
  pose(dur, kfs, ease, fill = false) {
    this.poseAnims.push({ t0: this.t, dur, kfs, ease: cubic(ease), fill, end: Infinity });
  }
  cancelPose() {
    for (const a of this.poseAnims) if (a.t0 <= this.t) a.end = Math.min(a.end, this.t);
  }
  /** つぶれる（サイトの squash） */
  squash(k, ms) {
    this.pose(
      ms / 1000,
      [
        { o: 0, v: [1, 1, 0] },
        { o: 0.22, v: [1 + k * 0.7, 1 - k, 0] },
        { o: 1, v: [1, 1, 0] },
      ],
      EASE_OUT,
    );
  }
  hop(dur, kfs, ease) {
    this.hopAnims.push({ t0: this.t, dur, kfs, ease: cubic(ease) });
  }

  // ---- 移動（サイトの walkTo・leap・jumpTo・fall・land） ----
  walkTo(tx, { run = false } = {}) {
    if (typeof tx === "number") tx = X(tx);
    const dist = Math.abs(this.nx(tx) - this.nx(this.x));
    if (dist < 1) return this;
    const D = this.D;
    const fast = run || dist > this.W * 4;
    const speed = run ? D.run * 1.35 : fast ? D.run : D.walk;
    this.setFace(this.nx(tx) > this.nx(this.x) ? 1 : -1);
    this.look(LOOK * 0.8, 0);
    this.setGait(fast ? "run" : "walk");
    this.move();
    this.t += dist / speed;
    this.x = tx;
    this.move();
    this.setGait("stand");
    return this;
  }

  /**
   * 跳ぶ前に、足場の上を走って踏み切り点まで行く（サイトの approach）。
   * sup：いま立っている足場（{x1, x2}）。戻り値は着地点（跳ばずに歩いて済んだときは null）
   */
  approach(tx, ty, sup) {
    if (!sup) return tx;
    const dx = this.nx(tx) - this.nx(this.x);
    const dy = ty - this.y;
    const { min, max } = this.leapSpan(dy);
    const lo = this.nx(sup.x1);
    const hi = this.nx(sup.x2);
    const ntx = this.nx(tx);
    if (Math.abs(dy) <= this.W * 0.5 && Math.abs(dx) < min && ntx >= lo && ntx <= hi) {
      this.walkTo(tx);
      this.y = ty;
      this.move();
      return null;
    }
    const dir = Math.sign(dx) || this.face;
    const want =
      Math.abs(dx) > max
        ? addX(tx, -dir * max)
        : Math.abs(dx) < min
          ? addX(tx, -dir * min)
          : this.x;
    const nw = this.nx(want);
    const from = nw < lo + 2 ? addX(sup.x1, 2) : nw > hi - 2 ? addX(sup.x2, -2) : want;
    if (Math.abs(this.nx(from) - this.nx(this.x)) > 2) this.walkTo(from, { run: true });
    return tx;
  }

  /** 放物線で (tx, ty) へ跳ぶ（サイトの leap） */
  leap(tx, ty, { rise, crouch = true, approach = true, sup } = {}) {
    if (typeof tx === "number") tx = X(tx);
    if (approach) {
      const to = this.approach(tx, ty, sup);
      if (to === null) return this;
      tx = to;
    }
    const W = this.W;
    this.setFace(this.nx(tx) >= this.nx(this.x) ? 1 : -1);
    if (crouch) {
      this.pose(
        0.09,
        [
          { o: 0, v: [1, 1, 0] },
          { o: 1, v: [1.14, 0.8, 0] },
        ],
        EASE_OUT,
        true,
      );
      this.t += 0.09;
      this.move();
    }
    const x0 = this.x;
    const y0 = this.y;
    const dx = this.nx(tx) - this.nx(x0);
    const dist = Math.hypot(dx, ty - y0);
    const lift =
      rise ??
      (ty > y0
        ? clamp(W * 0.4 + Math.abs(dx) * 0.08, W * 0.4, W * 1.2)
        : clamp(W * 0.7 + Math.abs(dx) * 0.12, W * 0.6, W * 2.4));
    const apexY = Math.min(y0, ty) - lift;
    const a = y0 - apexY;
    const b = ty - apexY;
    const T0 = clamp(0.3 + (dist * this.k) / 2600, 0.36, 0.85);
    const gSite = Math.max(G, ((Math.sqrt(2 * a * this.k) + Math.sqrt(2 * b * this.k)) / T0) ** 2);
    const g = gSite / this.k;
    const t1 = Math.sqrt((2 * a) / g);
    const T = t1 + Math.sqrt((2 * b) / g);
    const vy0 = -g * t1;
    this.cancelPose();
    this.pose(
      Math.max(0.16, t1),
      [
        { o: 0, v: [0.88, 1.14, 0] },
        { o: 1, v: [1, 1, 0] },
      ],
      EASE_OUT,
      true,
    );
    this.look(LOOK * 0.6, -LOOK * 0.6);
    const t0 = this.t;
    this.flights.push({ t0, x0, y0, tx, ty, apexY, t1, T });
    const n = Math.max(2, Math.ceil(T * 60));
    for (let i = 1; i <= n; i++) {
      const tt = (T * i) / n;
      this.moves.push([t0 + tt, lerpX(x0, tx, tt / T), y0 + vy0 * tt + 0.5 * g * tt * tt]);
    }
    this.looks.push([t0 + t1, LOOK * 0.6, LOOK * 0.6]);
    this.t = t0 + T;
    this.x = tx;
    this.y = ty;
    this.cancelPose();
    this.land(b * this.k);
    return this;
  }

  /** 経路の一歩の小さな跳び（サイトの jumpTo） */
  jumpTo(tx, ty, sup) {
    if (typeof tx === "number") tx = X(tx);
    const dx = Math.abs(this.nx(tx) - this.nx(this.x));
    return this.leap(tx, ty, {
      rise: Math.max(0, this.y - ty) + this.W * 0.45 + dx * 0.08,
      sup,
    });
  }

  /** 着地：落ちた高さ d（サイトの px）に応じて、つぶれ・砂ぼこり・目を細める（サイトの land） */
  land(d) {
    const k = clamp(d / 900, 0, 1);
    this.squash(0.06 + k * 0.3, 220 + k * 420);
    if (d > SITE_W * 1.2)
      this.dusts.push({ t: this.t, x: this.x, y: this.y, count: Math.round(2 + k * 10), k });
    if (d > SITE_W * 7) {
      this.expr("squint", 420 + k * 300);
      this.itemReaction();
    }
    this.t += (60 + k * 380) / 1000;
    this.move();
    this.look(0, 0);
    return this;
  }

  /**
   * 支えがないので落ちる（サイトの fall）。最初に触れた足場に着地する。
   * floorY を超えたら（図の外へ出たら）そこで止める
   */
  fall({ vx0 = 0, surfaces = [], floorY = Infinity } = {}) {
    const y0 = this.y;
    let vx = vx0;
    let vy = 0;
    const dt = 1 / 120;
    const vmax = this.sp(2800);
    const g = G / this.k;
    let step = 0;
    for (;;) {
      vy = Math.min(vy + g * dt, vmax);
      vx *= Math.exp(-dt * 10);
      const ny = this.y + vy * dt;
      const nxa = addX(this.x, vx * dt);
      const px = this.nx(nxa);
      let hit = null;
      for (const s of surfaces)
        if (
          s.y >= Math.max(this.y - 0.5, y0 + 1) &&
          s.y <= ny &&
          px >= this.nx(s.x1) &&
          px <= this.nx(s.x2) &&
          (!hit || s.y < hit.y)
        )
          hit = s;
      this.x = nxa;
      this.t += dt;
      step++;
      if (hit) {
        this.y = hit.y;
        this.move();
        this.land((this.y - y0) * this.k);
        return this;
      }
      this.y = ny;
      if (step % 2 === 0) this.move();
      if (this.y > floorY) {
        this.move();
        return this;
      }
    }
  }

  /** 面の内側から顔を出す（直接開いたときの現れ方。サイトの boot の最後） */
  emerge() {
    this.hop(
      0.72,
      [
        { o: 0, v: [42 / SITE_UNIT] },
        { o: 1, v: [0] },
      ],
      EASE_TURN,
    );
    this.t += 0.72;
    this.move();
    return this;
  }

  // ---- 経路（サイトの search と step1） ----

  /**
   * 足場の上の今の位置から、goal（{x, y} の目指す点）までの最短時間の経路を探して進む。
   * surfaces は足場の一覧（surface()）
   */
  travel(surfaces, goal) {
    const S = surfaces;
    const n = S.length;
    const nx = (x) => this.nx(x);
    const W = this.W;
    const D = this.D;
    const supportIdx = () => {
      let best = -1;
      for (let i = 0; i < n; i++) {
        const s = S[i];
        if (
          Math.abs(s.y - this.y) < 1.5 &&
          nx(this.x) >= nx(s.x1) - 1 &&
          nx(this.x) <= nx(s.x2) + 1
        )
          if (best < 0 || nx(s.x2) - nx(s.x1) > nx(S[best].x2) - nx(S[best].x1)) best = i;
      }
      return best;
    };
    const start = supportIdx();
    if (start < 0) throw new Error(`${this.id}: 足場の上にいない（${nx(this.x)}, ${this.y}）`);
    const dist = new Float64Array(n).fill(Infinity);
    const entry = new Array(n);
    const prev = new Int32Array(n).fill(-1);
    const via = new Array(n).fill(null);
    const fin = new Uint8Array(n);
    dist[start] = 0;
    entry[start] = nx(this.x);
    let best = Infinity;
    let goalIdx = -1;
    const freeAt = (s, px) => s.free.some(([a, b]) => px >= nx(a) && px <= nx(b));
    const relax = (j, c, ex, from, e) => {
      if (c < dist[j]) {
        dist[j] = c;
        entry[j] = ex;
        prev[j] = from;
        via[j] = e;
      }
    };
    const order = [];
    const edges = [];
    for (let iter = 0; iter < n; iter++) {
      let a = -1;
      for (let i = 0; i < n; i++)
        if (!fin[i] && dist[i] < Infinity && (a < 0 || dist[i] < dist[a])) a = i;
      if (a < 0 || dist[a] >= best) break;
      fin[a] = 1;
      order.push([a, dist[a]]);
      const A = S[a];
      const xa = entry[a];
      const ax1 = nx(A.x1);
      const ax2 = nx(A.x2);
      if (Math.abs(A.y - goal.y) < 1.5 && nx(goal.x) >= ax1 - 1 && nx(goal.x) <= ax2 + 1) {
        const c = dist[a] + this.walkCost(Math.abs(nx(goal.x) - xa));
        if (c < best) {
          best = c;
          goalIdx = a;
        }
      }
      const ca = dist[a];
      for (let b = 0; b < n; b++) {
        if (b === a || fin[b]) continue;
        const B = S[b];
        const bx1 = nx(B.x1);
        const bx2 = nx(B.x2);
        const dy = B.y - A.y;
        if (Math.abs(dy) <= 6 && bx1 <= ax2 + 6 && bx2 >= ax1 - 6) {
          const tx = clamp(xa, Math.max(ax1, bx1 - 2), Math.min(ax2, bx2 + 2));
          relax(b, ca + this.walkCost(Math.abs(tx - xa)) + 0.03, clamp(tx, bx1, bx2), a, {
            kind: "walk",
            x: tx,
            to: b,
          });
          continue;
        }
        if (dy < -D.jumpUp || dy > D.jumpDown) continue;
        if (bx2 - bx1 < D.body * 0.8) continue;
        let fromX = clamp(clamp(xa, bx1, bx2), ax1 + 2, ax2 - 2);
        let toX = clamp(fromX, bx1 + D.body / 2, bx2 - D.body / 2);
        if (dy > 0 && toX >= ax1 - 2 && toX <= ax2 + 2) {
          const right = bx2 - D.body / 2 > ax2 + D.body;
          const left = bx1 + D.body / 2 < ax1 - D.body;
          if (!right && !left) continue;
          const goRight = right && (!left || Math.abs(ax2 - xa) < Math.abs(xa - ax1));
          fromX = goRight ? ax2 - 2 : ax1 + 2;
          toX = goRight
            ? Math.max(ax2 + D.body, bx1 + D.body / 2)
            : Math.min(ax1 - D.body, bx2 - D.body / 2);
        }
        const ddx = Math.abs(toX - fromX);
        if (ddx > this.leapSpan(dy).max) continue;
        const rise = Math.max(0, -dy) + W * 0.45 + ddx * 0.08;
        const g = G / this.k;
        const T = Math.sqrt((2 * rise) / g) + Math.sqrt((2 * (rise + dy)) / g);
        const crowd = freeAt(B, toX) ? 0 : 0.35;
        edges.push({ kind: "jump", x0: fromX, y0: A.y, x1: toX, y1: B.y });
        relax(b, ca + this.walkCost(Math.abs(fromX - xa)) + T + 0.12 + crowd, toX, a, {
          kind: "jump",
          fromX,
          x: toX,
          to: b,
        });
      }
      for (const dir of [-1, 1]) {
        const edgeX = dir > 0 ? ax2 : ax1;
        const lx = edgeX + dir * this.sp(16);
        let hit = -1;
        for (let c = 0; c < n; c++) {
          const C = S[c];
          if (C.y > A.y + 4 && lx >= nx(C.x1) && lx <= nx(C.x2) && (hit < 0 || C.y < S[hit].y))
            hit = c;
        }
        if (hit < 0 || fin[hit]) continue;
        const g = G / this.k;
        const T = Math.sqrt((2 * (S[hit].y - A.y)) / g);
        const crowd = freeAt(S[hit], lx) ? 0 : 0.35;
        edges.push({ kind: "drop", x0: edgeX, y0: A.y, x1: lx, y1: S[hit].y });
        relax(hit, ca + this.walkCost(Math.abs(edgeX - xa)) + T + 0.1 + crowd, lx, a, {
          kind: "drop",
          edgeX,
          dir,
          to: hit,
        });
      }
    }
    if (goalIdx < 0) throw new Error(`${this.id}: 目指す点 (${nx(goal.x)}, ${goal.y}) へ行けない`);
    const path = [];
    const from = [];
    for (let i = goalIdx; i !== start && i >= 0; i = prev[i]) {
      path.unshift(via[i]);
      from.unshift(prev[i]);
    }
    const result = {
      path,
      from,
      cost: best,
      order,
      start,
      goal: goalIdx,
      edges,
      x0: nx(this.x),
      y0: this.y,
    };
    // 進む（サイトの step1 を繰り返す）。位置は割合を保つため、足場の X から作る
    const onX = (s, px) => {
      // 足場の左端の X を基準に、px の差を足す
      return addX(s.x1, px - nx(s.x1));
    };
    path.forEach((e, k) => {
      const A = S[from[k]];
      const B = S[e.to];
      if (e.kind === "walk") {
        this.walkTo(onX(A, e.x));
        if (nx(this.x) < nx(B.x1) || nx(this.x) > nx(B.x2))
          this.walkTo(onX(B, clamp(nx(this.x), nx(B.x1) + 0.5, nx(B.x2) - 0.5)));
        if (Math.abs(B.y - this.y) > 0.5) {
          this.y = B.y;
          this.move();
        }
      } else if (e.kind === "jump") {
        this.walkTo(onX(A, e.fromX));
        this.jumpTo(onX(B, e.x), B.y, A);
      } else {
        this.walkTo(onX(A, e.edgeX - e.dir));
        const lx = clamp(
          e.edgeX + e.dir * Math.max(this.sp(16), W * 0.7),
          nx(B.x1) + 2,
          nx(B.x2) - 2,
        );
        this.jumpTo(onX(B, lx), B.y, A);
      }
    });
    this.walkTo(goal.x);
    this.look(0, 0);
    return result;
  }

  /** 足場の区間の端（サイトの anchorsOf）：右端と、広ければ左端 */
  anchorsOf(s) {
    const D = this.D;
    const out = [];
    for (const [a, b] of s.free) {
      const l = this.nx(a);
      const rr = this.nx(b);
      if (rr - l < D.body) continue;
      out.push(addX(b, -D.body / 2 - 2));
      if (rr - l > this.W * 7) out.push(addX(a, D.body / 2 + 2));
    }
    return out;
  }

  // ---- 表情・しぐさ（サイトの fidgets・itemReaction・emote・say） ----

  lookAround() {
    this.look(-LOOK, 0);
    this.t += 0.5;
    this.look(LOOK, 0);
    this.t += 0.5;
    this.look(0, 0);
    this.move();
    return this;
  }
  hopTwice() {
    this.expr("happy", 900);
    this.emote("♪", 1000);
    const h = -5 / SITE_UNIT;
    this.hop(
      0.76,
      [
        { o: 0, v: [0] },
        { o: 0.25, v: [h] },
        { o: 0.5, v: [0] },
        { o: 0.75, v: [h] },
        { o: 1, v: [0] },
      ],
      EASE_IO,
    );
    this.t += 0.76;
    this.look(0, 0);
    this.move();
    return this;
  }
  peek() {
    this.look(LOOK * 0.5, LOOK);
    const a = this.face * 10;
    this.pose(
      1.4,
      [
        { o: 0, v: [1, 1, 0] },
        { o: 0.3, v: [1, 1, a] },
        { o: 0.7, v: [1, 1, a] },
        { o: 1, v: [1, 1, 0] },
      ],
      EASE_IO,
    );
    this.t += 1.4;
    this.look(0, 0);
    this.move();
    return this;
  }
  /** 腕の動き（サイトの arm：opacity と回転。軸は体の左の肩） */
  arm(dur, kfs, ease = EASE_IO) {
    this.armAnims.push({ t0: this.t, dur, kfs, ease: cubic(ease) });
  }
  /** 腕で指す（サイトの point：下の文字を示す） */
  point(ms = 1900) {
    this.arm(ms / 1000, [
      { o: 0, v: [0, 40] },
      { o: 0.15, v: [1, -35] },
      { o: 0.5, v: [1, -25] },
      { o: 0.85, v: [1, -35] },
      { o: 1, v: [0, 40] },
    ]);
    return this;
  }
  /** 手を振る（サイトの atEnd：ページの終わりで振る） */
  wave(ms = 1300) {
    this.arm(ms / 1000, [
      { o: 0, v: [0, 0] },
      { o: 0.12, v: [1, 40] },
      { o: 0.32, v: [1, 80] },
      { o: 0.52, v: [1, 35] },
      { o: 0.72, v: [1, 80] },
      { o: 0.9, v: [1, 40] },
      { o: 1, v: [0, 0] },
    ]);
    return this;
  }
  /** 伸びをして、あくび（サイトの fidgets） */
  stretch() {
    this.expr("closed", 900);
    this.pose(
      1,
      [
        { o: 0, v: [1, 1, 0] },
        { o: 0.4, v: [0.9, 1.14, 0] },
        { o: 0.6, v: [0.9, 1.14, 0] },
        { o: 1, v: [1, 1, 0] },
      ],
      EASE_IO,
    );
    this.t += 1;
    this.move();
    return this;
  }
  /** 座りこむ（サイトの fidgets は 1.8 秒。長く座るときは dur を延ばす） */
  sit(dur = 1.8) {
    const k = 0.27 / dur;
    this.pose(
      dur,
      [
        { o: 0, v: [1, 1, 0] },
        { o: k, v: [1.08, 0.8, 0] },
        { o: 1 - k, v: [1.08, 0.8, 0] },
        { o: 1, v: [1, 1, 0] },
      ],
      EASE_IO,
    );
    this.t += dur;
    this.move();
    return this;
  }
  /** くるりと向きを変えて、戻る（サイトの fidgets） */
  turnAround() {
    this.setFace(-this.face);
    this.t += 0.6;
    this.setFace(-this.face);
    this.t += 0.2;
    this.move();
    return this;
  }
  /** ？ と首をかしげる（サイトの fidgets） */
  tilt() {
    this.emote("?", 1100);
    this.hop(
      1.1,
      [
        { o: 0, v: [0, 0] },
        { o: 0.3, v: [0, -9] },
        { o: 0.7, v: [0, -9] },
        { o: 1, v: [0, 0] },
      ],
      EASE_IO,
    );
    this.t += 1.1;
    this.move();
    return this;
  }
  /** 眠る（サイトの idle：目を閉じ、1.6 秒ごとに z） */
  sleep(n = 2) {
    this.expr("closed");
    for (let i = 0; i < n; i++) {
      this.emote("z", 1400);
      this.t += 1.6;
    }
    this.expr("");
    this.move();
    return this;
  }
  /** はっと気づく（サイトの入口で押されたとき：目を見開いて ！） */
  notice(lx = LOOK, ly = 0) {
    this.look(lx, ly);
    this.expr("wide", 700);
    this.emote("!", 800);
    this.t += 0.9;
    this.look(0, 0);
    this.move();
    return this;
  }
  /** 面の内側へ沈む（emerge の逆。顔を出した所へ戻る） */
  submerge() {
    this.hop(
      0.6,
      [
        { o: 0, v: [0] },
        { o: 1, v: [42 / SITE_UNIT] },
      ],
      EASE_TURN,
    );
    this.t += 0.6;
    this.move();
    return this;
  }
  /** 持ち物の反応（回る・裏返る・掲げる） */
  itemReaction() {
    this.reactions.push({ t: this.t, item: this.item });
  }
  emote(glyph, ms = 1200) {
    this.emotes.push({ t: this.t, glyph, dur: ms / 1000, x: this.x, y: this.y, face: this.face });
  }
  /** 一言（一字ずつ出る。サイトの say：1900 + 字数 × 150 ミリ秒で引っ込む） */
  /** 一言の吹き出しが、いまの場所の右（side: "right"）に収まるか */
  fitsRight(str, width = this.Wn) {
    const size = 12.5;
    const bw = textWidth(str, size) + [...str].length * size * 0.02 + size * 1.5;
    return this.nx(this.x) + this.W * 0.55 + 6 + bw < width;
  }
  /** 出ている一言を引っ込める（動き出す前に。吹き出しが動きについて文字に重ならないよう） */
  hush() {
    const prev = this.says.at(-1);
    if (prev && prev.end > this.t) prev.end = this.t;
    return this;
  }
  say(str, { side = "top" } = {}) {
    // 前の一言がまだ出ていれば、引っ込めて言い替える（サイトの say は前の一言を止める）
    const prev = this.says.at(-1);
    if (prev && prev.end > this.t) prev.end = this.t;
    const n = [...str].length;
    const end = this.t + (1900 + n * 150) / 1000;
    this.says.push({ t: this.t, str, end, side });
    return end;
  }

  /**
   * 置いてある物と持ち替える（サイトの swap）。loot は new Loot(...)。
   * 物の横に立ってから呼ぶ
   */
  swap(loot) {
    const W = this.W;
    this.setFace(this.nx(loot.x) >= this.nx(this.x) ? 1 : -1);
    this.look(LOOK * 0.6, LOOK);
    this.pose(
      0.16,
      [
        { o: 0, v: [1, 1, 0] },
        { o: 1, v: [1.1, 0.82, 0] },
      ],
      EASE_OUT,
      true,
    );
    this.t += 0.16;
    this.move();
    const head = { x: this.x, y: this.y - W * 0.95 };
    loot.flyTo(this.t, 0.24, head);
    this.t += 0.24;
    this.move();
    const old = this.item;
    this.setItem(loot.item(this.t - 1e-6));
    loot.setItem(this.t, old);
    loot.flyFrom(this.t, 0.3, head, W * 0.3);
    this.cancelPose();
    this.squash(0.1, 260);
    this.expr("happy", 1100);
    this.emote("♪", 1100);
    this.itemReaction();
    this.t += 0.3;
    this.move();
    this.look(0, 0);
    return this;
  }

  // ---- 書き出し ----

  /**
   * 1 周 T 秒の CSS と、置く図形。
   * @param {number} T
   * @param {"light"|"dark"} theme
   * @param {{ width?: number }} opt width：吹き出しを図の中に収める幅（版の幅）
   */
  render(T, theme, { width = this.Wn, rest = null } = {}) {
    const id = this.id;
    const u = this.u;
    const W = this.W;
    // 確かめ用：出ている時間を測る道具（scripts/readme/presence.mjs）が読む
    globalThis.__readmeActors?.push({ actor: this, T, width });
    const pc = (t) => `${((Math.min(Math.max(t, 0), T) / T) * 100).toFixed(3)}%`;
    const eps = 0.0005;
    let css = "";
    const anim = (cls, name, extra = "") =>
      `.${cls} { animation: ${name} ${r(T)}s linear infinite; ${extra} }\n`;

    // ---- 移動：時刻順に並べ、直線で足りる点を間引く ----
    const mv = [...this.moves].sort((a, b) => a[0] - b[0]);
    if (mv.at(-1)[0] < T) mv.push([T, mv.at(-1)[1], mv.at(-1)[2]]);
    const keep = simplify(
      mv.map(([t, x, y]) => [t, this.nx(x), y]),
      0.15,
    );
    const pos = keep.map((i) => mv[i]);
    const tf = (x, y) => `translate(${cssX(x)}, ${r(y)}px)`;
    css += anim(`${id}-mv`, `${id}-mv`);
    css += `@keyframes ${id}-mv { ${pos.map(([t, x, y]) => `${pc(t)} { transform: ${tf(x, y)}; }`).join(" ")} }\n`;

    // ---- 向き・跳ねる（hop）・姿勢（pose） ----
    css += stepTrack(
      `${id}-face`,
      "transform",
      this.faceTrack.map(([t, f]) => [t, f === 1 ? "none" : "translate(24px, 0) scale(-1, 1)"]),
      T,
    );
    const sampleTrack = (fn, step = 1 / 60) => {
      const out = [];
      for (let t = 0; t <= T + 1e-9; t += step) out.push([t, ...fn(Math.min(t, T))]);
      return out;
    };
    // 跳ねる（上下）と、首をかしげる（回転。軸は左上、サイトの .hop と同じ）
    const hopAt = (t) => {
      let v = [this.hop0, 0];
      for (const a of this.hopAnims) {
        if (t < a.t0) continue;
        const k = t >= a.t0 + a.dur ? a.kfs.at(-1).v : kfAt(a.kfs, a.ease((t - a.t0) / a.dur));
        v = [k[0], k[1] ?? 0];
      }
      return v;
    };
    const hs = sampleTrack(hopAt);
    const hk = simplify(hs, 0.05).map((i) => hs[i]);
    css += anim(`${id}-hop`, `${id}-hop`);
    css += `@keyframes ${id}-hop { ${hk.map(([t, v, rot]) => `${pc(t)} { transform: translateY(${r(v)}px)${Math.abs(rot) > 0.01 ? ` rotate(${r(rot)}deg)` : ""}; }`).join(" ")} }\n`;
    // 腕（指す・振る）
    const armAt = (t) => {
      let v = [0, 40];
      for (const a of this.armAnims) {
        if (t < a.t0 || t > a.t0 + a.dur) continue;
        v = kfAt(a.kfs, a.ease((t - a.t0) / a.dur));
      }
      return v;
    };
    const hasArm = this.armAnims.length > 0;
    if (hasArm) {
      const as = sampleTrack(armAt);
      const ak = simplify(as, 0.02).map((i) => as[i]);
      css += anim(
        `${id}-arm`,
        `${id}-arm`,
        "transform-box: view-box; transform-origin: 4px 14.7px;",
      );
      css += `@keyframes ${id}-arm { ${ak.map(([t, o, rot]) => `${pc(t)} { opacity: ${r(o * 1000) / 1000}; transform: rotate(${r(rot)}deg); }`).join(" ")} }\n`;
    }
    const poseAt = (t) => {
      let cur = null;
      for (const a of this.poseAnims) {
        if (a.t0 > t || t >= a.end) continue;
        if (t > a.t0 + a.dur && !a.fill) continue;
        if (!cur || a.t0 >= cur.t0) cur = a;
      }
      if (!cur) return [1, 1, 0];
      const p = Math.min(1, (t - cur.t0) / cur.dur);
      return kfAt(cur.kfs, cur.ease(p));
    };
    const ps = sampleTrack(poseAt, 1 / 120);
    const pk = simplify(ps, 0.004).map((i) => ps[i]);
    css += anim(`${id}-pose`, `${id}-pose`);
    css += `@keyframes ${id}-pose { ${pk
      .map(
        ([t, sx, sy, rot]) =>
          `${pc(t)} { transform: translate(12px, 28px) scale(${r(sx * 1000) / 1000}, ${r(sy * 1000) / 1000})${Math.abs(rot) > 0.01 ? ` rotate(${r(rot)}deg)` : ""} translate(-12px, -28px); }`,
      )
      .join(" ")} }\n`;

    // ---- 足（立つ・歩く 280ms・走る 170ms） ----
    const gaits = ["stand", "walk", "run"];
    for (const g of gaits)
      css += stepTrack(
        `${id}-legs-${g}`,
        "opacity",
        this.gait.map(([t, v]) => [t, v === g ? 1 : 0]),
        T,
      );
    css += `.${id}-legs-walk .${id}-leg { animation: ${id}-step .28s steps(1, end) infinite; }
.${id}-legs-walk .${id}-leg-r { animation-delay: -.14s; }
.${id}-legs-run .${id}-leg { animation: ${id}-step .17s steps(1, end) infinite; }
.${id}-legs-run .${id}-leg-r { animation-delay: -.085s; }
@keyframes ${id}-step { 0% { transform: translateY(${r(-1.4 / SITE_UNIT)}px); } 50% { transform: translateY(0); } }
`;

    // ---- 目（向ける・瞬き・表情）と口 ----
    css += stepTrack(
      `${id}-eyes`,
      "transform",
      this.looks.map(([t, lx, ly]) => [t, `translate(${r(lx)}px, ${r(ly)}px)`]),
      T,
    );
    const exprAt = (t) => {
      let v = "";
      for (const [tt, e] of this.exprs) if (tt <= t) v = e;
      return v;
    };
    const exprChanges = [...this.exprs].sort((a, b) => a[0] - b[0]);
    for (const e of ["", "happy", "squint", "wide", "closed"])
      css += stepTrack(
        `${id}-eye-${e || "open"}`,
        "opacity",
        exprChanges.map(([t, v]) => [t, v === e ? 1 : 0]),
        T,
      );
    // 瞬き：2.6〜6.4 秒ごと、0.2 秒（表情を変えているあいだはしない）
    const blinks = [];
    for (let t = 1.2 + this.rand() * 2; t < T - 0.3; t += 2.6 + this.rand() * 3.8)
      if (!exprAt(t) && !exprAt(t + 0.2)) blinks.push(t);
    const ease = cubic(EASE_IO);
    const bk = [`0% { transform: scaleY(1); }`];
    for (const b of blinks)
      for (const [o, v] of [
        [0, 1],
        [0.3, 0.12],
        [0.7, 0.12],
        [1, 1],
      ]) {
        // EASE_IO のかかった時刻に置く（値の区切りの時刻を逆算）
        const tt = b + 0.2 * invert(ease, o);
        bk.push(`${pc(tt)} { transform: scaleY(${v}); }`);
      }
    css += `.${id}-blink rect { transform-box: fill-box; transform-origin: center; animation: ${id}-blink ${r(T)}s linear infinite; }
@keyframes ${id}-blink { ${bk.join(" ")} 100% { transform: scaleY(1); } }
`;
    // 口：喋っているあいだ（一字ずつ出ているあいだ）と、驚いたとき
    const talk = [[0, 0]];
    for (const s of this.says) {
      const n = [...s.str].length;
      talk.push([s.t, 1], [s.t + n * 0.055, 0]);
    }
    css += stepTrack(`${id}-mouth`, "opacity", mergeSteps(talk), T);
    css += `.${id}-mouth rect { transform-box: fill-box; transform-origin: center; animation: ${id}-talk .18s steps(1, end) infinite; }
@keyframes ${id}-talk { 50% { transform: scaleY(.3); } }
`;

    // ---- 持ち物 ----
    for (const name of this.usedItems)
      css += stepTrack(
        `${id}-item-${name}`,
        "opacity",
        this.items.map(([t, v]) => [t, v === name ? 1 : 0]),
        T,
      );
    css += reactionCss(id, this.reactions, T, pc);

    // ---- 図形 ----
    const itemsSvg = [...this.usedItems]
      .filter((n) => n !== "glasses")
      .map(
        (n) =>
          `<g class="${id}-item-${n}"><g class="${id}-it-${n}">${itemShape(n, `${id}-`)}</g></g>`,
      )
      .join("");
    const glassesSvg = this.usedItems.has("glasses")
      ? `<g class="${id}-item-glasses"><g class="${id}-it-glasses">${itemShape("glasses")}</g></g>`
      : "";
    const leg = (g) =>
      `<g class="${id}-legs-${g}"${g === "stand" ? "" : ' opacity="0"'}><rect x="6" y="24" width="3.2" height="4" class="${id}-leg"/><rect x="14.8" y="24" width="3.2" height="4" class="${id}-leg ${id}-leg-r"/></g>`;
    const armSvg = hasArm
      ? `<rect x="-3" y="13.4" width="7" height="2.6" class="${id}-arm" opacity="0"/>`
      : "";
    const body = `<g class="b-ink">${itemsSvg}${armSvg}<path d="M4 24V12a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v12z"/>${gaits.map(leg).join("")}</g>
<g class="${id}-eyes b-eyes"><g class="${id}-eye-open"><g class="${id}-blink"><rect x="8.2" y="13" width="2.6" height="4.2"/><rect x="13.2" y="13" width="2.6" height="4.2"/></g></g>
<g class="${id}-eye-happy" opacity="0"><path d="M8 16.4l1.5-2.4 1.5 2.4M13 16.4l1.5-2.4 1.5 2.4" class="b-eyeln"/></g>
<g class="${id}-eye-squint" opacity="0"><path d="M8.4 13.4l2.4 1.7-2.4 1.7M15.6 13.4l-2.4 1.7 2.4 1.7" class="b-eyeln"/></g>
<g class="${id}-eye-closed" opacity="0"><rect x="8" y="15.2" width="3" height="1.1"/><rect x="13" y="15.2" width="3" height="1.1"/></g>
<g class="${id}-eye-wide" opacity="0"><rect x="7.7" y="12.3" width="3.4" height="5.4"/><rect x="12.9" y="12.3" width="3.4" height="5.4"/></g>
<g class="${id}-mouth" opacity="0"><rect x="11" y="19.4" width="2" height="1.4"/></g></g>${glassesSvg}`;
    const [x0, y0] = [pos[0][1], pos[0][2]];
    const f0 = this.faceTrack[0][1];
    const clipId = `${id}-clip`;
    let markup = `<clipPath id="${clipId}"><rect x="-40" y="-60" width="104" height="88"/></clipPath>
<g class="${id}-mv" transform="translate(${r(this.nx(x0))} ${r(y0)})"><g transform="scale(${r(u * 10000) / 10000}) translate(-12 -28)"><g clip-path="url(#${clipId})"><g class="${id}-face"${f0 === -1 ? ' transform="translate(24 0) scale(-1 1)"' : ""}><g class="${id}-hop" transform="translate(0 ${r(this.hop0)})"><g class="${id}-pose">${body}</g></g></g></g></g></g>`;

    // ---- 吹き出し（サイトの .say：細い線・角丸・背景の色。一字ずつ出る） ----
    const posAt = (t) => {
      let i = 0;
      while (i < mv.length - 1 && mv[i + 1][0] <= t) i++;
      const a = mv[i];
      const b = mv[Math.min(i + 1, mv.length - 1)];
      const s = b[0] > a[0] ? clamp((t - a[0]) / (b[0] - a[0]), 0, 1) : 0;
      return [lerpX(a[1], b[1], s), a[2] + (b[2] - a[2]) * s];
    };
    this.says.forEach((s, i) => {
      const cls = `${id}-say${i}`;
      const size = 12.5;
      const chars = [...s.str];
      const tw = textWidth(s.str, size) + chars.length * size * 0.02;
      const padX = size * 0.75;
      const bw = tw + padX * 2;
      const bh = size * 1.5 + size * 0.65;
      // 吹き出しの位置：頭の上（体の箱の上端から 8px）。図の左右からはみ出さない
      const track = [];
      const t1 = s.end + 0.22;
      // side: "right" は頭の右（上に字がある所で、文字に重ねないため）。右に収まらなければ頭の上
      const right = s.side === "right" && this.nx(posAt(s.t)[0]) + W * 0.55 + 6 + bw < width;
      for (let t = s.t; t <= t1 + 1e-9; t += 1 / 30) {
        const [x, y] = posAt(t);
        const cx = this.nx(x);
        if (right) {
          // 足もとの行と同じ高さ（上の行の文字に重ねない）
          track.push([t, addX(x, W * 0.55 + 6), y + 9 - bh / 2, cx + W * 0.55 + 6]);
          continue;
        }
        const shift = clamp(cx - bw / 2, 0.5, width - bw - 0.5) - (cx - bw / 2);
        track.push([t, addX(x, -bw / 2 + shift), y - W - 8 - bh, cx - bw / 2 + shift]);
      }
      const tk = simplify(
        track.map(([t, , y, nx]) => [t, nx, y]),
        0.2,
      ).map((k) => track[k]);
      const tailX = (x) => x; // しっぽは体の中心の上
      css += anim(`${cls}-mv`, `${cls}-mv`);
      css += `@keyframes ${cls}-mv { 0% { transform: ${tf(tk[0][1], tk[0][2])}; } ${tk.map(([t, x, y]) => `${pc(t)} { transform: ${tf(x, y)}; }`).join(" ")} 100% { transform: ${tf(tk.at(-1)[1], tk.at(-1)[2])}; } }\n`;
      // 出る・引っ込む（不透明度と大きさ。サイトは 220ms の ease-out）
      const oe = cubic(EASE_OUT);
      const show = [];
      show.push([0, 0, 0.6], [s.t, 0, 0.6]);
      for (let k = 1; k <= 6; k++) {
        const e = oe(k / 6);
        show.push([s.t + (0.22 * k) / 6, e, 0.6 + 0.4 * e]);
      }
      for (let k = 1; k <= 6; k++) {
        const e = oe(k / 6);
        show.push([s.end + (0.22 * k) / 6, 1 - e, 1 - 0.4 * e]);
      }
      show.push([T, 0, 0.6]);
      // 吹き出しの中の、しっぽの位置（体の中心）からの拡大・縮小
      css += `.${cls} { transform-box: view-box; animation: ${cls} ${r(T)}s linear infinite; opacity: 0; }
@keyframes ${cls} { ${show.map(([t, o, sc]) => `${pc(t)} { opacity: ${r(o * 1000) / 1000}; transform: scale(${r(sc * 1000) / 1000}); }`).join(" ")} }
`;
      // 一字ずつ：まだ出ていない字を、背景の色の帯で隠す（55ms ごとに 1 字）
      const cover = [];
      let acc = 0;
      const widths = chars.map((ch) => textWidth(ch, size) + size * 0.02);
      cover.push([0, 0], [s.t, 0]);
      chars.forEach((ch, k) => {
        const tt = s.t + (k + 1) * 0.055;
        cover.push([tt - eps, acc]);
        acc += widths[k];
        cover.push([tt, acc]);
      });
      css += `.${cls}-cover { animation: ${cls}-cover ${r(T)}s linear infinite; }
@keyframes ${cls}-cover { ${cover.map(([t, a]) => `${pc(t)} { transform: translateX(${r(a)}px); }`).join(" ")} 100% { transform: translateX(${r(acc)}px); } }
`;
      // 吹き出しは、しっぽ（体の中心の上）を軸に出る。軸は吹き出しの左上からの位置
      const [sx0] = [track[0][3]];
      const cx0 = this.nx(posAt(s.t)[0]);
      const ox = cx0 - sx0;
      const tail = right
        ? `<path d="M0.5 ${r(bh / 2 - 6.4)}l-4.2 0 4.2 4.4" class="b-say"/><rect x="-0.4" y="${r(bh / 2 - 6.9)}" width="2" height="5.4" class="b-cover"/>`
        : `<path d="M${r(ox - 3.2)} ${r(bh - 0.5)}l3.2 3.2 3.2-3.2" class="b-say"/><rect x="${r(ox - 3.6)}" y="${r(bh - 1.6)}" width="7.2" height="2" class="b-cover"/>`;
      const origin = right ? `-4px ${r(bh / 2)}px` : `${r(ox)}px ${r(bh * 1.3)}px`;
      markup += `<g class="${cls}-mv"><g class="${cls}" style="transform-origin: ${origin}"><rect x="0" y="0" width="${r(bw)}" height="${r(bh)}" rx="${r(size * 0.9)}" class="b-say"/>${tail}<text x="${r(padX)}" y="${r(size * 0.3 + size * 1.08)}" font-size="${size}" letter-spacing="${r(size * 0.02)}" class="b-saytext">${esc(s.str)}</text><g clip-path="none"><rect class="${cls}-cover b-cover" x="${r(padX - 0.5)}" y="2" width="${r(tw + 2)}" height="${r(bh - 4)}"/></g></g></g>`;
      void tailX;
    });

    // ---- 気持ちの印（♪ など。頭の右上） ----
    this.emotes.forEach((e, i) => {
      const cls = `${id}-em${i}`;
      const ex = addX(e.x, e.face * W * 0.28);
      const ey = Math.max(e.y - W * 0.88, this.emoteMinY);
      const oe = cubic(EASE_OUT);
      const kf = [
        [0, 0, 4, 0.6],
        [e.t, 0, 4, 0.6],
      ];
      const pts = [
        [0, 0, 4, 0.6],
        [0.18, 1, 0, 1],
        [0.8, 1, -2, 1],
        [1, 0, -5, 1],
      ];
      for (let k = 1; k <= 24; k++) {
        const p = oe(k / 24);
        const v = kfAt(
          pts.map(([o, ...vv]) => ({ o, v: vv })),
          p,
        );
        kf.push([e.t + (e.dur * k) / 24, ...v]);
      }
      kf.push([T, 0, -5, 1]);
      css += `.${cls} { transform-box: fill-box; transform-origin: center; animation: ${cls} ${r(T)}s linear infinite; opacity: 0; }
@keyframes ${cls} { ${kf.map(([t, o, dy, sc]) => `${pc(t)} { opacity: ${r(o * 1000) / 1000}; transform: translateY(${r(this.sp(dy))}px) scale(${r(sc * 1000) / 1000}); }`).join(" ")} }
`;
      markup += atX(
        ex,
        ey,
        `<text class="${cls} b-emote mono" font-size="${r(this.sp(14) * 1.15)}"${e.face === 1 ? "" : ' text-anchor="end"'}>${esc(e.glyph)}</text>`,
      );
    });

    // ---- 砂ぼこり ----
    this.dusts.forEach((d, i) => {
      for (let j = 0; j < d.count; j++) {
        const cls = `${id}-du${i}-${j}`;
        const size = this.sp(2 + this.rand() * (2 + d.k * 3));
        const dir = j % 2 === 0 ? 1 : -1;
        const dx = this.sp(dir * (8 + this.rand() * (16 + d.k * 40)));
        const dy = this.sp(-(3 + this.rand() * (6 + d.k * 18)));
        const dur = (420 + d.k * 380 + this.rand() * 120) / 1000;
        const px = addX(d.x, dir * W * 0.18);
        const round = this.rand() < 0.4;
        const t0 = d.t;
        css += `.${cls} { animation: ${cls} ${r(T)}s linear infinite; opacity: 0; }
@keyframes ${cls} { 0%, ${pc(t0 - eps)} { opacity: 0; transform: translate(0, 0); } ${pc(t0)} { opacity: 1; transform: translate(0, 0); } ${pc(t0 + dur * 0.45)} { opacity: 1; transform: translate(${r(dx * 0.7)}px, ${r(dy)}px); } ${pc(t0 + dur)}, 100% { opacity: 0; transform: translate(${r(dx)}px, ${r(dy * 0.2)}px); } }
`;
        const shape = round
          ? `<path d="M0 ${r(size)}V0A${r(size)} ${r(size)} 0 0 ${dir > 0 ? 1 : 0} ${r(dir * size)} ${r(size)}z" class="b-dust"/>`
          : `<rect x="0" y="0" width="${r(size)}" height="${r(size)}" class="b-dust"/>`;
        markup += atX(px, d.y - size, `<g class="${cls}">${shape}</g>`);
      }
    });

    // ---- 置いてある物 ----
    for (const l of this.loots) {
      const out = l.render(T, pc);
      css += out.css;
      markup += out.markup;
    }
    // 動きを減らす設定のとき：見出しの静止版（Buddy）と同じく、rest の場所に立って rest の持ち物を持つ。rest がなければ出さない
    {
      const id = this.id;
      const items = [...this.usedItems].map((n) => `.${id}-item-${n}`).join(", ");
      css += rest
        ? `@media (prefers-reduced-motion: reduce) { .${id}-mv { transform-box: view-box; transform: translate(${cssX(typeof rest.x === "number" ? X(rest.x) : rest.x)}, ${r(rest.y)}px) !important; } .${id}-hop, .${id}-face { transform: none !important; }${items ? ` ${items} { opacity: 0 !important; }` : ""}${rest.item ? ` .${id}-item-${rest.item} { opacity: 1 !important; }` : ""} }\n`
        : `@media (prefers-reduced-motion: reduce) { .${this.id}-mv { display: none; } }\n`;
    }
    return { markup, css };
  }
}

/** 値が時刻で切り替わる（滑らかにしない）keyframes */
export function stepTrack(cls, prop, changes, T) {
  const pc = (t) => `${((Math.min(Math.max(t, 0), T) / T) * 100).toFixed(3)}%`;
  const ch = mergeSteps([...changes].sort((a, b) => a[0] - b[0]));
  const kf = [`0% { ${prop}: ${ch[0][1]}; }`];
  for (let i = 1; i < ch.length; i++) {
    kf.push(`${pc(ch[i][0] - 0.0005)} { ${prop}: ${ch[i - 1][1]}; }`);
    kf.push(`${pc(ch[i][0])} { ${prop}: ${ch[i][1]}; }`);
  }
  kf.push(`100% { ${prop}: ${ch.at(-1)[1]}; }`);
  return `.${cls} { animation: ${cls}-k ${r(T)}s linear infinite; }
@keyframes ${cls}-k { ${kf.join(" ")} }
`;
}
/** 同じ時刻の切り替えは最後のものだけ、同じ値が続くものは 1 つに */
function mergeSteps(ch) {
  const out = [];
  for (const c of ch) {
    if (out.length && Math.abs(out.at(-1)[0] - c[0]) < 1e-6) out[out.length - 1] = c;
    else out.push(c);
  }
  return out.filter((c, i) => i === 0 || c[1] !== out[i - 1][1]);
}
/** 進み具合の関数の逆（値 v になる u） */
function invert(f, v) {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (f(m) < v) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
}

/**
 * 直線で補える点を間引く（時刻 t と値の列）。tol は値の許す誤差。
 * 返り値は残す点の添字
 */
export function simplify(samples, tol) {
  const n = samples.length;
  if (n <= 2) return samples.map((_, i) => i);
  const keep = [0];
  let a = 0;
  for (let b = 2; b < n; b++) {
    let ok = true;
    const [ta, ...va] = samples[a];
    const [tb, ...vb] = samples[b];
    for (let i = a + 1; i < b && ok; i++) {
      const [ti, ...vi] = samples[i];
      const s = tb > ta ? (ti - ta) / (tb - ta) : 0;
      for (let k = 0; k < va.length; k++)
        if (Math.abs(va[k] + (vb[k] - va[k]) * s - vi[k]) > tol) {
          ok = false;
          break;
        }
    }
    if (!ok) {
      keep.push(b - 1);
      a = b - 1;
    }
  }
  keep.push(n - 1);
  return keep;
}

/** 持ち物の反応（サイトの itemReaction）の CSS */
function reactionCss(id, reactions, T, pc) {
  if (!reactions.length) return "";
  const turn = cubic(EASE_TURN);
  const io = cubic(EASE_IO);
  const by = {};
  for (const re of [...reactions].sort((a, b) => a.t - b.t)) (by[re.item] ??= []).push(re.t);
  let css = "";
  const track = (sel, origin, frames) => {
    const kf = [`0% { transform: none; }`];
    for (const [t0, dur, fn, ease] of frames) {
      kf.push(`${pc(t0)} { transform: ${fn(0)}; }`);
      for (let k = 1; k <= 24; k++)
        kf.push(`${pc(t0 + (dur * k) / 24)} { transform: ${fn(ease(k / 24))}; }`);
      // 終わったら元の向きへ戻す（サイトの animate も終われば元に戻る）。次の反応までの補間で回り続けないように
      kf.push(`${pc(t0 + dur + 0.001)} { transform: none; }`);
    }
    kf.push(`100% { transform: none; }`);
    const name = sel.replace(/[^\w-]/g, "");
    css += `${sel} { ${origin} animation: ${name}-re ${r(T)}s linear infinite; }
@keyframes ${name}-re { ${kf.join(" ")} }
`;
  };
  for (const [item, times] of Object.entries(by)) {
    if (item === "clock")
      track(
        `.${id}-hands`,
        "transform-box: view-box; transform-origin: 12px 1.6px;",
        times.map((t) => [t, 0.72, (p) => `rotate(${r(p * 360)}deg)`, turn]),
      );
    else if (item === "box" || item === "question")
      track(
        `.${id}-it-${item}`,
        "transform-box: fill-box; transform-origin: center;",
        times.map((t) => [
          t,
          0.72,
          (p) => `rotate(${r(p * (item === "box" ? 90 : 360))}deg)`,
          turn,
        ]),
      );
    else if (item === "flag" || item === "paper")
      track(
        `.${id}-flip-${item}`,
        item === "flag"
          ? "transform-box: fill-box; transform-origin: left center;"
          : "transform-box: fill-box; transform-origin: center;",
        times.map((t) => [
          t,
          0.72,
          (p) => `scale(${r((p < 0.5 ? 1 - 4 * p : -1 + 4 * (p - 0.5)) * 1000) / 1000}, 1)`,
          turn,
        ]),
      );
    else
      track(
        `.${id}-it-${item}`,
        "",
        times.map((t) => [
          t,
          0.72,
          (p) =>
            `translateY(${r((p < 0.4 ? p / 0.4 : (1 - p) / 0.6) * (item === "cup" ? -3.2 : -1.6))}px)`,
          io,
        ]),
      );
  }
  return css;
}

// ---------------------------------------------------------------------------
// 置いてある物（サイトの loot：足場から 0.12W 浮かせて置く）
// ---------------------------------------------------------------------------

export class Loot {
  /**
   * @param {object} o
   * @param {string} o.id
   * @param {string} o.item 最初に置いてある物
   * @param {{p:number,a:number}} o.x 物の中心
   * @param {number} o.y 足場の高さ
   * @param {number} o.W キャラクターの体の幅
   */
  constructor({ id, item, x, y, W }) {
    Object.assign(this, { id, x, y, W });
    this.track = [[0, item]];
    this.flights = [];
  }
  item(t) {
    let v = this.track[0][1];
    for (const [tt, it] of this.track) if (tt <= t) v = it;
    return v;
  }
  setItem(t, item) {
    this.track.push([t, item]);
  }
  size(item) {
    const b = ITEM_BOX[item];
    return { w: (b[2] * this.W) / 40, h: (b[3] * this.W) / 40 };
  }
  /** 頭へ吸い込まれる（不透明度 1→0） */
  flyTo(t, dur, head) {
    this.flights.push({ t, dur, kind: "to", head });
  }
  /** 頭から出て、少し上から置き場所へ下りる */
  flyFrom(t, dur, head, lift) {
    this.flights.push({ t, dur, kind: "from", head, lift });
  }
  render(T, pc) {
    const id = this.id;
    const items = [...new Set(this.track.map(([, it]) => it))];
    const LIFT = this.W * 0.12;
    let css = "";
    let markup = "";
    const io = cubic(EASE_IO);
    for (const name of items) {
      const cls = `${id}-${name}`;
      const { w, h } = this.size(name);
      const b = ITEM_BOX[name];
      const s = this.W / 40;
      // 置き場所（左上）を 0 として、飛ぶあいだのずれと不透明度
      const rest = { dx: 0, dy: 0, o: 1 };
      const kf = [];
      const shown = (t) => this.item(t) === name;
      kf.push([0, rest.dx, rest.dy, shown(0) ? 1 : 0]);
      for (const f of this.flights) {
        const hx = f.head.x.a - this.x.a + (f.head.x.p - this.x.p) * 0; // 割合は同じ位置にある前提
        const hy = f.head.y - (this.y - h - LIFT);
        if (f.kind === "to" && shown(f.t)) {
          kf.push([f.t, 0, 0, 1]);
          for (let k = 1; k <= 12; k++) {
            const p = io(k / 12);
            kf.push([f.t + (f.dur * k) / 12, hx * p, hy * p, 1 - p]);
          }
          kf.push([f.t + f.dur + 0.0005, 0, 0, 0]);
        } else if (f.kind === "from" && this.item(f.t + 0.001) === name) {
          kf.push([f.t - 0.0005, hx, hy, 0]);
          const pts = [
            { o: 0, v: [hx, hy, 0] },
            { o: 0.6, v: [0, -f.lift, 1] },
            { o: 1, v: [0, 0, 1] },
          ];
          for (let k = 0; k <= 12; k++) {
            const v = kfAt(pts, io(k / 12));
            kf.push([f.t + (f.dur * k) / 12, ...v]);
          }
        }
      }
      kf.push([T, 0, 0, shown(T - 0.001) ? 1 : 0]);
      kf.sort((a, b2) => a[0] - b2[0]);
      css += `.${cls} { animation: ${cls} ${r(T)}s linear infinite; }
@keyframes ${cls} { ${kf.map(([t, dx, dy, o]) => `${pc(t)} { transform: translate(${r(dx)}px, ${r(dy)}px); opacity: ${r(o * 1000) / 1000}; }`).join(" ")} }
`;
      markup += atX(
        { p: this.x.p, a: this.x.a - w / 2 },
        this.y - h - LIFT,
        `<g class="${cls} b-loot"${shown(0) ? "" : ' opacity="0"'}><g transform="scale(${r(s * 10000) / 10000}) translate(${-b[0]} ${-b[1]})" class="b-ink">${itemShape(name, `${id}-${name}-`)}</g></g>`,
      );
    }
    return { css, markup };
  }
}
