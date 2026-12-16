/**
 * 画面の配置とカメラ（v2、#346）。
 *
 * - 出力は 1920×1080。等倍のとき、ブラウザ枠（URL のバー + 1664×936 の画面）を中央に置く。
 *   X のタイムラインでは小さく再生されるので、枠を大きめにして余白は控えめにする
 * - カメラは「倍率」と「画面の中心に置く点」。補間は vendor/lens.ts（programatic-demo から移植）
 * - 寄る倍率は 1.45 倍以上。それ未満は寄りに見えず、枠が震えたように見える（#343）
 */
import type { Rect, Take } from "./types.ts";
import {
  CAMERA_BEZIER,
  clamp,
  MAX_PAN_PX,
  moveSeconds,
  poseAlong,
  poseVia,
  travelPx,
  type Pose,
} from "./vendor/lens.ts";

export type { Pose };
export const OUT = { width: 1920, height: 1080 };
export const BAR = 36;
/** ビューポート（CSS px）から出力（等倍）への倍率。1280 → 1664 */
export const VIEW_SCALE = 1.3;
const PAGE = { width: 1280 * VIEW_SCALE, height: 720 * VIEW_SCALE };
export const WIN = {
  x: (OUT.width - PAGE.width) / 2,
  y: (OUT.height - PAGE.height - BAR) / 2,
  width: PAGE.width,
  height: PAGE.height + BAR,
};

export type Point = { x: number; y: number };

/** ビューポート上の点を、出力（等倍）の点へ */
export const toOut = (p: Point): Point => ({
  x: WIN.x + p.x * VIEW_SCALE,
  y: WIN.y + BAR + p.y * VIEW_SCALE,
});

export const BASE: Pose = { scale: 1, cx: OUT.width / 2, cy: OUT.height / 2 };

/** 寄るときの最小・最大の倍率 */
export const PUNCH_MIN = 1.45;
export const PUNCH_MAX = 2.3;

/**
 * 倍率 scale のとき、画面が枠の外（背景）を映さない範囲に中心を収める。
 * 枠が画面より小さいあいだ（倍率が低いとき）は枠の中心に置く
 */
export function keepInside(p: Pose): Pose {
  const fit = (c: number, lo: number, hi: number, half: number) =>
    hi - lo > 2 * half ? clamp(c, lo + half, hi - half) : (lo + hi) / 2;
  return {
    scale: p.scale,
    cx: fit(p.cx, WIN.x, WIN.x + WIN.width, OUT.width / 2 / p.scale),
    cy: fit(p.cy, WIN.y, WIN.y + WIN.height, OUT.height / 2 / p.scale),
  };
}

/**
 * 要素の箱（ビューポート）に寄るカメラ。倍率は、箱の幅の 2.4 倍・高さの 3.2 倍が収まる値
 * （agent-screenplay の autoZoom）を、PUNCH_MIN〜PUNCH_MAX に収める。scale で直接決めてもよい
 */
export function frame(r: Rect, opts: { scale?: number; at?: Point } = {}): Pose {
  const w = r.width * VIEW_SCALE;
  const h = r.height * VIEW_SCALE;
  const auto = Math.min(OUT.width / Math.max(w * 2.4, 1), OUT.height / Math.max(h * 3.2, 1));
  const scale = opts.scale ?? clamp(auto, PUNCH_MIN, PUNCH_MAX);
  const c = toOut(opts.at ?? { x: r.x + r.width / 2, y: r.y + r.height / 2 });
  return keepInside({ scale, cx: c.x, cy: c.y });
}

/** 2 つの箱をまとめた箱 */
export const union = (a: Rect, b: Rect): Rect => {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
};

export type Key = {
  /** 動き始めるコマ（収録のコマ番号） */
  at: number;
  to: Pose;
  /** 所要時間（秒）。省くと距離と倍率の差から決める（lens.moveSeconds） */
  dur?: number;
  /** 何のための動きか（記録・検査用） */
  why: string;
  /**
   * 動く相手を追う（次のキーまで）。倍率は to.scale。収録済みの軌跡を前後対称に平滑化して中心に置く
   * （ばねで後から追うと、大きく跳ぶ相手に遅れて画面から外れる）。相手が画面の外（null）のあいだは、
   * 直前・直後に見えていた位置を使う。寄り始めは dur をかけて、元のカメラから軌跡へ移る
   */
  track?: (f: number) => Point | null;
  /**
   * 追うとき、相手が速く動くあいだだけ引く倍率の下限（省くと引かない）。大きく跳ぶ相手を同じ倍率で追うと、
   * 画面が速く流れすぎて見ていられない（Screen Studio の、速い動きのあいだは引く自動ズームと同じ考え）
   */
  minScale?: number;
};

/** 追うときの平滑化の幅（ガウス関数の標準偏差、秒） */
const TRACK_SIGMA = 0.3;
/** 追う相手の速さ（出力の px/秒）がこの範囲のとき、倍率を to.scale から minScale へ下げる（走るくらいでは引かない） */
const TRACK_SLOW = 600;
const TRACK_FAST = 1500;

