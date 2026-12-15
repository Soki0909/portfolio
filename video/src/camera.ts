/**
 * 画面の配置とカメラ。
 * - 出力は 1920×1080。等倍（z = 1）のとき、ブラウザ枠（URL のバー + 1600×900 の画面）を中央に置く
 * - カメラは「出力上のどの点を画面の中心に置くか（focus）」と「倍率（z）」で表す
 * - キーフレームの間は弾まない緩急でつなぐ。倍率は対数で補間し、寄り・引きの速さを均一に見せる
 */
import { Easing } from "remotion";
import type { Rect, Take } from "./types.ts";

export const OUT = { width: 1920, height: 1080 };
export const BAR = 40;
export const WIN = { x: 160, y: (1080 - 900 - BAR) / 2, width: 1600, height: 900 + BAR };
/** ビューポート（CSS px）から出力（z = 1）への倍率。1280 → 1600 */
export const VIEW_SCALE = 1600 / 1280;

export type Point = { x: number; y: number };

/** ビューポート上の点を、出力（z = 1）の点へ */
export const toOut = (p: Point): Point => ({
  x: WIN.x + p.x * VIEW_SCALE,
  y: WIN.y + BAR + p.y * VIEW_SCALE,
});

export const center = (r: Rect): Point => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });

export type Focus = "window" | Point;
export type Key = {
  /** 動き始めるコマ（収録のコマ番号） */
  at: number;
  /** 動く時間（コマ） */
  dur: number;
  z: number;
  /** ビューポート上の点。"window" はブラウザ枠の中心 */
  focus: Focus;
  /** 出力上でずらす量（引きの最後に、枠を上へ寄せて文字の場所を空けるなど） */
  shift?: Point;
};

export type Cam = { z: number; x: number; y: number };

const ease = Easing.bezier(0.45, 0, 0.2, 1);

const resolve = (k: Key): Cam => {
  const p = k.focus === "window" ? { x: OUT.width / 2, y: OUT.height / 2 } : toOut(k.focus);
  return { z: k.z, x: p.x + (k.shift?.x ?? 0), y: p.y + (k.shift?.y ?? 0) };
};

/** 寄ったとき、枠の外（背景）が大きく見えないように中心を寄せる */
const clamp = (c: Cam): Cam => {
  if (c.z <= 1) return c;
  const hw = OUT.width / 2 / c.z;
  const hh = OUT.height / 2 / c.z;
  const m = 28 / c.z;
  const fit = (v: number, lo: number, hi: number, half: number) =>
    hi - lo + 2 * m > 2 * half
      ? Math.min(Math.max(v, lo - m + half), hi + m - half)
      : (lo + hi) / 2;
  return {
    z: c.z,
    x: fit(c.x, WIN.x, WIN.x + WIN.width, hw),
    y: fit(c.y, WIN.y, WIN.y + WIN.height, hh),
  };
};

/** すべてのコマのカメラを先に計算する（キーフレームの途中で次が始まっても、その時点の値から動く） */
export function cameraTrack(keys: Key[], length: number): Cam[] {
  const sorted = [...keys].sort((a, b) => a.at - b.at);
  const out: Cam[] = [];
  let cur: Cam = resolve(sorted[0]!);
  let from = cur;
  let to = cur;
  let active: Key | null = null;
  let ki = 0;
  for (let f = 0; f < length; f++) {
    while (ki < sorted.length && sorted[ki]!.at <= f) {
      active = sorted[ki]!;
      from = cur;
      to = resolve(active);
      ki++;
    }
    if (active) {
      const t = Math.min(1, Math.max(0, (f - active.at) / Math.max(1, active.dur)));
      const e = ease(t);
      cur = {
        z: Math.exp(Math.log(from.z) + (Math.log(to.z) - Math.log(from.z)) * e),
        x: from.x + (to.x - from.x) * e,
        y: from.y + (to.y - from.y) * e,
      };
    }
    out.push(clamp(cur));
  }
  return out;
}

export const markOf = (take: Take, name: string) => {
  const m = take.marks.find((x) => x.name === name);
  if (!m) throw new Error(`印がない: ${name}`);
  return m;
};
