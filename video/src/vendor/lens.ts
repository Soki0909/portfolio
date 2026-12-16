/**
 * カメラの補間（寄り・引き・横移動の 1 回分）。
 *
 * programatic-demo（https://github.com/ashrafchowdury/programatic-demo 、
 * commit 5104336、src/lib/camera.ts）から移植した。MIT License、Copyright (c) 2026 ashrafchowdury。
 * 全文は同じフォルダの programatic-demo.LICENSE。
 *
 * 変えた点：座標を「枠に対する割合」から「出力の px」にした（直線の性質は変わらない）。
 * 移動の所要時間は、出力 1920px の上で見える移動量で決める。
 */
import { Easing } from "remotion";

/**
 * 緩急。静止から動き出し（最初の傾きが 0）、長い尾で止まる。弾まない。
 * Screen Studio 風の参考動画を実測して合わせた曲線（元のコメントより）。
 */
export const CAMERA_BEZIER = Easing.bezier(0.3, 0, 0.1, 1);

export type Pose = {
  /** 倍率 */
  scale: number;
  /** 画面の中心に置く点（出力の px、倍率 1 のときの座標） */
  cx: number;
  cy: number;
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * a から b へ、e（緩急をかけた進み具合）だけ進んだカメラ。
 *
 * 倍率は対数で補間する（同じ時間に同じ比率で変わる）。中心は倍率から決め、
 * (中心, 1/倍率) の直線の上を動かす。この動き方では、画面上の 1 点が止まったまま寄る・引くので、
 * 寄る対象が画面の中で弧を描いて揺れない（倍率と中心を別々に補間すると揺れる）。
 */
export function poseAlong(a: Pose, b: Pose, e: number): Pose {
  const scale = Math.exp(mix(Math.log(a.scale), Math.log(b.scale), e));
  const ua = 1 / a.scale;
  const ub = 1 / b.scale;
  const w = Math.abs(ub - ua) > 1e-6 ? (1 / scale - ua) / (ub - ua) : e;
  return { scale, cx: mix(a.cx, b.cx, w), cy: mix(a.cy, b.cy, w) };
}

/**
 * a から b へ、via に向かって曲がりながら 1 回で動く。遠くへ横に流すと速すぎるときに使う。
 * 途中で止まらず、中ほどで少し引いてから寄り直す。(中心, 1/倍率) の 2 次ベジェ。
 */
export function poseVia(a: Pose, via: Pose, b: Pose, e: number): Pose {
  const k0 = (1 - e) * (1 - e);
  const k1 = 2 * e * (1 - e);
  const k2 = e * e;
  const at = (x: number, y: number, z: number) => k0 * x + k1 * y + k2 * z;
  return {
    scale: 1 / at(1 / a.scale, 1 / via.scale, 1 / b.scale),
    cx: at(a.cx, via.cx, b.cx),
    cy: at(a.cy, via.cy, b.cy),
  };
}

/** 見える移動量（中心の移動 × 大きいほうの倍率）。出力 px */
export const travelPx = (a: Pose, b: Pose) =>
  Math.hypot(b.cx - a.cx, b.cy - a.cy) * Math.max(a.scale, b.scale);

/** これより遠い横移動は、いったん少し引いてから寄り直す（元の MAX_PAN_PX） */
export const MAX_PAN_PX = 500;

/**
 * 移動の所要時間（秒）。寄り 0.55〜1.25 秒、引き（寄りの 1.25 倍）0.65〜1.45 秒、横移動 0.7〜1.4 秒。
 * 倍率の差と、見える移動量で決める
 */
export function moveSeconds(a: Pose, b: Pose): number {
  const dS = Math.abs(b.scale - a.scale);
  const ms = 480 + 420 * dS + 0.5 * travelPx(a, b);
  const kind = b.scale > a.scale + 0.02 ? "in" : b.scale < a.scale - 0.02 ? "out" : "pan";
  const s =
    kind === "out"
      ? clamp(ms * 1.25, 650, 1450)
      : kind === "pan"
        ? clamp(ms, 700, 1400)
        : clamp(ms, 550, 1250);
  return s / 1000;
}
