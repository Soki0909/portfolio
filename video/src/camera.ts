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
   * 動く相手を追う（次のキーまで）。倍率は to.scale。相手が画面の中ほど（遊び）にいるあいだは動かず、
   * 外へ出かけたときだけ、弾まないばねでゆっくり追う。相手が画面の外（null）のあいだは止まる
   */
  follow?: (f: number) => Point | null;
};

/** 追うときの遊び（見えている範囲の半分に対する割合）と、ばねの強さ */
const FOLLOW_DEADZONE = 0.45;
const FOLLOW_OMEGA = 3.2;

export type Move = { key: Key; from: Pose; start: number; frames: number; via: Pose | null };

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
  // 追うときのばねの状態
  let want = { x: 0, y: 0 };
  let vel = { x: 0, y: 0, s: 0 };
  for (let f = 0; f < length; f++) {
    while (ki < sorted.length && sorted[ki]!.at <= f) {
      const key = sorted[ki]!;
      const to = keepInside(key.to);
      if (move && f < move.start + move.frames) {
        warnings.push(`「${key.why}」（${key.at}）が「${move.key.why}」の途中で始まる`);
      }
      // 倍率がほぼ同じまま遠くへ動くときだけ（寄り・引きを伴う動きは、もともと 1 点を止めたまま動く）
      const far =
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
        frames: key.follow ? 1 : Math.max(1, Math.round(sec * fps)),
        via,
      };
      moves.push(move);
      want = { x: cur.cx, y: cur.cy };
      vel = { x: 0, y: 0, s: 0 };
      ki++;
    }
    if (move?.key.follow) {
      const target = move.key.follow(f);
      const s = cur.scale;
      if (target) {
        // 遊びの外へ出た分だけ、狙う点をずらす
        const hx = (OUT.width / 2 / s) * FOLLOW_DEADZONE;
        const hy = (OUT.height / 2 / s) * FOLLOW_DEADZONE;
        if (target.x > want.x + hx) want.x = target.x - hx;
        if (target.x < want.x - hx) want.x = target.x + hx;
        if (target.y > want.y + hy) want.y = target.y - hy;
        if (target.y < want.y - hy) want.y = target.y + hy;
      }
      const goal = keepInside({ scale: move.key.to.scale, cx: want.x, cy: want.y });
      want = { x: goal.cx, y: goal.cy };
      const dt = 1 / fps / 4;
      let { cx, cy, scale } = cur;
      let ls = Math.log(scale);
      const lg = Math.log(goal.scale);
      const w = FOLLOW_OMEGA;
      for (let k = 0; k < 4; k++) {
        vel.x += (w * w * (goal.cx - cx) - 2 * w * vel.x) * dt;
        vel.y += (w * w * (goal.cy - cy) - 2 * w * vel.y) * dt;
        vel.s += (w * w * (lg - ls) - 2 * w * vel.s) * dt;
        cx += vel.x * dt;
        cy += vel.y * dt;
        ls += vel.s * dt;
      }
      cur = keepInside({ scale: Math.exp(ls), cx, cy });
    } else if (move) {
      const e = CAMERA_BEZIER(clamp((f - move.start) / move.frames, 0, 1));
      cur = move.via
        ? poseVia(move.from, move.via, move.key.to, e)
        : poseAlong(move.from, move.key.to, e);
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