export type Move = { key: Key; from: Pose; start: number; frames: number; via: Pose | null };

/** 数の列を前後対称に平滑化する（ガウス関数。端はその値が続くものとする） */
function gauss(v: number[], sig: number) {
  const r = Math.ceil(sig * 3);
  const w = Array.from({ length: 2 * r + 1 }, (_, i) =>
    Math.exp(-((i - r) ** 2) / (2 * sig * sig)),
  );
  return v.map((_, i) => {
    let a = 0;
    let sum = 0;
    for (let k = -r; k <= r; k++) {
      a += v[clamp(i + k, 0, v.length - 1)]! * w[k + r]!;
      sum += w[k + r]!;
    }
    return a / sum;
  });
}

/**
 * 相手の軌跡を、見えない区間を埋めてから前後対称に平滑化し、各コマのカメラにする。
 * minScale があれば、平滑化した速さに応じて倍率を下げる（倍率も対数で平滑化する）
 */
function trackPoses(key: Key, to: Pose, f0: number, f1: number, fps: number): Pose[] | null {
  const raw: (Point | null)[] = [];
  for (let f = f0; f < f1; f++) raw.push(key.track!(f));
  const first = raw.find((p) => p) ?? null;
  if (!first) return null;
  let last = first;
  const filled = raw.map((p) => (last = p ?? last));
  const sig = TRACK_SIGMA * fps;
  const xs = gauss(
    filled.map((p) => p.x),
    sig,
  );
  const ys = gauss(
    filled.map((p) => p.y),
    sig,
  );
  const hi = Math.log(to.scale);
  const lo = Math.log(key.minScale ?? to.scale);
  const ls = gauss(
    xs.map((_, i) => {
      const j = Math.max(1, Math.min(i, xs.length - 1));
      const v = Math.hypot(xs[j]! - xs[j - 1]!, ys[j]! - ys[j - 1]!) * fps;
      return hi + (lo - hi) * clamp((v - TRACK_SLOW) / (TRACK_FAST - TRACK_SLOW), 0, 1);
    }),
    sig,
  );
  return xs.map((x, i) => keepInside({ scale: Math.exp(ls[i]!), cx: x, cy: ys[i]! }));
}

/**
 * すべてのコマのカメラを先に計算する。前の動きの途中で次のキーが来たら警告を残す。
 * 遠くへの横移動（見える移動量 500px 超）は、いったん少し引いて寄り直す 1 本の曲線にする
 */
export function cameraTrack(keys: Key[], length: number, fps: number) {
  const sorted = [...keys].sort((a, b) => a.at - b.at);
  const poses: Pose[] = [];
  const moves: Move[] = [];
  const warnings: string[] = [];
  let cur = BASE;
  let ki = 0;
  let move: Move | null = null;
  let path: Pose[] | null = null;
  for (let f = 0; f < length; f++) {
    while (ki < sorted.length && sorted[ki]!.at <= f) {
      const key = sorted[ki]!;
      const to = keepInside(key.to);
      if (move && f < move.start + move.frames) {
        warnings.push(`「${key.why}」（${key.at}）が「${move.key.why}」の途中で始まる`);
      }
      // 倍率がほぼ同じまま遠くへ動くときだけ（寄り・引きを伴う動きは、もともと 1 点を止めたまま動く）
      const far =
        !key.track &&
        cur.scale > 1.05 &&
        to.scale > 1.05 &&
        Math.abs(Math.log(to.scale / cur.scale)) < 0.15 &&
        travelPx(cur, to) > MAX_PAN_PX;
      const via = far
        ? keepInside({
            scale: Math.max(1, Math.min(cur.scale, to.scale) * 0.75),
            cx: (cur.cx + to.cx) / 2,
            cy: (cur.cy + to.cy) / 2,
          })
        : null;
      const sec = key.dur ?? moveSeconds(cur, to) * (far ? 1.15 : 1);
      move = {
        key: { ...key, to },
        from: cur,
        start: f,
        frames: Math.max(1, Math.round(sec * fps)),
        via,
      };
      moves.push(move);
      path = key.track ? trackPoses(key, to, f, sorted[ki + 1]?.at ?? length, fps) : null;
      if (key.track && !path) warnings.push(`「${key.why}」で追う相手が一度も見えない`);
      ki++;
    }
    if (move) {
      const e = CAMERA_BEZIER(clamp((f - move.start) / move.frames, 0, 1));
      const to = path?.[f - move.start] ?? move.key.to;
      cur = move.via ? poseVia(move.from, move.via, to, e) : poseAlong(move.from, to, e);
    }
    poses.push(cur);
  }
  return { poses, moves, warnings };
}

export const markOf = (take: Take, name: string) => {
  const m = take.marks.find((x) => x.name === name);
  if (!m) throw new Error(`印がない: ${name}`);
  return m;
};

/** 出力（等倍）の点が、カメラ pose のとき画面のどこに映るか */
export const project = (p: Point, pose: Pose): Point => ({
  x: (p.x - pose.cx) * pose.scale + OUT.width / 2,
  y: (p.y - pose.cy) * pose.scale + OUT.height / 2,
});
